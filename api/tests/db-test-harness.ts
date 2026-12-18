import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { loadOrderedMigrations } from '../database/scripts/load-migrations.js';

export interface SupabaseTestDb {
  db: PGlite;
  close(): Promise<void>;
  /**
   * Executes a callback inside a transaction as a specific PostgreSQL role
   * (`anon`, `authenticated`, or `service_role`) with Supabase JWT claims
   * populated so `auth.uid()` resolves identically to Supabase PostgREST.
   */
  asRole<T>(
    role: 'anon' | 'authenticated' | 'service_role',
    userId: string | null,
    fn: (tx: Parameters<PGlite['transaction']>[0] extends (tx: infer Tx) => Promise<unknown> ? Tx : never) => Promise<T>,
  ): Promise<T>;
}

/**
 * Bootstraps an in-memory PostgreSQL (PGlite) database with minimal Supabase
 * Auth primitives (`auth.users`, `auth.uid()`, and `anon`/`authenticated`/
 * `service_role` roles), then applies all SQL migrations in `database/migrations/`
 * in dependency order.
 */
export async function createMigratedTestDatabase(): Promise<SupabaseTestDb> {
  const db = new PGlite({
    extensions: { pgcrypto },
  });

  await db.exec(`
    DO $$
    BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        CREATE ROLE anon NOLOGIN;
      END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        CREATE ROLE authenticated NOLOGIN;
      END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
        CREATE ROLE service_role NOLOGIN BYPASSRLS;
      END IF;
    END $$;

    CREATE SCHEMA IF NOT EXISTS auth;
    GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
    GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

    CREATE TABLE auth.users (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      email TEXT UNIQUE NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE OR REPLACE FUNCTION auth.uid()
    RETURNS UUID
    LANGUAGE sql
    STABLE
    AS $$
      SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid;
    $$;

    GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated, service_role;
  `);

  const migrations = await loadOrderedMigrations();
  for (const migration of migrations) {
    await db.exec(migration.sql);
  }

  async function asRole<T>(
    role: 'anon' | 'authenticated' | 'service_role',
    userId: string | null,
    fn: (
      tx: Parameters<PGlite['transaction']>[0] extends (tx: infer Tx) => Promise<unknown>
        ? Tx
        : never,
    ) => Promise<T>,
  ): Promise<T> {
    return db.transaction(async (tx) => {
      await tx.exec(`SET LOCAL ROLE ${role};`);
      await tx.query(`SELECT set_config('request.jwt.claim.sub', $1, true)`, [
        userId ?? '',
      ]);
      return fn(tx);
    });
  }

  return {
    db,
    close: () => db.close(),
    asRole,
  };
}
