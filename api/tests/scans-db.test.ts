import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { verifyAuditChain, type AuditChainRecord } from '../src/utils/audit-hash.js';
import {
  createMigratedTestDatabase,
  type SupabaseTestDb,
} from './db-test-harness.js';

const STAFF1_ID = '00000000-0000-4000-8000-000000000011';
const STAFF2_ID = '00000000-0000-4000-8000-000000000012';
const ROOM_1_ID = '10000000-0000-4000-8000-000000000001';
const SCAN_1_ID = '30000000-0000-4000-8000-000000000001';
const SCAN_2_ID = '30000000-0000-4000-8000-000000000002';
const NONEXISTENT_SCAN_ID = '39999999-9999-4999-8999-999999999999';

interface RecordScanRpcJson {
  status: 'created' | 'duplicate' | 'conflict';
  scan: {
    id: string;
    room_id: string;
    user_id: string;
    scanned_at: string;
    synced_at: string;
    checklist: Record<string, unknown>;
    photo_url: string | null;
    created_at: string;
  } | null;
}

interface AttachPhotoRpcJson {
  status: 'updated' | 'not_found' | 'forbidden';
  scan: RecordScanRpcJson['scan'];
  previous_photo_url: string | null;
}

describe('006_scan_ingestion_rpc.sql (PostgreSQL)', () => {
  let testDb: SupabaseTestDb;

  beforeAll(async () => {
    testDb = await createMigratedTestDatabase();

    await testDb.db.query(
      `INSERT INTO auth.users (id, email) VALUES ($1, $2), ($3, $4)`,
      [
        STAFF1_ID,
        'staff1@scans-db.local',
        STAFF2_ID,
        'staff2@scans-db.local',
      ],
    );

    await testDb.db.query(
      `INSERT INTO public.profiles (id, name, role) VALUES
        ($1, 'Omar Khaled', 'staff'),
        ($2, 'Nadia Samir', 'staff')`,
      [STAFF1_ID, STAFF2_ID],
    );

    await testDb.db.query(
      `INSERT INTO public.rooms (id, name, floor) VALUES ($1, 'Main Lobby', 'Floor 1')`,
      [ROOM_1_ID],
    );
  });

  afterAll(async () => {
    await testDb.close();
  });

  it('atomically inserts scan + hash-chained audit_log matching TypeScript verifyAuditChain()', async () => {
    const first = await testDb.asRole('service_role', null, async (tx) => {
      const { rows } = await tx.query<{ result: RecordScanRpcJson }>(
        `SELECT public.record_cleaning_scan($1, $2, $3, $4, $5::jsonb, $6) AS result`,
        [
          SCAN_1_ID,
          ROOM_1_ID,
          STAFF1_ID,
          '2026-12-17T08:15:00.000Z',
          JSON.stringify({ floors_mopped: true }),
          'scan_recorded',
        ],
      );
      return rows[0]!.result;
    });

    expect(first.status).toBe('created');
    expect(first.scan?.id).toBe(SCAN_1_ID);
    expect(first.scan?.room_id).toBe(ROOM_1_ID);
    expect(first.scan?.user_id).toBe(STAFF1_ID);
    expect(first.scan?.checklist).toEqual({ floors_mopped: true });

    // Idempotent duplicate submission by same user returns existing scan without creating new audit entry
    const duplicate = await testDb.asRole('service_role', null, async (tx) => {
      const { rows } = await tx.query<{ result: RecordScanRpcJson }>(
        `SELECT public.record_cleaning_scan($1, $2, $3, $4, $5::jsonb, $6) AS result`,
        [
          SCAN_1_ID,
          ROOM_1_ID,
          STAFF1_ID,
          '2026-12-17T08:15:00.000Z',
          JSON.stringify({ floors_mopped: false }),
          'scan_recorded',
        ],
      );
      return rows[0]!.result;
    });

    expect(duplicate.status).toBe('duplicate');
    expect(duplicate.scan?.id).toBe(SCAN_1_ID);
    expect(duplicate.scan?.checklist).toEqual({ floors_mopped: true });

    // Cross-user scan_id reuse returns conflict
    const conflict = await testDb.asRole('service_role', null, async (tx) => {
      const { rows } = await tx.query<{ result: RecordScanRpcJson }>(
        `SELECT public.record_cleaning_scan($1, $2, $3, $4, $5::jsonb, $6) AS result`,
        [
          SCAN_1_ID,
          ROOM_1_ID,
          STAFF2_ID,
          '2026-12-17T08:20:00.000Z',
          '{}',
          'scan_recorded',
        ],
      );
      return rows[0]!.result;
    });

    expect(conflict.status).toBe('conflict');
    expect(conflict.scan).toBeNull();

    // Second scan links onto the first audit_log hash
    const second = await testDb.asRole('service_role', null, async (tx) => {
      const { rows } = await tx.query<{ result: RecordScanRpcJson }>(
        `SELECT public.record_cleaning_scan($1, $2, $3, $4, $5::jsonb, $6) AS result`,
        [
          SCAN_2_ID,
          ROOM_1_ID,
          STAFF1_ID,
          '2026-12-17T09:15:00.000Z',
          '{}',
          'scan_synced',
        ],
      );
      return rows[0]!.result;
    });
    expect(second.status).toBe('created');

    // Attach photo atomically updates scan and appends third audit_log entry
    const photoUpdate = await testDb.asRole('service_role', null, async (tx) => {
      const { rows } = await tx.query<{ result: AttachPhotoRpcJson }>(
        `SELECT public.attach_scan_photo($1, $2, $3, $4) AS result`,
        [
          SCAN_1_ID,
          STAFF1_ID,
          `scans/${STAFF1_ID}/${SCAN_1_ID}/proof.jpg`,
          'scan_photo_uploaded',
        ],
      );
      return rows[0]!.result;
    });

    expect(photoUpdate.status).toBe('updated');
    expect(photoUpdate.scan?.photo_url).toBe(
      `scans/${STAFF1_ID}/${SCAN_1_ID}/proof.jpg`,
    );

    // Ownership & not_found checks on attach_scan_photo
    const forbiddenPhoto = await testDb.asRole('service_role', null, async (tx) => {
      const { rows } = await tx.query<{ result: AttachPhotoRpcJson }>(
        `SELECT public.attach_scan_photo($1, $2, $3, $4) AS result`,
        [SCAN_1_ID, STAFF2_ID, 'scans/other/proof.jpg', 'scan_photo_uploaded'],
      );
      return rows[0]!.result;
    });
    expect(forbiddenPhoto.status).toBe('forbidden');

    const missingPhoto = await testDb.asRole('service_role', null, async (tx) => {
      const { rows } = await tx.query<{ result: AttachPhotoRpcJson }>(
        `SELECT public.attach_scan_photo($1, $2, $3, $4) AS result`,
        [NONEXISTENT_SCAN_ID, STAFF1_ID, 'scans/x/proof.jpg', 'scan_photo_uploaded'],
      );
      return rows[0]!.result;
    });
    expect(missingPhoto.status).toBe('not_found');

    // Verify full audit_log hash chain using TypeScript canonical verifier
    const { rows: auditRows } = await testDb.db.query<AuditChainRecord>(
      `SELECT scan_id, actor_id, action, created_at, prev_hash, hash
       FROM public.audit_log
       ORDER BY created_at ASC, id ASC`,
    );

    expect(auditRows).toHaveLength(3);
    expect(auditRows.map((r) => r.action)).toEqual([
      'scan_recorded',
      'scan_synced',
      'scan_photo_uploaded',
    ]);

    const verification = verifyAuditChain(auditRows);
    expect(verification).toEqual({
      valid: true,
      checkedCount: 3,
      brokenIndex: null,
      reason: null,
    });
  });

  it('records a batch in one call, preserves order, isolates failed items, and extends the audit chain', async () => {
    const batchScanA = '30000000-0000-4000-8000-000000000011';
    const batchScanB = '30000000-0000-4000-8000-000000000012';

    const results = await testDb.asRole('service_role', null, async (tx) => {
      const { rows } = await tx.query<{
        result: Array<RecordScanRpcJson & { scan_id: string }>;
      }>(
        `SELECT public.record_cleaning_scans($1, $2::jsonb, $3) AS result`,
        [
          STAFF1_ID,
          JSON.stringify([
            {
              scan_id: batchScanA,
              room_id: ROOM_1_ID,
              scanned_at: '2026-12-17T11:00:00.000Z',
              checklist: { a: true },
            },
            {
              scan_id: SCAN_1_ID,
              room_id: ROOM_1_ID,
              scanned_at: '2026-12-17T11:05:00.000Z',
              checklist: {},
            },
            {
              scan_id: 'not-a-uuid',
              room_id: ROOM_1_ID,
              scanned_at: '2026-12-17T11:06:00.000Z',
              checklist: {},
            },
            {
              scan_id: batchScanB,
              room_id: ROOM_1_ID,
              scanned_at: '2026-12-17T11:10:00.000Z',
              checklist: {},
            },
          ]),
          'scan_synced',
        ],
      );
      return rows[0]!.result;
    });

    expect(results.map((r) => r.status)).toEqual([
      'created',
      'duplicate',
      'error',
      'created',
    ]);
    expect(results.map((r) => r.scan_id)).toEqual([
      batchScanA,
      SCAN_1_ID,
      'not-a-uuid',
      batchScanB,
    ]);

    const { rows: auditRows } = await testDb.db.query<AuditChainRecord>(
      `SELECT scan_id, actor_id, action, created_at, prev_hash, hash
       FROM public.audit_log
       ORDER BY created_at ASC, id ASC`,
    );
    const verification = verifyAuditChain(auditRows);
    expect(verification.valid).toBe(true);
  });

  it('denies authenticated and anon roles from invoking scan ingestion RPCs directly', async () => {
    await expect(
      testDb.asRole('authenticated', STAFF1_ID, async (tx) => {
        await tx.query(
          `SELECT public.record_cleaning_scan($1, $2, $3, $4, '{}'::jsonb, 'scan_recorded')`,
          [
            '30000000-0000-4000-8000-000000000099',
            ROOM_1_ID,
            STAFF1_ID,
            '2026-12-17T10:00:00.000Z',
          ],
        );
      }),
    ).rejects.toThrow(/permission denied/i);

    await expect(
      testDb.asRole('anon', null, async (tx) => {
        await tx.query(
          `SELECT public.attach_scan_photo($1, $2, 'scans/x.jpg', 'scan_photo_uploaded')`,
          [SCAN_1_ID, STAFF1_ID],
        );
      }),
    ).rejects.toThrow(/permission denied/i);
  });
});
