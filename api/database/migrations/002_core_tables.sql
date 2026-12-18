-- 002_core_tables.sql
-- Phase 2: Core application tables, foreign keys, check constraints, and triggers.
-- Dependency order: auth.users (managed by Supabase Auth) -> profiles -> rooms -> cleaning_schedules -> scans -> audit_log.

-- ============================================================================
-- 1. profiles
-- Extends Supabase Auth `auth.users` with application display name and role.
-- ============================================================================
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  role TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT profiles_name_not_blank CHECK (char_length(btrim(name)) > 0),
  CONSTRAINT profiles_role_valid CHECK (role IN ('admin', 'staff'))
);

COMMENT ON TABLE public.profiles IS
  'Application user profiles linked 1:1 to Supabase Auth auth.users.';
COMMENT ON COLUMN public.profiles.role IS
  'Application authorization role: admin or staff.';

CREATE TRIGGER set_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 2. rooms
-- Physical locations to be cleaned, identified by a unique secure QR token.
-- Soft deactivation via `is_active = false` preserves historical scan records.
-- ============================================================================
CREATE TABLE public.rooms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  floor TEXT NOT NULL,
  qr_token TEXT NOT NULL DEFAULT public.generate_qr_token(),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT rooms_name_not_blank CHECK (char_length(btrim(name)) > 0),
  CONSTRAINT rooms_floor_not_blank CHECK (char_length(btrim(floor)) > 0),
  CONSTRAINT rooms_qr_token_valid CHECK (
    char_length(btrim(qr_token)) >= 16 AND qr_token = btrim(qr_token)
  ),
  CONSTRAINT rooms_qr_token_key UNIQUE (qr_token)
);

COMMENT ON TABLE public.rooms IS
  'Cleanable rooms/zones across building floors, each paired with a unique QR token.';
COMMENT ON COLUMN public.rooms.qr_token IS
  'Unique high-entropy token encoded into the room QR sticker.';

CREATE TRIGGER set_rooms_updated_at
  BEFORE UPDATE ON public.rooms
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 3. cleaning_schedules
-- Recurring cleaning windows assigning a staff profile to a room.
-- Multiple schedules per room are allowed (e.g., morning and evening windows).
-- Allowed frequency values:
--   daily    - every calendar day
--   weekdays - Monday through Friday
--   weekends - Saturday and Sunday
--   weekly   - once per week
--   biweekly - once every two weeks
--   monthly  - once per month
-- ============================================================================
CREATE TABLE public.cleaning_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id UUID NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  assigned_to UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  frequency TEXT NOT NULL,
  window_start TIME NOT NULL,
  window_end TIME NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT cleaning_schedules_frequency_valid CHECK (
    frequency IN ('daily', 'weekdays', 'weekends', 'weekly', 'biweekly', 'monthly')
  ),
  CONSTRAINT cleaning_schedules_window_valid CHECK (window_start < window_end)
);

COMMENT ON TABLE public.cleaning_schedules IS
  'Scheduled cleaning windows linking rooms to assigned staff profiles.';
COMMENT ON COLUMN public.cleaning_schedules.frequency IS
  'Allowed values: daily, weekdays, weekends, weekly, biweekly, monthly.';
COMMENT ON COLUMN public.cleaning_schedules.window_start IS
  'Start time of the daily cleaning window (must be strictly earlier than window_end).';
COMMENT ON COLUMN public.cleaning_schedules.window_end IS
  'End time of the daily cleaning window (must be strictly later than window_start).';

CREATE TRIGGER set_cleaning_schedules_updated_at
  BEFORE UPDATE ON public.cleaning_schedules
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 4. scans
-- Immutable cleaning completion events captured on mobile devices.
-- `id` is generated on the mobile client and serves as the offline sync
-- idempotency key; intentionally has NO server-side default UUID.
-- ============================================================================
CREATE TABLE public.scans (
  id UUID PRIMARY KEY,
  room_id UUID NOT NULL REFERENCES public.rooms(id) ON DELETE RESTRICT,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  scanned_at TIMESTAMPTZ NOT NULL,
  synced_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  checklist JSONB NOT NULL DEFAULT '{}'::jsonb,
  photo_url TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT scans_checklist_is_object CHECK (jsonb_typeof(checklist) = 'object'),
  CONSTRAINT scans_photo_url_not_blank CHECK (
    photo_url IS NULL OR char_length(btrim(photo_url)) > 0
  )
);

COMMENT ON TABLE public.scans IS
  'Completed room cleaning scans submitted by mobile staff (idempotent by client UUID).';
COMMENT ON COLUMN public.scans.id IS
  'Client-generated UUID used as the offline synchronization idempotency key.';
COMMENT ON COLUMN public.scans.scanned_at IS
  'Device timestamp when the QR scan occurred.';
COMMENT ON COLUMN public.scans.synced_at IS
  'Server timestamp when the scan was accepted and persisted.';
COMMENT ON COLUMN public.scans.checklist IS
  'JSON object of completed checklist items (validated at the API layer).';

-- ============================================================================
-- 5. audit_log
-- Append-only tamper-evident hash chain recording scan-related actions.
-- Protected against UPDATE, DELETE, and TRUNCATE by database triggers and RLS.
-- ============================================================================
CREATE TABLE public.audit_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  scan_id UUID NOT NULL REFERENCES public.scans(id) ON DELETE RESTRICT,
  actor_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  action TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  prev_hash TEXT NULL,
  hash TEXT NOT NULL,
  CONSTRAINT audit_log_action_not_blank CHECK (char_length(btrim(action)) > 0),
  CONSTRAINT audit_log_hash_format CHECK (hash ~ '^[0-9a-f]{64}$'),
  CONSTRAINT audit_log_prev_hash_format CHECK (
    prev_hash IS NULL OR prev_hash ~ '^[0-9a-f]{64}$'
  ),
  CONSTRAINT audit_log_prev_hash_not_self CHECK (
    prev_hash IS NULL OR prev_hash <> hash
  ),
  CONSTRAINT audit_log_hash_key UNIQUE (hash),
  CONSTRAINT audit_log_prev_hash_fkey FOREIGN KEY (prev_hash)
    REFERENCES public.audit_log(hash) ON DELETE RESTRICT
);

COMMENT ON TABLE public.audit_log IS
  'Append-only hash-chained compliance audit trail for scan events.';
COMMENT ON COLUMN public.audit_log.prev_hash IS
  'SHA-256 hex hash of the immediately preceding audit_log entry (NULL only for genesis entry).';
COMMENT ON COLUMN public.audit_log.hash IS
  'Lowercase 64-char SHA-256 hex digest binding entry fields and prev_hash.';

CREATE TRIGGER prevent_audit_log_row_mutation
  BEFORE UPDATE OR DELETE ON public.audit_log
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_audit_log_mutation();

CREATE TRIGGER prevent_audit_log_truncate
  BEFORE TRUNCATE ON public.audit_log
  FOR EACH STATEMENT
  EXECUTE FUNCTION public.prevent_audit_log_mutation();
