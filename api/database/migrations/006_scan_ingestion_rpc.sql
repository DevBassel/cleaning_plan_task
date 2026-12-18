-- 006_scan_ingestion_rpc.sql
-- Phase 4: Atomic transactional RPC functions for idempotent scan ingestion,
-- proof photo attachment, and serialized SHA-256 hash-chained audit logging.
--
-- Security:
-- - Callable ONLY by `service_role` (explicitly revoked from PUBLIC, anon, authenticated).
-- - Runs inside a single PostgreSQL transaction with an advisory lock on the
--   audit_log hash chain so concurrent requests never create duplicate scans
--   or fork the hash chain.

CREATE OR REPLACE FUNCTION public.record_cleaning_scan(
  p_scan_id UUID,
  p_room_id UUID,
  p_user_id UUID,
  p_scanned_at TIMESTAMPTZ,
  p_checklist JSONB DEFAULT '{}'::jsonb,
  p_audit_action TEXT DEFAULT 'scan_recorded'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = extensions, public, pg_temp
AS $$
DECLARE
  v_existing public.scans%ROWTYPE;
  v_inserted public.scans%ROWTYPE;
  v_prev_hash TEXT;
  v_prev_created_at TIMESTAMPTZ;
  v_now TIMESTAMPTZ;
  v_iso_ts TEXT;
  v_action TEXT;
  v_payload TEXT;
  v_hash TEXT;
BEGIN
  v_action := btrim(COALESCE(p_audit_action, ''));
  IF char_length(v_action) = 0 THEN
    RAISE EXCEPTION 'Audit action must be a non-empty string'
      USING ERRCODE = '22023';
  END IF;

  -- Serialize scan idempotency check + hash-chain append across concurrent transactions.
  PERFORM pg_advisory_xact_lock(hashtext('public.audit_log'));

  SELECT *
  INTO v_existing
  FROM public.scans
  WHERE id = p_scan_id;

  IF FOUND THEN
    IF v_existing.user_id <> p_user_id THEN
      RETURN jsonb_build_object(
        'status', 'conflict',
        'scan', NULL
      );
    END IF;

    RETURN jsonb_build_object(
      'status', 'duplicate',
      'scan', jsonb_build_object(
        'id', v_existing.id,
        'room_id', v_existing.room_id,
        'user_id', v_existing.user_id,
        'scanned_at', to_char(v_existing.scanned_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
        'synced_at', to_char(v_existing.synced_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
        'checklist', v_existing.checklist,
        'photo_url', v_existing.photo_url,
        'created_at', to_char(v_existing.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
      )
    );
  END IF;

  -- Locate the unique current tail of the audit_log hash chain.
  SELECT a.hash, a.created_at
  INTO v_prev_hash, v_prev_created_at
  FROM public.audit_log a
  WHERE NOT EXISTS (
    SELECT 1
    FROM public.audit_log b
    WHERE b.prev_hash = a.hash
  )
  LIMIT 1;

  -- Truncate to millisecond precision for exact parity with JS Date.toISOString()
  -- and ensure strictly monotonic ordering along the hash chain.
  v_now := date_trunc('milliseconds', clock_timestamp());
  IF v_prev_created_at IS NOT NULL AND v_now <= v_prev_created_at THEN
    v_now := date_trunc('milliseconds', v_prev_created_at) + interval '1 millisecond';
  END IF;

  INSERT INTO public.scans (
    id,
    room_id,
    user_id,
    scanned_at,
    synced_at,
    checklist,
    created_at
  )
  VALUES (
    p_scan_id,
    p_room_id,
    p_user_id,
    date_trunc('milliseconds', p_scanned_at),
    v_now,
    COALESCE(p_checklist, '{}'::jsonb),
    v_now
  )
  RETURNING * INTO v_inserted;

  v_iso_ts := to_char(v_now AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
  v_payload := '['
    || COALESCE(to_json(v_prev_hash)::text, 'null') || ','
    || to_json(p_scan_id::text)::text || ','
    || to_json(p_user_id::text)::text || ','
    || to_json(v_action)::text || ','
    || to_json(v_iso_ts)::text
    || ']';
  v_hash := encode(digest(convert_to(v_payload, 'UTF8'), 'sha256'), 'hex');

  INSERT INTO public.audit_log (
    scan_id,
    actor_id,
    action,
    created_at,
    prev_hash,
    hash
  )
  VALUES (
    p_scan_id,
    p_user_id,
    v_action,
    v_now,
    v_prev_hash,
    v_hash
  );

  RETURN jsonb_build_object(
    'status', 'created',
    'scan', jsonb_build_object(
      'id', v_inserted.id,
      'room_id', v_inserted.room_id,
      'user_id', v_inserted.user_id,
      'scanned_at', to_char(v_inserted.scanned_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
      'synced_at', to_char(v_inserted.synced_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
      'checklist', v_inserted.checklist,
      'photo_url', v_inserted.photo_url,
      'created_at', to_char(v_inserted.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.record_cleaning_scan(UUID, UUID, UUID, TIMESTAMPTZ, JSONB, TEXT)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_cleaning_scan(UUID, UUID, UUID, TIMESTAMPTZ, JSONB, TEXT)
  TO service_role;

CREATE OR REPLACE FUNCTION public.attach_scan_photo(
  p_scan_id UUID,
  p_user_id UUID,
  p_photo_url TEXT,
  p_audit_action TEXT DEFAULT 'scan_photo_uploaded'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = extensions, public, pg_temp
AS $$
DECLARE
  v_existing public.scans%ROWTYPE;
  v_updated public.scans%ROWTYPE;
  v_prev_hash TEXT;
  v_prev_created_at TIMESTAMPTZ;
  v_now TIMESTAMPTZ;
  v_iso_ts TEXT;
  v_action TEXT;
  v_payload TEXT;
  v_hash TEXT;
BEGIN
  v_action := btrim(COALESCE(p_audit_action, ''));
  IF char_length(v_action) = 0 THEN
    RAISE EXCEPTION 'Audit action must be a non-empty string'
      USING ERRCODE = '22023';
  END IF;

  IF p_photo_url IS NULL OR char_length(btrim(p_photo_url)) = 0 THEN
    RAISE EXCEPTION 'photo_url must be a non-empty string'
      USING ERRCODE = '22023';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('public.audit_log'));

  SELECT *
  INTO v_existing
  FROM public.scans
  WHERE id = p_scan_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'status', 'not_found',
      'scan', NULL,
      'previous_photo_url', NULL
    );
  END IF;

  IF v_existing.user_id <> p_user_id THEN
    RETURN jsonb_build_object(
      'status', 'forbidden',
      'scan', NULL,
      'previous_photo_url', NULL
    );
  END IF;

  UPDATE public.scans
  SET photo_url = btrim(p_photo_url)
  WHERE id = p_scan_id
  RETURNING * INTO v_updated;

  SELECT a.hash, a.created_at
  INTO v_prev_hash, v_prev_created_at
  FROM public.audit_log a
  WHERE NOT EXISTS (
    SELECT 1
    FROM public.audit_log b
    WHERE b.prev_hash = a.hash
  )
  LIMIT 1;

  v_now := date_trunc('milliseconds', clock_timestamp());
  IF v_prev_created_at IS NOT NULL AND v_now <= v_prev_created_at THEN
    v_now := date_trunc('milliseconds', v_prev_created_at) + interval '1 millisecond';
  END IF;

  v_iso_ts := to_char(v_now AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
  v_payload := '['
    || COALESCE(to_json(v_prev_hash)::text, 'null') || ','
    || to_json(p_scan_id::text)::text || ','
    || to_json(p_user_id::text)::text || ','
    || to_json(v_action)::text || ','
    || to_json(v_iso_ts)::text
    || ']';
  v_hash := encode(digest(convert_to(v_payload, 'UTF8'), 'sha256'), 'hex');

  INSERT INTO public.audit_log (
    scan_id,
    actor_id,
    action,
    created_at,
    prev_hash,
    hash
  )
  VALUES (
    p_scan_id,
    p_user_id,
    v_action,
    v_now,
    v_prev_hash,
    v_hash
  );

  RETURN jsonb_build_object(
    'status', 'updated',
    'previous_photo_url', v_existing.photo_url,
    'scan', jsonb_build_object(
      'id', v_updated.id,
      'room_id', v_updated.room_id,
      'user_id', v_updated.user_id,
      'scanned_at', to_char(v_updated.scanned_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
      'synced_at', to_char(v_updated.synced_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
      'checklist', v_updated.checklist,
      'photo_url', v_updated.photo_url,
      'created_at', to_char(v_updated.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.attach_scan_photo(UUID, UUID, TEXT, TEXT)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.attach_scan_photo(UUID, UUID, TEXT, TEXT)
  TO service_role;
