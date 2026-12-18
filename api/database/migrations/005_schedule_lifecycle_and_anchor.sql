-- 005_schedule_lifecycle_and_anchor.sql
-- Phase 4: Add schedule lifecycle (`is_active`) and recurrence anchor (`start_date`)
-- to `public.cleaning_schedules` so schedules can be deactivated without deleting
-- historical records and weekly/biweekly/monthly occurrences can be computed
-- deterministically. Backwards-compatible with existing Phase 2 seed data.

ALTER TABLE public.cleaning_schedules
  ADD COLUMN is_active BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN start_date DATE NOT NULL DEFAULT CURRENT_DATE;

COMMENT ON COLUMN public.cleaning_schedules.is_active IS
  'Soft-deactivation flag. Inactive schedules are excluded from active staff assignments while preserving history.';
COMMENT ON COLUMN public.cleaning_schedules.start_date IS
  'Calendar anchor date (YYYY-MM-DD) from which recurring frequencies (weekly, biweekly, monthly, etc.) are evaluated.';

-- Partial indexes accelerating active staff assignments and active room schedule lookups.
CREATE INDEX idx_cleaning_schedules_active_assigned_to
  ON public.cleaning_schedules (assigned_to, window_start)
  WHERE is_active = true;

CREATE INDEX idx_cleaning_schedules_active_room
  ON public.cleaning_schedules (room_id, window_start)
  WHERE is_active = true;
