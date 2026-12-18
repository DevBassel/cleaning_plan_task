-- 003_indexes.sql
-- Phase 2: Indexes supporting room lookups, schedule assignments, scan history,
-- overdue reporting, and hash-chain integrity/verification.

-- profiles: role filtering for admin/staff listings
CREATE INDEX idx_profiles_role
  ON public.profiles (role);

-- rooms: floor filtering and active operational room queries
CREATE INDEX idx_rooms_floor
  ON public.rooms (floor);

CREATE INDEX idx_rooms_active_floor_name
  ON public.rooms (floor, name)
  WHERE is_active = true;

-- cleaning_schedules: room lookups, staff assignments, and compliance window queries
CREATE INDEX idx_cleaning_schedules_room_id
  ON public.cleaning_schedules (room_id);

CREATE INDEX idx_cleaning_schedules_assigned_to
  ON public.cleaning_schedules (assigned_to, window_start);

CREATE INDEX idx_cleaning_schedules_frequency_window
  ON public.cleaning_schedules (frequency, window_start, window_end);

-- scans: room scan history, staff scan history, global compliance timeline, and sync monitoring
CREATE INDEX idx_scans_room_scanned_at
  ON public.scans (room_id, scanned_at DESC);

CREATE INDEX idx_scans_user_scanned_at
  ON public.scans (user_id, scanned_at DESC);

CREATE INDEX idx_scans_scanned_at
  ON public.scans (scanned_at DESC);

CREATE INDEX idx_scans_synced_at
  ON public.scans (synced_at DESC);

-- audit_log: enforce a single non-forking hash chain and support ordered verification & FK lookups
-- At most one genesis entry (prev_hash IS NULL) may exist.
CREATE UNIQUE INDEX idx_audit_log_single_genesis
  ON public.audit_log ((1))
  WHERE prev_hash IS NULL;

-- Each hash may be referenced as prev_hash by at most one successor entry (prevents chain forks).
CREATE UNIQUE INDEX idx_audit_log_prev_hash_unique
  ON public.audit_log (prev_hash)
  WHERE prev_hash IS NOT NULL;

CREATE INDEX idx_audit_log_created_at_id
  ON public.audit_log (created_at ASC, id ASC);

CREATE INDEX idx_audit_log_scan_id
  ON public.audit_log (scan_id);

CREATE INDEX idx_audit_log_actor_id
  ON public.audit_log (actor_id);
