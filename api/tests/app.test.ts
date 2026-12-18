import { afterEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { buildApp } from '../src/app.js';
import { startServer } from '../src/server.js';
import { AppError } from '../src/utils/errors.js';
import { createMockSupabaseClients, createTestEnv } from './helpers.js';

describe('application foundation', () => {
  let app: FastifyInstance | undefined;

  afterEach(async () => {
    if (app) {
      await app.close();
      app = undefined;
    }
  });

  it('builds and starts the application successfully', async () => {
    app = await buildApp({
      env: createTestEnv(),
      supabase: createMockSupabaseClients(),
      logger: false,
    });

    await app.ready();

    const response = await app.inject({
      method: 'GET',
      url: '/api/v1/health',
    });

    expect(response.statusCode).toBe(200);
  });

  it('avoids duplicate server initialization via startServer', async () => {
    const env = createTestEnv({ HOST: '127.0.0.1', PORT: 0 });
    const supabase = createMockSupabaseClients();

    const first = await startServer({
      env,
      supabase,
      logger: false,
      registerSignalHandlers: false,
    });
    app = first;

    const second = await startServer({
      env,
      supabase,
      logger: false,
      registerSignalHandlers: false,
    });

    expect(second).toBe(first);
  });

  it('returns consistent 404 responses for unknown routes without echoing query strings', async () => {
    app = await buildApp({
      env: createTestEnv(),
      supabase: createMockSupabaseClients(),
      logger: false,
    });

    const response = await app.inject({
      method: 'GET',
      url: '/api/v1/does-not-exist?token=sensitive-value',
    });

    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({
      statusCode: 404,
      error: 'Not Found',
      message: 'Route GET /api/v1/does-not-exist not found',
    });
    expect(response.body).not.toContain('sensitive-value');
  });

  it('centralized error handler formats ZodError and AppError consistently', async () => {
    app = await buildApp({
      env: createTestEnv(),
      supabase: createMockSupabaseClients(),
      logger: false,
    });

    app.get('/api/v1/_test/zod-error', async () => {
      z.object({ name: z.string().min(3) }).parse({ name: 'a' });
    });

    app.get('/api/v1/_test/app-error', async () => {
      throw new AppError(400, 'Invalid request data');
    });

    const zodRes = await app.inject({
      method: 'GET',
      url: '/api/v1/_test/zod-error',
    });

    expect(zodRes.statusCode).toBe(400);
    expect(zodRes.json()).toMatchObject({
      statusCode: 400,
      error: 'Bad Request',
    });
    expect(zodRes.json<{ message: string }>().message).toContain('name');

    const appErrRes = await app.inject({
      method: 'GET',
      url: '/api/v1/_test/app-error',
    });

    expect(appErrRes.statusCode).toBe(400);
    expect(appErrRes.json()).toEqual({
      statusCode: 400,
      error: 'Bad Request',
      message: 'Invalid request data',
    });
  });

  it('centralized error handler hides internal errors and stack traces in production', async () => {
    app = await buildApp({
      env: createTestEnv({ NODE_ENV: 'production' }),
      supabase: createMockSupabaseClients(),
      logger: false,
    });

    app.get('/api/v1/_test/crash', async () => {
      throw new Error('Sensitive internal SQL connection failure');
    });

    const response = await app.inject({
      method: 'GET',
      url: '/api/v1/_test/crash',
    });

    expect(response.statusCode).toBe(500);
    expect(response.json()).toEqual({
      statusCode: 500,
      error: 'Internal Server Error',
      message: 'Internal server error',
    });
    expect(response.body).not.toContain('Sensitive internal SQL');
    expect(response.body).not.toContain('stack');
  });

  it('returns consistent 429 error responses when rate limit is exceeded', async () => {
    app = await buildApp({
      env: createTestEnv(),
      supabase: createMockSupabaseClients(),
      logger: false,
      rateLimit: {
        max: 2,
        timeWindow: '1 minute',
      },
    });

    const res1 = await app.inject({ method: 'GET', url: '/api/v1/health' });
    const res2 = await app.inject({ method: 'GET', url: '/api/v1/health' });
    const res3 = await app.inject({ method: 'GET', url: '/api/v1/health' });

    expect(res1.statusCode).toBe(200);
    expect(res2.statusCode).toBe(200);
    expect(res3.statusCode).toBe(429);
    expect(res3.json()).toMatchObject({
      statusCode: 429,
      error: 'Too Many Requests',
    });
  });
});
