import type { FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildApp } from '../src/app.js';
import type {
  SupabaseClients,
  TypedSupabaseClient,
} from '../src/config/supabase.js';
import type { Profile } from '../src/types/database.js';
import { createTestEnv } from './helpers.js';

const ADMIN_ID = '22222222-2222-4222-8222-222222222222';
const STAFF1_ID = '11111111-1111-4111-8111-111111111111';
const STAFF2_ID = '33333333-3333-4333-8333-333333333333';
const STAFF3_ID = '55555555-5555-4555-8555-555555555555';

const NOW_ISO = '2026-12-17T10:00:00.000Z';

const PROFILES: Profile[] = [
  {
    id: ADMIN_ID,
    name: 'Amina Hassan',
    role: 'admin',
    created_at: NOW_ISO,
    updated_at: NOW_ISO,
  },
  {
    id: STAFF1_ID,
    name: 'Omar Khaled',
    role: 'staff',
    created_at: NOW_ISO,
    updated_at: NOW_ISO,
  },
  {
    id: STAFF2_ID,
    name: 'Nadia Samir',
    role: 'staff',
    created_at: NOW_ISO,
    updated_at: NOW_ISO,
  },
  {
    id: STAFF3_ID,
    name: 'Karim Omar',
    role: 'staff',
    created_at: NOW_ISO,
    updated_at: NOW_ISO,
  },
];

const AUTH_USERS = [
  { id: ADMIN_ID, email: 'admin@orderking.local' },
  { id: STAFF1_ID, email: 'omar.khaled@orderking.local' },
  { id: STAFF2_ID, email: 'nadia.samir@orderking.local' },
  { id: STAFF3_ID, email: 'karim@orderking.local' },
];

function createStaffMockSupabase(options?: {
  profilesError?: { code?: string; message?: string };
  authError?: { status?: number; message?: string };
}): SupabaseClients {
  const tokenToUserId: Record<string, string> = {
    'admin-token': ADMIN_ID,
    'staff1-token': STAFF1_ID,
  };

  const profilesById = new Map(PROFILES.map((p) => [p.id, p]));

  function makeSelect(rows: Record<string, unknown>[]) {
    const filters: Array<(row: Record<string, unknown>) => boolean> = [];
    const orders: Array<{ col: string; ascending: boolean }> = [];

    const execute = () => {
      if (options?.profilesError) {
        return { data: null, error: options.profilesError };
      }

      const filtered = rows.filter((row) => filters.every((fn) => fn(row)));
      if (orders.length > 0) {
        filtered.sort((a, b) => {
          for (const order of orders) {
            const cmp = String(a[order.col] ?? '').localeCompare(
              String(b[order.col] ?? ''),
            );
            if (cmp !== 0) {
              return order.ascending ? cmp : -cmp;
            }
          }
          return 0;
        });
      }
      return { data: filtered, error: null };
    };

    const builder = {
      eq(col: string, val: unknown) {
        filters.push((r) => r[col] === val);
        return builder;
      },
      order(col: string, opts?: { ascending?: boolean }) {
        orders.push({ col, ascending: opts?.ascending !== false });
        return builder;
      },
      then<TResult1 = unknown, TResult2 = never>(
        onfulfilled?:
          | ((value: ReturnType<typeof execute>) => TResult1 | PromiseLike<TResult1>)
          | null,
        onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
      ) {
        return Promise.resolve(execute()).then(onfulfilled, onrejected);
      },
    };
    return builder;
  }

  const serviceClient = {
    auth: {
      admin: {
        listUsers: vi.fn(async () => {
          if (options?.authError) {
            return { data: null, error: options.authError };
          }
          return { data: { users: AUTH_USERS }, error: null };
        }),
      },
    },
    from: vi.fn((table: string) => {
      if (table === 'profiles') {
        return {
          select: () =>
            makeSelect(PROFILES as unknown as Record<string, unknown>[]),
        };
      }
      throw new Error(`Unexpected table: ${table}`);
    }),
  } as unknown as TypedSupabaseClient;

  function createUserClient(accessToken: string): TypedSupabaseClient {
    const userId = tokenToUserId[accessToken];
    return {
      auth: {
        getUser: vi.fn(async () => {
          if (!userId) {
            return {
              data: { user: null },
              error: { message: 'Invalid JWT', status: 401 },
            };
          }
          const matched = AUTH_USERS.find((u) => u.id === userId);
          return {
            data: { user: { id: userId, email: matched?.email ?? '' } },
            error: null,
          };
        }),
      },
      from: vi.fn(() => ({
        select: () => ({
          eq: (_col: string, id: string) => ({
            maybeSingle: async () => ({
              data: profilesById.get(id) ?? null,
              error: null,
            }),
          }),
        }),
      })),
    } as unknown as TypedSupabaseClient;
  }

  return {
    serviceClient,
    createAuthClient: vi.fn(() => serviceClient),
    createUserClient: vi.fn(createUserClient),
    checkDatabaseConnection: vi.fn(async () => true),
  };
}

describe('GET /api/v1/staff (admin only)', () => {
  const apps: FastifyInstance[] = [];

  afterEach(async () => {
    while (apps.length > 0) {
      await apps.pop()?.close();
    }
  });

  async function setup(options?: Parameters<typeof createStaffMockSupabase>[0]) {
    const supabase = createStaffMockSupabase(options);
    const app = await buildApp({
      env: createTestEnv(),
      supabase,
      now: () => new Date(NOW_ISO),
    });
    apps.push(app);
    return { app };
  }

  it('lists staff accounts with emails and excludes admin accounts', async () => {
    const { app } = await setup();

    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/staff',
      headers: { authorization: 'Bearer admin-token' },
    });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.pagination).toEqual({
      page: 1,
      limit: 20,
      total: 3,
      totalPages: 1,
    });
    expect(body.data.map((item: { id: string }) => item.id)).toEqual([
      STAFF3_ID,
      STAFF2_ID,
      STAFF1_ID,
    ]);
    expect(body.data.every((item: { role: string }) => item.role === 'staff')).toBe(
      true,
    );
    expect(body.data[2]).toMatchObject({
      id: STAFF1_ID,
      name: 'Omar Khaled',
      email: 'omar.khaled@orderking.local',
      role: 'staff',
    });
  });

  it('searches staff by name, email, and id with prefix matches ranked first', async () => {
    const { app } = await setup();

    const byName = await app.inject({
      method: 'GET',
      url: '/api/v1/staff?search=omar',
      headers: { authorization: 'Bearer admin-token' },
    });
    expect(byName.statusCode).toBe(200);
    // "Omar Khaled" starts with "omar" (rank 1), "Karim Omar" contains "omar" (rank 2)
    expect(byName.json().data.map((item: { id: string }) => item.id)).toEqual([
      STAFF1_ID,
      STAFF3_ID,
    ]);

    const byEmail = await app.inject({
      method: 'GET',
      url: '/api/v1/staff?search=NADIA.SAMIR@',
      headers: { authorization: 'Bearer admin-token' },
    });
    expect(byEmail.statusCode).toBe(200);
    expect(byEmail.json().data.map((item: { id: string }) => item.id)).toEqual([
      STAFF2_ID,
    ]);

    const byId = await app.inject({
      method: 'GET',
      url: `/api/v1/staff?search=${STAFF3_ID.slice(0, 8)}`,
      headers: { authorization: 'Bearer admin-token' },
    });
    expect(byId.statusCode).toBe(200);
    expect(byId.json().data.map((item: { id: string }) => item.id)).toEqual([
      STAFF3_ID,
    ]);
  });

  it('supports pagination and rejects unauthorized or invalid requests', async () => {
    const { app } = await setup();

    const paged = await app.inject({
      method: 'GET',
      url: '/api/v1/staff?page=2&limit=2',
      headers: { authorization: 'Bearer admin-token' },
    });
    expect(paged.statusCode).toBe(200);
    expect(paged.json().pagination).toEqual({
      page: 2,
      limit: 2,
      total: 3,
      totalPages: 2,
    });
    expect(paged.json().data).toHaveLength(1);

    const unauth = await app.inject({
      method: 'GET',
      url: '/api/v1/staff',
    });
    expect(unauth.statusCode).toBe(401);

    const staffCaller = await app.inject({
      method: 'GET',
      url: '/api/v1/staff',
      headers: { authorization: 'Bearer staff1-token' },
    });
    expect(staffCaller.statusCode).toBe(403);

    const badParam = await app.inject({
      method: 'GET',
      url: '/api/v1/staff?role=admin',
      headers: { authorization: 'Bearer admin-token' },
    });
    expect(badParam.statusCode).toBe(400);
  });

  it('returns 503 when profiles query or auth directory fails', async () => {
    const { app: dbDownApp } = await setup({
      profilesError: { code: '08006', message: 'connection lost' },
    });
    const dbRes = await dbDownApp.inject({
      method: 'GET',
      url: '/api/v1/staff',
      headers: { authorization: 'Bearer admin-token' },
    });
    expect(dbRes.statusCode).toBe(503);

    const { app: authDownApp } = await setup({
      authError: { status: 500, message: 'upstream auth down' },
    });
    const authRes = await authDownApp.inject({
      method: 'GET',
      url: '/api/v1/staff',
      headers: { authorization: 'Bearer admin-token' },
    });
    expect(authRes.statusCode).toBe(503);
  });
});
