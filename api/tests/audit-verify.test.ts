import type { FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildApp } from '../src/app.js';
import type {
  SupabaseClients,
  TypedSupabaseClient,
} from '../src/config/supabase.js';
import { verifyAuditLogEntries } from '../src/modules/audit/audit.service.js';
import type { AuditLogRow } from '../src/modules/audit/audit.types.js';
import type { Profile } from '../src/types/database.js';
import { computeAuditHash } from '../src/utils/audit-hash.js';
import { createTestEnv } from './helpers.js';

const ADMIN_ID = '22222222-2222-4222-8222-222222222222';
const STAFF1_ID = '11111111-1111-4111-8111-111111111111';
const VERIFIED_AT = '2026-12-17T12:00:00.000Z';

function buildValidChain(count: number): AuditLogRow[] {
  const entries: AuditLogRow[] = [];
  let prevHash: string | null = null;
  const baseMs = Date.parse('2026-12-17T08:00:00.000Z');

  for (let i = 0; i < count; i += 1) {
    const id = `40000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`;
    const scanId = `30000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`;
    const createdAt = new Date(baseMs + i * 1000).toISOString();
    const action = i % 2 === 0 ? 'scan_recorded' : 'scan_photo_uploaded';
    const hash = computeAuditHash({
      prevHash,
      scanId,
      actorId: STAFF1_ID,
      action,
      createdAt,
    });
    entries.push({
      id,
      scan_id: scanId,
      actor_id: STAFF1_ID,
      action,
      created_at: createdAt,
      prev_hash: prevHash,
      hash,
    });
    prevHash = hash;
  }

  return entries;
}

describe('verifyAuditLogEntries (Unit)', () => {
  it('verifies a valid multi-record hash chain', () => {
    const chain = buildValidChain(5);
    const result = verifyAuditLogEntries(chain, VERIFIED_AT);

    expect(result).toEqual({
      valid: true,
      total_records: 5,
      verified_records: 5,
      first_failure: null,
      verified_at: VERIFIED_AT,
    });
  });

  it('returns valid for an empty audit log', () => {
    const result = verifyAuditLogEntries([], VERIFIED_AT);

    expect(result).toEqual({
      valid: true,
      total_records: 0,
      verified_records: 0,
      first_failure: null,
      verified_at: VERIFIED_AT,
    });
  });

  it('detects invalid initial hash on genesis record', () => {
    const chain = buildValidChain(2);
    const tampered: AuditLogRow[] = [
      { ...chain[0]!, prev_hash: 'a'.repeat(64) },
      chain[1]!,
    ];

    const result = verifyAuditLogEntries(tampered, VERIFIED_AT);
    expect(result.valid).toBe(false);
    expect(result.total_records).toBe(2);
    expect(result.verified_records).toBe(0);
    expect(result.first_failure?.index).toBe(0);
    expect(result.first_failure?.type).toBe('invalid_initial_hash');
  });

  it('detects modified record hash and reports the first failure', () => {
    const chain = buildValidChain(4);
    const tampered: AuditLogRow[] = [
      chain[0]!,
      { ...chain[1]!, hash: 'f'.repeat(64) },
      { ...chain[2]!, action: 'tampered_action' },
      chain[3]!,
    ];

    const result = verifyAuditLogEntries(tampered, VERIFIED_AT);
    expect(result.valid).toBe(false);
    expect(result.total_records).toBe(4);
    expect(result.verified_records).toBe(1);
    expect(result.first_failure?.index).toBe(1);
    expect(result.first_failure?.entry_id).toBe(chain[1]!.id);
    expect(result.first_failure?.type).toBe('hash_mismatch');
    expect(result.first_failure?.expected_hash).toBe(chain[1]!.hash);
    expect(result.first_failure?.actual_hash).toBe('f'.repeat(64));
  });

  it('detects broken prev_hash link between consecutive records', () => {
    const chain = buildValidChain(3);
    const brokenPrevHash = '0'.repeat(64);
    const recomputedHash = computeAuditHash({
      prevHash: brokenPrevHash,
      scanId: chain[2]!.scan_id,
      actorId: chain[2]!.actor_id,
      action: chain[2]!.action,
      createdAt: chain[2]!.created_at,
    });

    const tampered: AuditLogRow[] = [
      chain[0]!,
      chain[1]!,
      { ...chain[2]!, prev_hash: brokenPrevHash, hash: recomputedHash },
    ];

    const result = verifyAuditLogEntries(tampered, VERIFIED_AT);
    expect(result.valid).toBe(false);
    expect(result.total_records).toBe(3);
    expect(result.verified_records).toBe(2);
    expect(result.first_failure?.index).toBe(2);
    expect(result.first_failure?.type).toBe('broken_prev_hash_link');
    expect(result.first_failure?.expected_prev_hash).toBe(chain[1]!.hash);
    expect(result.first_failure?.actual_prev_hash).toBe(brokenPrevHash);
  });
});

describe('GET /api/v1/audit/verify (HTTP)', () => {
  const apps: FastifyInstance[] = [];

  afterEach(async () => {
    await Promise.all(apps.splice(0).map((a) => a.close()));
  });

  function createMockSupabase(auditRows: AuditLogRow[]) {
    const mutationSpy = vi.fn();
    const profiles: Record<string, Profile> = {
      [ADMIN_ID]: {
        id: ADMIN_ID,
        name: 'Amina Hassan',
        role: 'admin',
        created_at: VERIFIED_AT,
        updated_at: VERIFIED_AT,
      },
      [STAFF1_ID]: {
        id: STAFF1_ID,
        name: 'Omar Khaled',
        role: 'staff',
        created_at: VERIFIED_AT,
        updated_at: VERIFIED_AT,
      },
    };
    const tokenMap: Record<string, { id: string; email: string }> = {
      'admin-token': { id: ADMIN_ID, email: 'admin@example.com' },
      'staff1-token': { id: STAFF1_ID, email: 'staff1@example.com' },
    };

    const makeQuery = (table: string) => {
      const filters: Array<(row: Record<string, unknown>) => boolean> = [];
      const orders: Array<{ col: string; ascending: boolean }> = [];
      let rangeBounds: [number, number] | null = null;

      const execute = () => {
        let rows: Record<string, unknown>[] = [];
        if (table === 'profiles') {
          rows = Object.values(profiles).map((r) => ({ ...r }));
        } else if (table === 'audit_log') {
          rows = auditRows.map((r) => ({ ...r }));
        }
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
        const sliced = rangeBounds
          ? sorted.slice(rangeBounds[0], rangeBounds[1] + 1)
          : sorted;
        return { data: sliced, error: null };
      };

      const builder = {
        select: () => builder,
        eq(col: string, val: unknown) {
          filters.push((row) => row[col] === val);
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
        insert: mutationSpy,
        update: mutationSpy,
        delete: mutationSpy,
        upsert: mutationSpy,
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
      rpc: mutationSpy,
    } as unknown as TypedSupabaseClient;

    const clients: SupabaseClients = {
      serviceClient,
      createAuthClient: vi.fn(() => serviceClient),
      createUserClient: vi.fn(() => serviceClient),
      checkDatabaseConnection: vi.fn(async () => true),
    };

    return { clients, mutationSpy };
  }

  it('verifies a valid chain in read-only mode without any mutations', async () => {
    const chain = buildValidChain(3);
    const { clients, mutationSpy } = createMockSupabase(chain);
    const app = await buildApp({
      env: createTestEnv(),
      supabase: clients,
      now: () => new Date(VERIFIED_AT),
    });
    apps.push(app);

    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/audit/verify',
      headers: { authorization: 'Bearer admin-token' },
    });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({
      valid: true,
      total_records: 3,
      verified_records: 3,
      first_failure: null,
      verified_at: VERIFIED_AT,
    });
    expect(mutationSpy).not.toHaveBeenCalled();
  });

  it('returns 401 for unauthenticated requests and 403 for staff users', async () => {
    const { clients } = createMockSupabase([]);
    const app = await buildApp({
      env: createTestEnv(),
      supabase: clients,
      now: () => new Date(VERIFIED_AT),
    });
    apps.push(app);

    const unauth = await app.inject({
      method: 'GET',
      url: '/api/v1/audit/verify',
    });
    expect(unauth.statusCode).toBe(401);

    const staffRes = await app.inject({
      method: 'GET',
      url: '/api/v1/audit/verify',
      headers: { authorization: 'Bearer staff1-token' },
    });
    expect(staffRes.statusCode).toBe(403);
  });
});
