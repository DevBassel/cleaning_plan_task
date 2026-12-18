import { AppError } from '../../utils/errors.js';
import {
  getLocalDateTimeParts,
  isScheduleApplicableOnDate,
  parseTimeToSeconds,
} from '../schedules/schedule-status.js';
import {
  SCAN_ROOM_LOOKUP_COLUMNS,
  SCAN_ROOM_SELECT_COLUMNS,
  SCAN_SCHEDULE_LOOKUP_COLUMNS,
} from './scans.constants.js';
import type {
  ConfirmScanInput,
  RecordScanRpcResult,
  SyncScanItemInput,
} from './scans.schemas.js';
import type {
  ActiveScheduleRow,
  BatchSyncPrefetchContext,
  PreparedScan,
  ScansRuntime,
} from './scans.runtime.js';
import type { ConfirmScanResponse, ScanRoomSummary } from './scans.types.js';
import {
  logScansDbError,
  parseRecordScanRpcResult,
  parseScanRoomSummary,
  validateScannedAtTimestamp,
} from './scans.utils.js';

export interface ScanRecorder {
  confirmScan(
    userId: string,
    input: ConfirmScanInput,
  ): Promise<ConfirmScanResponse>;
  prefetchBatchSyncContext(
    userId: string,
    items: readonly SyncScanItemInput[],
  ): Promise<BatchSyncPrefetchContext>;
  prepareScanForRecording(
    userId: string,
    item: SyncScanItemInput,
    prefetched?: BatchSyncPrefetchContext,
  ): Promise<PreparedScan>;
}

export function createScanRecorder(runtime: ScansRuntime): ScanRecorder {
  const { supabase, logger, timeZone, getNow } = runtime;

  async function loadRoomById(roomId: string): Promise<ScanRoomSummary> {
    const { data, error } = await supabase.serviceClient
      .from('rooms')
      .select(SCAN_ROOM_SELECT_COLUMNS)
      .eq('id', roomId)
      .maybeSingle();

    if (error) {
      logScansDbError(logger, 'loadRoomById', error, { roomId });
      throw new AppError(
        503,
        'Unable to load room information',
        'Service Unavailable',
      );
    }

    if (!data) {
      throw new AppError(404, 'Associated room not found', 'Not Found');
    }

    return parseScanRoomSummary(data);
  }

  async function resolveRoomByQrToken(
    userId: string,
    scanId: string,
    qrToken: string,
  ): Promise<ScanRoomSummary> {
    const { data: rawRoom, error: roomError } = await supabase.serviceClient
      .from('rooms')
      .select(SCAN_ROOM_SELECT_COLUMNS)
      .eq('qr_token', qrToken)
      .maybeSingle();

    if (roomError) {
      logScansDbError(logger, 'processSingleScan.resolveRoom', roomError, {
        userId,
        scanId,
      });
      throw new AppError(
        503,
        'Unable to validate QR token',
        'Service Unavailable',
      );
    }

    if (!rawRoom) {
      throw new AppError(404, 'Invalid QR token', 'Not Found');
    }

    return parseScanRoomSummary(rawRoom);
  }

  async function loadActiveSchedulesForRoom(
    userId: string,
    roomId: string,
    scanId: string,
  ): Promise<ActiveScheduleRow[]> {
    const { data: rawSchedules, error: scheduleError } =
      await supabase.serviceClient
        .from('cleaning_schedules')
        .select(SCAN_SCHEDULE_LOOKUP_COLUMNS)
        .eq('room_id', roomId)
        .eq('assigned_to', userId)
        .eq('is_active', true);

    if (scheduleError) {
      logScansDbError(
        logger,
        'processSingleScan.checkAuthorization',
        scheduleError,
        {
          userId,
          roomId,
          scanId,
        },
      );
      throw new AppError(
        503,
        'Unable to verify room cleaning authorization',
        'Service Unavailable',
      );
    }

    return rawSchedules ?? [];
  }

  async function prefetchBatchSyncContext(
    userId: string,
    items: readonly SyncScanItemInput[],
  ): Promise<BatchSyncPrefetchContext> {
    const emptyContext: BatchSyncPrefetchContext = {
      roomsByQrToken: new Map(),
      roomLookupFailed: false,
      schedulesByRoomId: new Map(),
      scheduleLookupFailed: false,
    };

    if (items.length === 0) {
      return emptyContext;
    }

    const uniqueQrTokens = Array.from(
      new Set(items.map((item) => item.qr_token)),
    );

    const { data: rawRooms, error: roomsError } = await supabase.serviceClient
      .from('rooms')
      .select(SCAN_ROOM_LOOKUP_COLUMNS)
      .in('qr_token', uniqueQrTokens);

    if (roomsError) {
      logScansDbError(logger, 'syncOfflineScans.loadRooms', roomsError, {
        userId,
        tokenCount: uniqueQrTokens.length,
      });
      return { ...emptyContext, roomLookupFailed: true };
    }

    const roomsByQrToken = new Map<string, ScanRoomSummary>();
    for (const rawRoom of rawRooms ?? []) {
      const room = parseScanRoomSummary(rawRoom);
      roomsByQrToken.set(rawRoom.qr_token, room);
    }

    const uniqueActiveRoomIds = Array.from(
      new Set(
        Array.from(roomsByQrToken.values())
          .filter((room) => room.is_active)
          .map((room) => room.id),
      ),
    );

    if (uniqueActiveRoomIds.length === 0) {
      return { ...emptyContext, roomsByQrToken };
    }

    const { data: rawSchedules, error: schedulesError } =
      await supabase.serviceClient
        .from('cleaning_schedules')
        .select(SCAN_SCHEDULE_LOOKUP_COLUMNS)
        .in('room_id', uniqueActiveRoomIds)
        .eq('assigned_to', userId)
        .eq('is_active', true);

    if (schedulesError) {
      logScansDbError(logger, 'syncOfflineScans.loadSchedules', schedulesError, {
        userId,
        roomCount: uniqueActiveRoomIds.length,
      });
      return {
        ...emptyContext,
        roomsByQrToken,
        scheduleLookupFailed: true,
      };
    }

    const schedulesByRoomId = new Map<string, ActiveScheduleRow[]>();
    for (const schedule of rawSchedules ?? []) {
      const existing = schedulesByRoomId.get(schedule.room_id);
      if (existing) {
        existing.push(schedule);
      } else {
        schedulesByRoomId.set(schedule.room_id, [schedule]);
      }
    }

    return {
      roomsByQrToken,
      roomLookupFailed: false,
      schedulesByRoomId,
      scheduleLookupFailed: false,
    };
  }

  async function prepareScanForRecording(
    userId: string,
    item: SyncScanItemInput,
    prefetched?: BatchSyncPrefetchContext,
  ): Promise<PreparedScan> {
    const now = getNow();
    const normalizedScannedAt = validateScannedAtTimestamp(item.scanned_at, now);

    // 1. Resolve room via QR token
    if (prefetched?.roomLookupFailed) {
      throw new AppError(
        503,
        'Unable to validate QR token',
        'Service Unavailable',
      );
    }

    const room = prefetched
      ? prefetched.roomsByQrToken.get(item.qr_token)
      : await resolveRoomByQrToken(userId, item.scan_id, item.qr_token);

    if (!room) {
      throw new AppError(404, 'Invalid QR token', 'Not Found');
    }

    if (!room.is_active) {
      throw new AppError(
        409,
        'Room is inactive and cannot be scanned',
        'Conflict',
      );
    }

    // 2. Verify staff authorization and active schedule for the room
    if (prefetched?.scheduleLookupFailed) {
      throw new AppError(
        503,
        'Unable to verify room cleaning authorization',
        'Service Unavailable',
      );
    }

    const activeSchedules = prefetched
      ? (prefetched.schedulesByRoomId.get(room.id) ?? [])
      : await loadActiveSchedulesForRoom(userId, room.id, item.scan_id);

    if (activeSchedules.length === 0) {
      throw new AppError(
        403,
        'You are not authorized to clean this room',
        'Forbidden',
      );
    }

    const scanLocal = getLocalDateTimeParts(
      new Date(normalizedScannedAt),
      timeZone,
    );
    const scanDateKey = scanLocal.dateKey;

    const effectiveSchedules = activeSchedules.filter(
      (schedule) =>
        typeof schedule.start_date === 'string' &&
        schedule.start_date <= scanDateKey,
    );

    if (effectiveSchedules.length === 0) {
      throw new AppError(
        409,
        'No active cleaning schedule is effective for this room on the scan date',
        'Conflict',
      );
    }

    // Reject scans submitted before the scheduled cleaning window starts.
    // If the schedule does not apply on this exact calendar date (e.g. an off-day
    // for a weekly/weekday schedule), fall back to all effective schedules.
    const applicableSchedules = effectiveSchedules.filter(
      (schedule) =>
        typeof schedule.frequency === 'string' &&
        typeof schedule.window_start === 'string' &&
        isScheduleApplicableOnDate(
          {
            frequency: schedule.frequency,
            start_date: schedule.start_date,
            is_active: schedule.is_active,
          },
          scanDateKey,
        ),
    );
    const schedulesForWindow =
      applicableSchedules.length > 0 ? applicableSchedules : effectiveSchedules;

    const earliestWindowStartSec = Math.min(
      ...schedulesForWindow.map((schedule) =>
        parseTimeToSeconds(schedule.window_start as string),
      ),
    );

    if (scanLocal.secondsSinceMidnight < earliestWindowStartSec) {
      const hours = Math.floor(earliestWindowStartSec / 3600);
      const minutes = Math.floor((earliestWindowStartSec % 3600) / 60);
      const formattedStart = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
      throw new AppError(
        409,
        `Scan cannot be submitted before the scheduled cleaning window starts at ${formattedStart}`,
        'Conflict',
      );
    }

    return { item, room, scannedAt: normalizedScannedAt };
  }

  async function recordSingleScanRpc(
    userId: string,
    prepared: PreparedScan,
    auditAction: 'scan_recorded' | 'scan_synced',
  ): Promise<RecordScanRpcResult> {
    const { item, room, scannedAt } = prepared;

    // Atomically record scan + hash-chained audit event with idempotency lock
    const { data: rpcData, error: rpcError } = await supabase.serviceClient.rpc(
      'record_cleaning_scan',
      {
        p_scan_id: item.scan_id,
        p_room_id: room.id,
        p_user_id: userId,
        p_scanned_at: scannedAt,
        p_checklist: item.checklist,
        p_audit_action: auditAction,
      },
    );

    if (rpcError) {
      logScansDbError(logger, 'processSingleScan.recordRpc', rpcError, {
        userId,
        roomId: room.id,
        scanId: item.scan_id,
      });
      throw new AppError(
        503,
        'Unable to record cleaning scan',
        'Service Unavailable',
      );
    }

    return parseRecordScanRpcResult(rpcData);
  }

  async function processSingleScan(
    userId: string,
    item: SyncScanItemInput,
    auditAction: 'scan_recorded' | 'scan_synced',
    prefetched?: BatchSyncPrefetchContext,
  ): Promise<ConfirmScanResponse> {
    const prepared = await prepareScanForRecording(userId, item, prefetched);
    const rpcResult = await recordSingleScanRpc(userId, prepared, auditAction);

    if (rpcResult.status === 'conflict') {
      throw new AppError(
        409,
        'A scan with this scan_id already exists',
        'Conflict',
      );
    }

    const scanRoom =
      rpcResult.scan.room_id === prepared.room.id
        ? prepared.room
        : await loadRoomById(rpcResult.scan.room_id);

    return {
      scan: {
        ...rpcResult.scan,
        room: scanRoom,
      },
      duplicate: rpcResult.status === 'duplicate',
    };
  }

  async function confirmScan(
    userId: string,
    input: ConfirmScanInput,
  ): Promise<ConfirmScanResponse> {
    const scannedAt = input.scanned_at ?? getNow().toISOString();
    return processSingleScan(
      userId,
      {
        scan_id: input.scan_id,
        qr_token: input.qr_token,
        scanned_at: scannedAt,
        checklist: input.checklist,
      },
      'scan_recorded',
    );
  }

  return {
    confirmScan,
    prefetchBatchSyncContext,
    prepareScanForRecording,
  };
}
