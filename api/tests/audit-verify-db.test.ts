import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { verifyAuditLogEntries } from '../src/modules/audit/audit.service.js';
import type { AuditLogRow } from '../src/modules/audit/audit.types.js';
import {
  createMigratedTestDatabase,
  type SupabaseTestDb,
} from './db-test-harness.js';

const STAFF1_ID = '11111111-1111-4111-8111-111111111111';
const ROOM_1_ID = '10000000-0000-4000-8000-000000000001';
const SCAN_1_ID = '30000000-0000-4000-8000-000000000001';
const SCAN_2_ID = '30000000-0000-4000-8000-000000000002';
const SCAN_3_ID = '30000000-0000-4000-8000-000000000003';
const VERIFIED_AT = '2026-12-17T12:00:00.000Z';

describe('Audit verification parity with PostgreSQL RPCs (PGlite)', () => {
  let testDb: SupabaseTestDb;

  beforeAll(async () => {
    testDb = await createMigratedTestDatabase();
    await testDb.db.query(
      `INSERT INTO auth.users (id, email) VALUES ($1, $2)`,
      [STAFF1_ID, 'staff1@audit-verify.local'],
    );
    await testDb.db.query(
      `INSERT INTO public.profiles (id, name, role) VALUES ($1, 'Omar Khaled', 'staff')`,
      [STAFF1_ID],
    );
    await testDb.db.query(
      `INSERT INTO public.rooms (id, name, floor) VALUES ($1, 'Main Lobby', 'Floor 1')`,
      [ROOM_1_ID],
    );
  });

  afterAll(async () => {
    await testDb?.close();
  });

  it('verifies audit_log chain produced by record_cleaning_scan and attach_scan_photo RPCs', async () => {
    await testDb.asRole('service_role', null, async (tx) => {
      await tx.query(
        `SELECT public.record_cleaning_scan($1, $2, $3, $4, $5::jsonb, $6)`,
        [
          SCAN_1_ID,
          ROOM_1_ID,
          STAFF1_ID,
          '2026-12-17T08:15:00.000Z',
          '{}',
          'scan_recorded',
        ],
      );
      await tx.query(
        `SELECT public.attach_scan_photo($1, $2, $3, $4)`,
        [
          SCAN_1_ID,
          STAFF1_ID,
          'scans/staff1/scan1/proof.jpg',
          'scan_photo_uploaded',
        ],
      );
      await tx.query(
        `SELECT public.record_cleaning_scan($1, $2, $3, $4, $5::jsonb, $6)`,
        [
          SCAN_2_ID,
          ROOM_1_ID,
          STAFF1_ID,
          '2026-12-17T09:00:00.000Z',
          '{}',
          'scan_synced',
        ],
      );
      await tx.query(
        `SELECT public.record_cleaning_scan($1, $2, $3, $4, $5::jsonb, $6)`,
        [
          SCAN_3_ID,
          ROOM_1_ID,
          STAFF1_ID,
          '2026-12-17T10:00:00.000Z',
          '{}',
          'scan_recorded',
        ],
      );
    });

    const { rows } = await testDb.db.query<{
      id: string;
      scan_id: string;
      actor_id: string;
      action: string;
      created_at: Date | string;
      prev_hash: string | null;
      hash: string;
    }>(
      `SELECT id, scan_id, actor_id, action, created_at, prev_hash, hash
       FROM public.audit_log
       ORDER BY created_at ASC, id ASC`,
    );

    const normalized: AuditLogRow[] = rows.map((r) => ({
      ...r,
      created_at:
        r.created_at instanceof Date ? r.created_at.toISOString() : r.created_at,
    }));

    const result = verifyAuditLogEntries(normalized, VERIFIED_AT);
    expect(result).toEqual({
      valid: true,
      total_records: 4,
      verified_records: 4,
      first_failure: null,
      verified_at: VERIFIED_AT,
    });
  });
});
