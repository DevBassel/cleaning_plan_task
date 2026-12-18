import type { FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildApp } from '../src/app.js';
import type {
  SupabaseClients,
  TypedSupabaseClient,
} from '../src/config/supabase.js';
import type {
  CleaningSchedule,
  Profile,
  Room,
  Scan,
} from '../src/types/database.js';
import { createTestEnv } from './helpers.js';

const ADMIN_ID = '22222222-2222-4222-8222-222222222222';
const STAFF1_ID = '11111111-1111-4111-8111-111111111111';
const STAFF2_ID = '33333333-3333-4333-8333-333333333333';

const ROOM_1_ID = '10000000-0000-4000-8000-000000000001';
const ROOM_2_ID = '10000000-0000-4000-8000-000000000002';
const ROOM_INACTIVE_ID = '10000000-0000-4000-8000-000000000003';
const NONEXISTENT_ROOM_ID = '99999999-9999-4999-8999-999999999999';

const NOW_ISO = '2026-12-17T10:30:00.000Z';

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

interface InMemoryStore {
  rooms: Room[];
  schedules: CleaningSchedule[];
  scans: Pick<Scan, 'id' | 'room_id' | 'user_id' | 'scanned_at'>[];
  nextQrTokens: string[];
  failNextInsertWithCollision: number;
  failNextUpdateWithCollision: number;
  queryCount: number;
  rpcCalls: string[];
  lastInsertPayload: Record<string, unknown> | null;
  lastUpdatePayload: Record<string, unknown> | null;
}

function createInitialStore(): InMemoryStore {
  return {
    rooms: [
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
      {
        id: ROOM_INACTIVE_ID,
        name: 'Archived Room',
        floor: 'Floor 3',
        qr_token: 'cccccccccccccccccccccccccccccccccccccccccccccccc',
        is_active: false,
        created_at: NOW_ISO,
        updated_at: NOW_ISO,
      },
    ],
    schedules: [
      {
        id: '20000000-0000-4000-8000-000000000001',
        room_id: ROOM_1_ID,
        assigned_to: STAFF1_ID,
        frequency: 'daily',
        window_start: '08:00:00',
        window_end: '09:00:00',
        start_date: '2026-12-01',
        is_active: true,
        created_at: NOW_ISO,
        updated_at: NOW_ISO,
      },
      {
        id: '20000000-0000-4000-8000-000000000002',
        room_id: ROOM_1_ID,
        assigned_to: STAFF1_ID,
        frequency: 'daily',
        window_start: '14:00:00',
        window_end: '15:00:00',
        start_date: '2026-12-01',
        is_active: true,
        created_at: NOW_ISO,
        updated_at: NOW_ISO,
      },
      // Inactive schedule for staff1 on ROOM_2 -> must be excluded
      {
        id: '20000000-0000-4000-8000-000000000003',
        room_id: ROOM_2_ID,
        assigned_to: STAFF1_ID,
        frequency: 'daily',
        window_start: '09:00:00',
        window_end: '10:00:00',
        start_date: '2026-12-01',
        is_active: false,
        created_at: NOW_ISO,
        updated_at: NOW_ISO,
      },
      // Active schedule for staff1 on inactive room -> room must be excluded
      {
        id: '20000000-0000-4000-8000-000000000004',
        room_id: ROOM_INACTIVE_ID,
        assigned_to: STAFF1_ID,
        frequency: 'daily',
        window_start: '09:00:00',
        window_end: '10:00:00',
        start_date: '2026-12-01',
        is_active: true,
        created_at: NOW_ISO,
        updated_at: NOW_ISO,
      },
      // Active schedule for staff2 on ROOM_2 -> staff1 must not see it
      {
        id: '20000000-0000-4000-8000-000000000005',
        room_id: ROOM_2_ID,
        assigned_to: STAFF2_ID,
        frequency: 'daily',
        window_start: '09:00:00',
        window_end: '10:00:00',
        start_date: '2026-12-01',
        is_active: true,
        created_at: NOW_ISO,
        updated_at: NOW_ISO,
      },
    ],
    scans: [
      // Staff1 completed morning window of ROOM_1 today
      {
        id: '30000000-0000-4000-8000-000000000001',
        room_id: ROOM_1_ID,
        user_id: STAFF1_ID,
        scanned_at: '2026-12-17T08:25:00.000Z',
      },
    ],
    nextQrTokens: [
      'dddddddddddddddddddddddddddddddddddddddddddddddd',
      'eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee',
      'ffffffffffffffffffffffffffffffffffffffffffffffff',
    ],
    failNextInsertWithCollision: 0,
    failNextUpdateWithCollision: 0,
    queryCount: 0,
    rpcCalls: [],
    lastInsertPayload: null,
    lastUpdatePayload: null,
  };
}

function projectRow<T extends Record<string, unknown>>(
  row: T,
  columns: string,
): Record<string, unknown> {
  const cols = columns.split(',').map((c) => c.trim());
  const out: Record<string, unknown> = {};
  for (const col of cols) {
    if (col in row) {
      out[col] = row[col];
    }
  }
  return out;
}

function createRoomsMockSupabase(store: InMemoryStore): SupabaseClients {
  const tokenToUserId: Record<string, string> = {
    'admin-token': ADMIN_ID,
    'staff1-token': STAFF1_ID,
    'staff2-token': STAFF2_ID,
  };

  function makeSelectBuilder(
    rows: Record<string, unknown>[],
    columns: string,
    includeCount: boolean,
  ) {
    const filters: Array<(row: Record<string, unknown>) => boolean> = [];
    const orders: Array<{ column: string; ascending: boolean }> = [];
    let rangeBounds: [number, number] | null = null;

    const execute = () => {
      store.queryCount += 1;
      let filtered = rows.filter((row) => filters.every((fn) => fn(row)));
      for (let i = orders.length - 1; i >= 0; i -= 1) {
        const ord = orders[i]!;
        filtered = [...filtered].sort((a, b) => {
          const av = String(a[ord.column] ?? '');
          const bv = String(b[ord.column] ?? '');
          return ord.ascending ? av.localeCompare(bv) : bv.localeCompare(av);
        });
      }
      const total = filtered.length;
      if (rangeBounds) {
        filtered = filtered.slice(rangeBounds[0], rangeBounds[1] + 1);
      }
      return {
        data: filtered.map((r) => projectRow(r, columns)),
        error: null,
        count: includeCount ? total : null,
      };
    };

    const builder = {
      eq(col: string, val: unknown) {
        filters.push((r) => r[col] === val);
        return builder;
      },
      in(col: string, vals: unknown[]) {
        filters.push((r) => vals.includes(r[col]));
        return builder;
      },
      gte(col: string, val: string) {
        filters.push((r) => String(r[col]) >= val);
        return builder;
      },
      lt(col: string, val: string) {
        filters.push((r) => String(r[col]) < val);
        return builder;
      },
      order(col: string, opts?: { ascending?: boolean }) {
        orders.push({ column: col, ascending: opts?.ascending ?? true });
        return builder;
      },
      range(from: number, to: number) {
        rangeBounds = [from, to];
        return Promise.resolve(execute());
      },
      maybeSingle() {
        const res = execute();
        return Promise.resolve({
          data: res.data[0] ?? null,
          error: null,
        });
      },
      then<TResult1 = unknown, TResult2 = never>(
        onfulfilled?: ((value: ReturnType<typeof execute>) => TResult1 | PromiseLike<TResult1>) | null,
        onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
      ) {
        return Promise.resolve(execute()).then(onfulfilled, onrejected);
      },
    };

    return builder;
  }

  const serviceClient = {
    rpc: vi.fn(async (fnName: string) => {
      store.rpcCalls.push(fnName);
      if (fnName === 'generate_qr_token') {
        const token = store.nextQrTokens.shift() ?? '1234567890abcdef1234567890abcdef1234567890abcdef';
        return { data: token, error: null };
      }
      return { data: null, error: { code: '42883', message: 'Unknown rpc' } };
    }),
    from: vi.fn((table: string) => {
      if (table === 'rooms') {
        return {
          select(columns: string, opts?: { count?: 'exact' }) {
            return makeSelectBuilder(
              store.rooms as unknown as Record<string, unknown>[],
              columns,
              opts?.count === 'exact',
            );
          },
          insert(payload: Record<string, unknown>) {
            store.lastInsertPayload = payload;
            return {
              select(columns: string) {
                return {
                  async single() {
                    store.queryCount += 1;
                    if (store.failNextInsertWithCollision > 0) {
                      store.failNextInsertWithCollision -= 1;
                      return {
                        data: null,
                        error: {
                          code: '23505',
                          message:
                            'duplicate key value violates unique constraint "rooms_qr_token_key"',
                        },
                      };
                    }
                    const newRoom: Room = {
                      id: '10000000-0000-4000-8000-000000000099',
                      name: String(payload.name),
                      floor: String(payload.floor),
                      qr_token:
                        store.nextQrTokens.shift() ??
                        '999999999999999999999999999999999999999999999999',
                      is_active: true,
                      created_at: NOW_ISO,
                      updated_at: NOW_ISO,
                    };
                    store.rooms.push(newRoom);
                    return {
                      data: projectRow(
                        newRoom as unknown as Record<string, unknown>,
                        columns,
                      ),
                      error: null,
                    };
                  },
                };
              },
            };
          },
          update(payload: Record<string, unknown>) {
            store.lastUpdatePayload = payload;
            return {
              eq(_col: string, id: string) {
                return {
                  select(columns: string) {
                    return {
                      async maybeSingle() {
                        store.queryCount += 1;
                        if (store.failNextUpdateWithCollision > 0) {
                          store.failNextUpdateWithCollision -= 1;
                          return {
                            data: null,
                            error: {
                              code: '23505',
                              message:
                                'duplicate key value violates unique constraint "rooms_qr_token_key"',
                            },
                          };
                        }
                        const idx = store.rooms.findIndex((r) => r.id === id);
                        if (idx === -1) {
                          return { data: null, error: null };
                        }
                        const updated: Room = {
                          ...store.rooms[idx]!,
                          ...payload,
                          updated_at: '2026-12-17T11:00:00.000Z',
                        };
                        store.rooms[idx] = updated;
                        return {
                          data: projectRow(
                            updated as unknown as Record<string, unknown>,
                            columns,
                          ),
                          error: null,
                        };
                      },
                    };
                  },
                };
              },
            };
          },
        };
      }

      if (table === 'cleaning_schedules') {
        return {
          select(columns: string) {
            return makeSelectBuilder(
              store.schedules as unknown as Record<string, unknown>[],
              columns,
              false,
            );
          },
        };
      }

      if (table === 'scans') {
        return {
          select(columns: string) {
            return makeSelectBuilder(
              store.scans as unknown as Record<string, unknown>[],
              columns,
              false,
            );
          },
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
            return { data: { user: null }, error: { message: 'Invalid JWT', status: 401 } };
          }
          return {
            data: {
              user: {
                id: userId,
                email: `${userId}@orderking.local`,
              },
            },
            error: null,
          };
        }),
      },
      from: vi.fn((table: string) => {
        if (table !== 'profiles') {
          throw new Error(`Unexpected userClient table: ${table}`);
        }
        return {
          select: () => ({
            eq: (_col: string, id: string) => ({
              maybeSingle: async () => ({
                data: PROFILES[id] ?? null,
                error: null,
              }),
            }),
          }),
        };
      }),
    } as unknown as TypedSupabaseClient;
  }

  return {
    serviceClient,
    createAuthClient: vi.fn(() => serviceClient),
    createUserClient: vi.fn(createUserClient),
    checkDatabaseConnection: vi.fn(async () => true),
  };
}

describe('Rooms API (Phase 4)', () => {
  const apps: FastifyInstance[] = [];

  afterEach(async () => {
    while (apps.length > 0) {
      await apps.pop()?.close();
    }
  });

  async function setup(store = createInitialStore()) {
    const supabase = createRoomsMockSupabase(store);
    const app = await buildApp({
      env: createTestEnv(),
      supabase,
      now: () => new Date(NOW_ISO),
      timeZone: 'UTC',
    });
    apps.push(app);
    return { app, store };
  }

  describe('GET /api/v1/rooms (admin only)', () => {
    it('rejects unauthenticated requests and staff accounts', async () => {
      const { app } = await setup();

      const unauth = await app.inject({ method: 'GET', url: '/api/v1/rooms' });
      expect(unauth.statusCode).toBe(401);

      const staff = await app.inject({
        method: 'GET',
        url: '/api/v1/rooms',
        headers: { authorization: 'Bearer staff1-token' },
      });
      expect(staff.statusCode).toBe(403);
    });

    it('allows admin to list all rooms with qr_token, filters, and pagination', async () => {
      const { app } = await setup();

      const allRes = await app.inject({
        method: 'GET',
        url: '/api/v1/rooms?page=1&limit=2',
        headers: { authorization: 'Bearer admin-token' },
      });
      expect(allRes.statusCode).toBe(200);
      const allBody = allRes.json();
      expect(allBody.data).toHaveLength(2);
      expect(allBody.data[0].qr_token).toMatch(/^[a-f0-9]{48}$/);
      expect(allBody.pagination).toEqual({
        page: 1,
        limit: 2,
        total: 3,
        totalPages: 2,
      });

      const filteredRes = await app.inject({
        method: 'GET',
        url: '/api/v1/rooms?floor=Floor%201&is_active=true',
        headers: { authorization: 'Bearer admin-token' },
      });
      expect(filteredRes.statusCode).toBe(200);
      const filteredBody = filteredRes.json();
      expect(filteredBody.data).toHaveLength(1);
      expect(filteredBody.data[0].id).toBe(ROOM_1_ID);
    });

    it('searches rooms by name, floor, and ID with server-side pagination and filters', async () => {
      const { app } = await setup();

      const byName = await app.inject({
        method: 'GET',
        url: '/api/v1/rooms?search=LOBBY',
        headers: { authorization: 'Bearer admin-token' },
      });
      expect(byName.statusCode).toBe(200);
      expect(
        byName.json().data.map((item: { id: string }) => item.id),
      ).toEqual([ROOM_1_ID]);

      const byFloor = await app.inject({
        method: 'GET',
        url: '/api/v1/rooms?search=Floor%202',
        headers: { authorization: 'Bearer admin-token' },
      });
      expect(byFloor.statusCode).toBe(200);
      expect(
        byFloor.json().data.map((item: { id: string }) => item.id),
      ).toEqual([ROOM_2_ID]);

      const byId = await app.inject({
        method: 'GET',
        url: `/api/v1/rooms?search=${ROOM_INACTIVE_ID.slice(-8)}`,
        headers: { authorization: 'Bearer admin-token' },
      });
      expect(byId.statusCode).toBe(200);
      expect(
        byId.json().data.map((item: { id: string }) => item.id),
      ).toEqual([ROOM_INACTIVE_ID]);

      const paged = await app.inject({
        method: 'GET',
        url: '/api/v1/rooms?search=room&page=2&limit=1',
        headers: { authorization: 'Bearer admin-token' },
      });
      expect(paged.statusCode).toBe(200);
      expect(paged.json().data.map((item: { id: string }) => item.id)).toEqual([
        ROOM_INACTIVE_ID,
      ]);
      expect(paged.json().pagination).toEqual({
        page: 2,
        limit: 1,
        total: 2,
        totalPages: 2,
      });

      const combined = await app.inject({
        method: 'GET',
        url: '/api/v1/rooms?search=room&is_active=true',
        headers: { authorization: 'Bearer admin-token' },
      });
      expect(combined.statusCode).toBe(200);
      expect(
        combined.json().data.map((item: { id: string }) => item.id),
      ).toEqual([ROOM_2_ID]);
    });

    it('rejects overly long search queries', async () => {
      const { app } = await setup();

      const res = await app.inject({
        method: 'GET',
        url: `/api/v1/rooms?search=${'a'.repeat(121)}`,
        headers: { authorization: 'Bearer admin-token' },
      });
      expect(res.statusCode).toBe(400);
    });
  });

  describe('GET /api/v1/rooms/my (authenticated staff)', () => {
    it('returns only assigned active rooms, excludes inactive rooms/schedules, omits qr_token, and avoids N+1', async () => {
      const { app, store } = await setup();

      const res = await app.inject({
        method: 'GET',
        url: '/api/v1/rooms/my',
        headers: { authorization: 'Bearer staff1-token' },
      });

      expect(res.statusCode).toBe(200);
      const body = res.json();

      // Only ROOM_1 is active with active schedules for staff1
      expect(body.data).toHaveLength(1);
      const room = body.data[0];
      expect(room.id).toBe(ROOM_1_ID);
      expect(room.qr_token).toBeUndefined();
      expect(room.today_status).toBe('due'); // morning completed, afternoon due at 10:30
      expect(room.schedules).toHaveLength(2);
      expect(room.schedules[0].today_status).toBe('completed');
      expect(room.schedules[1].today_status).toBe('due');

      // Exactly 3 flat queries (schedules, rooms, today's scans) — zero N+1
      expect(store.queryCount).toBe(3);
    });

    it('rejects user_id query parameters and blocks admin role', async () => {
      const { app } = await setup();

      const spoof = await app.inject({
        method: 'GET',
        url: `/api/v1/rooms/my?user_id=${STAFF2_ID}`,
        headers: { authorization: 'Bearer staff1-token' },
      });
      expect(spoof.statusCode).toBe(400);

      const adminRes = await app.inject({
        method: 'GET',
        url: '/api/v1/rooms/my',
        headers: { authorization: 'Bearer admin-token' },
      });
      expect(adminRes.statusCode).toBe(403);
    });

    it('computes overdue status when staff2 missed morning window', async () => {
      const { app } = await setup();

      const res = await app.inject({
        method: 'GET',
        url: '/api/v1/rooms/my',
        headers: { authorization: 'Bearer staff2-token' },
      });

      expect(res.statusCode).toBe(200);
      const body = res.json();
      expect(body.data).toHaveLength(1);
      expect(body.data[0].id).toBe(ROOM_2_ID);
      expect(body.data[0].today_status).toBe('overdue');
      expect(body.data[0].qr_token).toBeUndefined();
    });
  });

  describe('POST /api/v1/rooms (admin only)', () => {
    it('creates a room with generated unique QR token and retries on collision', async () => {
      const store = createInitialStore();
      store.failNextInsertWithCollision = 1;
      const { app } = await setup(store);

      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/rooms',
        headers: { authorization: 'Bearer admin-token' },
        payload: { name: 'Server Room', floor: 'Floor 4' },
      });

      expect(res.statusCode).toBe(201);
      const body = res.json();
      expect(body.room.name).toBe('Server Room');
      expect(body.room.floor).toBe('Floor 4');
      expect(body.room.qr_token).toMatch(/^[a-f0-9]{48}$/);
      // qr_token must NOT be passed in insert payload (generated by DB default)
      expect(store.lastInsertPayload).toEqual({
        name: 'Server Room',
        floor: 'Floor 4',
      });
    });

    it('rejects client-supplied qr_token and blocks staff', async () => {
      const { app } = await setup();

      const clientQr = await app.inject({
        method: 'POST',
        url: '/api/v1/rooms',
        headers: { authorization: 'Bearer admin-token' },
        payload: {
          name: 'Injected Room',
          floor: 'Floor 1',
          qr_token: 'client_supplied_token_1234567890',
        },
      });
      expect(clientQr.statusCode).toBe(400);

      const staffRes = await app.inject({
        method: 'POST',
        url: '/api/v1/rooms',
        headers: { authorization: 'Bearer staff1-token' },
        payload: { name: 'Staff Room', floor: 'Floor 1' },
      });
      expect(staffRes.statusCode).toBe(403);
    });
  });

  describe('PATCH /api/v1/rooms/:id (admin only)', () => {
    it('updates room fields without regenerating QR token automatically', async () => {
      const { app, store } = await setup();
      const originalToken = store.rooms[0]!.qr_token;

      const res = await app.inject({
        method: 'PATCH',
        url: `/api/v1/rooms/${ROOM_1_ID}`,
        headers: { authorization: 'Bearer admin-token' },
        payload: { name: 'Main Lobby East', is_active: false },
      });

      expect(res.statusCode).toBe(200);
      const body = res.json();
      expect(body.room.name).toBe('Main Lobby East');
      expect(body.room.is_active).toBe(false);
      expect(body.room.qr_token).toBe(originalToken);
      expect(store.rpcCalls).toHaveLength(0);
      expect(store.lastUpdatePayload).not.toHaveProperty('qr_token');
    });

    it('regenerates QR token only when regenerateQr: true is explicitly passed (with collision retry)', async () => {
      const store = createInitialStore();
      store.failNextUpdateWithCollision = 1;
      const originalToken = store.rooms[0]!.qr_token;
      const { app } = await setup(store);

      const res = await app.inject({
        method: 'PATCH',
        url: `/api/v1/rooms/${ROOM_1_ID}`,
        headers: { authorization: 'Bearer admin-token' },
        payload: { regenerateQr: true },
      });

      expect(res.statusCode).toBe(200);
      const body = res.json();
      expect(body.room.qr_token).not.toBe(originalToken);
      expect(store.rpcCalls).toEqual(['generate_qr_token', 'generate_qr_token']);
    });

    it('returns 404 for nonexistent room and rejects direct qr_token field', async () => {
      const { app } = await setup();

      const missing = await app.inject({
        method: 'PATCH',
        url: `/api/v1/rooms/${NONEXISTENT_ROOM_ID}`,
        headers: { authorization: 'Bearer admin-token' },
        payload: { name: 'Ghost Room' },
      });
      expect(missing.statusCode).toBe(404);

      const injected = await app.inject({
        method: 'PATCH',
        url: `/api/v1/rooms/${ROOM_1_ID}`,
        headers: { authorization: 'Bearer admin-token' },
        payload: { qr_token: 'manual_token_1234567890abcdef' },
      });
      expect(injected.statusCode).toBe(400);
    });
  });
});
