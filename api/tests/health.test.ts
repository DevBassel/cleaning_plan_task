import { afterEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';
import { createMockSupabaseClients, createTestEnv } from './helpers.js';

describe('health endpoints', () => {
  let app: FastifyInstance | undefined;

  afterEach(async () => {
    if (app) {
      await app.close();
      app = undefined;
    }
  });

  it('GET /api/v1/health returns HTTP 200 with expected fields', async () => {
    app = await buildApp({
      env: createTestEnv({ NODE_ENV: 'development' }),
      supabase: createMockSupabaseClients(),
      logger: false,
    });

    const response = await app.inject({
      method: 'GET',
      url: '/api/v1/health',
    });

    expect(response.statusCode).toBe(200);

    const body = response.json<{
      status: string;
      timestamp: string;
      environment: string;
    }>();

    expect(body.status).toBe('ok');
    expect(body.environment).toBe('development');
    expect(Number.isNaN(Date.parse(body.timestamp))).toBe(false);
    expect(new Date(body.timestamp).toISOString()).toBe(body.timestamp);
  });

  it('GET /api/v1/health includes Helmet security and CORS headers', async () => {
    app = await buildApp({
      env: createTestEnv({ CORS_ORIGIN: 'http://localhost:5173' }),
      supabase: createMockSupabaseClients(),
      logger: false,
    });

    const response = await app.inject({
      method: 'GET',
      url: '/api/v1/health',
      headers: {
        origin: 'http://localhost:5173',
      },
    });

    expect(response.statusCode).toBe(200);
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['access-control-allow-origin']).toBe(
      'http://localhost:5173',
    );
  });

  it('GET /api/v1/health/database returns HTTP 200 when Supabase is reachable', async () => {
    const supabase = createMockSupabaseClients(async () => true);
    app = await buildApp({
      env: createTestEnv({ NODE_ENV: 'test' }),
      supabase,
      logger: false,
    });

    const response = await app.inject({
      method: 'GET',
      url: '/api/v1/health/database',
    });

    expect(response.statusCode).toBe(200);
    expect(supabase.checkDatabaseConnection).toHaveBeenCalledTimes(1);

    const body = response.json<{
      status: string;
      database: string;
      timestamp: string;
      environment: string;
    }>();

    expect(body.status).toBe('ok');
    expect(body.database).toBe('connected');
    expect(body.environment).toBe('test');
    expect(Number.isNaN(Date.parse(body.timestamp))).toBe(false);
  });

  it('GET /api/v1/health/database returns HTTP 503 without leaking internal details on failure', async () => {
    const supabase = createMockSupabaseClients(async () => {
      throw new Error(
        'postgresql://postgres:secret-password@internal-host:5432/postgres',
      );
    });

    app = await buildApp({
      env: createTestEnv({ NODE_ENV: 'production' }),
      supabase,
      logger: false,
    });

    const response = await app.inject({
      method: 'GET',
      url: '/api/v1/health/database',
    });

    expect(response.statusCode).toBe(503);

    const body = response.json<{
      statusCode: number;
      error: string;
      message: string;
    }>();

    expect(body).toEqual({
      statusCode: 503,
      error: 'Service Unavailable',
      message: 'Database connectivity check failed',
    });
    expect(response.body).not.toContain('secret-password');
    expect(response.body).not.toContain('internal-host');
    expect(response.body).not.toContain('stack');
  });
});
