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
} from '../src/types/database.js';
import { createTestEnv } from './helpers.js';

const ADMIN_ID = '22222222-2222-4222-8222-222222222222';
const STAFF1_ID = '11111111-1111-4111-8111-111111111111';
const STAFF2_ID = '33333333-3333-4333-8333-333333333333';
const STAFF3_ID = '55555555-5555-4555-8555-555555555555';
const STAFF4_ID = '66666666-6666-4666-8666-666666666666';
const UNKNOWN_USER_ID = '44444444-4444-4444-8444-444444444444';

const ACTIVE_ROOM_ID = '10000000-0000-4000-8000-000000000001';
const INACTIVE_ROOM_ID = '10000000-0000-4000-8000-000000000002';
const MISSING_ROOM_ID = '99999999-9999-4999-8999-999999999999';

const SCHEDULE_1_ID = '20000000-0000-4000-8000-000000000001';
const MISSING_SCHEDULE_ID = '88888888-8888-4888-8888-888888888888';

const NOW_ISO = '2026-12-17T10:00:00.000Z';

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
  [STAFF3_ID]: {
    id: STAFF3_ID,
    name: 'Duplicate Staff',
    role: 'staff',
    created_at: NOW_ISO,
    updated_at: NOW_ISO,
  },
  [STAFF4_ID]: {
    id: STAFF4_ID,
    name: 'Duplicate Staff',
    role: 'staff',
    created_at: NOW_ISO,
    updated_at: NOW_ISO,
  },
};

const AUTH_USERS = [
  { id: ADMIN_ID, email: 'admin@orderking.local' },
  { id: STAFF1_ID, email: 'staff1@orderking.local' },
  { id: STAFF2_ID, email: 'staff2@orderking.local' },
  { id: STAFF3_ID, email: 'dup1@orderking.local' },
  { id: STAFF4_ID, email: 'dup2@orderking.local' },
];

interface ScheduleStore {
  rooms: Room[];
  schedules: CleaningSchedule[];
  deleteCalled: boolean;
}

interface MockErrorOptions {
  roomsError?: { code?: string; message?: string };
  schedulesError?: { code?: string; message?: string };
  scheduleDeleteError?: { code?: string; message?: string };
  profilesError?: { code?: string; message?: string };
  authError?: { status?: number; message?: string };
}

function createScheduleStore(): ScheduleStore {
  return {
    rooms: [
      {
        id: ACTIVE_ROOM_ID,
        name: 'Main Lobby',
        floor: 'Floor 1',
        qr_token: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
        is_active: true,
        created_at: NOW_ISO,
        updated_at: NOW_ISO,
      },
      {
        id: INACTIVE_ROOM_ID,
        name: 'Decommissioned Room',
        floor: 'Floor 3',
        qr_token: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
        is_active: false,
        created_at: NOW_ISO,
        updated_at: NOW_ISO,
      },
    ],
    schedules: [
      {
        id: SCHEDULE_1_ID,
        room_id: ACTIVE_ROOM_ID,
        assigned_to: STAFF1_ID,
        frequency: 'daily',
        window_start: '08:00:00',
        window_end: '09:00:00',
        start_date: '2026-12-01',
        is_active: true,
        created_at: NOW_ISO,
        updated_at: NOW_ISO,
      },
    ],
    deleteCalled: false,
  };
}

function compareColumnValues(a: unknown, b: unknown): number {
  if (typeof a === 'boolean' && typeof b === 'boolean') {
    return Number(a) - Number(b);
  }
  return String(a ?? '').localeCompare(String(b ?? ''));
}

function createSchedulesMockSupabase(
  store: ScheduleStore,
  errors?: MockErrorOptions,
): SupabaseClients {
  const tokenToUserId: Record<string, string> = {
    'admin-token': ADMIN_ID,
    'staff1-token': STAFF1_ID,
  };

  function makeSelect(
    rows: Record<string, unknown>[],
    options?: {
      countExact?: boolean;
      error?: { code?: string; message?: string };
    },
  ) {
    const filters: Array<(row: Record<string, unknown>) => boolean> = [];
    const orders: Array<{ col: string; ascending: boolean }> = [];
    let rangeBounds: { from: number; to: number } | null = null;

    const execute = () => {
      if (options?.error) {
        return { data: null, error: options.error, count: null };
      }

      const filtered = rows.filter((r) => filters.every((fn) => fn(r)));
      if (orders.length > 0) {
        filtered.sort((a, b) => {
          for (const order of orders) {
            const cmp = compareColumnValues(a[order.col], b[order.col]);
            if (cmp !== 0) {
              return order.ascending ? cmp : -cmp;
            }
          }
          return 0;
        });
      }

      const totalCount = filtered.length;
      const sliced = rangeBounds
        ? filtered.slice(rangeBounds.from, rangeBounds.to + 1)
        : filtered;

      return {
        data: sliced,
        error: null,
        count: options?.countExact ? totalCount : null,
      };
    };

    const builder = {
      eq(col: string, val: unknown) {
        filters.push((r) => r[col] === val);
        return builder;
      },
      in(col: string, vals: readonly unknown[]) {
        const set = new Set(vals);
        filters.push((r) => set.has(r[col]));
        return builder;
      },
      order(col: string, opts?: { ascending?: boolean }) {
        orders.push({ col, ascending: opts?.ascending !== false });
        return builder;
      },
      range(from: number, to: number) {
        rangeBounds = { from, to };
        return builder;
      },
      maybeSingle() {
        const res = execute();
        if (res.error) {
          return Promise.resolve({ data: null, error: res.error });
        }
        return Promise.resolve({ data: res.data?.[0] ?? null, error: null });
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
    auth: {
      admin: {
        listUsers: vi.fn(async () => {
          if (errors?.authError) {
            return { data: null, error: errors.authError };
          }
          return {
            data: { users: AUTH_USERS },
            error: null,
          };
        }),
      },
    },
    from: vi.fn((table: string) => {
      if (table === 'rooms') {
        return {
          select: (_cols?: string, opts?: { count?: 'exact' }) =>
            makeSelect(store.rooms as unknown as Record<string, unknown>[], {
              countExact: opts?.count === 'exact',
              error: errors?.roomsError,
            }),
        };
      }

      if (table === 'profiles') {
        return {
          select: (_cols?: string, opts?: { count?: 'exact' }) =>
            makeSelect(
              Object.values(PROFILES) as unknown as Record<string, unknown>[],
              {
                countExact: opts?.count === 'exact',
                error: errors?.profilesError,
              },
            ),
        };
      }

      if (table === 'cleaning_schedules') {
        return {
          select: (_cols?: string, opts?: { count?: 'exact' }) =>
            makeSelect(store.schedules as unknown as Record<string, unknown>[], {
              countExact: opts?.count === 'exact',
              error: errors?.schedulesError,
            }),
          insert(payload: Record<string, unknown>) {
            return {
              select() {
                return {
                  async single() {
                    const created: CleaningSchedule = {
                      id: '20000000-0000-4000-8000-000000000099',
                      room_id: String(payload.room_id),
                      assigned_to: String(payload.assigned_to),
                      frequency: payload.frequency as CleaningSchedule['frequency'],
                      window_start: String(payload.window_start),
                      window_end: String(payload.window_end),
                      start_date: String(payload.start_date),
                      is_active: Boolean(payload.is_active ?? true),
                      created_at: NOW_ISO,
                      updated_at: NOW_ISO,
                    };
                    store.schedules.push(created);
                    return { data: created, error: null };
                  },
                };
              },
            };
          },
          update(payload: Record<string, unknown>) {
            return {
              eq(_col: string, id: string) {
                return {
                  select() {
                    return {
                      async maybeSingle() {
                        const idx = store.schedules.findIndex((s) => s.id === id);
                        if (idx === -1) {
                          return { data: null, error: null };
                        }
                        const updated: CleaningSchedule = {
                          ...store.schedules[idx]!,
                          ...payload,
                          updated_at: '2026-12-17T11:00:00.000Z',
                        };
                        store.schedules[idx] = updated;
                        return { data: updated, error: null };
                      },
                    };
                  },
                };
              },
            };
          },
          delete() {
            return {
              eq(_col: string, id: string) {
                return {
                  select() {
                    return {
                      async maybeSingle() {
                        store.deleteCalled = true;
                        if (errors?.scheduleDeleteError) {
                          return { data: null, error: errors.scheduleDeleteError };
                        }
                        const idx = store.schedules.findIndex(
                          (schedule) => schedule.id === id,
                        );
                        if (idx === -1) {
                          return { data: null, error: null };
                        }
                        const [deleted] = store.schedules.splice(idx, 1);
                        return { data: { id: deleted!.id }, error: null };
                      },
                    };
                  },
                };
              },
            };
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
            data: { user: { id: userId, email: `${userId}@orderking.local` } },
            error: null,
          };
        }),
      },
      from: vi.fn(() => ({
        select: () => ({
          eq: (_col: string, id: string) => ({
            maybeSingle: async () => ({
              data: PROFILES[id] ?? null,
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

describe('Schedules API (Phase 4)', () => {
  const apps: FastifyInstance[] = [];

  afterEach(async () => {
    while (apps.length > 0) {
      await apps.pop()?.close();
    }
  });

  async function setup(
    store = createScheduleStore(),
    errors?: MockErrorOptions,
  ) {
    const supabase = createSchedulesMockSupabase(store, errors);
    const app = await buildApp({
      env: createTestEnv(),
      supabase,
      now: () => new Date(NOW_ISO),
      timeZone: 'UTC',
    });
    apps.push(app);
    return { app, store };
  }

  describe('GET /api/v1/rooms/:id/schedules (admin only)', () => {
    it('lists active and inactive schedules with assignee details ordered active-first then window_start', async () => {
      const store = createScheduleStore();
      const schedule2Id = '20000000-0000-4000-8000-000000000002';
      const schedule3Id = '20000000-0000-4000-8000-000000000003';
      const otherRoomScheduleId = '20000000-0000-4000-8000-000000000004';

      store.schedules.push(
        {
          id: schedule2Id,
          room_id: ACTIVE_ROOM_ID,
          assigned_to: STAFF2_ID,
          frequency: 'weekdays',
          window_start: '06:30:00',
          window_end: '07:30:00',
          start_date: '2026-12-01',
          is_active: false,
          created_at: NOW_ISO,
          updated_at: NOW_ISO,
        },
        {
          id: schedule3Id,
          room_id: ACTIVE_ROOM_ID,
          assigned_to: STAFF2_ID,
          frequency: 'weekly',
          window_start: '07:00:00',
          window_end: '08:00:00',
          start_date: '2026-12-05',
          is_active: true,
          created_at: NOW_ISO,
          updated_at: NOW_ISO,
        },
        {
          id: otherRoomScheduleId,
          room_id: INACTIVE_ROOM_ID,
          assigned_to: STAFF1_ID,
          frequency: 'monthly',
          window_start: '10:00:00',
          window_end: '11:00:00',
          start_date: '2026-12-01',
          is_active: false,
          created_at: NOW_ISO,
          updated_at: NOW_ISO,
        },
      );

      const { app } = await setup(store);

      const res = await app.inject({
        method: 'GET',
        url: `/api/v1/rooms/${ACTIVE_ROOM_ID}/schedules`,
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
        schedule3Id,
        SCHEDULE_1_ID,
        schedule2Id,
      ]);
      expect(body.data[0].assigned_staff).toEqual({
        id: STAFF2_ID,
        name: 'Nadia Samir',
        email: 'staff2@orderking.local',
        role: 'staff',
      });
      expect(body.data[1].assigned_staff).toEqual({
        id: STAFF1_ID,
        name: 'Omar Khaled',
        email: 'staff1@orderking.local',
        role: 'staff',
      });

      // Inactive room schedules are still readable by admins
      const inactiveRoomRes = await app.inject({
        method: 'GET',
        url: `/api/v1/rooms/${INACTIVE_ROOM_ID}/schedules`,
        headers: { authorization: 'Bearer admin-token' },
      });
      expect(inactiveRoomRes.statusCode).toBe(200);
      expect(inactiveRoomRes.json().data).toHaveLength(1);
      expect(inactiveRoomRes.json().data[0].id).toBe(otherRoomScheduleId);
    });

    it('supports is_active filter, assigned_to filter, pagination, and empty lists', async () => {
      const store = createScheduleStore();
      const schedule2Id = '20000000-0000-4000-8000-000000000002';
      const schedule3Id = '20000000-0000-4000-8000-000000000003';
      store.schedules.push(
        {
          id: schedule2Id,
          room_id: ACTIVE_ROOM_ID,
          assigned_to: STAFF2_ID,
          frequency: 'weekdays',
          window_start: '12:00:00',
          window_end: '13:00:00',
          start_date: '2026-12-01',
          is_active: true,
          created_at: NOW_ISO,
          updated_at: NOW_ISO,
        },
        {
          id: schedule3Id,
          room_id: ACTIVE_ROOM_ID,
          assigned_to: STAFF2_ID,
          frequency: 'weekends',
          window_start: '14:00:00',
          window_end: '15:00:00',
          start_date: '2026-12-01',
          is_active: false,
          created_at: NOW_ISO,
          updated_at: NOW_ISO,
        },
      );

      const { app } = await setup(store);

      const activeOnly = await app.inject({
        method: 'GET',
        url: `/api/v1/rooms/${ACTIVE_ROOM_ID}/schedules?is_active=true`,
        headers: { authorization: 'Bearer admin-token' },
      });
      expect(activeOnly.statusCode).toBe(200);
      expect(activeOnly.json().data.map((s: { id: string }) => s.id)).toEqual([
        SCHEDULE_1_ID,
        schedule2Id,
      ]);

      const inactiveByStaff = await app.inject({
        method: 'GET',
        url: `/api/v1/rooms/${ACTIVE_ROOM_ID}/schedules?is_active=false&assigned_to=${STAFF2_ID}`,
        headers: { authorization: 'Bearer admin-token' },
      });
      expect(inactiveByStaff.statusCode).toBe(200);
      expect(
        inactiveByStaff.json().data.map((s: { id: string }) => s.id),
      ).toEqual([schedule3Id]);

      const paged = await app.inject({
        method: 'GET',
        url: `/api/v1/rooms/${ACTIVE_ROOM_ID}/schedules?page=2&limit=2`,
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
      expect(paged.json().data[0].id).toBe(schedule3Id);

      const emptyRoom = await app.inject({
        method: 'GET',
        url: `/api/v1/rooms/${INACTIVE_ROOM_ID}/schedules`,
        headers: { authorization: 'Bearer admin-token' },
      });
      expect(emptyRoom.statusCode).toBe(200);
      expect(emptyRoom.json()).toEqual({
        data: [],
        pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
      });
    });

    it('rejects unauthenticated (401), staff role (403), missing room (404), and invalid params/query (400)', async () => {
      const { app } = await setup();

      const unauth = await app.inject({
        method: 'GET',
        url: `/api/v1/rooms/${ACTIVE_ROOM_ID}/schedules`,
      });
      expect(unauth.statusCode).toBe(401);

      const staffCaller = await app.inject({
        method: 'GET',
        url: `/api/v1/rooms/${ACTIVE_ROOM_ID}/schedules`,
        headers: { authorization: 'Bearer staff1-token' },
      });
      expect(staffCaller.statusCode).toBe(403);

      const missingRoom = await app.inject({
        method: 'GET',
        url: `/api/v1/rooms/${MISSING_ROOM_ID}/schedules`,
        headers: { authorization: 'Bearer admin-token' },
      });
      expect(missingRoom.statusCode).toBe(404);

      const badRoomId = await app.inject({
        method: 'GET',
        url: '/api/v1/rooms/not-a-uuid/schedules',
        headers: { authorization: 'Bearer admin-token' },
      });
      expect(badRoomId.statusCode).toBe(400);

      const badQueryParam = await app.inject({
        method: 'GET',
        url: `/api/v1/rooms/${ACTIVE_ROOM_ID}/schedules?unexpected=1`,
        headers: { authorization: 'Bearer admin-token' },
      });
      expect(badQueryParam.statusCode).toBe(400);

      const badIsActive = await app.inject({
        method: 'GET',
        url: `/api/v1/rooms/${ACTIVE_ROOM_ID}/schedules?is_active=maybe`,
        headers: { authorization: 'Bearer admin-token' },
      });
      expect(badIsActive.statusCode).toBe(400);
    });

    it('falls back to null assignee email when auth directory fails, and returns 503 on database failures', async () => {
      const { app: authDownApp } = await setup(createScheduleStore(), {
        authError: { status: 500, message: 'auth unavailable' },
      });
      const authDownRes = await authDownApp.inject({
        method: 'GET',
        url: `/api/v1/rooms/${ACTIVE_ROOM_ID}/schedules`,
        headers: { authorization: 'Bearer admin-token' },
      });
      expect(authDownRes.statusCode).toBe(200);
      expect(authDownRes.json().data[0].assigned_staff).toEqual({
        id: STAFF1_ID,
        name: 'Omar Khaled',
        email: null,
        role: 'staff',
      });

      const { app: schedulesDownApp } = await setup(createScheduleStore(), {
        schedulesError: { code: '08006', message: 'connection lost' },
      });
      const schedulesDownRes = await schedulesDownApp.inject({
        method: 'GET',
        url: `/api/v1/rooms/${ACTIVE_ROOM_ID}/schedules`,
        headers: { authorization: 'Bearer admin-token' },
      });
      expect(schedulesDownRes.statusCode).toBe(503);

      const { app: profilesDownApp } = await setup(createScheduleStore(), {
        profilesError: { code: '08006', message: 'connection lost' },
      });
      const profilesDownRes = await profilesDownApp.inject({
        method: 'GET',
        url: `/api/v1/rooms/${ACTIVE_ROOM_ID}/schedules`,
        headers: { authorization: 'Bearer admin-token' },
      });
      expect(profilesDownRes.statusCode).toBe(503);
    });
  });

  describe('POST /api/v1/rooms/:id/schedules (admin only)', () => {
    it('allows admin to create a valid schedule on an active room', async () => {
      const { app } = await setup();

      const res = await app.inject({
        method: 'POST',
        url: `/api/v1/rooms/${ACTIVE_ROOM_ID}/schedules`,
        headers: { authorization: 'Bearer admin-token' },
        payload: {
          assigned_to: STAFF1_ID,
          frequency: 'daily',
          window_start: '15:00',
          window_end: '16:00',
        },
      });

      expect(res.statusCode).toBe(201);
      const body = res.json();
      expect(body.schedule.room_id).toBe(ACTIVE_ROOM_ID);
      expect(body.schedule.assigned_to).toBe(STAFF1_ID);
      expect(body.schedule.window_start).toBe('15:00:00');
      expect(body.schedule.window_end).toBe('16:00:00');
      expect(body.schedule.start_date).toBe('2026-12-17');
      expect(body.schedule.is_active).toBe(true);
    });

    it('rejects staff role with 403', async () => {
      const { app } = await setup();

      const res = await app.inject({
        method: 'POST',
        url: `/api/v1/rooms/${ACTIVE_ROOM_ID}/schedules`,
        headers: { authorization: 'Bearer staff1-token' },
        payload: {
          assigned_to: STAFF1_ID,
          frequency: 'daily',
          window_start: '15:00',
          window_end: '16:00',
        },
      });

      expect(res.statusCode).toBe(403);
    });

    it('rejects nonexistent room (404) and inactive room (400)', async () => {
      const { app } = await setup();

      const missingRoom = await app.inject({
        method: 'POST',
        url: `/api/v1/rooms/${MISSING_ROOM_ID}/schedules`,
        headers: { authorization: 'Bearer admin-token' },
        payload: {
          assigned_to: STAFF1_ID,
          frequency: 'daily',
          window_start: '15:00',
          window_end: '16:00',
        },
      });
      expect(missingRoom.statusCode).toBe(404);

      const inactiveRoom = await app.inject({
        method: 'POST',
        url: `/api/v1/rooms/${INACTIVE_ROOM_ID}/schedules`,
        headers: { authorization: 'Bearer admin-token' },
        payload: {
          assigned_to: STAFF1_ID,
          frequency: 'daily',
          window_start: '15:00',
          window_end: '16:00',
        },
      });
      expect(inactiveRoom.statusCode).toBe(400);
    });

    it('rejects nonexistent assigned user and admin account assignment', async () => {
      const { app } = await setup();

      const unknownUser = await app.inject({
        method: 'POST',
        url: `/api/v1/rooms/${ACTIVE_ROOM_ID}/schedules`,
        headers: { authorization: 'Bearer admin-token' },
        payload: {
          assigned_to: UNKNOWN_USER_ID,
          frequency: 'daily',
          window_start: '15:00',
          window_end: '16:00',
        },
      });
      expect(unknownUser.statusCode).toBe(400);

      const adminAssigned = await app.inject({
        method: 'POST',
        url: `/api/v1/rooms/${ACTIVE_ROOM_ID}/schedules`,
        headers: { authorization: 'Bearer admin-token' },
        payload: {
          assigned_to: ADMIN_ID,
          frequency: 'daily',
          window_start: '15:00',
          window_end: '16:00',
        },
      });
      expect(adminAssigned.statusCode).toBe(400);
    });

    it('rejects invalid frequency, invalid time window, and overlapping active schedule', async () => {
      const { app } = await setup();

      const badFreq = await app.inject({
        method: 'POST',
        url: `/api/v1/rooms/${ACTIVE_ROOM_ID}/schedules`,
        headers: { authorization: 'Bearer admin-token' },
        payload: {
          assigned_to: STAFF1_ID,
          frequency: 'hourly',
          window_start: '15:00',
          window_end: '16:00',
        },
      });
      expect(badFreq.statusCode).toBe(400);

      const badWindow = await app.inject({
        method: 'POST',
        url: `/api/v1/rooms/${ACTIVE_ROOM_ID}/schedules`,
        headers: { authorization: 'Bearer admin-token' },
        payload: {
          assigned_to: STAFF1_ID,
          frequency: 'daily',
          window_start: '16:00',
          window_end: '15:00',
        },
      });
      expect(badWindow.statusCode).toBe(400);

      // Overlaps existing 08:00-09:00 daily schedule for STAFF1_ID
      const overlap = await app.inject({
        method: 'POST',
        url: `/api/v1/rooms/${ACTIVE_ROOM_ID}/schedules`,
        headers: { authorization: 'Bearer admin-token' },
        payload: {
          assigned_to: STAFF1_ID,
          frequency: 'weekdays',
          window_start: '08:30',
          window_end: '09:30',
        },
      });
      expect(overlap.statusCode).toBe(409);
    });

    it('resolves assigned_to by staff email or name and rejects ambiguous or non-staff matches', async () => {
      const { app } = await setup();

      const byEmail = await app.inject({
        method: 'POST',
        url: `/api/v1/rooms/${ACTIVE_ROOM_ID}/schedules`,
        headers: { authorization: 'Bearer admin-token' },
        payload: {
          assigned_to: 'STAFF1@orderking.local',
          frequency: 'daily',
          window_start: '11:00',
          window_end: '12:00',
        },
      });
      expect(byEmail.statusCode).toBe(201);
      expect(byEmail.json().schedule.assigned_to).toBe(STAFF1_ID);

      const byName = await app.inject({
        method: 'POST',
        url: `/api/v1/rooms/${ACTIVE_ROOM_ID}/schedules`,
        headers: { authorization: 'Bearer admin-token' },
        payload: {
          assigned_to: 'nadia samir',
          frequency: 'daily',
          window_start: '13:00',
          window_end: '14:00',
        },
      });
      expect(byName.statusCode).toBe(201);
      expect(byName.json().schedule.assigned_to).toBe(STAFF2_ID);

      // Overlap check works after resolving email to STAFF1_ID
      const emailOverlap = await app.inject({
        method: 'POST',
        url: `/api/v1/rooms/${ACTIVE_ROOM_ID}/schedules`,
        headers: { authorization: 'Bearer admin-token' },
        payload: {
          assigned_to: 'staff1@orderking.local',
          frequency: 'daily',
          window_start: '08:15',
          window_end: '08:45',
        },
      });
      expect(emailOverlap.statusCode).toBe(409);

      const adminByEmail = await app.inject({
        method: 'POST',
        url: `/api/v1/rooms/${ACTIVE_ROOM_ID}/schedules`,
        headers: { authorization: 'Bearer admin-token' },
        payload: {
          assigned_to: 'admin@orderking.local',
          frequency: 'daily',
          window_start: '17:00',
          window_end: '18:00',
        },
      });
      expect(adminByEmail.statusCode).toBe(400);

      const adminByName = await app.inject({
        method: 'POST',
        url: `/api/v1/rooms/${ACTIVE_ROOM_ID}/schedules`,
        headers: { authorization: 'Bearer admin-token' },
        payload: {
          assigned_to: 'Amina Hassan',
          frequency: 'daily',
          window_start: '17:00',
          window_end: '18:00',
        },
      });
      expect(adminByName.statusCode).toBe(400);

      const ambiguousName = await app.inject({
        method: 'POST',
        url: `/api/v1/rooms/${ACTIVE_ROOM_ID}/schedules`,
        headers: { authorization: 'Bearer admin-token' },
        payload: {
          assigned_to: 'Duplicate Staff',
          frequency: 'daily',
          window_start: '17:00',
          window_end: '18:00',
        },
      });
      expect(ambiguousName.statusCode).toBe(400);

      const unknownName = await app.inject({
        method: 'POST',
        url: `/api/v1/rooms/${ACTIVE_ROOM_ID}/schedules`,
        headers: { authorization: 'Bearer admin-token' },
        payload: {
          assigned_to: 'Nonexistent Person',
          frequency: 'daily',
          window_start: '17:00',
          window_end: '18:00',
        },
      });
      expect(unknownName.statusCode).toBe(400);
    });
  });

  describe('PATCH /api/v1/schedules/:id (admin only)', () => {
    it('updates assigned staff, frequency, and time window', async () => {
      const { app } = await setup();

      const res = await app.inject({
        method: 'PATCH',
        url: `/api/v1/schedules/${SCHEDULE_1_ID}`,
        headers: { authorization: 'Bearer admin-token' },
        payload: {
          assigned_to: STAFF2_ID,
          frequency: 'weekdays',
          window_start: '07:30',
          window_end: '08:30',
        },
      });

      expect(res.statusCode).toBe(200);
      const body = res.json();
      expect(body.schedule.assigned_to).toBe(STAFF2_ID);
      expect(body.schedule.frequency).toBe('weekdays');
      expect(body.schedule.window_start).toBe('07:30:00');
      expect(body.schedule.window_end).toBe('08:30:00');
    });

    it('deactivates schedule without deleting it (preserving history)', async () => {
      const { app, store } = await setup();

      const res = await app.inject({
        method: 'PATCH',
        url: `/api/v1/schedules/${SCHEDULE_1_ID}`,
        headers: { authorization: 'Bearer admin-token' },
        payload: { is_active: false },
      });

      expect(res.statusCode).toBe(200);
      expect(res.json().schedule.is_active).toBe(false);
      expect(store.deleteCalled).toBe(false);
      expect(store.schedules.find((s) => s.id === SCHEDULE_1_ID)?.is_active).toBe(false);
    });

    it('rejects reassignment to admin, invalid partial window, staff caller, and nonexistent schedule', async () => {
      const { app } = await setup();

      const adminAssign = await app.inject({
        method: 'PATCH',
        url: `/api/v1/schedules/${SCHEDULE_1_ID}`,
        headers: { authorization: 'Bearer admin-token' },
        payload: { assigned_to: ADMIN_ID },
      });
      expect(adminAssign.statusCode).toBe(400);

      // Existing window_end is 09:00:00; setting window_start to 10:00:00 violates start < end
      const badPartialWindow = await app.inject({
        method: 'PATCH',
        url: `/api/v1/schedules/${SCHEDULE_1_ID}`,
        headers: { authorization: 'Bearer admin-token' },
        payload: { window_start: '10:00' },
      });
      expect(badPartialWindow.statusCode).toBe(400);

      const staffCaller = await app.inject({
        method: 'PATCH',
        url: `/api/v1/schedules/${SCHEDULE_1_ID}`,
        headers: { authorization: 'Bearer staff1-token' },
        payload: { is_active: false },
      });
      expect(staffCaller.statusCode).toBe(403);

      const missing = await app.inject({
        method: 'PATCH',
        url: `/api/v1/schedules/${MISSING_SCHEDULE_ID}`,
        headers: { authorization: 'Bearer admin-token' },
        payload: { is_active: false },
      });
      expect(missing.statusCode).toBe(404);
    });

    it('updates assigned_to when provided as staff email or staff name', async () => {
      const { app } = await setup();

      const byEmail = await app.inject({
        method: 'PATCH',
        url: `/api/v1/schedules/${SCHEDULE_1_ID}`,
        headers: { authorization: 'Bearer admin-token' },
        payload: { assigned_to: 'staff2@orderking.local' },
      });
      expect(byEmail.statusCode).toBe(200);
      expect(byEmail.json().schedule.assigned_to).toBe(STAFF2_ID);

      const byName = await app.inject({
        method: 'PATCH',
        url: `/api/v1/schedules/${SCHEDULE_1_ID}`,
        headers: { authorization: 'Bearer admin-token' },
        payload: { assigned_to: 'Omar Khaled' },
      });
      expect(byName.statusCode).toBe(200);
      expect(byName.json().schedule.assigned_to).toBe(STAFF1_ID);
    });
  });

  describe('DELETE /api/v1/schedules/:id (admin only)', () => {
    it('allows admin to permanently delete an existing schedule', async () => {
      const { app, store } = await setup();

      const res = await app.inject({
        method: 'DELETE',
        url: `/api/v1/schedules/${SCHEDULE_1_ID}`,
        headers: { authorization: 'Bearer admin-token' },
      });

      expect(res.statusCode).toBe(204);
      expect(res.body).toBe('');
      expect(store.deleteCalled).toBe(true);
      expect(store.schedules).toHaveLength(0);

      const listRes = await app.inject({
        method: 'GET',
        url: `/api/v1/rooms/${ACTIVE_ROOM_ID}/schedules`,
        headers: { authorization: 'Bearer admin-token' },
      });
      expect(listRes.statusCode).toBe(200);
      expect(listRes.json().data).toEqual([]);

      const secondDelete = await app.inject({
        method: 'DELETE',
        url: `/api/v1/schedules/${SCHEDULE_1_ID}`,
        headers: { authorization: 'Bearer admin-token' },
      });
      expect(secondDelete.statusCode).toBe(404);
    });

    it('rejects unauthenticated (401), staff role (403), invalid UUID (400), and missing schedule (404)', async () => {
      const { app, store } = await setup();

      const unauth = await app.inject({
        method: 'DELETE',
        url: `/api/v1/schedules/${SCHEDULE_1_ID}`,
      });
      expect(unauth.statusCode).toBe(401);

      const staffCaller = await app.inject({
        method: 'DELETE',
        url: `/api/v1/schedules/${SCHEDULE_1_ID}`,
        headers: { authorization: 'Bearer staff1-token' },
      });
      expect(staffCaller.statusCode).toBe(403);

      const badId = await app.inject({
        method: 'DELETE',
        url: '/api/v1/schedules/not-a-uuid',
        headers: { authorization: 'Bearer admin-token' },
      });
      expect(badId.statusCode).toBe(400);

      const missing = await app.inject({
        method: 'DELETE',
        url: `/api/v1/schedules/${MISSING_SCHEDULE_ID}`,
        headers: { authorization: 'Bearer admin-token' },
      });
      expect(missing.statusCode).toBe(404);
      expect(store.schedules).toHaveLength(1);
    });

    it('returns 409 when referenced by other records and 503 on database failure', async () => {
      const { app: conflictApp } = await setup(createScheduleStore(), {
        scheduleDeleteError: { code: '23503', message: 'violates foreign key' },
      });
      const conflictRes = await conflictApp.inject({
        method: 'DELETE',
        url: `/api/v1/schedules/${SCHEDULE_1_ID}`,
        headers: { authorization: 'Bearer admin-token' },
      });
      expect(conflictRes.statusCode).toBe(409);

      const { app: downApp } = await setup(createScheduleStore(), {
        scheduleDeleteError: { code: '08006', message: 'connection lost' },
      });
      const downRes = await downApp.inject({
        method: 'DELETE',
        url: `/api/v1/schedules/${SCHEDULE_1_ID}`,
        headers: { authorization: 'Bearer admin-token' },
      });
      expect(downRes.statusCode).toBe(503);
    });
  });
});
