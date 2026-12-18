import { vi } from 'vitest';
import type { Env } from '../src/config/env.js';
import type {
  SupabaseClients,
  TypedSupabaseClient,
} from '../src/config/supabase.js';

export function createTestEnv(overrides: Partial<Env> = {}): Env {
  return {
    NODE_ENV: 'test',
    PORT: 4000,
    HOST: '127.0.0.1',
    SUPABASE_URL: 'https://example-project.supabase.co',
    SUPABASE_SECRET_KEY: 'sb_secret_test_placeholder',
    CORS_ORIGIN: 'http://localhost:5173',
    ...overrides,
  };
}

export function createMockSupabaseClients(
  checkDatabaseConnection: () => Promise<boolean> = async () => true,
): SupabaseClients {
  const mockClient = {} as TypedSupabaseClient;

  return {
    serviceClient: mockClient,
    createAuthClient: vi.fn(() => mockClient),
    createUserClient: vi.fn(() => mockClient),
    checkDatabaseConnection: vi.fn(checkDatabaseConnection),
  };
}
