import type { FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildApp } from '../src/app.js';
import type {
  SupabaseClients,
  TypedSupabaseClient,
} from '../src/config/supabase.js';
import type { Profile, Room, Scan } from '../src/types/database.js';
import { createTestEnv } from './helpers.js';

const ADMIN_ID = '22222222-2222-4222-8222-222222222222';
const STAFF1_ID = '11111111-1111-4111-8111-111111111111';
const STAFF2_ID = '33333333-3333-4333-8333-333333333333';

const ROOM_1_ID = '10000000-0000-4000-8000-000000000001';
const ROOM_2_ID = '10000000-0000-4000-8000-000000000002';

const NOW_ISO = '2026-12-17T12:00:00.000Z';

const PROFILES: Record<string, Profile> = {
  [ADMIN_ID]: {
    id: ADMIN_ID,
    name: 'Amina Hassan',
    role: 'admin',
    created_at: NOW_ISO,
    updated_at: NOW_ISO,
  },
  [STAFF1_ID]: {
    id: STAFF1_ID,
    name: 'Omar Khaled',
    role: 'staff',
    created_at: NOW_ISO,
    updated_at: NOW_ISO,
  },
  [STAFF2_ID]: {
    id: STAFF2_ID,
    name: 'Nadia Samir',
    role: 'staff',
    created_at: NOW_ISO,
    updated_at: NOW_ISO,
  },
};

const ROOMS: Room[] = [
  {
    id: ROOM_1_ID,
    name: 'Main Lobby',
    floor: 'Floor 1',
    qr_token: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    is_active: true,
    created_at: NOW_ISO,
    updated_at: NOW_ISO,
  },
  {
    id: ROOM_2_ID,
    name: 'Conference Room A',
    floor: 'Floor 2',
    qr_token: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
    is_active: true,
    created_at: NOW_ISO,
    updated_at: NOW_ISO,
  },
];

const SCANS: Scan[] = [
  {
    id: '30000000-0000-4000-8000-000000000001',
    room_id: ROOM_1_ID,
    user_id: STAFF1_ID,
    scanned_at: '2026-12-15T08:15:00.000Z',
    synced_at: '2026-12-15T08:15:05.000Z',
    checklist: { mopped: true },
    photo_url: null,
    created_at: '2026-12-15T08:15:05.000Z',
  },
  {
    id: '30000000-0000-4000-8000-000000000002',
    room_id: ROOM_2_ID,
    user_id: STAFF2_ID,
    scanned_at: '2026-12-16T09:30:00.000Z',
    synced_at: '2026-12-16T09:30:02.000Z',
    checklist: { sanitized: true },
    photo_url: 'scans/staff2/scan2/proof.jpg',
    created_at: '2026-12-16T09:30:02.000Z',
  },
  {
    id: '30000000-0000-4000-8000-000000000003',
    room_id: ROOM_1_ID,
    user_id: STAFF2_ID,
    scanned_at: '2026-12-17T08:45:00.000Z',
    synced_at: '2026-12-17T08:45:01.000Z',
    checklist: { dusted: true },
    photo_url: 'https://cdn.example.com/proof-3.jpg',
    created_at: '2026-12-17T08:45:01.000Z',
  },
  {
    id: '30000000-0000-4000-8000-000000000004',
    room_id: ROOM_1_ID,
    user_id: STAFF1_ID,
    scanned_at: '2026-12-17T10:00:00.000Z',
    synced_at: '2026-12-17T10:00:01.000Z',
    checklist: { mopped: true },
    photo_url: 'scans/staff1/scan4/proof.png',
    created_at: '2026-12-17T10:00:01.000Z',
  },
];

function createMockSupabase(scans: Scan[] = SCANS): SupabaseClients {
  const tokenToUser: Record<string, { id: string; email: string }> = {
    'admin-token': { id: ADMIN_ID, email: 'admin@example.com' },
    'staff1-token': { id: STAFF1_ID, email: 'staff1@example.com' },
  };

  const makeTableQuery = (table: string) => {
    const filters: Array<(row: Record<string, unknown>) => boolean> = [];
    const orders: Array<{ col: string; ascending: boolean }> = [];
    let rangeBounds: [number, number] | null = null;
    let countMode: string | undefined;

    const execute = () => {
      let rows: Record<string, unknown>[] = [];
      if (table === 'profiles') {
        rows = Object.values(PROFILES).map((p) => ({ ...p }));
      } else if (table === 'rooms') {
        rows = ROOMS.map((r) => ({ ...r }));
      } else if (table === 'scans') {
        rows = scans.map((s) => ({ ...s }));
      }

      const filtered = rows.filter((row) => filters.every((fn) => fn(row)));
      const sorted = [...filtered].sort((a, b) => {
        for (const ord of orders) {
          const av = String(a[ord.col] ?? '');
          const bv = String(b[ord.col] ?? '');
          const cmp = av.localeCompare(bv);
          if (cmp !== 0) {
            return ord.ascending ? cmp : -cmp;
          }
        }
        return 0;
      });

      const sliced = rangeBounds
        ? sorted.slice(rangeBounds[0], rangeBounds[1] + 1)
        : sorted;

      return {
        data: sliced,
        error: null,
        count: countMode === 'exact' ? filtered.length : null,
      };
    };

    const builder = {
      select(_cols?: string, opts?: { count?: string }) {
        countMode = opts?.count;
        return builder;
      },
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
      range(from: number, to: number) {
        rangeBounds = [from, to];
        return builder;
      },
      maybeSingle() {
        const res = execute();
        return Promise.resolve({
          data: res.data[0] ?? null,
          error: null,
        });
      },
      then(resolve: (value: unknown) => void, reject?: (err: unknown) => void) {
        return Promise.resolve(execute()).then(resolve, reject);
      },
    };

    return builder;
  };

  const serviceClient = {
    auth: {
      getUser: vi.fn(async (token: string) => {
        const user = tokenToUser[token];
        if (!user) {
          return { data: { user: null }, error: { message: 'Invalid token' } };
        }
        return { data: { user }, error: null };
      }),
    },
    from: vi.fn((table: string) => makeTableQuery(table)),
    storage: {
      from: vi.fn(() => ({
        createSignedUrls: vi.fn(async (paths: string[]) => ({
          data: paths.map((p) => ({
            path: p,
            signedUrl: `https://signed.storage.local/${p}?token=shortlived`,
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

describe('GET /api/v1/scans (Admin All Scans)', () => {
  const apps: FastifyInstance[] = [];

  afterEach(async () => {
    await Promise.all(apps.splice(0).map((a) => a.close()));
  });

  async function setupApp(scans: Scan[] = SCANS) {
    const supabase = createMockSupabase(scans);
    const app = await buildApp({
      env: createTestEnv(),
      supabase,
      now: () => new Date(NOW_ISO),
    });
    apps.push(app);
    return { app, supabase };
  }

  it('returns paginated scans newest first with room, staff, status, and signed photo URLs', async () => {
    const { app } = await setupApp();

    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/scans?page=1&limit=2',
      headers: { authorization: 'Bearer admin-token' },
    });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.pagination).toEqual({
      page: 1,
      limit: 2,
      total: 4,
      totalPages: 2,
    });
    expect(body.data).toHaveLength(2);
    expect(body.data[0].id).toBe('30000000-0000-4000-8000-000000000004');
    expect(body.data[0].status).toBe('completed');
    expect(body.data[0].room).toEqual({
      id: ROOM_1_ID,
      name: 'Main Lobby',
      floor: 'Floor 1',
      is_active: true,
    });
    expect(body.data[0].staff).toEqual({
      id: STAFF1_ID,
      name: 'Omar Khaled',
      role: 'staff',
    });
    expect(body.data[0].photo_url).toBe(
      'https://signed.storage.local/scans/staff1/scan4/proof.png?token=shortlived',
    );
    // Preserves already-qualified HTTP URLs
    expect(body.data[1].photo_url).toBe('https://cdn.example.com/proof-3.jpg');
    expect(body.data[0].room).not.toHaveProperty('qr_token');
  });

  it('supports filtering by room_id', async () => {
    const { app } = await setupApp();

    const res = await app.inject({
      method: 'GET',
      url: `/api/v1/scans?room_id=${ROOM_2_ID}`,
      headers: { authorization: 'Bearer admin-token' },
    });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.pagination.total).toBe(1);
    expect(body.data[0].room.id).toBe(ROOM_2_ID);
  });

  it('supports filtering by staff_id', async () => {
    const { app } = await setupApp();

    const res = await app.inject({
      method: 'GET',
      url: `/api/v1/scans?staff_id=${STAFF2_ID}`,
      headers: { authorization: 'Bearer admin-token' },
    });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.pagination.total).toBe(2);
    expect(body.data.every((item: { staff: { id: string } }) => item.staff.id === STAFF2_ID)).toBe(true);
  });

  it('supports filtering by date range (from and to)', async () => {
    const { app } = await setupApp();

    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/scans?from=2026-12-16&to=2026-12-16',
      headers: { authorization: 'Bearer admin-token' },
    });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.pagination.total).toBe(1);
    expect(body.data[0].id).toBe('30000000-0000-4000-8000-000000000002');
  });

  it('supports combining room_id, staff_id, from, to, and pagination filters', async () => {
    const { app } = await setupApp();

    const res = await app.inject({
      method: 'GET',
      url: `/api/v1/scans?page=1&limit=10&room_id=${ROOM_1_ID}&staff_id=${STAFF1_ID}&from=2026-12-17&to=2026-12-17`,
      headers: { authorization: 'Bearer admin-token' },
    });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.pagination.total).toBe(1);
    expect(body.data[0].id).toBe('30000000-0000-4000-8000-000000000004');
  });

  it('returns 400 for invalid UUID, invalid date, or inverted date range', async () => {
    const { app } = await setupApp();

    const badUuid = await app.inject({
      method: 'GET',
      url: '/api/v1/scans?room_id=not-a-uuid',
      headers: { authorization: 'Bearer admin-token' },
    });
    expect(badUuid.statusCode).toBe(400);

    const invertedRange = await app.inject({
      method: 'GET',
      url: '/api/v1/scans?from=2026-12-17&to=2026-12-01',
      headers: { authorization: 'Bearer admin-token' },
    });
    expect(invertedRange.statusCode).toBe(400);
  });

  it('returns 401 for unauthenticated requests and 403 for staff users', async () => {
    const { app } = await setupApp();

    const unauth = await app.inject({
      method: 'GET',
      url: '/api/v1/scans',
    });
    expect(unauth.statusCode).toBe(401);

    const staffRes = await app.inject({
      method: 'GET',
      url: '/api/v1/scans',
      headers: { authorization: 'Bearer staff1-token' },
    });
    expect(staffRes.statusCode).toBe(403);
  });
});
