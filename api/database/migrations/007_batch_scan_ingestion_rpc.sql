-- 007_batch_scan_ingestion_rpc.sql
-- Batched variant of record_cleaning_scan that ingests up to a full offline
-- sync batch in a single round-trip/transaction while preserving per-scan
-- idempotency, hash-chain ordering, and per-item failure isolation.
--
-- Security:
-- - Callable ONLY by `service_role` (explicitly revoked from PUBLIC, anon, authenticated).
-- - Each item is recorded through public.record_cleaning_scan so the scan row,
--   idempotency checks, audit_log hash chain, and advisory lock semantics stay
--   identical to the single-scan path.

CREATE OR REPLACE FUNCTION public.record_cleaning_scans(
  p_user_id UUID,
  p_scans JSONB,
  p_audit_action TEXT DEFAULT 'scan_synced'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = extensions, public, pg_temp
AS $$
DECLARE
  v_item JSONB;
  v_result JSONB;
  v_results JSONB := '[]'::jsonb;
  v_action TEXT;
BEGIN
  v_action := btrim(COALESCE(p_audit_action, ''));
  IF char_length(v_action) = 0 THEN
    RAISE EXCEPTION 'Audit action must be a non-empty string'
      USING ERRCODE = '22023';
  END IF;

  IF p_scans IS NULL OR jsonb_typeof(p_scans) <> 'array' THEN
    RAISE EXCEPTION 'p_scans must be a JSON array'
      USING ERRCODE = '22023';
  END IF;

  FOR v_item IN
    SELECT value
    FROM jsonb_array_elements(p_scans)
  LOOP
    BEGIN
      v_result := public.record_cleaning_scan(
        (v_item->>'scan_id')::uuid,
        (v_item->>'room_id')::uuid,
        p_user_id,
        (v_item->>'scanned_at')::timestamptz,
        COALESCE(v_item->'checklist', '{}'::jsonb),
        v_action
      );
    EXCEPTION WHEN OTHERS THEN
      -- Isolate malformed/failed items so one bad entry cannot roll back the batch.
      v_result := jsonb_build_object(
        'status', 'error',
        'scan', NULL
      );
    END;

    v_result := v_result || jsonb_build_object('scan_id', v_item->>'scan_id');
    v_results := v_results || jsonb_build_array(v_result);
  END LOOP;

  RETURN v_results;
END;
$$;

REVOKE ALL ON FUNCTION public.record_cleaning_scans(UUID, JSONB, TEXT)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_cleaning_scans(UUID, JSONB, TEXT)
  TO service_role;
