import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../types/database.js';
import type { Env } from './env.js';

export type TypedSupabaseClient = SupabaseClient<Database>;

const DEFAULT_DB_TIMEOUT_MS = 10_000;
const DEFAULT_HEALTH_CHECK_TIMEOUT_MS = 5_000;

const SERVER_AUTH_OPTIONS = {
  autoRefreshToken: false,
  persistSession: false,
  detectSessionInUrl: false,
} as const;

function isOpaqueSupabaseKey(key: string): boolean {
  return key.startsWith('sb_secret_') || key.startsWith('sb_publishable_');
}

function buildHealthHeaders(apiKey: string): Record<string, string> {
  if (isOpaqueSupabaseKey(apiKey)) {
    return { apikey: apiKey };
  }

  return {
    apikey: apiKey,
    Authorization: `Bearer ${apiKey}`,
  };
}

export interface SupabaseClients {
  /**
   * Privileged server-side client using SUPABASE_SECRET_KEY.
   *
   * SECURITY:
   * - Server-side only; never expose to clients or serialize in logs/responses.
   * - Bypasses PostgreSQL RLS. Use ONLY for explicitly authorized privileged
   *   server operations, never as a replacement for authorization or RLS.
   */
  readonly serviceClient: TypedSupabaseClient;

  /**
   * Creates an isolated per-request stateless client for Supabase Auth
   * operations (login, password recovery) so in-memory auth state never
   * mutates the shared `serviceClient` across concurrent requests.
   */
  createAuthClient(): TypedSupabaseClient;

  /**
   * Creates a stateless per-request Supabase client scoped to an authenticated
   * user's access token, separating user-authenticated operations from
   * privileged server operations.
   */
  createUserClient(accessToken: string): TypedSupabaseClient;

  /**
   * Performs a lightweight, business-module-independent connectivity check
   * against the Supabase PostgREST endpoint without exposing credentials or
   * internal errors.
   */
  checkDatabaseConnection(timeoutMs?: number): Promise<boolean>;
}

export interface CreateSupabaseClientsOptions {
  fetch?: typeof fetch;
}

export function createSupabaseClients(
  env: Env,
  options: CreateSupabaseClientsOptions = {},
): SupabaseClients {
  const fetchImpl = options.fetch ?? globalThis.fetch;
  const supabaseUrl = env.SUPABASE_URL;
  const secretKey = env.SUPABASE_SECRET_KEY;
  const publicApiKey = env.SUPABASE_PUBLISHABLE_KEY ?? secretKey;

  const serviceClient = createClient<Database>(supabaseUrl, secretKey, {
    auth: SERVER_AUTH_OPTIONS,
    db: {
      timeout: DEFAULT_DB_TIMEOUT_MS,
    },
    global: {
      fetch: fetchImpl,
    },
  });

  function createAuthClient(): TypedSupabaseClient {
    return createClient<Database>(supabaseUrl, publicApiKey, {
      auth: SERVER_AUTH_OPTIONS,
      db: {
        timeout: DEFAULT_DB_TIMEOUT_MS,
      },
      global: {
        fetch: fetchImpl,
      },
    });
  }

  function createUserClient(accessToken: string): TypedSupabaseClient {
    const trimmedToken = accessToken.trim();
    if (trimmedToken.length === 0) {
      throw new Error('User access token must be a non-empty string');
    }

    return createClient<Database>(supabaseUrl, publicApiKey, {
      auth: SERVER_AUTH_OPTIONS,
      db: {
        timeout: DEFAULT_DB_TIMEOUT_MS,
      },
      global: {
        fetch: fetchImpl,
        headers: {
          Authorization: `Bearer ${trimmedToken}`,
        },
      },
    });
  }

  async function checkDatabaseConnection(
    timeoutMs: number = DEFAULT_HEALTH_CHECK_TIMEOUT_MS,
  ): Promise<boolean> {
    try {
      const healthUrl = new URL('/rest/v1/', supabaseUrl);
      const response = await fetchImpl(healthUrl, {
        method: 'HEAD',
        headers: buildHealthHeaders(secretKey),
        signal: AbortSignal.timeout(timeoutMs),
      });

      return response.ok;
    } catch {
      return false;
    }
  }

  return {
    serviceClient,
    createAuthClient,
    createUserClient,
    checkDatabaseConnection,
  };
}
