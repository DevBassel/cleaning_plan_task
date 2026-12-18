-- 001_extensions_and_helpers.sql
-- Phase 2: Extensions, private security helper schema, and reusable trigger/default functions.
-- Safe to run against a fresh Supabase PostgreSQL database.

-- pgcrypto provides gen_random_bytes() for cryptographically secure QR token generation.
-- On Supabase, pgcrypto is preinstalled in the `extensions` schema (IF NOT EXISTS is a no-op).
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Dedicated schema for internal RLS helper functions (not exposed via PostgREST).
CREATE SCHEMA IF NOT EXISTS private;

REVOKE ALL ON SCHEMA private FROM PUBLIC;
REVOKE ALL ON SCHEMA private FROM anon;
GRANT USAGE ON SCHEMA private TO authenticated, service_role;

-- Cryptographically secure URL/QR-safe token generator (192 bits of entropy -> 48 lowercase hex chars).
CREATE OR REPLACE FUNCTION public.generate_qr_token()
RETURNS TEXT
LANGUAGE sql
VOLATILE
SET search_path = extensions, public, pg_temp
AS $$
  SELECT encode(gen_random_bytes(24), 'hex');
$$;

REVOKE ALL ON FUNCTION public.generate_qr_token() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.generate_qr_token() TO authenticated, service_role;

-- Reusable BEFORE UPDATE trigger function to keep updated_at synchronized.
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

-- Trigger function enforcing append-only immutability on public.audit_log.
CREATE OR REPLACE FUNCTION public.prevent_audit_log_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'audit_log is append-only; % operations are not permitted', TG_OP
    USING ERRCODE = '42501';
END;
$$;
