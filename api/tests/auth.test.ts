import { AuthApiError, AuthRetryableFetchError } from '@supabase/supabase-js';
import type { FastifyInstance, FastifyBaseLogger } from 'fastify';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildApp } from '../src/app.js';
import type {
  SupabaseClients,
  TypedSupabaseClient,
} from '../src/config/supabase.js';
import {
  extractBearerToken,
  requireRole,
} from '../src/middleware/auth.middleware.js';
import {
  createAuthService,
  GENERIC_FORGOT_PASSWORD_MESSAGE,
} from '../src/modules/auth/auth.service.js';
import type { Profile, UserRole } from '../src/types/database.js';
import { createTestEnv } from './helpers.js';

const STAFF_USER_ID = '11111111-1111-4111-8111-111111111111';
const ADMIN_USER_ID = '22222222-2222-4222-8222-222222222222';
const NEW_USER_ID = '33333333-3333-4333-8333-333333333333';

const NOW_ISO = '2026-12-17T10:00:00.000Z';

function buildProfile(overrides: Partial<Profile> = {}): Profile {
  return {
    id: STAFF_USER_ID,
    name: 'Omar Khaled',
    role: 'staff',
    created_at: NOW_ISO,
    updated_at: NOW_ISO,
    ...overrides,
  };
}

function buildAuthUser(
  id: string,
  email: string,
  userMetadata: Record<string, unknown> = {},
) {
  return {
    id,
    aud: 'authenticated',
    role: 'authenticated',
    email,
    app_metadata: { provider: 'email', providers: ['email'] },
    user_metadata: userMetadata,
    created_at: NOW_ISO,
  };
}

function buildSession(
  userId: string,
  email: string,
  overrides: {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    expires_at?: number;
    token_type?: string;
  } = {},
) {
  return {
    access_token: overrides.access_token ?? 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.sig1',
    refresh_token: overrides.refresh_token ?? 'refresh-token-initial-secret',
    token_type: overrides.token_type ?? 'bearer',
    expires_in: overrides.expires_in ?? 3600,
    expires_at: overrides.expires_at ?? 1_800_000_000,
    user: buildAuthUser(userId, email),
  };
}

interface MockAuthSuite {
  supabase: SupabaseClients;
  serviceCreateUser: ReturnType<typeof vi.fn>;
  serviceDeleteUser: ReturnType<typeof vi.fn>;
  serviceProfileInsertSingle: ReturnType<typeof vi.fn>;
  serviceProfileInsert: ReturnType<typeof vi.fn>;
  authSignInWithPassword: ReturnType<typeof vi.fn>;
  authResetPasswordForEmail: ReturnType<typeof vi.fn>;
  userGetUser: ReturnType<typeof vi.fn>;
  userProfileMaybeSingle: ReturnType<typeof vi.fn>;
  createAuthClientSpy: ReturnType<typeof vi.fn>;
  createUserClientSpy: ReturnType<typeof vi.fn>;
}

function createAuthMockSuite(): MockAuthSuite {
  const serviceCreateUser = vi.fn();
  const serviceDeleteUser = vi.fn().mockResolvedValue({
    data: { user: null },
    error: null,
  });

  const serviceProfileInsertSingle = vi.fn();
  const serviceProfileInsertSelect = vi.fn(() => ({
    single: serviceProfileInsertSingle,
  }));
  const serviceProfileInsert = vi.fn(() => ({
    select: serviceProfileInsertSelect,
  }));

  const serviceClient = {
    auth: {
      admin: {
        createUser: serviceCreateUser,
        deleteUser: serviceDeleteUser,
      },
    },
    from: vi.fn((table: string) => {
      if (table !== 'profiles') {
        throw new Error(`Unexpected serviceClient table access: ${table}`);
      }
      return {
        insert: serviceProfileInsert,
      };
    }),
  } as unknown as TypedSupabaseClient;

  const authSignInWithPassword = vi.fn();
  const authResetPasswordForEmail = vi.fn();

  const createAuthClientSpy = vi.fn(
    () =>
      ({
        auth: {
          signInWithPassword: authSignInWithPassword,
          resetPasswordForEmail: authResetPasswordForEmail,
        },
      }) as unknown as TypedSupabaseClient,
  );

  const userGetUser = vi.fn();
  const userProfileMaybeSingle = vi.fn();

  const createUserClientSpy = vi.fn(
    (_accessToken: string) =>
      ({
        auth: {
          getUser: userGetUser,
        },
        from: vi.fn((table: string) => {
          if (table !== 'profiles') {
            throw new Error(`Unexpected userClient table access: ${table}`);
          }
          return {
            select: vi.fn(() => ({
              eq: vi.fn(() => ({
                maybeSingle: userProfileMaybeSingle,
              })),
            })),
          };
        }),
      }) as unknown as TypedSupabaseClient,
  );

  const supabase: SupabaseClients = {
    serviceClient,
    createAuthClient: createAuthClientSpy,
    createUserClient: createUserClientSpy,
    checkDatabaseConnection: vi.fn(async () => true),
  };

  return {
    supabase,
    serviceCreateUser,
    serviceDeleteUser,
    serviceProfileInsertSingle,
    serviceProfileInsert,
    authSignInWithPassword,
    authResetPasswordForEmail,
    userGetUser,
    userProfileMaybeSingle,
    createAuthClientSpy,
    createUserClientSpy,
  };
}

describe('authentication and authorization', () => {
  let app: FastifyInstance | undefined;

  afterEach(async () => {
    if (app) {
      await app.close();
      app = undefined;
    }
  });

  describe('extractBearerToken helper', () => {
    it('extracts valid Bearer tokens and rejects malformed headers', () => {
      expect(extractBearerToken('Bearer abc.def.ghi')).toBe('abc.def.ghi');
      expect(extractBearerToken('bearer my-token')).toBe('my-token');
      expect(extractBearerToken('  Bearer   token123  ')).toBe('token123');

      expect(extractBearerToken(undefined)).toBeNull();
      expect(extractBearerToken(['Bearer a', 'Bearer b'])).toBeNull();
      expect(extractBearerToken('')).toBeNull();
      expect(extractBearerToken('Bearer ')).toBeNull();
      expect(extractBearerToken('Basic dXNlcjpwYXNz')).toBeNull();
      expect(extractBearerToken('Bearer token1 token2')).toBeNull();
      expect(extractBearerToken('Bearer bad\ntoken')).toBeNull();
      expect(extractBearerToken(`Bearer ${'a'.repeat(9000)}`)).toBeNull();
    });
  });

  describe('POST /api/v1/auth/register', () => {
    it('registers a new user with hardcoded staff role and returns 201', async () => {
      const mocks = createAuthMockSuite();
      const createdProfile = buildProfile({
        id: NEW_USER_ID,
        name: 'Salma Tarek',
        role: 'staff',
      });

      mocks.serviceCreateUser.mockResolvedValue({
        data: { user: buildAuthUser(NEW_USER_ID, 'salma@orderking.local') },
        error: null,
      });
      mocks.serviceProfileInsertSingle.mockResolvedValue({
        data: createdProfile,
        error: null,
      });

      app = await buildApp({
        env: createTestEnv(),
        supabase: mocks.supabase,
        logger: false,
      });

      const response = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/register',
        payload: {
          name: '  Salma Tarek  ',
          email: '  SALMA@OrderKing.Local ',
          password: 'StrongPassword1!',
        },
      });

      expect(response.statusCode).toBe(201);
      expect(response.headers['cache-control']).toBe('no-store');
      expect(response.json()).toEqual({
        user: {
          id: NEW_USER_ID,
          email: 'salma@orderking.local',
          name: 'Salma Tarek',
          role: 'staff',
          createdAt: NOW_ISO,
          updatedAt: NOW_ISO,
        },
      });

      expect(mocks.serviceCreateUser).toHaveBeenCalledWith({
        email: 'salma@orderking.local',
        password: 'StrongPassword1!',
        email_confirm: true,
        user_metadata: {
          name: 'Salma Tarek',
        },
      });

      expect(mocks.serviceProfileInsert).toHaveBeenCalledWith({
        id: NEW_USER_ID,
        name: 'Salma Tarek',
        role: 'staff',
      });

      expect(response.body).not.toContain('sb_secret_');
    });

    it('rejects duplicate email registration with 409 Conflict', async () => {
      const mocks = createAuthMockSuite();
      mocks.serviceCreateUser.mockResolvedValue({
        data: { user: null },
        error: new AuthApiError(
          'A user with this email address has already been registered',
          422,
          'email_exists',
        ),
      });

      app = await buildApp({
        env: createTestEnv(),
        supabase: mocks.supabase,
        logger: false,
      });

      const response = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/register',
        payload: {
          name: 'Duplicate User',
          email: 'existing@orderking.local',
          password: 'StrongPassword1!',
        },
      });

      expect(response.statusCode).toBe(409);
      expect(response.json()).toEqual({
        statusCode: 409,
        error: 'Conflict',
        message: 'An account with this email already exists',
      });
      expect(mocks.serviceProfileInsert).not.toHaveBeenCalled();
    });

    it('rejects invalid registration input with 400 Bad Request', async () => {
      const mocks = createAuthMockSuite();
      app = await buildApp({
        env: createTestEnv(),
        supabase: mocks.supabase,
        logger: false,
        authRateLimits: {
          register: { max: 20, timeWindow: '1 minute' },
        },
      });

      const invalidPayloads = [
        {},
        { name: '   ', email: 'valid@example.com', password: 'StrongPassword1!' },
        { name: 'Omar', email: 'not-an-email', password: 'StrongPassword1!' },
        { name: 'Omar', email: 'valid@example.com', password: 'short' },
        { name: 'Omar', email: 'valid@example.com', password: 'alllowercase123' },
        { name: 'Omar', email: 'valid@example.com', password: 'NoNumbersHere' },
      ];

      for (const payload of invalidPayloads) {
        const response = await app.inject({
          method: 'POST',
          url: '/api/v1/auth/register',
          payload,
        });

        expect(response.statusCode).toBe(400);
        expect(response.json()).toMatchObject({
          statusCode: 400,
          error: 'Bad Request',
        });
      }

      expect(mocks.serviceCreateUser).not.toHaveBeenCalled();
    });

    it('blocks admin role escalation attempts in registration payload and at service layer', async () => {
      const mocks = createAuthMockSuite();
      app = await buildApp({
        env: createTestEnv(),
        supabase: mocks.supabase,
        logger: false,
      });

      const httpResponse = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/register',
        payload: {
          name: 'Attacker',
          email: 'attacker@orderking.local',
          password: 'StrongPassword1!',
          role: 'admin',
        },
      });

      expect(httpResponse.statusCode).toBe(400);
      expect(httpResponse.json()).toMatchObject({
        statusCode: 400,
        error: 'Bad Request',
      });
      expect(mocks.serviceCreateUser).not.toHaveBeenCalled();
      expect(mocks.serviceProfileInsert).not.toHaveBeenCalled();

      // Defense in depth: even calling the service directly with extra runtime keys
      // still hardcodes `role: 'staff'`.
      mocks.serviceCreateUser.mockResolvedValue({
        data: { user: buildAuthUser(NEW_USER_ID, 'defense@orderking.local') },
        error: null,
      });
      mocks.serviceProfileInsertSingle.mockResolvedValue({
        data: buildProfile({
          id: NEW_USER_ID,
          name: 'Defense Check',
          role: 'staff',
        }),
        error: null,
      });

      const service = createAuthService({ supabase: mocks.supabase });
      const result = await service.register({
        name: 'Defense Check',
        email: 'defense@orderking.local',
        password: 'StrongPassword1!',
        ...({ role: 'admin' } as Record<string, unknown>),
      } as Parameters<typeof service.register>[0]);

      expect(result.user.role).toBe('staff');
      expect(mocks.serviceProfileInsert).toHaveBeenCalledWith({
        id: NEW_USER_ID,
        name: 'Defense Check',
        role: 'staff',
      });
    });

    it('rolls back auth user safely when profile creation fails', async () => {
      const mocks = createAuthMockSuite();
      mocks.serviceCreateUser.mockResolvedValue({
        data: { user: buildAuthUser(NEW_USER_ID, 'rollback@orderking.local') },
        error: null,
      });
      mocks.serviceProfileInsertSingle.mockResolvedValue({
        data: null,
        error: {
          code: '23505',
          message: 'duplicate key value violates unique constraint "profiles_pkey"',
        },
      });

      app = await buildApp({
        env: createTestEnv({ NODE_ENV: 'production' }),
        supabase: mocks.supabase,
        logger: false,
      });

      const response = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/register',
        payload: {
          name: 'Rollback User',
          email: 'rollback@orderking.local',
          password: 'StrongPassword1!',
        },
      });

      expect(response.statusCode).toBe(500);
      expect(response.json()).toEqual({
        statusCode: 500,
        error: 'Internal Server Error',
        message: 'Failed to complete user registration',
      });
      expect(response.body).not.toContain('profiles_pkey');
      expect(response.body).not.toContain('23505');
      expect(mocks.serviceDeleteUser).toHaveBeenCalledTimes(1);
      expect(mocks.serviceDeleteUser).toHaveBeenCalledWith(NEW_USER_ID);
    });

    it('handles rollback failure gracefully without crashing or leaking internal details', async () => {
      const mocks = createAuthMockSuite();
      mocks.serviceCreateUser.mockResolvedValue({
        data: { user: buildAuthUser(NEW_USER_ID, 'rollback2@orderking.local') },
        error: null,
      });
      mocks.serviceProfileInsertSingle.mockRejectedValue(
        new Error('FATAL: connection to postgres://internal:5432 lost'),
      );
      mocks.serviceDeleteUser.mockRejectedValue(
        new Error('Auth admin delete failed internally'),
      );

      app = await buildApp({
        env: createTestEnv({ NODE_ENV: 'production' }),
        supabase: mocks.supabase,
        logger: false,
      });

      const response = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/register',
        payload: {
          name: 'Rollback Two',
          email: 'rollback2@orderking.local',
          password: 'StrongPassword1!',
        },
      });

      expect(response.statusCode).toBe(500);
      expect(response.json()).toEqual({
        statusCode: 500,
        error: 'Internal Server Error',
        message: 'Failed to complete user registration',
      });
      expect(response.body).not.toContain('postgres://');
      expect(response.body).not.toContain('Auth admin delete');
      expect(mocks.serviceDeleteUser).toHaveBeenCalledWith(NEW_USER_ID);
    });

    it('returns 503 without internal details when Supabase Auth fails on register', async () => {
      const mocks = createAuthMockSuite();
      mocks.serviceCreateUser.mockResolvedValue({
        data: { user: null },
        error: new AuthRetryableFetchError('ECONNREFUSED supabase internal', 503),
      });

      app = await buildApp({
        env: createTestEnv(),
        supabase: mocks.supabase,
        logger: false,
      });

      const response = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/register',
        payload: {
          name: 'Outage User',
          email: 'outage@orderking.local',
          password: 'StrongPassword1!',
        },
      });

      expect(response.statusCode).toBe(503);
      expect(response.json()).toEqual({
        statusCode: 503,
        error: 'Service Unavailable',
        message: 'Authentication service unavailable',
      });
      expect(response.body).not.toContain('ECONNREFUSED');
    });
  });

  describe('POST /api/v1/auth/login', () => {
    it('authenticates user via isolated auth client and returns access token + authoritative profile without exposing refresh tokens', async () => {
      const mocks = createAuthMockSuite();
      const session = buildSession(STAFF_USER_ID, 'staff1@orderking.local', {
        access_token: 'eyJ.access.login',
        refresh_token: 'internal-supabase-refresh-token-do-not-expose',
        expires_in: 3600,
        expires_at: 1_800_003_600,
      });
      const profile = buildProfile({
        id: STAFF_USER_ID,
        name: 'Omar Khaled',
        role: 'staff',
      });

      mocks.authSignInWithPassword.mockResolvedValue({
        data: { user: session.user, session },
        error: null,
      });
      mocks.userProfileMaybeSingle.mockResolvedValue({
        data: profile,
        error: null,
      });

      app = await buildApp({
        env: createTestEnv(),
        supabase: mocks.supabase,
        logger: false,
      });

      const response = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        payload: {
          email: '  STAFF1@orderking.local ',
          password: 'DevStaff1#2026!',
        },
      });

      expect(response.statusCode).toBe(200);
      expect(response.headers['cache-control']).toBe('no-store');
      expect(response.json()).toEqual({
        session: {
          accessToken: 'eyJ.access.login',
          tokenType: 'bearer',
          expiresIn: 3600,
          expiresAt: 1_800_003_600,
        },
        user: {
          id: STAFF_USER_ID,
          email: 'staff1@orderking.local',
          name: 'Omar Khaled',
          role: 'staff',
          createdAt: NOW_ISO,
          updatedAt: NOW_ISO,
        },
      });
      expect(response.body).not.toContain('refreshToken');
      expect(response.body).not.toContain('refresh_token');
      expect(response.body).not.toContain(
        'internal-supabase-refresh-token-do-not-expose',
      );

      expect(mocks.createAuthClientSpy).toHaveBeenCalledTimes(1);
      expect(mocks.createUserClientSpy).toHaveBeenCalledWith('eyJ.access.login');
      expect(mocks.authSignInWithPassword).toHaveBeenCalledWith({
        email: 'staff1@orderking.local',
        password: 'DevStaff1#2026!',
      });

      const refreshAttempt = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/refresh',
        payload: { refreshToken: 'any' },
      });
      expect(refreshAttempt.statusCode).toBe(404);
    });

    it('returns identical generic 401 for wrong password, unknown email, and unconfirmed email', async () => {
      const mocks = createAuthMockSuite();
      app = await buildApp({
        env: createTestEnv(),
        supabase: mocks.supabase,
        logger: false,
      });

      const authErrors = [
        new AuthApiError('Invalid login credentials', 400, 'invalid_credentials'),
        new AuthApiError('Email not confirmed', 400, 'email_not_confirmed'),
        new AuthApiError('User is banned', 403, 'user_banned'),
      ];

      for (const authError of authErrors) {
        mocks.authSignInWithPassword.mockResolvedValueOnce({
          data: { user: null, session: null },
          error: authError,
        });

        const response = await app.inject({
          method: 'POST',
          url: '/api/v1/auth/login',
          payload: {
            email: 'staff1@orderking.local',
            password: 'WrongPassword123',
          },
        });

        expect(response.statusCode).toBe(401);
        expect(response.json()).toEqual({
          statusCode: 401,
          error: 'Unauthorized',
          message: 'Invalid email or password',
        });
      }
    });

    it('returns 401 when authenticated user has no profile row on login', async () => {
      const mocks = createAuthMockSuite();
      const session = buildSession(STAFF_USER_ID, 'orphan@orderking.local');

      mocks.authSignInWithPassword.mockResolvedValue({
        data: { user: session.user, session },
        error: null,
      });
      mocks.userProfileMaybeSingle.mockResolvedValue({
        data: null,
        error: null,
      });

      app = await buildApp({
        env: createTestEnv(),
        supabase: mocks.supabase,
        logger: false,
      });

      const response = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        payload: {
          email: 'orphan@orderking.local',
          password: 'ValidPassword1!',
        },
      });

      expect(response.statusCode).toBe(401);
      expect(response.json()).toEqual({
        statusCode: 401,
        error: 'Unauthorized',
        message: 'User profile not found',
      });
    });

    it('returns 503 when Supabase fails unexpectedly during login', async () => {
      const mocks = createAuthMockSuite();
      mocks.authSignInWithPassword.mockRejectedValue(
        new Error('socket hang up https://internal-auth:9999'),
      );

      app = await buildApp({
        env: createTestEnv(),
        supabase: mocks.supabase,
        logger: false,
      });

      const response = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        payload: {
          email: 'staff1@orderking.local',
          password: 'DevStaff1#2026!',
        },
      });

      expect(response.statusCode).toBe(503);
      expect(response.json()).toEqual({
        statusCode: 503,
        error: 'Service Unavailable',
        message: 'Authentication service unavailable',
      });
      expect(response.body).not.toContain('internal-auth');
    });
  });

  describe('POST /api/v1/auth/forgot-password', () => {
    it('returns the exact same generic 200 response whether account exists or not', async () => {
      const mocks = createAuthMockSuite();
      app = await buildApp({
        env: createTestEnv({
          PASSWORD_RESET_REDIRECT_URL: 'https://admin.orderking.eg/reset-password',
        }),
        supabase: mocks.supabase,
        logger: false,
      });

      // Existing account succeeds
      mocks.authResetPasswordForEmail.mockResolvedValueOnce({
        data: {},
        error: null,
      });

      const existingRes = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/forgot-password',
        payload: { email: 'staff1@orderking.local' },
      });

      // Non-existent account returns Supabase error (must be masked)
      mocks.authResetPasswordForEmail.mockResolvedValueOnce({
        data: null,
        error: new AuthApiError('User not found', 404, 'user_not_found'),
      });

      const missingRes = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/forgot-password',
        payload: { email: 'does-not-exist@orderking.local' },
      });

      // Supabase per-email rate limit must also be masked to avoid enumeration
      mocks.authResetPasswordForEmail.mockResolvedValueOnce({
        data: null,
        error: new AuthApiError(
          'For security purposes, you can only request this after 60 seconds.',
          429,
          'over_email_send_rate_limit',
        ),
      });

      const emailRateLimitRes = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/forgot-password',
        payload: { email: 'staff1@orderking.local' },
      });

      const expectedBody = { message: GENERIC_FORGOT_PASSWORD_MESSAGE };

      expect(existingRes.statusCode).toBe(200);
      expect(missingRes.statusCode).toBe(200);
      expect(emailRateLimitRes.statusCode).toBe(200);
      expect(existingRes.json()).toEqual(expectedBody);
      expect(missingRes.json()).toEqual(expectedBody);
      expect(emailRateLimitRes.json()).toEqual(expectedBody);

      expect(mocks.authResetPasswordForEmail).toHaveBeenNthCalledWith(
        1,
        'staff1@orderking.local',
        { redirectTo: 'https://admin.orderking.eg/reset-password' },
      );
    });

    it('returns 503 without leaking Supabase internals on upstream failure', async () => {
      const mocks = createAuthMockSuite();
      mocks.authResetPasswordForEmail.mockResolvedValue({
        data: null,
        error: new AuthApiError(
          'SMTP dial tcp 10.0.0.5:587 failed',
          500,
          'unexpected_failure',
        ),
      });

      app = await buildApp({
        env: createTestEnv(),
        supabase: mocks.supabase,
        logger: false,
      });

      const response = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/forgot-password',
        payload: { email: 'staff1@orderking.local' },
      });

      expect(response.statusCode).toBe(503);
      expect(response.json()).toEqual({
        statusCode: 503,
        error: 'Service Unavailable',
        message: 'Authentication service unavailable',
      });
      expect(response.body).not.toContain('SMTP');
      expect(response.body).not.toContain('10.0.0.5');
    });
  });

  describe('GET /api/v1/auth/me & authenticate middleware', () => {
    it('verifies Bearer JWT and returns authoritative database profile', async () => {
      const mocks = createAuthMockSuite();
      // Deliberately put tampered role='admin' in user_metadata to prove DB profile is authoritative
      mocks.userGetUser.mockResolvedValue({
        data: {
          user: buildAuthUser(STAFF_USER_ID, 'staff1@orderking.local', {
            role: 'admin',
          }),
        },
        error: null,
      });
      mocks.userProfileMaybeSingle.mockResolvedValue({
        data: buildProfile({
          id: STAFF_USER_ID,
          name: 'Omar Khaled',
          role: 'staff',
        }),
        error: null,
      });

      app = await buildApp({
        env: createTestEnv(),
        supabase: mocks.supabase,
        logger: false,
      });

      const response = await app.inject({
        method: 'GET',
        url: '/api/v1/auth/me',
        headers: {
          authorization: 'Bearer eyJ.valid.staff.jwt',
          'x-role': 'admin',
        },
      });

      expect(response.statusCode).toBe(200);
      expect(response.headers['cache-control']).toBe('no-store');
      expect(response.json()).toEqual({
        user: {
          id: STAFF_USER_ID,
          email: 'staff1@orderking.local',
          name: 'Omar Khaled',
          role: 'staff',
          createdAt: NOW_ISO,
          updatedAt: NOW_ISO,
        },
      });
      expect(mocks.userGetUser).toHaveBeenCalledWith('eyJ.valid.staff.jwt');
    });

    it('rejects missing or malformed Authorization headers with 401', async () => {
      const mocks = createAuthMockSuite();
      app = await buildApp({
        env: createTestEnv(),
        supabase: mocks.supabase,
        logger: false,
      });

      const badHeaders: Array<Record<string, string>> = [
        {},
        { authorization: '' },
        { authorization: 'Bearer ' },
        { authorization: 'Basic dXNlcjpwYXNz' },
        { authorization: 'Bearer token extra-part' },
      ];

      for (const headers of badHeaders) {
        const response = await app.inject({
          method: 'GET',
          url: '/api/v1/auth/me',
          headers,
        });

        expect(response.statusCode).toBe(401);
        expect(response.json()).toEqual({
          statusCode: 401,
          error: 'Unauthorized',
          message: 'Missing or invalid authorization header',
        });
      }

      expect(mocks.userGetUser).not.toHaveBeenCalled();
    });

    it('rejects invalid JWTs with 401 Unauthorized', async () => {
      const mocks = createAuthMockSuite();
      mocks.userGetUser.mockResolvedValue({
        data: { user: null },
        error: new AuthApiError('invalid JWT: signature is invalid', 403, 'bad_jwt'),
      });

      app = await buildApp({
        env: createTestEnv(),
        supabase: mocks.supabase,
        logger: false,
      });

      const response = await app.inject({
        method: 'GET',
        url: '/api/v1/auth/me',
        headers: { authorization: 'Bearer eyJ.invalid.signature' },
      });

      expect(response.statusCode).toBe(401);
      expect(response.json()).toEqual({
        statusCode: 401,
        error: 'Unauthorized',
        message: 'Invalid or expired access token',
      });
      expect(response.body).not.toContain('signature is invalid');
    });

    it('rejects expired JWTs with 401 Unauthorized', async () => {
      const mocks = createAuthMockSuite();
      mocks.userGetUser.mockResolvedValue({
        data: { user: null },
        error: new AuthApiError('token is expired', 401, 'session_expired'),
      });

      app = await buildApp({
        env: createTestEnv(),
        supabase: mocks.supabase,
        logger: false,
      });

      const response = await app.inject({
        method: 'GET',
        url: '/api/v1/auth/me',
        headers: { authorization: 'Bearer eyJ.expired.jwt' },
      });

      expect(response.statusCode).toBe(401);
      expect(response.json()).toEqual({
        statusCode: 401,
        error: 'Unauthorized',
        message: 'Invalid or expired access token',
      });
    });

    it('rejects verified token when database profile is missing', async () => {
      const mocks = createAuthMockSuite();
      mocks.userGetUser.mockResolvedValue({
        data: { user: buildAuthUser(STAFF_USER_ID, 'deleted-profile@orderking.local') },
        error: null,
      });
      mocks.userProfileMaybeSingle.mockResolvedValue({
        data: null,
        error: null,
      });

      app = await buildApp({
        env: createTestEnv(),
        supabase: mocks.supabase,
        logger: false,
      });

      const response = await app.inject({
        method: 'GET',
        url: '/api/v1/auth/me',
        headers: { authorization: 'Bearer eyJ.no-profile.jwt' },
      });

      expect(response.statusCode).toBe(401);
      expect(response.json()).toEqual({
        statusCode: 401,
        error: 'Unauthorized',
        message: 'User profile not found',
      });
    });

    it('returns 503 when Supabase Auth or database fails during token verification', async () => {
      const mocks = createAuthMockSuite();
      app = await buildApp({
        env: createTestEnv(),
        supabase: mocks.supabase,
        logger: false,
      });

      // Failure 1: Supabase Auth unreachable
      mocks.userGetUser.mockResolvedValueOnce({
        data: { user: null },
        error: new AuthRetryableFetchError('connect ETIMEDOUT', 503),
      });

      const authDownRes = await app.inject({
        method: 'GET',
        url: '/api/v1/auth/me',
        headers: { authorization: 'Bearer eyJ.valid.jwt' },
      });

      expect(authDownRes.statusCode).toBe(503);
      expect(authDownRes.json()).toEqual({
        statusCode: 503,
        error: 'Service Unavailable',
        message: 'Authentication service unavailable',
      });
      expect(authDownRes.body).not.toContain('ETIMEDOUT');

      // Failure 2: Database profile query fails
      mocks.userGetUser.mockResolvedValueOnce({
        data: { user: buildAuthUser(STAFF_USER_ID, 'staff1@orderking.local') },
        error: null,
      });
      mocks.userProfileMaybeSingle.mockResolvedValueOnce({
        data: null,
        error: { code: '08006', message: 'connection_failure to pg_bouncer' },
      });

      const dbDownRes = await app.inject({
        method: 'GET',
        url: '/api/v1/auth/me',
        headers: { authorization: 'Bearer eyJ.valid.jwt' },
      });

      expect(dbDownRes.statusCode).toBe(503);
      expect(dbDownRes.json()).toEqual({
        statusCode: 503,
        error: 'Service Unavailable',
        message: 'Authentication service unavailable',
      });
      expect(dbDownRes.body).not.toContain('pg_bouncer');
    });
  });

  describe('RBAC authorization middleware (requireRole)', () => {
    async function buildAppWithRoleTestRoutes(mocks: MockAuthSuite) {
      const instance = await buildApp({
        env: createTestEnv(),
        supabase: mocks.supabase,
        logger: false,
      });

      instance.get(
        '/api/v1/_test/staff-only',
        { preHandler: [instance.authenticate, requireRole('staff')] },
        async (request) => ({ ok: true, role: request.user?.role }),
      );

      instance.get(
        '/api/v1/_test/admin-only',
        { preHandler: [instance.authenticate, requireRole('admin')] },
        async (request) => ({ ok: true, role: request.user?.role }),
      );

      instance.get(
        '/api/v1/_test/any-role',
        { preHandler: [instance.authenticate, instance.requireRole('admin', 'staff')] },
        async (request) => ({ ok: true, role: request.user?.role }),
      );

      instance.get(
        '/api/v1/_test/role-without-authenticate',
        { preHandler: [requireRole('admin')] },
        async () => ({ ok: true }),
      );

      return instance;
    }

    function mockAuthenticatedRole(
      mocks: MockAuthSuite,
      role: UserRole,
      userMetadata: Record<string, unknown> = {},
    ) {
      const userId = role === 'admin' ? ADMIN_USER_ID : STAFF_USER_ID;
      const email =
        role === 'admin' ? 'admin@orderking.local' : 'staff1@orderking.local';

      mocks.userGetUser.mockResolvedValue({
        data: { user: buildAuthUser(userId, email, userMetadata) },
        error: null,
      });
      mocks.userProfileMaybeSingle.mockResolvedValue({
        data: buildProfile({
          id: userId,
          name: role === 'admin' ? 'Amina Hassan (Admin)' : 'Omar Khaled',
          role,
        }),
        error: null,
      });
    }

    it('allows staff on requireRole("staff") and rejects unauthenticated with 401', async () => {
      const mocks = createAuthMockSuite();
      app = await buildAppWithRoleTestRoutes(mocks);

      const unauthRes = await app.inject({
        method: 'GET',
        url: '/api/v1/_test/staff-only',
      });
      expect(unauthRes.statusCode).toBe(401);
      expect(unauthRes.json()).toMatchObject({
        statusCode: 401,
        error: 'Unauthorized',
      });

      mockAuthenticatedRole(mocks, 'staff');
      const staffRes = await app.inject({
        method: 'GET',
        url: '/api/v1/_test/staff-only',
        headers: { authorization: 'Bearer eyJ.staff.token' },
      });

      expect(staffRes.statusCode).toBe(200);
      expect(staffRes.json()).toEqual({ ok: true, role: 'staff' });
    });

    it('allows admin on requireRole("admin") and denies admin on staff-only route', async () => {
      const mocks = createAuthMockSuite();
      app = await buildAppWithRoleTestRoutes(mocks);

      mockAuthenticatedRole(mocks, 'admin');
      const adminRes = await app.inject({
        method: 'GET',
        url: '/api/v1/_test/admin-only',
        headers: { authorization: 'Bearer eyJ.admin.token' },
      });

      expect(adminRes.statusCode).toBe(200);
      expect(adminRes.json()).toEqual({ ok: true, role: 'admin' });

      const staffOnlyRes = await app.inject({
        method: 'GET',
        url: '/api/v1/_test/staff-only',
        headers: { authorization: 'Bearer eyJ.admin.token' },
      });
      expect(staffOnlyRes.statusCode).toBe(403);
      expect(staffOnlyRes.json()).toEqual({
        statusCode: 403,
        error: 'Forbidden',
        message: 'Insufficient permissions to access this resource',
      });
    });

    it('denies staff access to admin routes with 403 even if user_metadata claims admin', async () => {
      const mocks = createAuthMockSuite();
      app = await buildAppWithRoleTestRoutes(mocks);

      mockAuthenticatedRole(mocks, 'staff', { role: 'admin', is_admin: true });

      const response = await app.inject({
        method: 'GET',
        url: '/api/v1/_test/admin-only?role=admin',
        headers: {
          authorization: 'Bearer eyJ.staff-spoof.token',
          'x-role': 'admin',
        },
      });

      expect(response.statusCode).toBe(403);
      expect(response.json()).toEqual({
        statusCode: 403,
        error: 'Forbidden',
        message: 'Insufficient permissions to access this resource',
      });
    });

    it('allows both roles on multi-role guards and returns 401 if requireRole runs without authenticate', async () => {
      const mocks = createAuthMockSuite();
      app = await buildAppWithRoleTestRoutes(mocks);

      const failClosedRes = await app.inject({
        method: 'GET',
        url: '/api/v1/_test/role-without-authenticate',
      });
      expect(failClosedRes.statusCode).toBe(401);
      expect(failClosedRes.json()).toEqual({
        statusCode: 401,
        error: 'Unauthorized',
        message: 'Authentication required',
      });

      mockAuthenticatedRole(mocks, 'staff');
      const staffAny = await app.inject({
        method: 'GET',
        url: '/api/v1/_test/any-role',
        headers: { authorization: 'Bearer eyJ.staff.token' },
      });
      expect(staffAny.statusCode).toBe(200);

      mockAuthenticatedRole(mocks, 'admin');
      const adminAny = await app.inject({
        method: 'GET',
        url: '/api/v1/_test/any-role',
        headers: { authorization: 'Bearer eyJ.admin.token' },
      });
      expect(adminAny.statusCode).toBe(200);
    });
  });

  describe('auth rate limiting', () => {
    it('enforces per-endpoint rate limits on register, login, and forgot-password', async () => {
      const mocks = createAuthMockSuite();
      mocks.serviceCreateUser.mockResolvedValue({
        data: { user: buildAuthUser(NEW_USER_ID, 'rl@orderking.local') },
        error: null,
      });
      mocks.serviceProfileInsertSingle.mockResolvedValue({
        data: buildProfile({ id: NEW_USER_ID }),
        error: null,
      });
      mocks.authSignInWithPassword.mockResolvedValue({
        data: { user: null, session: null },
        error: new AuthApiError('Invalid login credentials', 400, 'invalid_credentials'),
      });
      mocks.authResetPasswordForEmail.mockResolvedValue({
        data: {},
        error: null,
      });

      app = await buildApp({
        env: createTestEnv(),
        supabase: mocks.supabase,
        logger: false,
        authRateLimits: {
          register: { max: 2, timeWindow: '1 minute' },
          login: { max: 2, timeWindow: '1 minute' },
          forgotPassword: { max: 2, timeWindow: '1 minute' },
        },
      });

      const endpoints: Array<{
        url: string;
        payload: Record<string, string>;
        expectedStatusBeforeLimit: number;
      }> = [
        {
          url: '/api/v1/auth/register',
          payload: {
            name: 'Rate User',
            email: 'rl@orderking.local',
            password: 'StrongPassword1!',
          },
          expectedStatusBeforeLimit: 201,
        },
        {
          url: '/api/v1/auth/login',
          payload: {
            email: 'rl@orderking.local',
            password: 'WrongPassword1!',
          },
          expectedStatusBeforeLimit: 401,
        },
        {
          url: '/api/v1/auth/forgot-password',
          payload: { email: 'rl@orderking.local' },
          expectedStatusBeforeLimit: 200,
        },
      ];

      for (const endpoint of endpoints) {
        const res1 = await app.inject({
          method: 'POST',
          url: endpoint.url,
          payload: endpoint.payload,
        });
        const res2 = await app.inject({
          method: 'POST',
          url: endpoint.url,
          payload: endpoint.payload,
        });
        const res3 = await app.inject({
          method: 'POST',
          url: endpoint.url,
          payload: endpoint.payload,
        });

        expect(res1.statusCode).toBe(endpoint.expectedStatusBeforeLimit);
        expect(res2.statusCode).toBe(endpoint.expectedStatusBeforeLimit);
        expect(res3.statusCode).toBe(429);
        expect(res3.json()).toMatchObject({
          statusCode: 429,
          error: 'Too Many Requests',
        });
      }
    });
  });

  describe('token and secret logging safety', () => {
    it('never logs passwords or access tokens across auth service flows', async () => {
      const mocks = createAuthMockSuite();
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

      const secretPassword = 'UltraSecretPassword99!';
      const secretAccessToken = 'eyJ.super-secret-access-token.xyz';

      const service = createAuthService({
        supabase: mocks.supabase,
        logger: captureLogger,
      });

      // Trigger error paths that log to verify no sensitive value is written
      mocks.serviceCreateUser.mockRejectedValueOnce(new Error('network fail'));
      await expect(
        service.register({
          name: 'Log Test User',
          email: 'staff1@orderking.local',
          password: secretPassword,
        }),
      ).rejects.toThrow();

      mocks.authSignInWithPassword.mockRejectedValueOnce(new Error('network fail'));
      await expect(
        service.login({
          email: 'staff1@orderking.local',
          password: secretPassword,
        }),
      ).rejects.toThrow();

      mocks.userGetUser.mockResolvedValueOnce({
        data: { user: null },
        error: new AuthRetryableFetchError('upstream error', 503),
      });
      await expect(
        service.verifyAccessTokenAndLoadUser(secretAccessToken),
      ).rejects.toThrow();

      const serializedLogs = JSON.stringify(logEntries);
      expect(serializedLogs).not.toContain(secretPassword);
      expect(serializedLogs).not.toContain(secretAccessToken);
    });
  });
});
