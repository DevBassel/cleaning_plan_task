import type { FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildApp } from '../src/app.js';
import type {
  SupabaseClients,
  TypedSupabaseClient,
} from '../src/config/supabase.js';
import type {
  CleaningSchedule,
  JsonObject,
  Profile,
  Room,
  Scan,
} from '../src/types/database.js';
import { computeAuditHash, verifyAuditChain, type AuditChainRecord } from '../src/utils/audit-hash.js';
import { createTestEnv } from './helpers.js';

const ADMIN_ID = '22222222-2222-4222-8222-222222222222';
const STAFF1_ID = '11111111-1111-4111-8111-111111111111';
const STAFF2_ID = '33333333-3333-4333-8333-333333333333';

const ROOM_1_ID = '10000000-0000-4000-8000-000000000001';
const ROOM_2_ID = '10000000-0000-4000-8000-000000000002';
const ROOM_INACTIVE_ID = '10000000-0000-4000-8000-000000000003';
const ROOM_FUTURE_ID = '10000000-0000-4000-8000-000000000004';

const QR_ROOM_1 = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const QR_ROOM_2 = 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';
const QR_ROOM_INACTIVE = 'cccccccccccccccccccccccccccccccccccccccccccccccc';
const QR_ROOM_FUTURE = 'dddddddddddddddddddddddddddddddddddddddddddddddd';
const QR_UNKNOWN = 'ffffffffffffffffffffffffffffffffffffffffffffffff';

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

// Valid minimal image buffers with real magic bytes
const VALID_JPEG_BUFFER = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
  0xff, 0xd9,
]);
const VALID_PNG_BUFFER = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);
const VALID_WEBP_BUFFER = Buffer.from([
  0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
]);

interface StoredObject {
  bucket: string;
  path: string;
  contentType: string;
  size: number;
}

interface InMemoryStore {
  rooms: Room[];
  schedules: CleaningSchedule[];
  scans: Scan[];
  auditLog: AuditChainRecord[];
  storageObjects: Map<string, StoredObject>;
  removedStoragePaths: string[];
  failNextStorageUpload: boolean;
  failNextAttachPhotoRpc: boolean;
  rpcDelayMs: number;
}

function createInitialStore(): InMemoryStore {
  return {
    rooms: [
      {
        id: ROOM_1_ID,
        name: 'Main Lobby',
        floor: 'Floor 1',
        qr_token: QR_ROOM_1,
        is_active: true,
        created_at: NOW_ISO,
        updated_at: NOW_ISO,
      },
      {
        id: ROOM_2_ID,
        name: 'Conference Room A',
        floor: 'Floor 2',
        qr_token: QR_ROOM_2,
        is_active: true,
        created_at: NOW_ISO,
        updated_at: NOW_ISO,
      },
      {
        id: ROOM_INACTIVE_ID,
        name: 'Archived Room',
        floor: 'Floor 3',
        qr_token: QR_ROOM_INACTIVE,
        is_active: false,
        created_at: NOW_ISO,
        updated_at: NOW_ISO,
      },
      {
        id: ROOM_FUTURE_ID,
        name: 'Future Wing',
        floor: 'Floor 4',
        qr_token: QR_ROOM_FUTURE,
        is_active: true,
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
      // Inactive schedule for staff1 on ROOM_2 -> must NOT authorize staff1
      {
        id: '20000000-0000-4000-8000-000000000003',
        room_id: ROOM_2_ID,
        assigned_to: STAFF1_ID,
        frequency: 'daily',
        window_start: '11:00:00',
        window_end: '12:00:00',
        start_date: '2026-12-01',
        is_active: false,
        created_at: NOW_ISO,
        updated_at: NOW_ISO,
      },
      // Active schedule for staff1 on inactive room
      {
        id: '20000000-0000-4000-8000-000000000004',
        room_id: ROOM_INACTIVE_ID,
        assigned_to: STAFF1_ID,
        frequency: 'daily',
        window_start: '08:00:00',
        window_end: '09:00:00',
        start_date: '2026-12-01',
        is_active: true,
        created_at: NOW_ISO,
        updated_at: NOW_ISO,
      },
      // Future-dated schedule for staff1 on ROOM_FUTURE
      {
        id: '20000000-0000-4000-8000-000000000005',
        room_id: ROOM_FUTURE_ID,
        assigned_to: STAFF1_ID,
        frequency: 'daily',
        window_start: '08:00:00',
        window_end: '09:00:00',
        start_date: '2026-12-25',
        is_active: true,
        created_at: NOW_ISO,
        updated_at: NOW_ISO,
      },
    ],
    scans: [],
    auditLog: [],
    storageObjects: new Map(),
    removedStoragePaths: [],
    failNextStorageUpload: false,
    failNextAttachPhotoRpc: false,
    rpcDelayMs: 0,
  };
}

function projectRow(
  row: Record<string, unknown>,
  columns: string,
): Record<string, unknown> {
  const cols = columns
    .split(',')
    .map((c) => c.trim())
    .filter(Boolean);
  const out: Record<string, unknown> = {};
  for (const col of cols) {
    out[col] = row[col];
  }
  return out;
}

function appendAuditEntry(
  store: InMemoryStore,
  scanId: string,
  actorId: string,
  action: string,
  createdAt: string,
): void {
  const prevHash =
    store.auditLog.length > 0
      ? store.auditLog[store.auditLog.length - 1]!.hash
      : null;
  const hash = computeAuditHash({
    prevHash,
    scanId,
    actorId,
    action,
    createdAt,
  });
  store.auditLog.push({
    scan_id: scanId,
    actor_id: actorId,
    action,
    created_at: createdAt,
    prev_hash: prevHash,
    hash,
  });
}

function createMockSupabase(store: InMemoryStore): SupabaseClients {
  let txLock: Promise<void> = Promise.resolve();

  function withAdvisoryLock<T>(fn: () => Promise<T>): Promise<T> {
    const next = txLock.then(fn, fn);
    txLock = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  }

  function createSelectBuilder(
    table: string,
    columns: string,
    options?: { count?: 'exact' },
  ) {
    const filters: Array<(row: Record<string, unknown>) => boolean> = [];
    const orders: Array<{ col: string; ascending: boolean }> = [];
    let rangeBounds: [number, number] | null = null;

    const getSourceRows = (): Record<string, unknown>[] => {
      if (table === 'profiles') {
        return Object.values(PROFILES) as unknown as Record<string, unknown>[];
      }
      if (table === 'rooms') {
        return store.rooms as unknown as Record<string, unknown>[];
      }
      if (table === 'cleaning_schedules') {
        return store.schedules as unknown as Record<string, unknown>[];
      }
      if (table === 'scans') {
        return store.scans as unknown as Record<string, unknown>[];
      }
      return [];
    };

    const runQuery = () => {
      let rows = getSourceRows().filter((r) => filters.every((f) => f(r)));

      if (orders.length > 0) {
        rows = [...rows].sort((a, b) => {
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
      }

      const totalCount = rows.length;
      if (rangeBounds) {
        rows = rows.slice(rangeBounds[0], rangeBounds[1] + 1);
      }

      const projected = rows.map((r) => projectRow(r, columns));
      return {
        data: projected,
        error: null,
        count: options?.count === 'exact' ? totalCount : null,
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
      gte(col: string, val: string) {
        filters.push((r) => String(r[col] ?? '') >= val);
        return builder;
      },
      lte(col: string, val: string) {
        filters.push((r) => String(r[col] ?? '') <= val);
        return builder;
      },
      lt(col: string, val: string) {
        filters.push((r) => String(r[col] ?? '') < val);
        return builder;
      },
      is(col: string, val: null) {
        filters.push((r) => r[col] === val);
        return builder;
      },
      not(col: string, op: string, val: null) {
        if (op === 'is') {
          filters.push((r) => r[col] !== val);
        }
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
      async maybeSingle() {
        const res = runQuery();
        return { data: res.data[0] ?? null, error: null };
      },
      async single() {
        const res = runQuery();
        if (!res.data[0]) {
          return { data: null, error: { code: 'PGRST116', message: 'Not found' } };
        }
        return { data: res.data[0], error: null };
      },
      then<TResult1 = unknown, TResult2 = never>(
        onfulfilled?: ((value: ReturnType<typeof runQuery>) => TResult1 | PromiseLike<TResult1>) | null,
        onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
      ) {
        return Promise.resolve(runQuery()).then(onfulfilled, onrejected);
      },
    };

    return builder;
  }

  let serverSeqMs = 0;

  const serviceClient = {
    auth: {
      getUser: vi.fn(async (token: string) => {
        if (token === 'admin-token') {
          return {
            data: { user: { id: ADMIN_ID, email: 'admin@orderking.local' } },
            error: null,
          };
        }
        if (token === 'staff1-token') {
          return {
            data: { user: { id: STAFF1_ID, email: 'staff1@orderking.local' } },
            error: null,
          };
        }
        if (token === 'staff2-token') {
          return {
            data: { user: { id: STAFF2_ID, email: 'staff2@orderking.local' } },
            error: null,
          };
        }
        return {
          data: { user: null },
          error: { message: 'Invalid JWT', status: 401 },
        };
      }),
    },
    from(table: string) {
      return {
        select(columns: string, options?: { count?: 'exact' }) {
          return createSelectBuilder(table, columns, options);
        },
      };
    },
    rpc: vi.fn(async (fnName: string, args: Record<string, unknown>) => {
      return withAdvisoryLock(async () => {
        if (store.rpcDelayMs > 0) {
          await new Promise((r) => setTimeout(r, store.rpcDelayMs));
        }

        if (fnName === 'record_cleaning_scan') {
          const scanId = args.p_scan_id as string;
          const roomId = args.p_room_id as string;
          const userId = args.p_user_id as string;
          const scannedAt = args.p_scanned_at as string;
          const checklist = (args.p_checklist ?? {}) as JsonObject;
          const action = (args.p_audit_action as string) ?? 'scan_recorded';

          const existing = store.scans.find((s) => s.id === scanId);
          if (existing) {
            if (existing.user_id !== userId) {
              return { data: { status: 'conflict', scan: null }, error: null };
            }
            return { data: { status: 'duplicate', scan: existing }, error: null };
          }

          serverSeqMs += 10;
          const serverTs = new Date(Date.parse(NOW_ISO) + serverSeqMs).toISOString();
          const newScan: Scan = {
            id: scanId,
            room_id: roomId,
            user_id: userId,
            scanned_at: new Date(scannedAt).toISOString(),
            synced_at: serverTs,
            checklist,
            photo_url: null,
            created_at: serverTs,
          };

          store.scans.push(newScan);
          appendAuditEntry(store, scanId, userId, action, serverTs);

          return { data: { status: 'created', scan: newScan }, error: null };
        }

        if (fnName === 'record_cleaning_scans') {
          const userId = args.p_user_id as string;
          const items = (args.p_scans ?? []) as Array<{
            scan_id: string;
            room_id: string;
            scanned_at: string;
            checklist?: JsonObject;
          }>;
          const action = (args.p_audit_action as string) ?? 'scan_synced';

          const results = items.map((item) => {
            const existing = store.scans.find((s) => s.id === item.scan_id);
            if (existing) {
              if (existing.user_id !== userId) {
                return {
                  scan_id: item.scan_id,
                  status: 'conflict',
                  scan: null,
                };
              }
              return {
                scan_id: item.scan_id,
                status: 'duplicate',
                scan: existing,
              };
            }

            serverSeqMs += 10;
            const serverTs = new Date(
              Date.parse(NOW_ISO) + serverSeqMs,
            ).toISOString();
            const newScan: Scan = {
              id: item.scan_id,
              room_id: item.room_id,
              user_id: userId,
              scanned_at: new Date(item.scanned_at).toISOString(),
              synced_at: serverTs,
              checklist: item.checklist ?? {},
              photo_url: null,
              created_at: serverTs,
            };

            store.scans.push(newScan);
            appendAuditEntry(store, item.scan_id, userId, action, serverTs);

            return { scan_id: item.scan_id, status: 'created', scan: newScan };
          });

          return { data: results, error: null };
        }

        if (fnName === 'attach_scan_photo') {
          if (store.failNextAttachPhotoRpc) {
            store.failNextAttachPhotoRpc = false;
            return {
              data: null,
              error: { code: '57014', message: 'statement timeout' },
            };
          }

          const scanId = args.p_scan_id as string;
          const userId = args.p_user_id as string;
          const photoUrl = args.p_photo_url as string;
          const action = (args.p_audit_action as string) ?? 'scan_photo_uploaded';

          const existing = store.scans.find((s) => s.id === scanId);
          if (!existing) {
            return {
              data: { status: 'not_found', scan: null, previous_photo_url: null },
              error: null,
            };
          }
          if (existing.user_id !== userId) {
            return {
              data: { status: 'forbidden', scan: null, previous_photo_url: null },
              error: null,
            };
          }

          const previousPhotoUrl = existing.photo_url;
          existing.photo_url = photoUrl;
          serverSeqMs += 10;
          const serverTs = new Date(Date.parse(NOW_ISO) + serverSeqMs).toISOString();
          appendAuditEntry(store, scanId, userId, action, serverTs);

          return {
            data: {
              status: 'updated',
              scan: { ...existing },
              previous_photo_url: previousPhotoUrl,
            },
            error: null,
          };
        }

        return { data: null, error: { code: '42883', message: 'Unknown RPC' } };
      });
    }),
    storage: {
      from(bucket: string) {
        return {
          upload: vi.fn(
            async (
              path: string,
              body: Buffer,
              opts: { contentType: string; upsert: boolean },
            ) => {
              if (store.failNextStorageUpload) {
                store.failNextStorageUpload = false;
                return {
                  data: null,
                  error: {
                    message: 'Storage service unavailable (internal key redacted)',
                  },
                };
              }
              store.storageObjects.set(path, {
                bucket,
                path,
                contentType: opts.contentType,
                size: body.length,
              });
              return { data: { path }, error: null };
            },
          ),
          remove: vi.fn(async (paths: string[]) => {
            for (const p of paths) {
              store.storageObjects.delete(p);
              store.removedStoragePaths.push(p);
            }
            return { data: paths, error: null };
          }),
          createSignedUrls: vi.fn(async (paths: string[]) => ({
            data: paths.map((p) => ({
              path: p,
              signedUrl: `https://signed.storage.local/${p}?token=shortlived`,
              error: null,
            })),
            error: null,
          })),
        };
      },
    },
  } as unknown as TypedSupabaseClient;

  return {
    serviceClient,
    createAuthClient: vi.fn(() => serviceClient),
    createUserClient: vi.fn(() => serviceClient),
    checkDatabaseConnection: vi.fn(async () => true),
  };
}

function buildMultipartBody(params: {
  fieldName?: string;
  filename: string;
  contentType: string;
  content: Buffer;
}): { boundary: string; payload: Buffer } {
  const boundary = '----TestBoundary123456';
  const fieldName = params.fieldName ?? 'photo';
  const header = Buffer.from(
    `--${boundary}\r\n` +
      `Content-Disposition: form-data; name="${fieldName}"; filename="${params.filename}"\r\n` +
      `Content-Type: ${params.contentType}\r\n\r\n`,
    'utf8',
  );
  const footer = Buffer.from(`\r\n--${boundary}--\r\n`, 'utf8');
  return {
    boundary,
    payload: Buffer.concat([header, params.content, footer]),
  };
}

describe('Phase 4: Scanning & Offline Sync API', () => {
  let app: FastifyInstance | null = null;

  afterEach(async () => {
    if (app) {
      await app.close();
      app = null;
    }
  });

  async function setupApp(storeOverrides?: Partial<InMemoryStore>) {
    const store = { ...createInitialStore(), ...storeOverrides };
    const supabase = createMockSupabase(store);
    app = await buildApp({
      env: createTestEnv(),
      supabase,
      now: () => new Date(NOW_ISO),
      timeZone: 'UTC',
      storageBucket: 'scan-proofs',
    });
    return { app, store };
  }

  describe('POST /api/v1/scans (Confirm Cleaning)', () => {
    it('records a valid QR scan, persists server timestamp, excludes qr_token, and appends valid audit_log', async () => {
      const { app, store } = await setupApp();
      const scanId = '30000000-0000-4000-8000-000000000001';

      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/scans',
        headers: { authorization: 'Bearer staff1-token' },
        payload: {
          scan_id: scanId,
          qr_token: QR_ROOM_1,
          scanned_at: '2026-12-17T08:30:00.000Z',
          checklist: { floors_mopped: true, trash_emptied: true },
        },
      });

      expect(res.statusCode).toBe(201);
      const body = res.json();
      expect(body.duplicate).toBe(false);
      expect(body.scan).toMatchObject({
        id: scanId,
        room_id: ROOM_1_ID,
        user_id: STAFF1_ID,
        scanned_at: '2026-12-17T08:30:00.000Z',
        checklist: { floors_mopped: true, trash_emptied: true },
        photo_url: null,
        room: {
          id: ROOM_1_ID,
          name: 'Main Lobby',
          floor: 'Floor 1',
          is_active: true,
        },
      });
      expect(body.scan.room.qr_token).toBeUndefined();
      expect(typeof body.scan.synced_at).toBe('string');
      expect(store.scans).toHaveLength(1);
      expect(store.auditLog).toHaveLength(1);
      expect(store.auditLog[0]?.action).toBe('scan_recorded');
      expect(verifyAuditChain(store.auditLog).valid).toBe(true);
    });

    it('rejects invalid QR token with 404', async () => {
      const { app, store } = await setupApp();

      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/scans',
        headers: { authorization: 'Bearer staff1-token' },
        payload: {
          scan_id: '30000000-0000-4000-8000-000000000002',
          qr_token: QR_UNKNOWN,
        },
      });

      expect(res.statusCode).toBe(404);
      expect(res.json().message).toMatch(/invalid qr token/i);
      expect(store.scans).toHaveLength(0);
    });

    it('rejects inactive room with 409', async () => {
      const { app, store } = await setupApp();

      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/scans',
        headers: { authorization: 'Bearer staff1-token' },
        payload: {
          scan_id: '30000000-0000-4000-8000-000000000003',
          qr_token: QR_ROOM_INACTIVE,
        },
      });

      expect(res.statusCode).toBe(409);
      expect(res.json().message).toMatch(/inactive/i);
      expect(store.scans).toHaveLength(0);
    });

    it('rejects unauthorized room access (no active schedule assigned to staff) with 403', async () => {
      const { app, store } = await setupApp();

      // ROOM_2 only has an INACTIVE schedule for staff1 and an active one for staff2
      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/scans',
        headers: { authorization: 'Bearer staff1-token' },
        payload: {
          scan_id: '30000000-0000-4000-8000-000000000004',
          qr_token: QR_ROOM_2,
        },
      });

      expect(res.statusCode).toBe(403);
      expect(res.json().message).toMatch(/not authorized/i);
      expect(store.scans).toHaveLength(0);
    });

    it('rejects scanning a room whose active schedule has not started yet (future start_date)', async () => {
      const { app, store } = await setupApp();

      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/scans',
        headers: { authorization: 'Bearer staff1-token' },
        payload: {
          scan_id: '30000000-0000-4000-8000-000000000005',
          qr_token: QR_ROOM_FUTURE,
        },
      });

      expect(res.statusCode).toBe(409);
      expect(res.json().message).toMatch(/no active cleaning schedule/i);
      expect(store.scans).toHaveLength(0);
    });

    it('rejects a scan submitted before the scheduled window starts with 409', async () => {
      const { app, store } = await setupApp();

      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/scans',
        headers: { authorization: 'Bearer staff1-token' },
        payload: {
          scan_id: '30000000-0000-4000-8000-000000000006',
          qr_token: QR_ROOM_1,
          scanned_at: '2026-12-17T07:59:59.000Z',
        },
      });

      expect(res.statusCode).toBe(409);
      expect(res.json().message).toMatch(/before the scheduled cleaning window starts at 08:00/i);
      expect(store.scans).toHaveLength(0);
      expect(store.auditLog).toHaveLength(0);
    });

    it('accepts a scan submitted exactly at the scheduled window start', async () => {
      const { app, store } = await setupApp();

      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/scans',
        headers: { authorization: 'Bearer staff1-token' },
        payload: {
          scan_id: '30000000-0000-4000-8000-000000000007',
          qr_token: QR_ROOM_1,
          scanned_at: '2026-12-17T08:00:00.000Z',
        },
      });

      expect(res.statusCode).toBe(201);
      expect(store.scans).toHaveLength(1);
    });

    it('returns existing scan on duplicate scan_id without creating duplicate scan or audit entry', async () => {
      const { app, store } = await setupApp();
      const scanId = '30000000-0000-4000-8000-000000000010';

      const first = await app.inject({
        method: 'POST',
        url: '/api/v1/scans',
        headers: { authorization: 'Bearer staff1-token' },
        payload: {
          scan_id: scanId,
          qr_token: QR_ROOM_1,
          checklist: { floors_mopped: true },
        },
      });
      expect(first.statusCode).toBe(201);

      const second = await app.inject({
        method: 'POST',
        url: '/api/v1/scans',
        headers: { authorization: 'Bearer staff1-token' },
        payload: {
          scan_id: scanId,
          qr_token: QR_ROOM_1,
          checklist: { floors_mopped: false },
        },
      });
      expect(second.statusCode).toBe(200);
      expect(second.json().duplicate).toBe(true);
      expect(second.json().scan.id).toBe(scanId);
      expect(second.json().scan.checklist).toEqual({ floors_mopped: true });
      expect(store.scans).toHaveLength(1);
      expect(store.auditLog).toHaveLength(1);
    });

    it('prevents duplicate scans under concurrent requests with the same scan_id', async () => {
      const { app, store } = await setupApp({ rpcDelayMs: 15 });
      const scanId = '30000000-0000-4000-8000-000000000011';

      const responses = await Promise.all(
        Array.from({ length: 5 }, () =>
          app.inject({
            method: 'POST',
            url: '/api/v1/scans',
            headers: { authorization: 'Bearer staff1-token' },
            payload: {
              scan_id: scanId,
              qr_token: QR_ROOM_1,
            },
          }),
        ),
      );

      const statusCodes = responses.map((r) => r.statusCode).sort();
      expect(statusCodes).toEqual([200, 200, 200, 200, 201]);
      expect(responses.filter((r) => r.json().duplicate === false)).toHaveLength(1);
      expect(responses.filter((r) => r.json().duplicate === true)).toHaveLength(4);
      expect(store.scans).toHaveLength(1);
      expect(store.auditLog).toHaveLength(1);
      expect(verifyAuditChain(store.auditLog).valid).toBe(true);
    });

    it('rejects unauthenticated, admin role, and client-supplied user_id', async () => {
      const { app } = await setupApp();

      const unauth = await app.inject({
        method: 'POST',
        url: '/api/v1/scans',
        payload: {
          scan_id: '30000000-0000-4000-8000-000000000012',
          qr_token: QR_ROOM_1,
        },
      });
      expect(unauth.statusCode).toBe(401);

      const adminRes = await app.inject({
        method: 'POST',
        url: '/api/v1/scans',
        headers: { authorization: 'Bearer admin-token' },
        payload: {
          scan_id: '30000000-0000-4000-8000-000000000012',
          qr_token: QR_ROOM_1,
        },
      });
      expect(adminRes.statusCode).toBe(403);

      const spoofedUser = await app.inject({
        method: 'POST',
        url: '/api/v1/scans',
        headers: { authorization: 'Bearer staff1-token' },
        payload: {
          scan_id: '30000000-0000-4000-8000-000000000012',
          qr_token: QR_ROOM_1,
          user_id: STAFF2_ID,
        },
      });
      expect(spoofedUser.statusCode).toBe(400);
    });
  });

  describe('POST /api/v1/scans/sync (Offline Batch Synchronization)', () => {
    it('syncs a valid offline batch and preserves client scan_id and scanned_at', async () => {
      const { app, store } = await setupApp();
      const scanA = '30000000-0000-4000-8000-000000000021';
      const scanB = '30000000-0000-4000-8000-000000000022';

      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/scans/sync',
        headers: { authorization: 'Bearer staff1-token' },
        payload: {
          scans: [
            {
              scan_id: scanA,
              qr_token: QR_ROOM_1,
              scanned_at: '2026-12-17T08:10:00.000Z',
              checklist: { floors_mopped: true },
            },
            {
              scan_id: scanB,
              qr_token: QR_ROOM_1,
              scanned_at: '2026-12-17T08:45:00.000Z',
              checklist: { glass_wiped: true },
            },
          ],
        },
      });

      expect(res.statusCode).toBe(200);
      const body = res.json();
      expect(body.summary).toEqual({
        total: 2,
        synced: 2,
        duplicate: 0,
        failed: 0,
      });
      expect(body.results).toHaveLength(2);
      expect(body.results[0]).toMatchObject({
        index: 0,
        scan_id: scanA,
        status: 'synced',
      });
      expect(body.results[1]).toMatchObject({
        index: 1,
        scan_id: scanB,
        status: 'synced',
      });
      expect(store.scans).toHaveLength(2);
      expect(verifyAuditChain(store.auditLog).valid).toBe(true);
    });

    it('marks offline scans submitted before the scheduled window start as failed', async () => {
      const { app, store } = await setupApp();
      const earlyId = '30000000-0000-4000-8000-000000000023';
      const validId = '30000000-0000-4000-8000-000000000024';

      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/scans/sync',
        headers: { authorization: 'Bearer staff1-token' },
        payload: {
          scans: [
            {
              scan_id: earlyId,
              qr_token: QR_ROOM_1,
              scanned_at: '2026-12-17T07:30:00.000Z',
            },
            {
              scan_id: validId,
              qr_token: QR_ROOM_1,
              scanned_at: '2026-12-17T08:00:00.000Z',
            },
          ],
        },
      });

      expect(res.statusCode).toBe(200);
      const body = res.json();
      expect(body.summary).toEqual({
        total: 2,
        synced: 1,
        duplicate: 0,
        failed: 1,
      });
      expect(body.results[0]).toMatchObject({
        index: 0,
        scan_id: earlyId,
        status: 'failed',
        error: {
          statusCode: 409,
          message: expect.stringMatching(/before the scheduled cleaning window starts at 08:00/i),
        },
      });
      expect(body.results[1]).toMatchObject({
        index: 1,
        scan_id: validId,
        status: 'synced',
      });
      expect(store.scans).toHaveLength(1);
      expect(store.scans[0]?.id).toBe(validId);
    });

    it('handles mixed valid, duplicate, and invalid entries without failing the entire batch', async () => {
      const { app, store } = await setupApp();
      const validId = '30000000-0000-4000-8000-000000000031';
      const invalidQrScanId = '30000000-0000-4000-8000-000000000032';
      const unauthorizedScanId = '30000000-0000-4000-8000-000000000033';

      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/scans/sync',
        headers: { authorization: 'Bearer staff1-token' },
        payload: {
          scans: [
            // 0: valid
            {
              scan_id: validId,
              qr_token: QR_ROOM_1,
              scanned_at: '2026-12-17T08:15:00.000Z',
            },
            // 1: duplicate within same batch
            {
              scan_id: validId,
              qr_token: QR_ROOM_1,
              scanned_at: '2026-12-17T08:15:00.000Z',
            },
            // 2: malformed UUID
            {
              scan_id: 'not-a-uuid',
              qr_token: QR_ROOM_1,
              scanned_at: '2026-12-17T08:20:00.000Z',
            },
            // 3: unknown QR token
            {
              scan_id: invalidQrScanId,
              qr_token: QR_UNKNOWN,
              scanned_at: '2026-12-17T08:25:00.000Z',
            },
            // 4: unauthorized room
            {
              scan_id: unauthorizedScanId,
              qr_token: QR_ROOM_2,
              scanned_at: '2026-12-17T08:30:00.000Z',
            },
          ],
        },
      });

      expect(res.statusCode).toBe(200);
      const body = res.json();
      expect(body.summary).toEqual({
        total: 5,
        synced: 1,
        duplicate: 1,
        failed: 3,
      });
      expect(body.results[0].status).toBe('synced');
      expect(body.results[1].status).toBe('duplicate');
      expect(body.results[2]).toMatchObject({
        index: 2,
        scan_id: 'not-a-uuid',
        status: 'failed',
        error: { statusCode: 400 },
      });
      expect(body.results[3]).toMatchObject({
        index: 3,
        scan_id: invalidQrScanId,
        status: 'failed',
        error: { statusCode: 404 },
      });
      expect(body.results[4]).toMatchObject({
        index: 4,
        scan_id: unauthorizedScanId,
        status: 'failed',
        error: { statusCode: 403 },
      });
      expect(store.scans).toHaveLength(1);
      expect(store.auditLog).toHaveLength(1);
    });

    it('is safely idempotent when the exact same batch is submitted multiple times', async () => {
      const { app, store } = await setupApp();
      const batchPayload = {
        scans: [
          {
            scan_id: '30000000-0000-4000-8000-000000000041',
            qr_token: QR_ROOM_1,
            scanned_at: '2026-12-17T08:05:00.000Z',
          },
          {
            scan_id: '30000000-0000-4000-8000-000000000042',
            qr_token: QR_ROOM_1,
            scanned_at: '2026-12-17T08:25:00.000Z',
          },
        ],
      };

      const first = await app.inject({
        method: 'POST',
        url: '/api/v1/scans/sync',
        headers: { authorization: 'Bearer staff1-token' },
        payload: batchPayload,
      });
      expect(first.statusCode).toBe(200);
      expect(first.json().summary).toEqual({
        total: 2,
        synced: 2,
        duplicate: 0,
        failed: 0,
      });

      const second = await app.inject({
        method: 'POST',
        url: '/api/v1/scans/sync',
        headers: { authorization: 'Bearer staff1-token' },
        payload: batchPayload,
      });
      expect(second.statusCode).toBe(200);
      expect(second.json().summary).toEqual({
        total: 2,
        synced: 0,
        duplicate: 2,
        failed: 0,
      });
      expect(store.scans).toHaveLength(2);
      expect(store.auditLog).toHaveLength(2);
      expect(verifyAuditChain(store.auditLog).valid).toBe(true);
    });
  });

  describe('POST /api/v1/scans/:id/photo (Upload Proof Photo)', () => {
    const EXISTING_SCAN_ID = '30000000-0000-4000-8000-000000000051';

    async function setupWithScan() {
      const { app, store } = await setupApp();
      store.scans.push({
        id: EXISTING_SCAN_ID,
        room_id: ROOM_1_ID,
        user_id: STAFF1_ID,
        scanned_at: '2026-12-17T08:30:00.000Z',
        synced_at: '2026-12-17T08:31:00.000Z',
        checklist: { floors_mopped: true },
        photo_url: null,
        created_at: '2026-12-17T08:31:00.000Z',
      });
      return { app, store };
    }

    it('uploads valid JPEG/PNG/WebP proof photos, saves collision-resistant path, and appends audit_log', async () => {
      const { app, store } = await setupWithScan();

      for (const sample of [
        { filename: 'proof.jpg', contentType: 'image/jpeg', content: VALID_JPEG_BUFFER, ext: 'jpg' },
        { filename: 'proof.png', contentType: 'image/png', content: VALID_PNG_BUFFER, ext: 'png' },
        { filename: 'proof.webp', contentType: 'image/webp', content: VALID_WEBP_BUFFER, ext: 'webp' },
      ]) {
        const { boundary, payload } = buildMultipartBody(sample);
        const res = await app.inject({
          method: 'POST',
          url: `/api/v1/scans/${EXISTING_SCAN_ID}/photo`,
          headers: {
            authorization: 'Bearer staff1-token',
            'content-type': `multipart/form-data; boundary=${boundary}`,
          },
          payload,
        });

        expect(res.statusCode).toBe(200);
        const body = res.json();
        expect(body.storage_path).toMatch(
          new RegExp(`^scans/${STAFF1_ID}/${EXISTING_SCAN_ID}/[0-9a-f-]+\\.${sample.ext}$`),
        );
        expect(body.scan.photo_url).toBe(body.storage_path);
        expect(store.storageObjects.has(body.storage_path)).toBe(true);
      }

      expect(store.auditLog).toHaveLength(3);
      expect(store.auditLog.every((a) => a.action === 'scan_photo_uploaded')).toBe(true);
      expect(verifyAuditChain(store.auditLog).valid).toBe(true);
    });

    it('accepts valid image bytes when mobile client declares mismatched image MIME or octet-stream', async () => {
      const { app, store } = await setupWithScan();

      for (const declaredType of ['image/png', 'application/octet-stream']) {
        const { boundary, payload } = buildMultipartBody({
          filename: 'recompressed-mobile.png',
          contentType: declaredType,
          content: VALID_JPEG_BUFFER,
        });

        const res = await app.inject({
          method: 'POST',
          url: `/api/v1/scans/${EXISTING_SCAN_ID}/photo`,
          headers: {
            authorization: 'Bearer staff1-token',
            'content-type': `multipart/form-data; boundary=${boundary}`,
          },
          payload,
        });

        expect(res.statusCode).toBe(200);
        const body = res.json();
        expect(body.storage_path).toMatch(
          new RegExp(`^scans/${STAFF1_ID}/${EXISTING_SCAN_ID}/[0-9a-f-]+\\.jpg$`),
        );
        expect(store.storageObjects.get(body.storage_path)?.contentType).toBe('image/jpeg');
      }
    });

    it('rejects unsupported MIME types, spoofed image magic bytes, and oversized files', async () => {
      const { app, store } = await setupWithScan();

      // Unsupported MIME type
      const pdfForm = buildMultipartBody({
        filename: 'doc.pdf',
        contentType: 'application/pdf',
        content: Buffer.from('%PDF-1.7 test content'),
      });
      const pdfRes = await app.inject({
        method: 'POST',
        url: `/api/v1/scans/${EXISTING_SCAN_ID}/photo`,
        headers: {
          authorization: 'Bearer staff1-token',
          'content-type': `multipart/form-data; boundary=${pdfForm.boundary}`,
        },
        payload: pdfForm.payload,
      });
      expect(pdfRes.statusCode).toBe(400);
      expect(pdfRes.json().message).toMatch(/unsupported image format/i);

      // Spoofed MIME type (claims image/jpeg, contains plain text)
      const spoofedForm = buildMultipartBody({
        filename: 'evil.jpg',
        contentType: 'image/jpeg',
        content: Buffer.from('<script>alert(1)</script>'),
      });
      const spoofedRes = await app.inject({
        method: 'POST',
        url: `/api/v1/scans/${EXISTING_SCAN_ID}/photo`,
        headers: {
          authorization: 'Bearer staff1-token',
          'content-type': `multipart/form-data; boundary=${spoofedForm.boundary}`,
        },
        payload: spoofedForm.payload,
      });
      expect(spoofedRes.statusCode).toBe(400);
      expect(spoofedRes.json().message).toMatch(/does not match a supported image format/i);

      // Oversized file (> 5 MiB)
      const hugeBuffer = Buffer.concat([
        VALID_JPEG_BUFFER,
        Buffer.alloc(5 * 1024 * 1024 + 1024, 0x00),
      ]);
      const hugeForm = buildMultipartBody({
        filename: 'huge.jpg',
        contentType: 'image/jpeg',
        content: hugeBuffer,
      });
      const hugeRes = await app.inject({
        method: 'POST',
        url: `/api/v1/scans/${EXISTING_SCAN_ID}/photo`,
        headers: {
          authorization: 'Bearer staff1-token',
          'content-type': `multipart/form-data; boundary=${hugeForm.boundary}`,
        },
        payload: hugeForm.payload,
      });
      expect(hugeRes.statusCode).toBe(413);
      expect(store.storageObjects.size).toBe(0);
    });

    it('enforces strict scan ownership (403 for another staff member, 404 for unknown scan)', async () => {
      const { app, store } = await setupWithScan();
      const { boundary, payload } = buildMultipartBody({
        filename: 'proof.jpg',
        contentType: 'image/jpeg',
        content: VALID_JPEG_BUFFER,
      });

      const otherStaffRes = await app.inject({
        method: 'POST',
        url: `/api/v1/scans/${EXISTING_SCAN_ID}/photo`,
        headers: {
          authorization: 'Bearer staff2-token',
          'content-type': `multipart/form-data; boundary=${boundary}`,
        },
        payload,
      });
      expect(otherStaffRes.statusCode).toBe(403);
      expect(store.storageObjects.size).toBe(0);

      const missingRes = await app.inject({
        method: 'POST',
        url: '/api/v1/scans/39999999-9999-4999-8999-999999999999/photo',
        headers: {
          authorization: 'Bearer staff1-token',
          'content-type': `multipart/form-data; boundary=${boundary}`,
        },
        payload,
      });
      expect(missingRes.statusCode).toBe(404);
      expect(store.storageObjects.size).toBe(0);
    });

    it('handles storage upload failure and cleans up orphaned file when DB update fails', async () => {
      const { app, store } = await setupWithScan();
      const { boundary, payload } = buildMultipartBody({
        filename: 'proof.jpg',
        contentType: 'image/jpeg',
        content: VALID_JPEG_BUFFER,
      });

      // 1. Storage failure
      store.failNextStorageUpload = true;
      const storageFailRes = await app.inject({
        method: 'POST',
        url: `/api/v1/scans/${EXISTING_SCAN_ID}/photo`,
        headers: {
          authorization: 'Bearer staff1-token',
          'content-type': `multipart/form-data; boundary=${boundary}`,
        },
        payload,
      });
      expect(storageFailRes.statusCode).toBe(503);
      expect(storageFailRes.json().message).toBe('Unable to upload proof photo');
      expect(storageFailRes.body).not.toContain('sb_secret_');

      // 2. DB failure after storage upload -> cleans up uploaded object
      store.failNextAttachPhotoRpc = true;
      const dbFailRes = await app.inject({
        method: 'POST',
        url: `/api/v1/scans/${EXISTING_SCAN_ID}/photo`,
        headers: {
          authorization: 'Bearer staff1-token',
          'content-type': `multipart/form-data; boundary=${boundary}`,
        },
        payload,
      });
      expect(dbFailRes.statusCode).toBe(503);
      expect(store.storageObjects.size).toBe(0);
      expect(store.removedStoragePaths).toHaveLength(1);
    });
  });

  describe('GET /api/v1/scans/my (Staff Scan History & Isolation)', () => {
    async function setupWithHistory() {
      const { app, store } = await setupApp();
      store.scans.push(
        {
          id: '30000000-0000-4000-8000-000000000101',
          room_id: ROOM_1_ID,
          user_id: STAFF1_ID,
          scanned_at: '2026-12-15T08:00:00.000Z',
          synced_at: '2026-12-15T08:01:00.000Z',
          checklist: { floors_mopped: true },
          photo_url: null,
          created_at: '2026-12-15T08:01:00.000Z',
        },
        {
          id: '30000000-0000-4000-8000-000000000102',
          room_id: ROOM_2_ID,
          user_id: STAFF1_ID,
          scanned_at: '2026-12-16T09:00:00.000Z',
          synced_at: '2026-12-16T09:01:00.000Z',
          checklist: { trash_emptied: true },
          photo_url: `scans/${STAFF1_ID}/30000000-0000-4000-8000-000000000102/proof.jpg`,
          created_at: '2026-12-16T09:01:00.000Z',
        },
        {
          id: '30000000-0000-4000-8000-000000000103',
          room_id: ROOM_1_ID,
          user_id: STAFF1_ID,
          scanned_at: '2026-12-17T08:30:00.000Z',
          synced_at: '2026-12-17T08:31:00.000Z',
          checklist: { glass_wiped: true },
          photo_url: null,
          created_at: '2026-12-17T08:31:00.000Z',
        },
        // Belongs to STAFF2 -> must NEVER appear in STAFF1's history
        {
          id: '30000000-0000-4000-8000-000000000201',
          room_id: ROOM_2_ID,
          user_id: STAFF2_ID,
          scanned_at: '2026-12-17T09:00:00.000Z',
          synced_at: '2026-12-17T09:01:00.000Z',
          checklist: {},
          photo_url: null,
          created_at: '2026-12-17T09:01:00.000Z',
        },
      );
      return { app, store };
    }

    it('returns paginated staff scan history sorted newest-first with room info and strict staff isolation', async () => {
      const { app } = await setupWithHistory();

      const page1 = await app.inject({
        method: 'GET',
        url: '/api/v1/scans/my?page=1&limit=2',
        headers: { authorization: 'Bearer staff1-token' },
      });

      expect(page1.statusCode).toBe(200);
      const body1 = page1.json();
      expect(body1.pagination).toEqual({
        page: 1,
        limit: 2,
        total: 3,
        totalPages: 2,
      });
      expect(body1.data.map((s: { id: string }) => s.id)).toEqual([
        '30000000-0000-4000-8000-000000000103',
        '30000000-0000-4000-8000-000000000102',
      ]);
      expect(body1.data[0].room).toEqual({
        id: ROOM_1_ID,
        name: 'Main Lobby',
        floor: 'Floor 1',
        is_active: true,
      });
      expect(body1.data[0].room.qr_token).toBeUndefined();
      expect(body1.data[0].photo_url).toBeNull();
      expect(body1.data[1].photo_url).toBe(
        `https://signed.storage.local/scans/${STAFF1_ID}/30000000-0000-4000-8000-000000000102/proof.jpg?token=shortlived`,
      );

      // Staff2 sees ONLY their own scan
      const staff2Res = await app.inject({
        method: 'GET',
        url: '/api/v1/scans/my',
        headers: { authorization: 'Bearer staff2-token' },
      });
      expect(staff2Res.statusCode).toBe(200);
      expect(staff2Res.json().pagination.total).toBe(1);
      expect(staff2Res.json().data[0].id).toBe(
        '30000000-0000-4000-8000-000000000201',
      );
    });

    it('supports date range, room_id, and has_photo filters, and rejects invalid ranges or user_id spoofing', async () => {
      const { app } = await setupWithHistory();

      const byRoom = await app.inject({
        method: 'GET',
        url: `/api/v1/scans/my?room_id=${ROOM_1_ID}`,
        headers: { authorization: 'Bearer staff1-token' },
      });
      expect(byRoom.statusCode).toBe(200);
      expect(byRoom.json().data).toHaveLength(2);

      const byDate = await app.inject({
        method: 'GET',
        url: '/api/v1/scans/my?from=2026-12-16&to=2026-12-16',
        headers: { authorization: 'Bearer staff1-token' },
      });
      expect(byDate.statusCode).toBe(200);
      expect(byDate.json().data.map((s: { id: string }) => s.id)).toEqual([
        '30000000-0000-4000-8000-000000000102',
      ]);

      const withPhoto = await app.inject({
        method: 'GET',
        url: '/api/v1/scans/my?has_photo=true',
        headers: { authorization: 'Bearer staff1-token' },
      });
      expect(withPhoto.statusCode).toBe(200);
      expect(withPhoto.json().data).toHaveLength(1);

      const invalidRange = await app.inject({
        method: 'GET',
        url: '/api/v1/scans/my?from=2026-12-18&to=2026-12-16',
        headers: { authorization: 'Bearer staff1-token' },
      });
      expect(invalidRange.statusCode).toBe(400);

      const spoofedQuery = await app.inject({
        method: 'GET',
        url: `/api/v1/scans/my?user_id=${STAFF2_ID}`,
        headers: { authorization: 'Bearer staff1-token' },
      });
      expect(spoofedQuery.statusCode).toBe(400);
    });
  });
});
