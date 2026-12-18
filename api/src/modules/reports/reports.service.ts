import type { FastifyBaseLogger } from 'fastify';
import type { SupabaseClients } from '../../config/supabase.js';
import { AppError } from '../../utils/errors.js';
import {
  getLocalDateTimeParts,
  isScheduleApplicableOnDate,
  parseTimeToSeconds,
} from '../schedules/schedule-status.js';
import { SCHEDULE_SELECT_COLUMNS } from '../schedules/schedules.service.js';
import type { ScheduleResponseItem } from '../schedules/schedules.types.js';
import { parseScheduleRow } from '../schedules/schedules.utils.js';
import {
  DEFAULT_SCAN_STORAGE_BUCKET,
  SCAN_ROOM_SELECT_COLUMNS,
  SCAN_SELECT_COLUMNS,
  SCAN_STAFF_SELECT_COLUMNS,
} from '../scans/scans.service.js';
import type {
  ScanRecord,
  ScanRoomSummary,
  ScanStaffSummary,
} from '../scans/scans.types.js';
import {
  parseDateRangeBound,
  parseScanRoomSummary,
  parseScanRow,
  parseScanStaffSummary,
  resolveProofPhotoUrls,
} from '../scans/scans.utils.js';
import {
  countCalendarDaysInclusive,
  evaluateOverdueOccurrences,
  getCalendarRangeUtcBounds,
  matchScansToSchedulesForDay,
  resolveCalendarDateKey,
  type OverdueScanSample,
} from './overdue-evaluator.js';
import {
  buildProofExportFilename,
  generateProofCsv,
  generateProofPdf,
} from './proof-exporter.js';
import {
  MAX_OVERDUE_REPORT_DAYS,
  type OverdueReportQuery,
  type ProofExportQuery,
} from './reports.schemas.js';
import type {
  OverdueReportResponse,
  ProofExportMetadata,
  ProofExportRecord,
  ProofExportResult,
  ProofScheduleSummary,
} from './reports.types.js';

export interface ReportsServiceDependencies {
  supabase: SupabaseClients;
  logger: FastifyBaseLogger;
  storageBucket?: string;
  timeZone?: string;
  now?: () => Date;
}

export interface ReportsService {
  getOverdueReport(query: OverdueReportQuery): Promise<OverdueReportResponse>;
  exportProofReport(query: ProofExportQuery): Promise<ProofExportResult>;
}

function logReportsDbError(
  logger: FastifyBaseLogger,
  operation: string,
  error: { code?: string },
  meta: Record<string, string | number>,
): void {
  logger.error(
    {
      operation,
      dbCode: error.code,
      ...meta,
    },
    'Database error in reports service',
  );
}

function buildScanToScheduleMap(
  scans: readonly ScanRecord[],
  schedules: readonly ScheduleResponseItem[],
  timeZone: string,
): Map<string, ProofScheduleSummary> {
  const result = new Map<string, ProofScheduleSummary>();
  if (scans.length === 0 || schedules.length === 0) {
    return result;
  }

  const schedulesByRoom = new Map<string, ScheduleResponseItem[]>();
  for (const schedule of schedules) {
    const list = schedulesByRoom.get(schedule.room_id);
    if (list) {
      list.push(schedule);
    } else {
      schedulesByRoom.set(schedule.room_id, [schedule]);
    }
  }

  for (const list of schedulesByRoom.values()) {
    list.sort((a, b) => {
      const diff =
        parseTimeToSeconds(a.window_start) - parseTimeToSeconds(b.window_start);
      return diff !== 0 ? diff : a.id.localeCompare(b.id);
    });
  }

  // Group scans by `${room_id}:${localDateKey}`
  const scansByRoomDate = new Map<
    string,
    {
      roomId: string;
      dateKey: string;
      entries: Array<{ id: string; userId: string; secondsSinceMidnight: number }>;
    }
  >();

  for (const scan of scans) {
    const parsed = new Date(scan.scanned_at);
    if (Number.isNaN(parsed.getTime())) {
      continue;
    }
    const local = getLocalDateTimeParts(parsed, timeZone);
    const key = `${scan.room_id}:${local.dateKey}`;
    const group = scansByRoomDate.get(key);
    const entry = {
      id: scan.id,
      userId: scan.user_id,
      secondsSinceMidnight: local.secondsSinceMidnight,
    };
    if (group) {
      group.entries.push(entry);
    } else {
      scansByRoomDate.set(key, {
        roomId: scan.room_id,
        dateKey: local.dateKey,
        entries: [entry],
      });
    }
  }

  for (const group of scansByRoomDate.values()) {
    const roomSchedules = schedulesByRoom.get(group.roomId);
    if (!roomSchedules || roomSchedules.length === 0) {
      continue;
    }

    const applicable = roomSchedules.filter((s) =>
      isScheduleApplicableOnDate(s, group.dateKey),
    );
    if (applicable.length === 0) {
      continue;
    }

    const sortedScans = [...group.entries].sort(
      (a, b) => a.secondsSinceMidnight - b.secondsSinceMidnight,
    );
    const scheduleToScan = matchScansToSchedulesForDay(applicable, sortedScans);
    const scheduleById = new Map(applicable.map((s) => [s.id, s]));

    for (const [scheduleId, scanId] of scheduleToScan.entries()) {
      const schedule = scheduleById.get(scheduleId);
      if (schedule) {
        result.set(scanId, {
          id: schedule.id,
          frequency: schedule.frequency,
          window_start: schedule.window_start,
          window_end: schedule.window_end,
        });
      }
    }
  }

  return result;
}

export function createReportsService(
  deps: ReportsServiceDependencies,
): ReportsService {
  const { supabase, logger } = deps;
  const storageBucket = deps.storageBucket ?? DEFAULT_SCAN_STORAGE_BUCKET;
  const timeZone = deps.timeZone ?? 'UTC';
  const getNow = deps.now ?? (() => new Date());

  async function getOverdueReport(
    query: OverdueReportQuery,
  ): Promise<OverdueReportResponse> {
    const now = getNow();
    const todayDateKey = getLocalDateTimeParts(now, timeZone).dateKey;

    const fromDateKey = query.from
      ? resolveCalendarDateKey(query.from, timeZone)
      : query.to
        ? resolveCalendarDateKey(query.to, timeZone)
        : todayDateKey;

    const toDateKey = query.to
      ? resolveCalendarDateKey(query.to, timeZone)
      : query.from
        ? fromDateKey > todayDateKey
          ? fromDateKey
          : todayDateKey
        : todayDateKey;

    if (fromDateKey > toDateKey) {
      throw new AppError(
        400,
        'from must be earlier than or equal to to',
        'Bad Request',
      );
    }

    if (
      countCalendarDaysInclusive(fromDateKey, toDateKey) >
      MAX_OVERDUE_REPORT_DAYS
    ) {
      throw new AppError(
        400,
        `Date range cannot exceed ${MAX_OVERDUE_REPORT_DAYS} days`,
        'Bad Request',
      );
    }

    const filters = {
      room_id: query.room_id ?? null,
      staff_id: query.staff_id ?? null,
      from: fromDateKey,
      to: toDateKey,
      time_zone: timeZone,
    };

    // Determine target room IDs when filtering by staff_id without room_id
    let targetRoomIds: string[] | null = null;
    if (query.room_id !== undefined) {
      targetRoomIds = [query.room_id];
    } else if (query.staff_id !== undefined) {
      const { data: staffScheduleRooms, error: staffRoomsError } =
        await supabase.serviceClient
          .from('cleaning_schedules')
          .select('room_id')
          .eq('assigned_to', query.staff_id)
          .eq('is_active', true);

      if (staffRoomsError) {
        logReportsDbError(
          logger,
          'getOverdueReport.loadStaffRooms',
          staffRoomsError,
          { staffId: query.staff_id },
        );
        throw new AppError(
          503,
          'Unable to load cleaning schedules for overdue report',
          'Service Unavailable',
        );
      }

      targetRoomIds = Array.from(
        new Set(
          (staffScheduleRooms ?? [])
            .map((r) => r.room_id)
            .filter((id): id is string => typeof id === 'string'),
        ),
      );

      if (targetRoomIds.length === 0) {
        return {
          data: [],
          summary: { total: 0, overdue: 0, missed: 0 },
          filters,
        };
      }
    }

    // 1. Load all active schedules for candidate rooms
    let schedulesQuery = supabase.serviceClient
      .from('cleaning_schedules')
      .select(SCHEDULE_SELECT_COLUMNS)
      .eq('is_active', true)
      .lte('start_date', toDateKey);

    if (targetRoomIds !== null) {
      schedulesQuery = schedulesQuery.in('room_id', targetRoomIds);
    }

    const { data: rawSchedules, error: schedulesError } = await schedulesQuery;
    if (schedulesError) {
      logReportsDbError(
        logger,
        'getOverdueReport.loadSchedules',
        schedulesError,
        { from: fromDateKey, to: toDateKey },
      );
      throw new AppError(
        503,
        'Unable to load cleaning schedules for overdue report',
        'Service Unavailable',
      );
    }

    const schedules = (rawSchedules ?? []).map(parseScheduleRow);
    if (schedules.length === 0) {
      return {
        data: [],
        summary: { total: 0, overdue: 0, missed: 0 },
        filters,
      };
    }

    const effectiveToDateKey =
      toDateKey > todayDateKey ? todayDateKey : toDateKey;
    if (fromDateKey > effectiveToDateKey) {
      return {
        data: [],
        summary: { total: 0, overdue: 0, missed: 0 },
        filters,
      };
    }

    const uniqueRoomIds = Array.from(new Set(schedules.map((s) => s.room_id)));
    const uniqueStaffIds = Array.from(
      new Set(schedules.map((s) => s.assigned_to)),
    );
    const { startIso, endIso } = getCalendarRangeUtcBounds(
      fromDateKey,
      effectiveToDateKey,
      timeZone,
    );

    // 2. Batch-load rooms, staff profiles, and scans in parallel (no N+1)
    const [roomsResult, staffResult, scansResult] = await Promise.all([
      supabase.serviceClient
        .from('rooms')
        .select(SCAN_ROOM_SELECT_COLUMNS)
        .in('id', uniqueRoomIds)
        .eq('is_active', true),
      supabase.serviceClient
        .from('profiles')
        .select(SCAN_STAFF_SELECT_COLUMNS)
        .in('id', uniqueStaffIds),
      supabase.serviceClient
        .from('scans')
        .select('id, room_id, user_id, scanned_at')
        .in('room_id', uniqueRoomIds)
        .gte('scanned_at', startIso)
        .lt('scanned_at', endIso),
    ]);

    if (roomsResult.error) {
      logReportsDbError(logger, 'getOverdueReport.loadRooms', roomsResult.error, {
        roomCount: uniqueRoomIds.length,
      });
      throw new AppError(
        503,
        'Unable to load rooms for overdue report',
        'Service Unavailable',
      );
    }

    if (staffResult.error) {
      logReportsDbError(logger, 'getOverdueReport.loadStaff', staffResult.error, {
        staffCount: uniqueStaffIds.length,
      });
      throw new AppError(
        503,
        'Unable to load staff profiles for overdue report',
        'Service Unavailable',
      );
    }

    if (scansResult.error) {
      logReportsDbError(logger, 'getOverdueReport.loadScans', scansResult.error, {
        from: fromDateKey,
        to: effectiveToDateKey,
      });
      throw new AppError(
        503,
        'Unable to load scans for overdue report',
        'Service Unavailable',
      );
    }

    const roomsById = new Map<string, ScanRoomSummary>();
    for (const rawRoom of roomsResult.data ?? []) {
      const room = parseScanRoomSummary(rawRoom);
      roomsById.set(room.id, room);
    }

    const staffById = new Map<string, ScanStaffSummary>();
    for (const rawStaff of staffResult.data ?? []) {
      const staff = parseScanStaffSummary(rawStaff);
      staffById.set(staff.id, staff);
    }

    const scans: OverdueScanSample[] = (scansResult.data ?? []).map((row) => ({
      id: String(row.id),
      room_id: String(row.room_id),
      user_id: String(row.user_id),
      scanned_at: String(row.scanned_at),
    }));

    const { items, summary } = evaluateOverdueOccurrences({
      schedules,
      scans,
      roomsById,
      staffById,
      fromDateKey,
      toDateKey,
      now,
      timeZone,
      staffIdFilter: query.staff_id,
    });

    return {
      data: items,
      summary,
      filters,
    };
  }

  async function exportProofReport(
    query: ProofExportQuery,
  ): Promise<ProofExportResult> {
    const now = getNow();
    const fromBound = query.from
      ? parseDateRangeBound(query.from, 'from', timeZone)
      : null;
    const toBound = query.to
      ? parseDateRangeBound(query.to, 'to', timeZone)
      : null;

    if (fromBound && toBound && fromBound.ms > toBound.ms) {
      throw new AppError(
        400,
        'from must be earlier than or equal to to',
        'Bad Request',
      );
    }

    let scansQuery = supabase.serviceClient
      .from('scans')
      .select(SCAN_SELECT_COLUMNS);

    if (query.room_id !== undefined) {
      scansQuery = scansQuery.eq('room_id', query.room_id);
    }
    if (fromBound) {
      scansQuery = scansQuery.gte('scanned_at', fromBound.iso);
    }
    if (toBound) {
      scansQuery = toBound.inclusive
        ? scansQuery.lte('scanned_at', toBound.iso)
        : scansQuery.lt('scanned_at', toBound.iso);
    }

    const { data: rawScans, error: scansError } = await scansQuery
      .order('scanned_at', { ascending: false })
      .order('id', { ascending: false });

    if (scansError) {
      logReportsDbError(logger, 'exportProofReport.loadScans', scansError, {
        format: query.format,
      });
      throw new AppError(
        503,
        'Unable to load scans for proof export',
        'Service Unavailable',
      );
    }

    const scans = (rawScans ?? []).map(parseScanRow);

    let roomNameFilter: string | null = null;
    const records: ProofExportRecord[] = [];

    if (scans.length === 0) {
      if (query.room_id !== undefined) {
        const { data: filterRoom } = await supabase.serviceClient
          .from('rooms')
          .select('id, name')
          .eq('id', query.room_id)
          .maybeSingle();
        if (filterRoom && typeof filterRoom.name === 'string') {
          roomNameFilter = filterRoom.name;
        }
      }
    } else {
      const uniqueRoomIds = Array.from(new Set(scans.map((s) => s.room_id)));
      const uniqueStaffIds = Array.from(new Set(scans.map((s) => s.user_id)));

      const [roomsResult, staffResult, schedulesResult, resolvedPhotoUrls] =
        await Promise.all([
          supabase.serviceClient
            .from('rooms')
            .select(SCAN_ROOM_SELECT_COLUMNS)
            .in('id', uniqueRoomIds),
          supabase.serviceClient
            .from('profiles')
            .select(SCAN_STAFF_SELECT_COLUMNS)
            .in('id', uniqueStaffIds),
          supabase.serviceClient
            .from('cleaning_schedules')
            .select(SCHEDULE_SELECT_COLUMNS)
            .in('room_id', uniqueRoomIds),
          resolveProofPhotoUrls({
            supabase,
            storageBucket,
            photoUrls: scans.map((s) => s.photo_url),
            logger,
          }),
        ]);

      if (roomsResult.error) {
        logReportsDbError(
          logger,
          'exportProofReport.loadRooms',
          roomsResult.error,
          { format: query.format },
        );
        throw new AppError(
          503,
          'Unable to load room details for proof export',
          'Service Unavailable',
        );
      }

      if (staffResult.error) {
        logReportsDbError(
          logger,
          'exportProofReport.loadStaff',
          staffResult.error,
          { format: query.format },
        );
        throw new AppError(
          503,
          'Unable to load staff details for proof export',
          'Service Unavailable',
        );
      }

      if (schedulesResult.error) {
        logReportsDbError(
          logger,
          'exportProofReport.loadSchedules',
          schedulesResult.error,
          { format: query.format },
        );
        throw new AppError(
          503,
          'Unable to load schedule details for proof export',
          'Service Unavailable',
        );
      }

      const roomMap = new Map<string, ScanRoomSummary>();
      for (const rawRoom of roomsResult.data ?? []) {
        const room = parseScanRoomSummary(rawRoom);
        roomMap.set(room.id, room);
      }

      if (query.room_id !== undefined) {
        roomNameFilter = roomMap.get(query.room_id)?.name ?? null;
      }

      const staffMap = new Map<string, ScanStaffSummary>();
      for (const rawStaff of staffResult.data ?? []) {
        const staff = parseScanStaffSummary(rawStaff);
        staffMap.set(staff.id, staff);
      }

      const schedules = (schedulesResult.data ?? []).map(parseScheduleRow);
      const scanScheduleMap = buildScanToScheduleMap(scans, schedules, timeZone);

      for (const scan of scans) {
        const room = roomMap.get(scan.room_id);
        if (!room) {
          throw new AppError(
            500,
            'Scan references an unknown room record',
            'Internal Server Error',
          );
        }

        const staff = staffMap.get(scan.user_id);
        if (!staff) {
          throw new AppError(
            500,
            'Scan references an unknown staff record',
            'Internal Server Error',
          );
        }

        const resolvedPhoto = scan.photo_url
          ? (resolvedPhotoUrls.get(scan.photo_url) ?? scan.photo_url)
          : null;

        records.push({
          scan_id: scan.id,
          room_id: room.id,
          room_name: room.name,
          room_floor: room.floor,
          staff_id: staff.id,
          staff_name: staff.name,
          scanned_at: scan.scanned_at,
          synced_at: scan.synced_at,
          status: 'completed',
          photo_url: resolvedPhoto,
          schedule: scanScheduleMap.get(scan.id) ?? null,
        });
      }
    }

    const filename = buildProofExportFilename({
      format: query.format,
      roomId: query.room_id ?? null,
      from: query.from ?? null,
      to: query.to ?? null,
      generatedAt: now,
    });

    if (query.format === 'csv') {
      const buffer = generateProofCsv(records);
      return {
        buffer,
        contentType: 'text/csv; charset=utf-8',
        filename,
      };
    }

    const metadata: ProofExportMetadata = {
      generated_at: now.toISOString(),
      time_zone: timeZone,
      room_id: query.room_id ?? null,
      room_name: roomNameFilter,
      from: query.from ?? null,
      to: query.to ?? null,
      total_records: records.length,
    };

    const buffer = await generateProofPdf({ records, metadata });
    return {
      buffer,
      contentType: 'application/pdf',
      filename,
    };
  }

  return {
    getOverdueReport,
    exportProofReport,
  };
}
