-- 004_rls_policies.sql
-- Phase 2: Non-recursive role helper, table privilege hardening, and Row Level Security policies.
--
-- Security Architecture Notes:
-- - `service_role` bypasses RLS; it is strictly reserved for the trusted Fastify backend.
-- - Never expose SUPABASE_SECRET_KEY / service-role credentials to mobile or web clients.
-- - Trusted backend operations (running via service_role after explicit JWT + role + ownership checks):
--     1. Provisioning users via auth.admin.createUser and creating matching profiles.
--     2. Ingesting mobile offline scans (validating QR token, checklist, room status,
--        idempotency on scans.id, server-side synced_at, and atomic hash-chained audit_log append).
--     3. Hash-chain verification and compliance report generation.

-- ============================================================================
-- Non-recursive RLS helper function
-- Uses SECURITY DEFINER with an empty search_path and fully-qualified names
-- so querying public.profiles inside RLS policies on public.profiles never
-- triggers infinite recursion and cannot be hijacked via search_path.
-- ============================================================================
CREATE OR REPLACE FUNCTION private.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = (SELECT auth.uid())
      AND role = 'admin'
  );
$$;

REVOKE ALL ON FUNCTION private.is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.is_admin() TO authenticated, service_role;

-- ============================================================================
-- Enable Row Level Security on all application tables
-- ============================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cleaning_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- Least-privilege table grants
-- Deny all access to anonymous (unauthenticated) callers.
-- Restrict authenticated clients to only operations backed by RLS policies.
-- ============================================================================
REVOKE ALL ON TABLE
  public.profiles,
  public.rooms,
  public.cleaning_schedules,
  public.scans,
  public.audit_log
FROM anon;

REVOKE ALL ON TABLE
  public.profiles,
  public.rooms,
  public.cleaning_schedules,
  public.scans,
  public.audit_log
FROM authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.rooms TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.cleaning_schedules TO authenticated;
-- Scans are written exclusively through the trusted backend API (QR + checklist + audit chain).
GRANT SELECT ON TABLE public.scans TO authenticated;
-- Audit log is append-only via the trusted backend; readable by admins only, never editable/deletable.
GRANT SELECT ON TABLE public.audit_log TO authenticated;

-- Explicit grants for service_role (SQL Editor runs as postgres, so default privileges
-- for service_role are not guaranteed on newly created tables).
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.profiles,
  public.rooms,
  public.cleaning_schedules,
  public.scans
TO service_role;
GRANT SELECT, INSERT ON TABLE public.audit_log TO service_role;

-- ============================================================================
-- Policies: public.profiles
-- - Staff/authenticated users can read their own profile.
-- - Admins can read and manage all profiles.
-- - Staff cannot modify profiles or escalate roles.
-- ============================================================================
CREATE POLICY profiles_select_own
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (id = (SELECT auth.uid()));

CREATE POLICY profiles_select_admin
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING ((SELECT private.is_admin()));

CREATE POLICY profiles_insert_admin
  ON public.profiles
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.is_admin()));

CREATE POLICY profiles_update_admin
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING ((SELECT private.is_admin()))
  WITH CHECK ((SELECT private.is_admin()));

CREATE POLICY profiles_delete_admin
  ON public.profiles
  FOR DELETE
  TO authenticated
  USING ((SELECT private.is_admin()));

-- ============================================================================
-- Policies: public.rooms
-- - Authenticated users (staff & admins) can read active rooms for operations.
-- - Admins can read all rooms (including inactive) and create/update/delete rooms.
-- ============================================================================
CREATE POLICY rooms_select_active_authenticated
  ON public.rooms
  FOR SELECT
  TO authenticated
  USING (is_active = true);

CREATE POLICY rooms_select_admin
  ON public.rooms
  FOR SELECT
  TO authenticated
  USING ((SELECT private.is_admin()));

CREATE POLICY rooms_insert_admin
  ON public.rooms
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.is_admin()));

CREATE POLICY rooms_update_admin
  ON public.rooms
  FOR UPDATE
  TO authenticated
  USING ((SELECT private.is_admin()))
  WITH CHECK ((SELECT private.is_admin()));

CREATE POLICY rooms_delete_admin
  ON public.rooms
  FOR DELETE
  TO authenticated
  USING ((SELECT private.is_admin()));

-- ============================================================================
-- Policies: public.cleaning_schedules
-- - Staff can read schedules assigned to them.
-- - Admins can read and manage all schedules.
-- ============================================================================
CREATE POLICY cleaning_schedules_select_assigned
  ON public.cleaning_schedules
  FOR SELECT
  TO authenticated
  USING (assigned_to = (SELECT auth.uid()));

CREATE POLICY cleaning_schedules_select_admin
  ON public.cleaning_schedules
  FOR SELECT
  TO authenticated
  USING ((SELECT private.is_admin()));

CREATE POLICY cleaning_schedules_insert_admin
  ON public.cleaning_schedules
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.is_admin()));

CREATE POLICY cleaning_schedules_update_admin
  ON public.cleaning_schedules
  FOR UPDATE
  TO authenticated
  USING ((SELECT private.is_admin()))
  WITH CHECK ((SELECT private.is_admin()));

CREATE POLICY cleaning_schedules_delete_admin
  ON public.cleaning_schedules
  FOR DELETE
  TO authenticated
  USING ((SELECT private.is_admin()));

-- ============================================================================
-- Policies: public.scans
-- - Staff can read their own scans.
-- - Admins can read all scans.
-- - Inserts/updates/deletes are denied to direct clients; scan ingestion runs
--   through the trusted backend API.
-- ============================================================================
CREATE POLICY scans_select_own
  ON public.scans
  FOR SELECT
  TO authenticated
  USING (user_id = (SELECT auth.uid()));

CREATE POLICY scans_select_admin
  ON public.scans
  FOR SELECT
  TO authenticated
  USING ((SELECT private.is_admin()));

-- ============================================================================
-- Policies: public.audit_log
-- - Admins can read audit entries.
-- - No INSERT/UPDATE/DELETE policies for authenticated or anon roles.
-- - Combined with REVOKE and database triggers, neither staff nor admins can
--   modify or delete audit entries through ordinary client access.
-- ============================================================================
CREATE POLICY audit_log_select_admin
  ON public.audit_log
  FOR SELECT
  TO authenticated
  USING ((SELECT private.is_admin()));
