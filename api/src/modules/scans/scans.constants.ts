export const DEFAULT_SCAN_STORAGE_BUCKET = 'scan-proofs';

export const SCAN_SELECT_COLUMNS =
  'id, room_id, user_id, scanned_at, synced_at, checklist, photo_url, created_at' as const;

/**
 * Intentionally excludes `qr_token` from all staff-facing room projections.
 */
export const SCAN_ROOM_SELECT_COLUMNS = 'id, name, floor, is_active' as const;
export const SCAN_STAFF_SELECT_COLUMNS = 'id, name, role' as const;
export const SCAN_ROOM_LOOKUP_COLUMNS = `${SCAN_ROOM_SELECT_COLUMNS}, qr_token` as const;
export const SCAN_SCHEDULE_LOOKUP_COLUMNS =
  'id, room_id, frequency, window_start, start_date, is_active' as const;
