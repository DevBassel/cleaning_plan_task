import { AppError } from '../../utils/errors.js';
import { buildPaginationMeta } from '../rooms/rooms.utils.js';
import {
  SCAN_ROOM_SELECT_COLUMNS,
  SCAN_SELECT_COLUMNS,
  SCAN_STAFF_SELECT_COLUMNS,
} from './scans.constants.js';
import type { AdminScansQuery, MyScansQuery } from './scans.schemas.js';
import type { ScansRuntime } from './scans.runtime.js';
import type {
  AdminScanItem,
  ListAdminScansResponse,
  ListMyScansResponse,
  ScanRoomSummary,
  ScanStaffSummary,
  ScanWithRoom,
} from './scans.types.js';
import {
  logScansDbError,
  parseDateRangeBound,
  parseScanRow,
  parseScanRoomSummary,
  parseScanStaffSummary,
  resolveProofPhotoUrls,
  type ParsedDateBound,
} from './scans.utils.js';

export interface ScanHistoryReader {
  getMyScans(userId: string, query: MyScansQuery): Promise<ListMyScansResponse>;
  listAllScans(query: AdminScansQuery): Promise<ListAdminScansResponse>;
}

function parseQueryDateBounds(
  query: { readonly from?: string; readonly to?: string },
  timeZone: string,
): {
  readonly fromBound: ParsedDateBound | null;
  readonly toBound: ParsedDateBound | null;
} {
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

  return { fromBound, toBound };
}

export function createScanHistoryReader(
  runtime: ScansRuntime,
): ScanHistoryReader {
  const { supabase, logger, storageBucket, timeZone } = runtime;

  async function getMyScans(
    userId: string,
    query: MyScansQuery,
  ): Promise<ListMyScansResponse> {
    const { fromBound, toBound } = parseQueryDateBounds(query, timeZone);

    const offset = (query.page - 1) * query.limit;

    let dbQuery = supabase.serviceClient
      .from('scans')
      .select(SCAN_SELECT_COLUMNS, { count: 'exact' })
      .eq('user_id', userId);

    if (query.room_id !== undefined) {
      dbQuery = dbQuery.eq('room_id', query.room_id);
    }

    if (fromBound) {
      dbQuery = dbQuery.gte('scanned_at', fromBound.iso);
    }

    if (toBound) {
      dbQuery = toBound.inclusive
        ? dbQuery.lte('scanned_at', toBound.iso)
        : dbQuery.lt('scanned_at', toBound.iso);
    }

    if (query.has_photo === true) {
      dbQuery = dbQuery.not('photo_url', 'is', null);
    } else if (query.has_photo === false) {
      dbQuery = dbQuery.is('photo_url', null);
    }

    const { data: rawScans, error: scansError, count } = await dbQuery
      .order('scanned_at', { ascending: false })
      .order('id', { ascending: false })
      .range(offset, offset + query.limit - 1);

    if (scansError) {
      logScansDbError(logger, 'getMyScans.loadScans', scansError, {
        userId,
        page: query.page,
        limit: query.limit,
      });
      throw new AppError(
        503,
        'Unable to load scan history',
        'Service Unavailable',
      );
    }

    const scans = (rawScans ?? []).map(parseScanRow);
    const total = count ?? scans.length;
    const pagination = buildPaginationMeta(query.page, query.limit, total);

    if (scans.length === 0) {
      return { data: [], pagination };
    }

    // Batch-load rooms and resolve signed proof photo URLs for the current page (no N+1, excludes qr_token)
    const uniqueRoomIds = Array.from(new Set(scans.map((s) => s.room_id)));
    const [roomsResult, resolvedPhotoUrls] = await Promise.all([
      supabase.serviceClient
        .from('rooms')
        .select(SCAN_ROOM_SELECT_COLUMNS)
        .in('id', uniqueRoomIds),
      resolveProofPhotoUrls({
        supabase,
        storageBucket,
        photoUrls: scans.map((s) => s.photo_url),
        logger,
      }),
    ]);

    if (roomsResult.error) {
      logScansDbError(logger, 'getMyScans.loadRooms', roomsResult.error, {
        userId,
      });
      throw new AppError(
        503,
        'Unable to load room details for scan history',
        'Service Unavailable',
      );
    }

    const roomMap = new Map<string, ScanRoomSummary>();
    for (const rawRoom of roomsResult.data ?? []) {
      const room = parseScanRoomSummary(rawRoom);
      roomMap.set(room.id, room);
    }

    const data: ScanWithRoom[] = scans.map((scan) => {
      const room = roomMap.get(scan.room_id);
      if (!room) {
        throw new AppError(
          500,
          'Scan references an unknown room record',
          'Internal Server Error',
        );
      }
      return {
        ...scan,
        photo_url: scan.photo_url
          ? (resolvedPhotoUrls.get(scan.photo_url) ?? scan.photo_url)
          : null,
        room,
      };
    });

    return { data, pagination };
  }

  async function listAllScans(
    query: AdminScansQuery,
  ): Promise<ListAdminScansResponse> {
    const { fromBound, toBound } = parseQueryDateBounds(query, timeZone);

    const offset = (query.page - 1) * query.limit;

    let dbQuery = supabase.serviceClient
      .from('scans')
      .select(SCAN_SELECT_COLUMNS, { count: 'exact' });

    if (query.room_id !== undefined) {
      dbQuery = dbQuery.eq('room_id', query.room_id);
    }

    if (query.staff_id !== undefined) {
      dbQuery = dbQuery.eq('user_id', query.staff_id);
    }

    if (fromBound) {
      dbQuery = dbQuery.gte('scanned_at', fromBound.iso);
    }

    if (toBound) {
      dbQuery = toBound.inclusive
        ? dbQuery.lte('scanned_at', toBound.iso)
        : dbQuery.lt('scanned_at', toBound.iso);
    }

    const { data: rawScans, error: scansError, count } = await dbQuery
      .order('scanned_at', { ascending: false })
      .order('id', { ascending: false })
      .range(offset, offset + query.limit - 1);

    if (scansError) {
      logScansDbError(logger, 'listAllScans.loadScans', scansError, {
        page: query.page,
        limit: query.limit,
      });
      throw new AppError(
        503,
        'Unable to load scans',
        'Service Unavailable',
      );
    }

    const scans = (rawScans ?? []).map(parseScanRow);
    const total = count ?? scans.length;
    const pagination = buildPaginationMeta(query.page, query.limit, total);

    if (scans.length === 0) {
      return { data: [], pagination };
    }

    const uniqueRoomIds = Array.from(new Set(scans.map((s) => s.room_id)));
    const uniqueStaffIds = Array.from(new Set(scans.map((s) => s.user_id)));

    const [roomsResult, staffResult, resolvedPhotoUrls] = await Promise.all([
      supabase.serviceClient
        .from('rooms')
        .select(SCAN_ROOM_SELECT_COLUMNS)
        .in('id', uniqueRoomIds),
      supabase.serviceClient
        .from('profiles')
        .select(SCAN_STAFF_SELECT_COLUMNS)
        .in('id', uniqueStaffIds),
      resolveProofPhotoUrls({
        supabase,
        storageBucket,
        photoUrls: scans.map((s) => s.photo_url),
        logger,
      }),
    ]);

    if (roomsResult.error) {
      logScansDbError(logger, 'listAllScans.loadRooms', roomsResult.error, {
        page: query.page,
      });
      throw new AppError(
        503,
        'Unable to load room details for scans',
        'Service Unavailable',
      );
    }

    if (staffResult.error) {
      logScansDbError(logger, 'listAllScans.loadStaff', staffResult.error, {
        page: query.page,
      });
      throw new AppError(
        503,
        'Unable to load staff details for scans',
        'Service Unavailable',
      );
    }

    const roomMap = new Map<string, ScanRoomSummary>();
    for (const rawRoom of roomsResult.data ?? []) {
      const room = parseScanRoomSummary(rawRoom);
      roomMap.set(room.id, room);
    }

    const staffMap = new Map<string, ScanStaffSummary>();
    for (const rawStaff of staffResult.data ?? []) {
      const staff = parseScanStaffSummary(rawStaff);
      staffMap.set(staff.id, staff);
    }

    const data: AdminScanItem[] = scans.map((scan) => {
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

      return {
        ...scan,
        photo_url: scan.photo_url
          ? (resolvedPhotoUrls.get(scan.photo_url) ?? scan.photo_url)
          : null,
        status: 'completed',
        room,
        staff,
      };
    });

    return { data, pagination };
  }

  return { getMyScans, listAllScans };
}
