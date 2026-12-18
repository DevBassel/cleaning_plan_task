import type { FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildApp } from '../src/app.js';
import type {
  SupabaseClients,
  TypedSupabaseClient,
} from '../src/config/supabase.js';
import {
  escapeCsvField,
  generateProofCsv,
  generateProofPdf,
} from '../src/modules/reports/proof-exporter.js';
import type { ProofExportRecord } from '../src/modules/reports/reports.types.js';
import type { CleaningSchedule, Profile, Room, Scan } from '../src/types/database.js';
import { createTestEnv } from './helpers.js';

const ADMIN_ID = '22222222-2222-4222-8222-222222222222';
const STAFF1_ID = '11111111-1111-4111-8111-111111111111';
const ROOM_1_ID = '10000000-0000-4000-8000-000000000001';
const ROOM_2_ID = '10000000-0000-4000-8000-000000000002';

describe('Proof Exporter (Unit)', () => {
  it('escapes CSV fields per RFC 4180 and neutralizes formula injection', () => {
    expect(escapeCsvField('Lobby, "North"\nFloor 1')).toBe(
      '"Lobby, ""North""\nFloor 1"',
    );
    expect(escapeCsvField('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)");
    expect(escapeCsvField(null)).toBe('');
  });

  it('generates UTF-8 CSV with BOM and preserves international characters', () => {
    const csv = generateProofCsv([
      {
        scan_id: '30000000-0000-4000-8000-000000000001',
        room_id: ROOM_1_ID,
        room_name: 'القاعة الرئيسية, "A"',
        room_floor: 'Floor 1',
        staff_id: STAFF1_ID,
        staff_name: 'Omar Khaled',
        scanned_at: '2026-12-17T08:15:00.000Z',
        synced_at: '2026-12-17T08:15:05.000Z',
        status: 'completed',
        photo_url: 'https://cdn.example.com/p1.jpg',
        schedule: {
          id: '20000000-0000-4000-8000-000000000001',
          frequency: 'daily',
          window_start: '08:00:00',
          window_end: '09:00:00',
        },
      },
    ]);

    const text = csv.toString('utf8');
    expect(text.startsWith('\uFEFFScan ID,Room Name')).toBe(true);
    expect(text).toContain('"القاعة الرئيسية, ""A"""');
    expect(text).toContain('08:00:00 - 09:00:00');
  });

  it('generates valid multi-page PDF when records exceed one page', async () => {
    const manyRecords: ProofExportRecord[] = Array.from({ length: 35 }, (_, i) => ({
      scan_id: `30000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`,
      room_id: ROOM_1_ID,
      room_name: `Room ${i + 1}`,
      room_floor: 'Floor 1',
      staff_id: STAFF1_ID,
      staff_name: 'Omar Khaled',
      scanned_at: '2026-12-17T08:15:00.000Z',
      synced_at: '2026-12-17T08:15:05.000Z',
      status: 'completed',
      photo_url: `https://cdn.example.com/proof-${i + 1}.jpg`,
      schedule: {
        id: '20000000-0000-4000-8000-000000000001',
        frequency: 'daily',
        window_start: '08:00:00',
        window_end: '09:00:00',
      },
    }));

    const pdf = await generateProofPdf({
      records: manyRecords,
      metadata: {
        generated_at: '2026-12-17T12:00:00.000Z',
        time_zone: 'UTC',
        room_id: ROOM_1_ID,
        room_name: 'Main Lobby',
        from: '2026-12-01',
        to: '2026-12-17',
        total_records: manyRecords.length,
      },
    });

    expect(pdf.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    // Multi-page PDF has multiple /Type /Page dictionary entries and no trailing blank pages
    const pageMatches = pdf.toString('latin1').match(/\/Type \/Page\b/g) ?? [];
    expect(pageMatches.length).toBeGreaterThan(1);
    expect(pageMatches.length).toBeLessThanOrEqual(3);
  });

  it('does not append trailing blank pages when rendering footers on single-page PDF', async () => {
    const pdf = await generateProofPdf({
      records: [
        {
          scan_id: '30000000-0000-4000-8000-000000000001',
          room_id: ROOM_1_ID,
          room_name: 'Room 101',
          room_floor: 'Floor 1',
          staff_id: STAFF1_ID,
          staff_name: 'Omar Khaled',
          scanned_at: '2026-12-17T08:15:00.000Z',
          synced_at: '2026-12-17T08:15:05.000Z',
          status: 'completed',
          photo_url: null,
          schedule: null,
        },
      ],
      metadata: {
        generated_at: '2026-12-17T12:00:00.000Z',
        time_zone: 'UTC',
        room_id: null,
        room_name: null,
        from: '2026-12-01',
        to: '2026-12-17',
        total_records: 1,
      },
    });

    const pageMatches = pdf.toString('latin1').match(/\/Type \/Page\b/g) ?? [];
    expect(pageMatches.length).toBe(1);
  });
});

describe('GET /api/v1/reports/proof (HTTP)', () => {
  const apps: FastifyInstance[] = [];

  afterEach(async () => {
    await Promise.all(apps.splice(0).map((a) => a.close()));
  });

  function createMockSupabase(scans: Scan[]): SupabaseClients {
    const profiles: Profile[] = [
      {
        id: ADMIN_ID,
        name: 'Amina Hassan',
        role: 'admin',
        created_at: '2026-12-01T00:00:00.000Z',
        updated_at: '2026-12-01T00:00:00.000Z',
      },
      {
        id: STAFF1_ID,
        name: 'Omar Khaled',
        role: 'staff',
        created_at: '2026-12-01T00:00:00.000Z',
        updated_at: '2026-12-01T00:00:00.000Z',
      },
    ];
    const rooms: Room[] = [
      {
        id: ROOM_1_ID,
        name: 'Main Lobby',
        floor: 'Floor 1',
        qr_token: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
        is_active: true,
        created_at: '2026-12-01T00:00:00.000Z',
        updated_at: '2026-12-01T00:00:00.000Z',
      },
      {
        id: ROOM_2_ID,
        name: 'Conference Room A',
        floor: 'Floor 2',
        qr_token: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
        is_active: true,
        created_at: '2026-12-01T00:00:00.000Z',
        updated_at: '2026-12-01T00:00:00.000Z',
      },
    ];
    const schedules: CleaningSchedule[] = [
      {
        id: '20000000-0000-4000-8000-000000000001',
        room_id: ROOM_1_ID,
        assigned_to: STAFF1_ID,
        frequency: 'daily',
        window_start: '08:00:00',
        window_end: '09:00:00',
        start_date: '2026-12-01',
        is_active: true,
        created_at: '2026-12-01T00:00:00.000Z',
        updated_at: '2026-12-01T00:00:00.000Z',
      },
    ];

    const tokenMap: Record<string, { id: string; email: string }> = {
      'admin-token': { id: ADMIN_ID, email: 'admin@example.com' },
      'staff1-token': { id: STAFF1_ID, email: 'staff1@example.com' },
    };

    const makeQuery = (table: string) => {
      const filters: Array<(row: Record<string, unknown>) => boolean> = [];
      const orders: Array<{ col: string; ascending: boolean }> = [];
      const execute = () => {
        let rows: Record<string, unknown>[] = [];
        if (table === 'profiles') rows = profiles.map((r) => ({ ...r }));
        else if (table === 'rooms') rows = rooms.map((r) => ({ ...r }));
        else if (table === 'cleaning_schedules')
          rows = schedules.map((r) => ({ ...r }));
        else if (table === 'scans') rows = scans.map((r) => ({ ...r }));

        const filtered = rows.filter((row) => filters.every((fn) => fn(row)));
        const sorted = [...filtered].sort((a, b) => {
          for (const ord of orders) {
            const cmp = String(a[ord.col] ?? '').localeCompare(
              String(b[ord.col] ?? ''),
            );
            if (cmp !== 0) return ord.ascending ? cmp : -cmp;
          }
          return 0;
        });
        return { data: sorted, error: null };
      };

      const builder = {
        select: () => builder,
        eq(col: string, val: unknown) {
          filters.push((row) => row[col] === val);
          return builder;
        },
        in(col: string, vals: unknown[]) {
          const set = new Set(vals);
          filters.push((row) => set.has(row[col]));
          return builder;
        },
        gte(col: string, val: string) {
          filters.push((row) => String(row[col]) >= val);
          return builder;
        },
        lte(col: string, val: string) {
          filters.push((row) => String(row[col]) <= val);
          return builder;
        },
        lt(col: string, val: string) {
          filters.push((row) => String(row[col]) < val);
          return builder;
        },
        order(col: string, opts?: { ascending?: boolean }) {
          orders.push({ col, ascending: opts?.ascending ?? true });
          return builder;
        },
        maybeSingle() {
          const res = execute();
          return Promise.resolve({ data: res.data[0] ?? null, error: null });
        },
        then(resolve: (v: unknown) => void, reject?: (e: unknown) => void) {
          return Promise.resolve(execute()).then(resolve, reject);
        },
      };
      return builder;
    };

    const serviceClient = {
      auth: {
        getUser: vi.fn(async (token: string) => {
          const user = tokenMap[token];
          return user
            ? { data: { user }, error: null }
            : { data: { user: null }, error: { message: 'Invalid token' } };
        }),
      },
      from: vi.fn((table: string) => makeQuery(table)),
      storage: {
        from: vi.fn(() => ({
          createSignedUrls: vi.fn(async (paths: string[]) => ({
            data: paths.map((p) => ({
              path: p,
              signedUrl: `https://signed.storage.local/${p}?token=publicsigned`,
              error: null,
            })),
            error: null,
          })),
        })),
      },
    } as unknown as TypedSupabaseClient;

    return {
      serviceClient,
      createAuthClient: vi.fn(() => serviceClient),
      createUserClient: vi.fn(() => serviceClient),
      checkDatabaseConnection: vi.fn(async () => true),
    };
  }

  const sampleScans: Scan[] = [
    {
      id: '30000000-0000-4000-8000-000000000001',
      room_id: ROOM_1_ID,
      user_id: STAFF1_ID,
      scanned_at: '2026-12-17T08:15:00.000Z',
      synced_at: '2026-12-17T08:15:05.000Z',
      checklist: { mopped: true },
      photo_url: 'scans/staff1/scan1/proof.jpg',
      created_at: '2026-12-17T08:15:05.000Z',
    },
    {
      id: '30000000-0000-4000-8000-000000000002',
      room_id: ROOM_2_ID,
      user_id: STAFF1_ID,
      scanned_at: '2026-12-10T09:00:00.000Z',
      synced_at: '2026-12-10T09:00:05.000Z',
      checklist: {},
      photo_url: null,
      created_at: '2026-12-10T09:00:05.000Z',
    },
  ];

  it('exports filtered CSV with proper headers, filename, and signed photo URL without leaking secrets', async () => {
    const env = createTestEnv({ SUPABASE_SECRET_KEY: 'sb_secret_NEVER_LEAK_ME' });
    const app = await buildApp({
      env,
      supabase: createMockSupabase(sampleScans),
      now: () => new Date('2026-12-17T12:00:00.000Z'),
    });
    apps.push(app);

    const res = await app.inject({
      method: 'GET',
      url: `/api/v1/reports/proof?room_id=${ROOM_1_ID}&from=2026-12-01&to=2026-12-17&format=csv`,
      headers: { authorization: 'Bearer admin-token' },
    });

    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toBe('text/csv; charset=utf-8');
    expect(res.headers['content-disposition']).toContain('attachment; filename="cleaning-proof-report-room-10000000-2026-12-01-to-2026-12-17.csv"');
    expect(res.body).toContain('Main Lobby');
    expect(res.body).toContain('Omar Khaled');
    expect(res.body).toContain('daily');
    expect(res.body).toContain('https://signed.storage.local/scans/staff1/scan1/proof.jpg?token=publicsigned');
    expect(res.body).not.toContain('Conference Room A');
    expect(res.body).not.toContain('sb_secret_NEVER_LEAK_ME');
  });

  it('exports filtered PDF with proper MIME type and filename', async () => {
    const app = await buildApp({
      env: createTestEnv(),
      supabase: createMockSupabase(sampleScans),
      now: () => new Date('2026-12-17T12:00:00.000Z'),
    });
    apps.push(app);

    const res = await app.inject({
      method: 'GET',
      url: `/api/v1/reports/proof?room_id=${ROOM_1_ID}&from=2026-12-01&to=2026-12-17&format=pdf`,
      headers: { authorization: 'Bearer admin-token' },
    });

    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toBe('application/pdf');
    expect(res.headers['content-disposition']).toContain('.pdf"');
    expect(res.rawPayload.subarray(0, 5).toString('ascii')).toBe('%PDF-');
  });

  it('handles empty results gracefully for both CSV and PDF', async () => {
    const app = await buildApp({
      env: createTestEnv(),
      supabase: createMockSupabase([]),
      now: () => new Date('2026-12-17T12:00:00.000Z'),
    });
    apps.push(app);

    const csvRes = await app.inject({
      method: 'GET',
      url: '/api/v1/reports/proof?from=2026-12-01&to=2026-12-17&format=csv',
      headers: { authorization: 'Bearer admin-token' },
    });
    expect(csvRes.statusCode).toBe(200);
    const lines = csvRes.body.trim().split(/\r?\n/);
    expect(lines).toHaveLength(1); // Header row only

    const pdfRes = await app.inject({
      method: 'GET',
      url: '/api/v1/reports/proof?from=2026-12-01&to=2026-12-17&format=pdf',
      headers: { authorization: 'Bearer admin-token' },
    });
    expect(pdfRes.statusCode).toBe(200);
    expect(pdfRes.rawPayload.subarray(0, 5).toString('ascii')).toBe('%PDF-');
  });

  it('returns 400 for invalid format and 401/403 for unauthorized callers', async () => {
    const app = await buildApp({
      env: createTestEnv(),
      supabase: createMockSupabase(sampleScans),
    });
    apps.push(app);

    const badFormat = await app.inject({
      method: 'GET',
      url: '/api/v1/reports/proof?format=xlsx',
      headers: { authorization: 'Bearer admin-token' },
    });
    expect(badFormat.statusCode).toBe(400);

    const unauth = await app.inject({
      method: 'GET',
      url: '/api/v1/reports/proof?format=csv',
    });
    expect(unauth.statusCode).toBe(401);

    const staffRes = await app.inject({
      method: 'GET',
      url: '/api/v1/reports/proof?format=csv',
      headers: { authorization: 'Bearer staff1-token' },
    });
    expect(staffRes.statusCode).toBe(403);
  });
});
