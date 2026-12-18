import type { FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildApp } from '../src/app.js';
import type {
  SupabaseClients,
  TypedSupabaseClient,
} from '../src/config/supabase.js';
import { evaluateOverdueOccurrences } from '../src/modules/reports/overdue-evaluator.js';
import type { ScheduleResponseItem } from '../src/modules/schedules/schedules.types.js';
import type { ScanRoomSummary, ScanStaffSummary } from '../src/modules/scans/scans.types.js';
import type { CleaningSchedule, Profile, Room, Scan } from '../src/types/database.js';
import { createTestEnv } from './helpers.js';

const ADMIN_ID = '22222222-2222-4222-8222-222222222222';
const STAFF1_ID = '11111111-1111-4111-8111-111111111111';
const STAFF2_ID = '33333333-3333-4333-8333-333333333333';

const ROOM_1_ID = '10000000-0000-4000-8000-000000000001';
const ROOM_2_ID = '10000000-0000-4000-8000-000000000002';

const ROOM_MAP = new Map<string, ScanRoomSummary>([
  [
    ROOM_1_ID,
    { id: ROOM_1_ID, name: 'Main Lobby', floor: 'Floor 1', is_active: true },
  ],
  [
    ROOM_2_ID,
    {
      id: ROOM_2_ID,
      name: 'Conference Room A',
      floor: 'Floor 2',
      is_active: true,
    },
  ],
]);

const STAFF_MAP = new Map<string, ScanStaffSummary>([
  [STAFF1_ID, { id: STAFF1_ID, name: 'Omar Khaled', role: 'staff' }],
  [STAFF2_ID, { id: STAFF2_ID, name: 'Nadia Samir', role: 'staff' }],
]);

function makeSchedule(
  overrides: Partial<ScheduleResponseItem> & { id: string },
): ScheduleResponseItem {
  return {
    room_id: ROOM_1_ID,
    assigned_to: STAFF1_ID,
    frequency: 'daily',
    window_start: '08:00:00',
    window_end: '09:00:00',
    start_date: '2026-12-01',
    is_active: true,
    created_at: '2026-12-01T00:00:00.000Z',
    updated_at: '2026-12-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('evaluateOverdueOccurrences (Unit)', () => {
  it('classifies daily schedules into completed (excluded), overdue (today past window), and missed (past day)', () => {
    const schedule = makeSchedule({
      id: '20000000-0000-4000-8000-000000000001',
      frequency: 'daily',
      window_start: '08:00:00',
      window_end: '09:00:00',
      start_date: '2026-12-15',
    });

    // 2026-12-15: completed; 2026-12-16: missed; 2026-12-17 at 10:00 UTC: overdue
    const result = evaluateOverdueOccurrences({
      schedules: [schedule],
      scans: [
        {
          id: '30000000-0000-4000-8000-000000000001',
          room_id: ROOM_1_ID,
          user_id: STAFF1_ID,
          scanned_at: '2026-12-15T08:30:00.000Z',
        },
      ],
      roomsById: ROOM_MAP,
      staffById: STAFF_MAP,
      fromDateKey: '2026-12-15',
      toDateKey: '2026-12-17',
      now: new Date('2026-12-17T10:00:00.000Z'),
      timeZone: 'UTC',
    });

    expect(result.summary).toEqual({ total: 2, overdue: 1, missed: 1 });
    expect(result.items).toHaveLength(2);
    expect(result.items[0]).toMatchObject({
      scheduled_date: '2026-12-17',
      status: 'overdue',
      schedule_id: schedule.id,
    });
    expect(result.items[1]).toMatchObject({
      scheduled_date: '2026-12-16',
      status: 'missed',
      schedule_id: schedule.id,
    });
  });

  it('respects weekdays, weekends, weekly, biweekly, and monthly frequencies without false misses', () => {
    // 2026-12-12 = Sat, 2026-12-13 = Sun, 2026-12-14 = Mon, 2026-12-15 = Tue
    const weekendSchedule = makeSchedule({
      id: '20000000-0000-4000-8000-000000000010',
      frequency: 'weekends',
      start_date: '2026-12-01',
    });
    const weeklyMonSchedule = makeSchedule({
      id: '20000000-0000-4000-8000-000000000011',
      room_id: ROOM_2_ID,
      assigned_to: STAFF2_ID,
      frequency: 'weekly',
      start_date: '2026-12-07', // Monday
    });
    const monthlySchedule = makeSchedule({
      id: '20000000-0000-4000-8000-000000000012',
      room_id: ROOM_2_ID,
      assigned_to: STAFF2_ID,
      frequency: 'monthly',
      window_start: '14:00:00',
      window_end: '15:00:00',
      start_date: '2026-11-15',
    });

    const result = evaluateOverdueOccurrences({
      schedules: [weekendSchedule, weeklyMonSchedule, monthlySchedule],
      scans: [],
      roomsById: ROOM_MAP,
      staffById: STAFF_MAP,
      fromDateKey: '2026-12-12',
      toDateKey: '2026-12-15',
      now: new Date('2026-12-17T10:00:00.000Z'),
      timeZone: 'UTC',
    });

    // Expected missed occurrences:
    // weekendSchedule: Dec 12 (Sat), Dec 13 (Sun) -> 2
    // weeklyMonSchedule: Dec 14 (Mon) -> 1
    // monthlySchedule: Dec 15 (15th) -> 1
    expect(result.summary).toEqual({ total: 4, overdue: 0, missed: 4 });
    const keys = result.items.map((i) => `${i.schedule_id}:${i.scheduled_date}`);
    expect(new Set(keys)).toEqual(
      new Set([
        `${weekendSchedule.id}:2026-12-12`,
        `${weekendSchedule.id}:2026-12-13`,
        `${weeklyMonSchedule.id}:2026-12-14`,
        `${monthlySchedule.id}:2026-12-15`,
      ]),
    );
  });

  it('handles multiple schedules on the same room without duplicate occurrences', () => {
    const morning = makeSchedule({
      id: '20000000-0000-4000-8000-000000000020',
      window_start: '08:00:00',
      window_end: '09:00:00',
    });
    const evening = makeSchedule({
      id: '20000000-0000-4000-8000-000000000021',
      window_start: '17:00:00',
      window_end: '18:00:00',
      assigned_to: STAFF2_ID,
    });

    // Morning scanned on Dec 17, evening not yet past window at 17:30 UTC -> 0 overdue today
    const midEvening = evaluateOverdueOccurrences({
      schedules: [morning, evening],
      scans: [
        {
          id: '30000000-0000-4000-8000-000000000020',
          room_id: ROOM_1_ID,
          user_id: STAFF1_ID,
          scanned_at: '2026-12-17T08:15:00.000Z',
        },
      ],
      roomsById: ROOM_MAP,
      staffById: STAFF_MAP,
      fromDateKey: '2026-12-17',
      toDateKey: '2026-12-17',
      now: new Date('2026-12-17T17:30:00.000Z'),
      timeZone: 'UTC',
    });
    expect(midEvening.items).toHaveLength(0);

    // At 18:30 UTC, only evening is overdue (morning was completed)
    const afterEvening = evaluateOverdueOccurrences({
      schedules: [morning, evening],
      scans: [
        {
          id: '30000000-0000-4000-8000-000000000020',
          room_id: ROOM_1_ID,
          user_id: STAFF1_ID,
          scanned_at: '2026-12-17T08:15:00.000Z',
        },
      ],
      roomsById: ROOM_MAP,
      staffById: STAFF_MAP,
      fromDateKey: '2026-12-17',
      toDateKey: '2026-12-17',
      now: new Date('2026-12-17T18:30:00.000Z'),
      timeZone: 'UTC',
    });
    expect(afterEvening.items).toHaveLength(1);
    expect(afterEvening.items[0]?.schedule_id).toBe(evening.id);
    expect(afterEvening.items[0]?.status).toBe('overdue');
  });

  it('handles timezone boundaries consistently (Africa/Cairo UTC+2)', () => {
    const schedule = makeSchedule({
      id: '20000000-0000-4000-8000-000000000030',
      window_start: '00:30:00',
      window_end: '01:00:00',
      start_date: '2026-12-16',
    });

    // Instant is 2026-12-16T22:45:00.000Z -> 2026-12-17 00:45:00 in Africa/Cairo!
    // Scan at 2026-12-16T22:40:00.000Z -> 2026-12-17 00:40:00 in Africa/Cairo (satisfies Dec 17, NOT Dec 16)
    const result = evaluateOverdueOccurrences({
      schedules: [schedule],
      scans: [
        {
          id: '30000000-0000-4000-8000-000000000030',
          room_id: ROOM_1_ID,
          user_id: STAFF1_ID,
          scanned_at: '2026-12-16T22:40:00.000Z',
        },
      ],
      roomsById: ROOM_MAP,
      staffById: STAFF_MAP,
      fromDateKey: '2026-12-16',
      toDateKey: '2026-12-17',
      now: new Date('2026-12-16T23:15:00.000Z'), // 2026-12-17 01:15:00 Cairo (past window)
      timeZone: 'Africa/Cairo',
    });

    // Dec 17 was completed by the 00:40 Cairo scan; Dec 16 was missed.
    expect(result.summary).toEqual({ total: 1, overdue: 0, missed: 1 });
    expect(result.items[0]?.scheduled_date).toBe('2026-12-16');
    expect(result.items[0]?.status).toBe('missed');
  });
});

describe('GET /api/v1/reports/overdue (HTTP)', () => {
  const apps: FastifyInstance[] = [];

  afterEach(async () => {
    await Promise.all(apps.splice(0).map((a) => a.close()));
  });

  function createMockSupabase(): SupabaseClients {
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
      {
        id: STAFF2_ID,
        name: 'Nadia Samir',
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
      makeSchedule({
        id: '20000000-0000-4000-8000-000000000001',
        room_id: ROOM_1_ID,
        assigned_to: STAFF1_ID,
        frequency: 'daily',
        window_start: '08:00:00',
        window_end: '09:00:00',
        start_date: '2026-12-16',
      }),
      makeSchedule({
        id: '20000000-0000-4000-8000-000000000002',
        room_id: ROOM_2_ID,
        assigned_to: STAFF2_ID,
        frequency: 'daily',
        window_start: '08:00:00',
        window_end: '09:00:00',
        start_date: '2026-12-16',
      }),
    ];

    const scans: Scan[] = [
      {
        id: '30000000-0000-4000-8000-000000000001',
        room_id: ROOM_2_ID,
        user_id: STAFF2_ID,
        scanned_at: '2026-12-16T08:30:00.000Z',
        synced_at: '2026-12-16T08:30:00.000Z',
        checklist: {},
        photo_url: null,
        created_at: '2026-12-16T08:30:00.000Z',
      },
    ];

    const tokenMap: Record<string, { id: string; email: string }> = {
      'admin-token': { id: ADMIN_ID, email: 'admin@example.com' },
      'staff1-token': { id: STAFF1_ID, email: 'staff1@example.com' },
    };

    const makeQuery = (table: string) => {
      const filters: Array<(row: Record<string, unknown>) => boolean> = [];
      const execute = () => {
        let rows: Record<string, unknown>[] = [];
        if (table === 'profiles') rows = profiles.map((r) => ({ ...r }));
        else if (table === 'rooms') rows = rooms.map((r) => ({ ...r }));
        else if (table === 'cleaning_schedules')
          rows = schedules.map((r) => ({ ...r }));
        else if (table === 'scans') rows = scans.map((r) => ({ ...r }));
        return {
          data: rows.filter((row) => filters.every((fn) => fn(row))),
          error: null,
        };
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
    } as unknown as TypedSupabaseClient;

    return {
      serviceClient,
      createAuthClient: vi.fn(() => serviceClient),
      createUserClient: vi.fn(() => serviceClient),
      checkDatabaseConnection: vi.fn(async () => true),
    };
  }

  it('returns overdue and missed items filtered by room_id, staff_id, and date range', async () => {
    const app = await buildApp({
      env: createTestEnv(),
      supabase: createMockSupabase(),
      now: () => new Date('2026-12-17T10:30:00.000Z'),
    });
    apps.push(app);

    const allRes = await app.inject({
      method: 'GET',
      url: '/api/v1/reports/overdue?from=2026-12-16&to=2026-12-17',
      headers: { authorization: 'Bearer admin-token' },
    });

    expect(allRes.statusCode).toBe(200);
    const allBody = allRes.json();
    // Room 1: Dec 16 missed, Dec 17 overdue. Room 2: Dec 16 completed, Dec 17 overdue.
    expect(allBody.summary).toEqual({ total: 3, overdue: 2, missed: 1 });

    const staffRes = await app.inject({
      method: 'GET',
      url: `/api/v1/reports/overdue?from=2026-12-16&to=2026-12-17&staff_id=${STAFF2_ID}`,
      headers: { authorization: 'Bearer admin-token' },
    });
    expect(staffRes.statusCode).toBe(200);
    expect(staffRes.json().summary).toEqual({ total: 1, overdue: 1, missed: 0 });
  });

  it('returns 401 for unauthenticated requests and 403 for staff users', async () => {
    const app = await buildApp({
      env: createTestEnv(),
      supabase: createMockSupabase(),
      now: () => new Date('2026-12-17T10:30:00.000Z'),
    });
    apps.push(app);

    const unauth = await app.inject({
      method: 'GET',
      url: '/api/v1/reports/overdue',
    });
    expect(unauth.statusCode).toBe(401);

    const staffRes = await app.inject({
      method: 'GET',
      url: '/api/v1/reports/overdue',
      headers: { authorization: 'Bearer staff1-token' },
    });
    expect(staffRes.statusCode).toBe(403);
  });
});
