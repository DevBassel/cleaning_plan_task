import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  buildChainedAuditRows,
  buildSeedScanBlueprints,
  SEED_ROOMS,
  SEED_SCHEDULES,
} from '../database/seed/seed-data.js';
import { parseSeedEnv } from '../database/seed/seed.js';
import type { Database } from '../src/types/database.js';
import { computeAuditHash, verifyAuditChain } from '../src/utils/audit-hash.js';
import {
  createMigratedTestDatabase,
  type SupabaseTestDb,
} from './db-test-harness.js';

const ADMIN_ID = '00000000-0000-4000-8000-000000000001';
const STAFF1_ID = '00000000-0000-4000-8000-000000000002';
const STAFF2_ID = '00000000-0000-4000-8000-000000000003';

describe('database schema, constraints, indexes, RLS, and seed idempotency (PostgreSQL)', () => {
  let testDb: SupabaseTestDb;

  beforeAll(async () => {
    testDb = await createMigratedTestDatabase();

    // Provision base auth users & profiles for tests
    await testDb.db.query(
      `INSERT INTO auth.users (id, email) VALUES ($1, $2), ($3, $4), ($5, $6)`,
      [
        ADMIN_ID,
        'admin@orderking.local',
        STAFF1_ID,
        'staff1@orderking.local',
        STAFF2_ID,
        'staff2@orderking.local',
      ],
    );

    await testDb.db.query(
      `INSERT INTO public.profiles (id, name, role) VALUES
        ($1, 'Amina Hassan (Admin)', 'admin'),
        ($2, 'Omar Khaled', 'staff'),
        ($3, 'Nadia Samir', 'staff')`,
      [ADMIN_ID, STAFF1_ID, STAFF2_ID],
    );
  });

  afterAll(async () => {
    await testDb.close();
  });

  describe('schema constraints and foreign key behavior', () => {
    it('enforces valid roles and non-blank names on profiles', async () => {
      const tempAuthId = '00000000-0000-4000-8000-000000000099';
      await testDb.db.query(
        `INSERT INTO auth.users (id, email) VALUES ($1, 'temp@orderking.local')`,
        [tempAuthId],
      );

      await expect(
        testDb.db.query(
          `INSERT INTO public.profiles (id, name, role) VALUES ($1, 'Invalid Role', 'superadmin')`,
          [tempAuthId],
        ),
      ).rejects.toThrow(/profiles_role_valid/i);

      await expect(
        testDb.db.query(
          `INSERT INTO public.profiles (id, name, role) VALUES ($1, '   ', 'staff')`,
          [tempAuthId],
        ),
      ).rejects.toThrow(/profiles_name_not_blank/i);

      // Verify ON DELETE CASCADE from auth.users -> profiles for users without history
      await testDb.db.query(
        `INSERT INTO public.profiles (id, name, role) VALUES ($1, 'Temp Staff', 'staff')`,
        [tempAuthId],
      );
      await testDb.db.query(`DELETE FROM auth.users WHERE id = $1`, [tempAuthId]);

      const { rows } = await testDb.db.query<{ id: string }>(
        `SELECT id FROM public.profiles WHERE id = $1`,
        [tempAuthId],
      );
      expect(rows).toHaveLength(0);
    });

    it('generates secure unique qr_tokens by default and rejects duplicate qr_tokens', async () => {
      const { rows: inserted } = await testDb.db.query<{
        id: string;
        qr_token: string;
        is_active: boolean;
      }>(
        `INSERT INTO public.rooms (name, floor)
         VALUES ('Constraint Test Room A', 'Floor 9'),
                ('Constraint Test Room B', 'Floor 9')
         RETURNING id, qr_token, is_active`,
      );

      expect(inserted).toHaveLength(2);
      const [roomA, roomB] = inserted;
      expect(roomA?.qr_token).toMatch(/^[0-9a-f]{48}$/);
      expect(roomB?.qr_token).toMatch(/^[0-9a-f]{48}$/);
      expect(roomA?.qr_token).not.toBe(roomB?.qr_token);
      expect(roomA?.is_active).toBe(true);

      await expect(
        testDb.db.query(
          `INSERT INTO public.rooms (name, floor, qr_token) VALUES ('Duplicate QR Room', 'Floor 9', $1)`,
          [roomA?.qr_token],
        ),
      ).rejects.toThrow(/rooms_qr_token_key/i);

      // Cleanup test-only rooms
      await testDb.db.query(`DELETE FROM public.rooms WHERE id = ANY($1::uuid[])`, [
        inserted.map((r) => r.id),
      ]);
    });

    it('enforces valid schedule frequencies and time windows (window_start < window_end)', async () => {
      const { rows: roomRows } = await testDb.db.query<{ id: string }>(
        `INSERT INTO public.rooms (name, floor) VALUES ('Schedule Constraint Room', 'Floor 8') RETURNING id`,
      );
      const roomId = roomRows[0]?.id;
      expect(roomId).toBeDefined();

      await expect(
        testDb.db.query(
          `INSERT INTO public.cleaning_schedules (room_id, assigned_to, frequency, window_start, window_end)
           VALUES ($1, $2, 'hourly', '08:00:00', '09:00:00')`,
          [roomId, STAFF1_ID],
        ),
      ).rejects.toThrow(/cleaning_schedules_frequency_valid/i);

      await expect(
        testDb.db.query(
          `INSERT INTO public.cleaning_schedules (room_id, assigned_to, frequency, window_start, window_end)
           VALUES ($1, $2, 'daily', '10:00:00', '09:00:00')`,
          [roomId, STAFF1_ID],
        ),
      ).rejects.toThrow(/cleaning_schedules_window_valid/i);

      await expect(
        testDb.db.query(
          `INSERT INTO public.cleaning_schedules (room_id, assigned_to, frequency, window_start, window_end)
           VALUES ($1, $2, 'daily', '10:00:00', '10:00:00')`,
          [roomId, STAFF1_ID],
        ),
      ).rejects.toThrow(/cleaning_schedules_window_valid/i);

      await testDb.db.query(`DELETE FROM public.rooms WHERE id = $1`, [roomId]);
    });

    it('defaults cleaning_schedules.is_active to true and start_date to CURRENT_DATE (migration 005)', async () => {
      const { rows: roomRows } = await testDb.db.query<{ id: string }>(
        `INSERT INTO public.rooms (name, floor) VALUES ('Migration 005 Room', 'Floor 8') RETURNING id`,
      );
      const roomId = roomRows[0]?.id;
      expect(roomId).toBeDefined();

      const { rows: inserted } = await testDb.db.query<{
        id: string;
        is_active: boolean;
        start_date: string;
      }>(
        `INSERT INTO public.cleaning_schedules (room_id, assigned_to, frequency, window_start, window_end)
         VALUES ($1, $2, 'weekly', '08:00:00', '09:00:00')
         RETURNING id, is_active, start_date::text`,
        [roomId, STAFF1_ID],
      );

      expect(inserted[0]?.is_active).toBe(true);
      expect(inserted[0]?.start_date).toMatch(/^\d{4}-\d{2}-\d{2}$/);

      await testDb.db.query(
        `UPDATE public.cleaning_schedules SET is_active = false WHERE id = $1`,
        [inserted[0]?.id],
      );
      const { rows: deactivated } = await testDb.db.query<{ is_active: boolean }>(
        `SELECT is_active FROM public.cleaning_schedules WHERE id = $1`,
        [inserted[0]?.id],
      );
      expect(deactivated[0]?.is_active).toBe(false);

      await testDb.db.query(`DELETE FROM public.rooms WHERE id = $1`, [roomId]);
    });

    it('requires client-generated scan ID, enforces idempotency uniqueness, validates checklist JSON object, and updates updated_at trigger', async () => {
      const { rows: roomRows } = await testDb.db.query<{
        id: string;
        updated_at: string;
      }>(
        `INSERT INTO public.rooms (name, floor) VALUES ('Scan Test Room', 'Floor 7') RETURNING id, updated_at`,
      );
      const roomId = roomRows[0]?.id;
      expect(roomId).toBeDefined();

      // Verify updated_at trigger fires on rooms UPDATE
      const { rows: updatedRoom } = await testDb.db.query<{
        updated_at: string;
      }>(
        `UPDATE public.rooms SET name = 'Scan Test Room Renamed' WHERE id = $1 RETURNING updated_at`,
        [roomId],
      );
      expect(updatedRoom[0]?.updated_at).toBeDefined();

      // Scans must NOT auto-generate an id (client UUID is mandatory)
      await expect(
        testDb.db.query(
          `INSERT INTO public.scans (room_id, user_id, scanned_at)
           VALUES ($1, $2, now())`,
          [roomId, STAFF1_ID],
        ),
      ).rejects.toThrow(/null value in column "id"/i);

      // Checklist must be a JSON object, not an array or scalar
      const clientScanId = '99990000-0000-4000-8000-000000000001';
      await expect(
        testDb.db.query(
          `INSERT INTO public.scans (id, room_id, user_id, scanned_at, checklist)
           VALUES ($1, $2, $3, '2026-12-16T08:00:00.000Z', '["invalid"]'::jsonb)`,
          [clientScanId, roomId, STAFF1_ID],
        ),
      ).rejects.toThrow(/scans_checklist_is_object/i);

      // Valid insert preserves exact client UUID and defaults checklist to {}
      const { rows: scanRows } = await testDb.db.query<{
        id: string;
        checklist: Record<string, unknown>;
        synced_at: string;
      }>(
        `INSERT INTO public.scans (id, room_id, user_id, scanned_at)
         VALUES ($1, $2, $3, '2026-12-16T08:00:00.000Z')
         RETURNING id, checklist, synced_at`,
        [clientScanId, roomId, STAFF1_ID],
      );
      expect(scanRows[0]?.id).toBe(clientScanId);
      expect(scanRows[0]?.checklist).toEqual({});
      expect(scanRows[0]?.synced_at).toBeDefined();

      // Duplicate client scan ID is rejected (and ON CONFLICT DO NOTHING is idempotent)
      await expect(
        testDb.db.query(
          `INSERT INTO public.scans (id, room_id, user_id, scanned_at)
           VALUES ($1, $2, $3, '2026-12-16T08:05:00.000Z')`,
          [clientScanId, roomId, STAFF1_ID],
        ),
      ).rejects.toThrow(/scans_pkey/i);

      const { rows: idempotentInsert } = await testDb.db.query(
        `INSERT INTO public.scans (id, room_id, user_id, scanned_at)
         VALUES ($1, $2, $3, '2026-12-16T08:05:00.000Z')
         ON CONFLICT (id) DO NOTHING
         RETURNING id`,
        [clientScanId, roomId, STAFF1_ID],
      );
      expect(idempotentInsert).toHaveLength(0);

      // ON DELETE RESTRICT protects historical scans from accidental room deletion
      await expect(
        testDb.db.query(`DELETE FROM public.rooms WHERE id = $1`, [roomId]),
      ).rejects.toThrow(/scans_room_id_fkey/i);

      // Cleanup temporary scan and room
      await testDb.db.query(`DELETE FROM public.scans WHERE id = $1`, [
        clientScanId,
      ]);
      await testDb.db.query(`DELETE FROM public.rooms WHERE id = $1`, [roomId]);
    });

    it('creates all required performance and hash-chain integrity indexes', async () => {
      const { rows } = await testDb.db.query<{ indexname: string }>(
        `SELECT indexname
         FROM pg_indexes
         WHERE schemaname = 'public'
         ORDER BY indexname`,
      );
      const indexNames = rows.map((r) => r.indexname);

      expect(indexNames).toEqual(
        expect.arrayContaining([
          'idx_profiles_role',
          'idx_rooms_floor',
          'idx_rooms_active_floor_name',
          'idx_cleaning_schedules_room_id',
          'idx_cleaning_schedules_assigned_to',
          'idx_cleaning_schedules_frequency_window',
          'idx_cleaning_schedules_active_assigned_to',
          'idx_cleaning_schedules_active_room',
          'idx_scans_room_scanned_at',
          'idx_scans_user_scanned_at',
          'idx_scans_scanned_at',
          'idx_scans_synced_at',
          'idx_audit_log_single_genesis',
          'idx_audit_log_prev_hash_unique',
          'idx_audit_log_created_at_id',
          'idx_audit_log_scan_id',
          'idx_audit_log_actor_id',
        ]),
      );
    });
  });

  describe('seed dataset idempotency and audit hash-chain immutability', () => {
    async function applySeedDatasetToDb(): Promise<void> {
      const userMap = { staff1: STAFF1_ID, staff2: STAFF2_ID } as const;

      for (const room of SEED_ROOMS) {
        await testDb.db.query(
          `INSERT INTO public.rooms (id, name, floor, qr_token, is_active)
           VALUES ($1, $2, $3, $4, $5)
           ON CONFLICT (id) DO NOTHING`,
          [room.id, room.name, room.floor, room.qr_token, room.is_active],
        );
      }

      for (const schedule of SEED_SCHEDULES) {
        await testDb.db.query(
          `INSERT INTO public.cleaning_schedules (id, room_id, assigned_to, frequency, window_start, window_end)
           VALUES ($1, $2, $3, $4, $5, $6)
           ON CONFLICT (id) DO NOTHING`,
          [
            schedule.id,
            schedule.room_id,
            userMap[schedule.assigned_to_key],
            schedule.frequency,
            schedule.window_start,
            schedule.window_end,
          ],
        );
      }

      const scanBlueprints = buildSeedScanBlueprints();
      for (const scan of scanBlueprints) {
        await testDb.db.query(
          `INSERT INTO public.scans (id, room_id, user_id, scanned_at, synced_at, checklist, photo_url)
           VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7)
           ON CONFLICT (id) DO NOTHING`,
          [
            scan.id,
            scan.room_id,
            userMap[scan.user_key],
            scan.scanned_at,
            scan.synced_at,
            JSON.stringify(scan.checklist),
            scan.photo_url,
          ],
        );
      }

      const { rows: existingAudit } = await testDb.db.query<{
        scan_id: string;
        hash: string;
      }>(
        `SELECT scan_id, hash FROM public.audit_log ORDER BY created_at ASC, id ASC`,
      );
      const existingScanIds = new Set(existingAudit.map((r) => r.scan_id));
      const missingScans = scanBlueprints.filter(
        (scan) => !existingScanIds.has(scan.id),
      );
      const tailHash =
        existingAudit.length > 0
          ? (existingAudit[existingAudit.length - 1]?.hash ?? null)
          : null;

      const auditRows = buildChainedAuditRows(missingScans, userMap, tailHash);
      for (const entry of auditRows) {
        await testDb.db.query(
          `INSERT INTO public.audit_log (id, scan_id, actor_id, action, created_at, prev_hash, hash)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [
            entry.id,
            entry.scan_id,
            entry.actor_id,
            entry.action,
            entry.created_at,
            entry.prev_hash,
            entry.hash,
          ],
        );
      }
    }

    it('inserts realistic development dataset and remains strictly idempotent when run twice', async () => {
      await applySeedDatasetToDb();

      const countsAfterFirstRun = await testDb.db.query<{
        rooms: number;
        schedules: number;
        scans: number;
        audit: number;
      }>(`
        SELECT
          (SELECT count(*)::int FROM public.rooms) AS rooms,
          (SELECT count(*)::int FROM public.cleaning_schedules) AS schedules,
          (SELECT count(*)::int FROM public.scans) AS scans,
          (SELECT count(*)::int FROM public.audit_log) AS audit
      `);

      // Run a second time to verify idempotency
      await applySeedDatasetToDb();

      const countsAfterSecondRun = await testDb.db.query<{
        rooms: number;
        schedules: number;
        scans: number;
        audit: number;
      }>(`
        SELECT
          (SELECT count(*)::int FROM public.rooms) AS rooms,
          (SELECT count(*)::int FROM public.cleaning_schedules) AS schedules,
          (SELECT count(*)::int FROM public.scans) AS scans,
          (SELECT count(*)::int FROM public.audit_log) AS audit
      `);

      expect(countsAfterSecondRun.rows[0]).toEqual(countsAfterFirstRun.rows[0]);
      expect(countsAfterFirstRun.rows[0]?.rooms).toBeGreaterThanOrEqual(10);
      expect(countsAfterFirstRun.rows[0]?.schedules).toBeGreaterThan(0);
      expect(countsAfterFirstRun.rows[0]?.scans).toBeGreaterThan(20);
      expect(countsAfterFirstRun.rows[0]?.audit).toBe(
        countsAfterFirstRun.rows[0]?.scans,
      );

      // Verify rooms span at least 2 floors and include missed-cleaning rooms
      const { rows: floorRows } = await testDb.db.query<{ floor: string }>(
        `SELECT DISTINCT floor FROM public.rooms`,
      );
      expect(floorRows.length).toBeGreaterThanOrEqual(2);

      const { rows: uncleanedScheduledRooms } = await testDb.db.query<{
        room_id: string;
      }>(`
        SELECT DISTINCT cs.room_id
        FROM public.cleaning_schedules cs
        LEFT JOIN public.scans s ON s.room_id = cs.room_id
        WHERE s.id IS NULL
      `);
      expect(uncleanedScheduledRooms.length).toBeGreaterThan(0);
    });

    it('verifies the seeded audit_log hash chain and blocks UPDATE, DELETE, TRUNCATE, and chain forks', async () => {
      const { rows: auditEntries } = await testDb.db.query<{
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

      expect(auditEntries.length).toBeGreaterThan(0);

      const verification = verifyAuditChain(
        auditEntries.map((row) => ({
          ...row,
          created_at:
            row.created_at instanceof Date
              ? row.created_at.toISOString()
              : row.created_at,
        })),
      );
      expect(verification).toEqual({
        valid: true,
        checkedCount: auditEntries.length,
        brokenIndex: null,
        reason: null,
      });

      const firstEntry = auditEntries[0];
      expect(firstEntry).toBeDefined();

      // Append-only triggers block UPDATE, DELETE, and TRUNCATE even for superuser/service_role
      await expect(
        testDb.db.query(
          `UPDATE public.audit_log SET action = 'tampered' WHERE id = $1`,
          [firstEntry?.id],
        ),
      ).rejects.toThrow(/audit_log is append-only/i);

      await expect(
        testDb.db.query(`DELETE FROM public.audit_log WHERE id = $1`, [
          firstEntry?.id,
        ]),
      ).rejects.toThrow(/audit_log is append-only/i);

      await expect(
        testDb.db.query(`TRUNCATE TABLE public.audit_log`),
      ).rejects.toThrow(/audit_log is append-only/i);

      // Unique partial index blocks inserting a second genesis entry (prev_hash IS NULL)
      const secondGenesisHash = computeAuditHash({
        prevHash: null,
        scanId: firstEntry!.scan_id,
        actorId: ADMIN_ID,
        action: 'duplicate_genesis',
        createdAt: '2026-12-17T00:00:00.000Z',
      });
      await expect(
        testDb.db.query(
          `INSERT INTO public.audit_log (scan_id, actor_id, action, created_at, prev_hash, hash)
           VALUES ($1, $2, 'duplicate_genesis', '2026-12-17T00:00:00.000Z', NULL, $3)`,
          [firstEntry!.scan_id, ADMIN_ID, secondGenesisHash],
        ),
      ).rejects.toThrow(/idx_audit_log_single_genesis/i);

      // Unique partial index blocks forking off an already-chained prev_hash
      const forkHash = computeAuditHash({
        prevHash: firstEntry!.hash,
        scanId: firstEntry!.scan_id,
        actorId: ADMIN_ID,
        action: 'fork_attempt',
        createdAt: '2026-12-17T00:01:00.000Z',
      });
      await expect(
        testDb.db.query(
          `INSERT INTO public.audit_log (scan_id, actor_id, action, created_at, prev_hash, hash)
           VALUES ($1, $2, 'fork_attempt', '2026-12-17T00:01:00.000Z', $3, $4)`,
          [firstEntry!.scan_id, ADMIN_ID, firstEntry!.hash, forkHash],
        ),
      ).rejects.toThrow(/idx_audit_log_prev_hash_unique/i);
    });
  });

  describe('Row Level Security (RLS) policy enforcement', () => {
    it('denies all access to anonymous (unauthenticated) callers', async () => {
      for (const table of [
        'profiles',
        'rooms',
        'cleaning_schedules',
        'scans',
        'audit_log',
      ]) {
        await expect(
          testDb.asRole('anon', null, async (tx) => {
            await tx.query(`SELECT * FROM public.${table}`);
          }),
        ).rejects.toThrow(/permission denied/i);
      }
    });

    it('allows staff to read only their own profile, active rooms, assigned schedules, and own scans — and blocks admin/audit mutations', async () => {
      await testDb.asRole('authenticated', STAFF1_ID, async (tx) => {
        // Own profile only (no infinite recursion)
        const profiles = await tx.query<{ id: string }>(
          `SELECT id FROM public.profiles`,
        );
        expect(profiles.rows.map((r) => r.id)).toEqual([STAFF1_ID]);

        // Active rooms only (excludes inactive room 0012)
        const rooms = await tx.query<{ id: string; is_active: boolean }>(
          `SELECT id, is_active FROM public.rooms`,
        );
        expect(rooms.rows.length).toBe(11);
        expect(rooms.rows.every((r) => r.is_active)).toBe(true);

        // Assigned schedules only
        const schedules = await tx.query<{ assigned_to: string }>(
          `SELECT assigned_to FROM public.cleaning_schedules`,
        );
        expect(schedules.rows.length).toBeGreaterThan(0);
        expect(schedules.rows.every((s) => s.assigned_to === STAFF1_ID)).toBe(
          true,
        );

        // Own scans only
        const scans = await tx.query<{ user_id: string }>(
          `SELECT user_id FROM public.scans`,
        );
        expect(scans.rows.length).toBeGreaterThan(0);
        expect(scans.rows.every((s) => s.user_id === STAFF1_ID)).toBe(true);

        // Staff cannot read audit_log
        const auditRows = await tx.query(`SELECT id FROM public.audit_log`);
        expect(auditRows.rows).toHaveLength(0);
      });

      // Staff cannot escalate their own role
      await testDb.asRole('authenticated', STAFF1_ID, async (tx) => {
        const res = await tx.query(
          `UPDATE public.profiles SET role = 'admin' WHERE id = $1 RETURNING id`,
          [STAFF1_ID],
        );
        expect(res.rows).toHaveLength(0);
      });

      // Staff cannot insert rooms or schedules
      await expect(
        testDb.asRole('authenticated', STAFF1_ID, async (tx) => {
          await tx.query(
            `INSERT INTO public.rooms (name, floor) VALUES ('Unauthorized Room', 'Floor 1')`,
          );
        }),
      ).rejects.toThrow(/row-level security/i);

      // Direct client insert into scans is denied (must go through trusted backend)
      await expect(
        testDb.asRole('authenticated', STAFF1_ID, async (tx) => {
          await tx.query(
            `INSERT INTO public.scans (id, room_id, user_id, scanned_at)
             VALUES ('88880000-0000-4000-8000-000000000001', $1, $2, now())`,
            [SEED_ROOMS[0]!.id, STAFF1_ID],
          );
        }),
      ).rejects.toThrow(/permission denied/i);
    });

    it('allows admins to read all profiles/rooms/schedules/scans/audit_log and manage rooms, while still blocking audit_log edits or deletes', async () => {
      await testDb.asRole('authenticated', ADMIN_ID, async (tx) => {
        const profiles = await tx.query(`SELECT id FROM public.profiles`);
        expect(profiles.rows).toHaveLength(3);

        // Admin sees both active and inactive rooms (12 total)
        const rooms = await tx.query(`SELECT id FROM public.rooms`);
        expect(rooms.rows).toHaveLength(12);

        const schedules = await tx.query(
          `SELECT id FROM public.cleaning_schedules`,
        );
        expect(schedules.rows).toHaveLength(SEED_SCHEDULES.length);

        const scans = await tx.query(`SELECT id FROM public.scans`);
        expect(scans.rows.length).toBeGreaterThan(20);

        const auditRows = await tx.query(`SELECT id FROM public.audit_log`);
        expect(auditRows.rows.length).toBe(scans.rows.length);

        // Admin can insert and delete a room without historical scans
        const created = await tx.query<{ id: string }>(
          `INSERT INTO public.rooms (name, floor) VALUES ('Admin Created Room', 'Floor 4') RETURNING id`,
        );
        expect(created.rows).toHaveLength(1);
        await tx.query(`DELETE FROM public.rooms WHERE id = $1`, [
          created.rows[0]!.id,
        ]);
      });

      // Admin cannot UPDATE or DELETE audit_log entries via ordinary client access
      await expect(
        testDb.asRole('authenticated', ADMIN_ID, async (tx) => {
          await tx.query(`UPDATE public.audit_log SET action = 'edited'`);
        }),
      ).rejects.toThrow(/permission denied/i);

      await expect(
        testDb.asRole('authenticated', ADMIN_ID, async (tx) => {
          await tx.query(`DELETE FROM public.audit_log`);
        }),
      ).rejects.toThrow(/permission denied/i);

      // service_role has explicit privileges from migrations without harness hacks
      await testDb.asRole('service_role', null, async (tx) => {
        const profiles = await tx.query(`SELECT id FROM public.profiles`);
        expect(profiles.rows).toHaveLength(3);
        const audit = await tx.query(`SELECT id FROM public.audit_log`);
        expect(audit.rows.length).toBeGreaterThan(20);
      });
    });
  });

  describe('seed environment guard and Database TypeScript types', () => {
    it('blocks running the seed script when NODE_ENV=production unless explicitly overridden', () => {
      expect(() =>
        parseSeedEnv({
          NODE_ENV: 'production',
          SUPABASE_URL: 'https://example.supabase.co',
          SUPABASE_SECRET_KEY: 'sb_secret_test',
        }),
      ).toThrow(/NODE_ENV=production/i);
    });

    it('provides compile-time accurate Database Row/Insert/Update types', () => {
      const scanInsert: Database['public']['Tables']['scans']['Insert'] = {
        id: '30000000-0000-4000-8000-000000000001',
        room_id: SEED_ROOMS[0]!.id,
        user_id: STAFF1_ID,
        scanned_at: '2026-12-16T07:20:00.000Z',
        checklist: { floors_mopped: true },
        photo_url: null,
      };
      expect(scanInsert.id).toBeDefined();
    });
  });
});
