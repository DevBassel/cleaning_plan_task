import { AuthApiError, AuthRetryableFetchError } from '@supabase/supabase-js';
import type { FastifyBaseLogger, FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildApp } from '../src/app.js';
import type {
  SupabaseClients,
  TypedSupabaseClient,
} from '../src/config/supabase.js';
import {
  createAuthService,
  PASSWORD_RESET_SUCCESS_MESSAGE,
} from '../src/modules/auth/auth.service.js';
import { createTestEnv } from './helpers.js';

const USER_ID = '11111111-1111-4111-8111-111111111111';

interface ResetMockSuite {
  supabase: SupabaseClients;
  authSetSession: ReturnType<typeof vi.fn>;
  authVerifyOtp: ReturnType<typeof vi.fn>;
  authUpdateUser: ReturnType<typeof vi.fn>;
  authSignOut: ReturnType<typeof vi.fn>;
  createAuthClientSpy: ReturnType<typeof vi.fn>;
}

function createResetMockSuite(): ResetMockSuite {
  const authSetSession = vi.fn();
  const authVerifyOtp = vi.fn();
  const authUpdateUser = vi.fn();
  const authSignOut = vi.fn().mockResolvedValue({ error: null });

  const createAuthClientSpy = vi.fn(
    () =>
      ({
        auth: {
          setSession: authSetSession,
          verifyOtp: authVerifyOtp,
          updateUser: authUpdateUser,
          signOut: authSignOut,
        },
      }) as unknown as TypedSupabaseClient,
  );

  const supabase: SupabaseClients = {
    serviceClient: {} as TypedSupabaseClient,
    createAuthClient: createAuthClientSpy,
    createUserClient: vi.fn(() => ({}) as TypedSupabaseClient),
    checkDatabaseConnection: vi.fn(async () => true),
  };

  return {
    supabase,
    authSetSession,
    authVerifyOtp,
    authUpdateUser,
    authSignOut,
    createAuthClientSpy,
  };
}

function mockRecoverySessionResult() {
  return {
    data: {
      user: { id: USER_ID, email: 'staff1@orderking.local' },
      session: {
        access_token: 'eyJ.recovery.jwt',
        refresh_token: 'recovery-refresh-token',
      },
    },
    error: null,
  };
}

describe('password reset static page and API endpoint', () => {
  let app: FastifyInstance | undefined;

  afterEach(async () => {
    if (app) {
      await app.close();
      app = undefined;
    }
  });

  describe('static reset password page routes', () => {
    it('serves GET /reset-password, /reset-password/, and /reset-password/index.html with strict CSP and no-store headers', async () => {
      const mocks = createResetMockSuite();
      app = await buildApp({
        env: createTestEnv(),
        supabase: mocks.supabase,
        logger: false,
      });

      for (const url of [
        '/reset-password',
        '/reset-password/',
        '/reset-password/index.html',
      ]) {
        const res = await app.inject({ method: 'GET', url });

        expect(res.statusCode).toBe(200);
        expect(res.headers['content-type']).toBe('text/html; charset=utf-8');
        expect(res.headers['cache-control']).toBe('no-store');
        expect(res.headers['pragma']).toBe('no-cache');
        expect(res.headers['referrer-policy']).toBe('no-referrer');
        expect(res.headers['x-robots-tag']).toBe('noindex, nofollow');

        const csp = String(res.headers['content-security-policy'] ?? '');
        expect(csp).toContain("default-src 'none'");
        expect(csp).toContain("script-src 'self'");
        expect(csp).toContain("style-src 'self'");
        expect(csp).toContain("connect-src 'self'");
        expect(csp).toContain("frame-ancestors 'none'");
        expect(csp).not.toContain('unsafe-inline');
        expect(csp).not.toContain('upgrade-insecure-requests');

        expect(res.body).toContain('id="reset-form"');
        expect(res.body).toContain('/reset-password/styles.css');
        expect(res.body).toContain('/reset-password/app.js');
        expect(res.body).not.toContain('sb_secret_');
      }

      const headRes = await app.inject({
        method: 'HEAD',
        url: '/reset-password',
      });
      expect(headRes.statusCode).toBe(200);
      expect(headRes.headers['cache-control']).toBe('no-store');
    });

    it('serves static stylesheet and script assets via @fastify/static, blocks traversal, and preserves strict CSP on JSON API routes', async () => {
      const mocks = createResetMockSuite();
      app = await buildApp({
        env: createTestEnv(),
        supabase: mocks.supabase,
        logger: false,
      });

      const cssRes = await app.inject({
        method: 'GET',
        url: '/reset-password/styles.css',
      });
      expect(cssRes.statusCode).toBe(200);
      expect(cssRes.headers['content-type']).toBe('text/css; charset=utf-8');
      expect(cssRes.headers['cache-control']).toBe('public, max-age=300');
      expect(cssRes.headers['etag']).toBeDefined();
      expect(cssRes.headers['referrer-policy']).toBe('no-referrer');
      expect(cssRes.body).toContain('.card');

      const jsRes = await app.inject({
        method: 'GET',
        url: '/reset-password/app.js',
      });
      expect(jsRes.statusCode).toBe(200);
      expect(jsRes.headers['content-type']).toBe(
        'application/javascript; charset=utf-8',
      );
      expect(jsRes.headers['cache-control']).toBe('public, max-age=300');
      expect(jsRes.headers['etag']).toBeDefined();
      expect(jsRes.headers['referrer-policy']).toBe('no-referrer');
      expect(jsRes.body).toContain('/api/v1/auth/reset-password');
      expect(jsRes.body).toContain('window.history.replaceState');

      const healthRes = await app.inject({
        method: 'GET',
        url: '/api/v1/health',
      });
      expect(healthRes.statusCode).toBe(200);
      const apiCsp = String(healthRes.headers['content-security-policy'] ?? '');
      expect(apiCsp).toContain("default-src 'none'");
      expect(apiCsp).not.toContain("connect-src 'self'");
      expect(healthRes.headers['x-robots-tag']).toBeUndefined();

      const unknownAssetRes = await app.inject({
        method: 'GET',
        url: '/reset-password/does-not-exist.js',
      });
      expect(unknownAssetRes.statusCode).toBe(404);

      const traversalRes = await app.inject({
        method: 'GET',
        url: '/reset-password/..%2f..%2fpackage.json',
      });
      expect([403, 404]).toContain(traversalRes.statusCode);
    });
  });

  describe('POST /api/v1/auth/reset-password', () => {
    it('resets password via recovery accessToken and refreshToken and revokes session', async () => {
      const mocks = createResetMockSuite();
      mocks.authSetSession.mockResolvedValue(mockRecoverySessionResult());
      mocks.authUpdateUser.mockResolvedValue({
        data: { user: { id: USER_ID } },
        error: null,
      });

      app = await buildApp({
        env: createTestEnv(),
        supabase: mocks.supabase,
        logger: false,
      });

      const response = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/reset-password',
        payload: {
          accessToken: 'eyJ.recovery.jwt',
          refreshToken: 'recovery-refresh-token',
          password: 'NewStrongPassword1!',
        },
      });

      expect(response.statusCode).toBe(200);
      expect(response.headers['cache-control']).toBe('no-store');
      expect(response.json()).toEqual({
        message: PASSWORD_RESET_SUCCESS_MESSAGE,
      });

      expect(mocks.createAuthClientSpy).toHaveBeenCalledTimes(1);
      expect(mocks.authSetSession).toHaveBeenCalledWith({
        access_token: 'eyJ.recovery.jwt',
        refresh_token: 'recovery-refresh-token',
      });
      expect(mocks.authVerifyOtp).not.toHaveBeenCalled();
      expect(mocks.authUpdateUser).toHaveBeenCalledWith({
        password: 'NewStrongPassword1!',
      });
      expect(mocks.authSignOut).toHaveBeenCalledWith({ scope: 'global' });
    });

    it('resets password via recovery tokenHash (verifyOtp flow)', async () => {
      const mocks = createResetMockSuite();
      mocks.authVerifyOtp.mockResolvedValue(mockRecoverySessionResult());
      mocks.authUpdateUser.mockResolvedValue({
        data: { user: { id: USER_ID } },
        error: null,
      });

      app = await buildApp({
        env: createTestEnv(),
        supabase: mocks.supabase,
        logger: false,
      });

      const response = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/reset-password',
        payload: {
          tokenHash: 'pk_recovery_token_hash_value',
          password: 'NewStrongPassword1!',
        },
      });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual({
        message: PASSWORD_RESET_SUCCESS_MESSAGE,
      });

      expect(mocks.authVerifyOtp).toHaveBeenCalledWith({
        token_hash: 'pk_recovery_token_hash_value',
        type: 'recovery',
      });
      expect(mocks.authSetSession).not.toHaveBeenCalled();
      expect(mocks.authUpdateUser).toHaveBeenCalledWith({
        password: 'NewStrongPassword1!',
      });
      expect(mocks.authSignOut).toHaveBeenCalledWith({ scope: 'global' });
    });

    it('still returns 200 if best-effort post-reset signOut fails', async () => {
      const mocks = createResetMockSuite();
      mocks.authSetSession.mockResolvedValue(mockRecoverySessionResult());
      mocks.authUpdateUser.mockResolvedValue({
        data: { user: { id: USER_ID } },
        error: null,
      });
      mocks.authSignOut.mockRejectedValue(new Error('transient logout error'));

      app = await buildApp({
        env: createTestEnv(),
        supabase: mocks.supabase,
        logger: false,
      });

      const response = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/reset-password',
        payload: {
          accessToken: 'eyJ.recovery.jwt',
          refreshToken: 'recovery-refresh-token',
          password: 'NewStrongPassword1!',
        },
      });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual({
        message: PASSWORD_RESET_SUCCESS_MESSAGE,
      });
    });

    it('rejects invalid payloads, weak passwords, partial tokens, mixed tokens, and extra fields with 400', async () => {
      const mocks = createResetMockSuite();
      app = await buildApp({
        env: createTestEnv(),
        supabase: mocks.supabase,
        logger: false,
        authRateLimits: {
          resetPassword: { max: 20, timeWindow: '1 minute' },
        },
      });

      const invalidPayloads = [
        {},
        { password: 'NewStrongPassword1!' },
        { accessToken: 'eyJ.only.access', password: 'NewStrongPassword1!' },
        { refreshToken: 'only-refresh', password: 'NewStrongPassword1!' },
        {
          accessToken: 'eyJ.access',
          refreshToken: 'refresh',
          tokenHash: 'hash',
          password: 'NewStrongPassword1!',
        },
        {
          accessToken: 'bad token with spaces',
          refreshToken: 'refresh',
          password: 'NewStrongPassword1!',
        },
        {
          tokenHash: 'valid-hash',
          password: 'short',
        },
        {
          tokenHash: 'valid-hash',
          password: 'alllowercase123',
        },
        {
          tokenHash: 'valid-hash',
          password: 'NoNumbersHere',
        },
        {
          tokenHash: 'valid-hash',
          password: 'NewStrongPassword1!',
          role: 'admin',
        },
      ];

      for (const payload of invalidPayloads) {
        const res = await app.inject({
          method: 'POST',
          url: '/api/v1/auth/reset-password',
          payload,
        });

        expect(res.statusCode).toBe(400);
        expect(res.json()).toMatchObject({
          statusCode: 400,
          error: 'Bad Request',
        });
      }

      expect(mocks.authSetSession).not.toHaveBeenCalled();
      expect(mocks.authVerifyOtp).not.toHaveBeenCalled();
      expect(mocks.authUpdateUser).not.toHaveBeenCalled();
    });

    it('returns 400 for expired/invalid recovery links without leaking Supabase internals', async () => {
      const mocks = createResetMockSuite();
      mocks.authVerifyOtp.mockResolvedValue({
        data: { user: null, session: null },
        error: new AuthApiError(
          'Email link is invalid or has expired (internal trace 9912)',
          403,
          'otp_expired',
        ),
      });

      app = await buildApp({
        env: createTestEnv(),
        supabase: mocks.supabase,
        logger: false,
      });

      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/reset-password',
        payload: {
          tokenHash: 'expired-hash',
          password: 'NewStrongPassword1!',
        },
      });

      expect(res.statusCode).toBe(400);
      expect(res.json()).toEqual({
        statusCode: 400,
        error: 'Bad Request',
        message:
          'Invalid or expired password reset link. Please request a new one.',
      });
      expect(res.body).not.toContain('internal trace 9912');
    });

    it('returns clear 400 when Supabase rejects with same_password', async () => {
      const mocks = createResetMockSuite();
      mocks.authSetSession.mockResolvedValue(mockRecoverySessionResult());
      mocks.authUpdateUser.mockResolvedValue({
        data: { user: null },
        error: new AuthApiError(
          'New password should be different from the old password.',
          422,
          'same_password',
        ),
      });

      app = await buildApp({
        env: createTestEnv(),
        supabase: mocks.supabase,
        logger: false,
      });

      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/reset-password',
        payload: {
          accessToken: 'eyJ.recovery.jwt',
          refreshToken: 'recovery-refresh-token',
          password: 'OldPassword123!',
        },
      });

      expect(res.statusCode).toBe(400);
      expect(res.json()).toEqual({
        statusCode: 400,
        error: 'Bad Request',
        message: 'New password must be different from your current password',
      });
    });

    it('returns 503 when Supabase Auth is unavailable during password reset', async () => {
      const mocks = createResetMockSuite();
      mocks.authSetSession.mockResolvedValue({
        data: { user: null, session: null },
        error: new AuthRetryableFetchError('ECONNREFUSED 10.0.0.9:9999', 503),
      });

      app = await buildApp({
        env: createTestEnv(),
        supabase: mocks.supabase,
        logger: false,
      });

      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/reset-password',
        payload: {
          accessToken: 'eyJ.recovery.jwt',
          refreshToken: 'recovery-refresh-token',
          password: 'NewStrongPassword1!',
        },
      });

      expect(res.statusCode).toBe(503);
      expect(res.json()).toEqual({
        statusCode: 503,
        error: 'Service Unavailable',
        message: 'Authentication service unavailable',
      });
      expect(res.body).not.toContain('10.0.0.9');
    });

    it('enforces per-endpoint rate limit on POST /api/v1/auth/reset-password', async () => {
      const mocks = createResetMockSuite();
      mocks.authSetSession.mockResolvedValue(mockRecoverySessionResult());
      mocks.authUpdateUser.mockResolvedValue({
        data: { user: { id: USER_ID } },
        error: null,
      });

      app = await buildApp({
        env: createTestEnv(),
        supabase: mocks.supabase,
        logger: false,
        authRateLimits: {
          resetPassword: { max: 2, timeWindow: '1 minute' },
        },
      });

      const payload = {
        accessToken: 'eyJ.recovery.jwt',
        refreshToken: 'recovery-refresh-token',
        password: 'NewStrongPassword1!',
      };

      const res1 = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/reset-password',
        payload,
      });
      const res2 = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/reset-password',
        payload,
      });
      const res3 = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/reset-password',
        payload,
      });

      expect(res1.statusCode).toBe(200);
      expect(res2.statusCode).toBe(200);
      expect(res3.statusCode).toBe(429);
      expect(res3.json()).toMatchObject({
        statusCode: 429,
        error: 'Too Many Requests',
      });
    });

    it('never logs passwords or recovery tokens on error paths', async () => {
      const mocks = createResetMockSuite();
      const logEntries: unknown[] = [];
      const captureLogger: Pick<FastifyBaseLogger, 'info' | 'warn' | 'error'> = {
        info: (...args: unknown[]) => {
          logEntries.push(args);
        },
        warn: (...args: unknown[]) => {
          logEntries.push(args);
        },
        error: (...args: unknown[]) => {
          logEntries.push(args);
        },
      };

      const secretPassword = 'UltraSecretResetPassword99!';
      const secretAccessToken = 'eyJ.secret-recovery-access-token.xyz';
      const secretRefreshToken = 'secret-recovery-refresh-token-xyz';
      const secretTokenHash = 'secret-recovery-token-hash-xyz';

      const service = createAuthService({
        supabase: mocks.supabase,
        logger: captureLogger,
      });

      mocks.authSetSession.mockRejectedValueOnce(new Error('network fail'));
      await expect(
        service.resetPassword({
          accessToken: secretAccessToken,
          refreshToken: secretRefreshToken,
          password: secretPassword,
        }),
      ).rejects.toThrow();

      mocks.authVerifyOtp.mockResolvedValueOnce({
        data: { user: null, session: null },
        error: new AuthRetryableFetchError('upstream error', 503),
      });
      await expect(
        service.resetPassword({
          tokenHash: secretTokenHash,
          password: secretPassword,
        }),
      ).rejects.toThrow();

      const serializedLogs = JSON.stringify(logEntries);
      expect(serializedLogs).not.toContain(secretPassword);
      expect(serializedLogs).not.toContain(secretAccessToken);
      expect(serializedLogs).not.toContain(secretRefreshToken);
      expect(serializedLogs).not.toContain(secretTokenHash);
    });
  });
});
