import { describe, expect, it, vi } from 'vitest';
import { createSupabaseClients } from '../src/config/supabase.js';
import { createTestEnv } from './helpers.js';

describe('supabase configuration', () => {
  it('separates service, auth, and user-authenticated clients without exposing secrets', () => {
    const env = createTestEnv();
    const clients = createSupabaseClients(env);

    expect(clients.serviceClient).toBeDefined();

    const authClient1 = clients.createAuthClient();
    const authClient2 = clients.createAuthClient();
    expect(authClient1).toBeDefined();
    expect(authClient1).not.toBe(clients.serviceClient);
    expect(authClient1).not.toBe(authClient2);

    const userClient = clients.createUserClient('user-jwt-token');
    expect(userClient).toBeDefined();
    expect(userClient).not.toBe(clients.serviceClient);
    expect(userClient).not.toBe(authClient1);

    expect(() => clients.createUserClient('   ')).toThrow(
      'User access token must be a non-empty string',
    );

    const serializedKeys = Object.keys(clients);
    expect(serializedKeys).not.toContain('SUPABASE_SECRET_KEY');
    expect(serializedKeys).not.toContain('secretKey');
    expect(serializedKeys).not.toContain('SUPABASE_PUBLISHABLE_KEY');
  });

  it('checks database connectivity using apikey header only for sb_secret_ keys', async () => {
    const env = createTestEnv({
      SUPABASE_SECRET_KEY: 'sb_secret_test_placeholder',
    });
    const mockFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(null, { status: 200 }),
    );

    const clients = createSupabaseClients(env, { fetch: mockFetch });
    const healthy = await clients.checkDatabaseConnection(2_000);

    expect(healthy).toBe(true);
    expect(mockFetch).toHaveBeenCalledTimes(1);

    const [url, init] = mockFetch.mock.calls[0] ?? [];
    expect(String(url)).toBe('https://example-project.supabase.co/rest/v1/');
    expect(init?.method).toBe('HEAD');

    const headers = init?.headers as Record<string, string>;
    expect(headers.apikey).toBe(env.SUPABASE_SECRET_KEY);
    expect(headers.Authorization).toBeUndefined();
  });

  it('includes Bearer authorization header for legacy JWT keys during health check', async () => {
    const env = createTestEnv({
      SUPABASE_SECRET_KEY: 'legacy-jwt-secret-key',
    });
    const mockFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(null, { status: 200 }),
    );

    const clients = createSupabaseClients(env, { fetch: mockFetch });
    const healthy = await clients.checkDatabaseConnection(2_000);

    expect(healthy).toBe(true);

    const [, init] = mockFetch.mock.calls[0] ?? [];
    const headers = init?.headers as Record<string, string>;
    expect(headers.apikey).toBe(env.SUPABASE_SECRET_KEY);
    expect(headers.Authorization).toBe(`Bearer ${env.SUPABASE_SECRET_KEY}`);
  });

  it('returns false when Supabase responds with non-2xx or network error', async () => {
    const env = createTestEnv();

    const failingStatusFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(null, { status: 503 }),
    );
    const clientsWith503 = createSupabaseClients(env, {
      fetch: failingStatusFetch,
    });
    expect(await clientsWith503.checkDatabaseConnection()).toBe(false);

    const networkErrorFetch = vi
      .fn<typeof fetch>()
      .mockRejectedValue(new Error('ECONNREFUSED 127.0.0.1:54321'));
    const clientsWithNetworkError = createSupabaseClients(env, {
      fetch: networkErrorFetch,
    });
    expect(await clientsWithNetworkError.checkDatabaseConnection()).toBe(false);
  });
});
