import type { FastifyBaseLogger } from 'fastify';
import type { SupabaseClients } from '../../config/supabase.js';
import type { CleaningSchedule } from '../../types/database.js';
import { DEFAULT_SCAN_STORAGE_BUCKET } from './scans.constants.js';
import type { SyncScanItemInput } from './scans.schemas.js';
import type { ScanRoomSummary } from './scans.types.js';

export interface ScansServiceDependencies {
  supabase: SupabaseClients;
  logger: FastifyBaseLogger;
  storageBucket?: string;
  timeZone?: string;
  now?: () => Date;
}

/**
 * Resolved runtime dependencies shared by every scans sub-service.
 */
export interface ScansRuntime {
  readonly supabase: SupabaseClients;
  readonly logger: FastifyBaseLogger;
  readonly storageBucket: string;
  readonly timeZone: string;
  readonly getNow: () => Date;
}

export function createScansRuntime(
  deps: ScansServiceDependencies,
): ScansRuntime {
  return {
    supabase: deps.supabase,
    logger: deps.logger,
    storageBucket: deps.storageBucket ?? DEFAULT_SCAN_STORAGE_BUCKET,
    timeZone: deps.timeZone ?? 'UTC',
    getNow: deps.now ?? (() => new Date()),
  };
}

export type ActiveScheduleRow = Pick<
  CleaningSchedule,
  'id' | 'room_id' | 'frequency' | 'window_start' | 'start_date' | 'is_active'
>;

export interface BatchSyncPrefetchContext {
  readonly roomsByQrToken: ReadonlyMap<string, ScanRoomSummary>;
  readonly roomLookupFailed: boolean;
  readonly schedulesByRoomId: ReadonlyMap<string, readonly ActiveScheduleRow[]>;
  readonly scheduleLookupFailed: boolean;
}

export interface PreparedScan {
  readonly item: SyncScanItemInput;
  readonly room: ScanRoomSummary;
  readonly scannedAt: string;
}
