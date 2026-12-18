import Fastify, {
  type FastifyError,
  type FastifyInstance,
  type FastifyServerOptions,
} from 'fastify';
import { ZodError } from 'zod';
import { loadEnv, type Env } from './config/env.js';
import {
  createSupabaseClients,
  type SupabaseClients,
} from './config/supabase.js';
import { authMiddlewarePlugin } from './middleware/auth.middleware.js';
import { auditRoutes } from './modules/audit/audit.routes.js';
import { createAuditService } from './modules/audit/audit.service.js';
import {
  authRoutes,
  type AuthRateLimits,
} from './modules/auth/auth.routes.js';
import { createAuthService } from './modules/auth/auth.service.js';
import { resetPasswordPageRoutes } from './modules/auth/reset-password-page.routes.js';
import { healthRoutes } from './modules/health/health.routes.js';
import { createHealthService } from './modules/health/health.service.js';
import { reportsRoutes } from './modules/reports/reports.routes.js';
import { createReportsService } from './modules/reports/reports.service.js';
import { roomsRoutes } from './modules/rooms/rooms.routes.js';
import { createRoomsService } from './modules/rooms/rooms.service.js';
import { scansRoutes } from './modules/scans/scans.routes.js';
import {
  createScansService,
  DEFAULT_SCAN_STORAGE_BUCKET,
} from './modules/scans/scans.service.js';
import { schedulesRoutes } from './modules/schedules/schedules.routes.js';
import { createSchedulesService } from './modules/schedules/schedules.service.js';
import { staffRoutes } from './modules/staff/staff.routes.js';
import { createStaffService } from './modules/staff/staff.service.js';
import { corsPlugin } from './plugins/cors.js';
import {
  rateLimitPlugin,
  type RateLimitPluginConfig,
} from './plugins/rate-limit.js';
import { securityPlugin } from './plugins/security.js';
import {
  AppError,
  createErrorResponse,
  formatZodIssues,
  getHttpStatusText,
} from './utils/errors.js';

export const API_V1_PREFIX = '/api/v1';

export interface BuildAppOptions {
  env?: Env;
  supabase?: SupabaseClients;
  logger?: FastifyServerOptions['logger'];
  rateLimit?: RateLimitPluginConfig;
  authRateLimits?: Partial<AuthRateLimits>;
  now?: () => Date;
  timeZone?: string;
  storageBucket?: string;
}

function buildLoggerConfig(env: Env): FastifyServerOptions['logger'] {
  if (env.NODE_ENV === 'test') {
    return false;
  }

  return {
    level: env.NODE_ENV === 'production' ? 'info' : 'debug',
    redact: {
      paths: [
        'req.headers.authorization',
        'req.headers.cookie',
        'req.headers.apikey',
        'req.headers["x-api-key"]',
        'req.body.password',
        'req.body.accessToken',
        'req.body.refreshToken',
        'req.body.tokenHash',
        'password',
        'accessToken',
        'access_token',
        'refreshToken',
        'refresh_token',
        'tokenHash',
        'token_hash',
        'session.accessToken',
        'session.access_token',
        'session.refresh_token',
      ],
      censor: '[REDACTED]',
    },
  };
}

function isFastifyValidationError(error: FastifyError): boolean {
  return 'validation' in error && Array.isArray(error.validation);
}

export async function buildApp(
  options: BuildAppOptions = {},
): Promise<FastifyInstance> {
  const env = options.env ?? loadEnv();
  const supabase = options.supabase ?? createSupabaseClients(env);
  const isProduction = env.NODE_ENV === 'production';

  const app = Fastify({
    logger: options.logger ?? buildLoggerConfig(env),
  });

  await app.register(securityPlugin);
  await app.register(corsPlugin, {
    corsOrigin: env.CORS_ORIGIN,
  });
  await app.register(rateLimitPlugin, options.rateLimit ?? {});

  app.setNotFoundHandler((request, reply) => {
    const pathname = request.url.split('?')[0] ?? request.url;
    return reply
      .code(404)
      .send(
        createErrorResponse(
          404,
          `Route ${request.method} ${pathname} not found`,
          'Not Found',
        ),
      );
  });

  app.setErrorHandler((error: FastifyError | Error, request, reply) => {
    if (error instanceof ZodError) {
      return reply
        .code(400)
        .send(createErrorResponse(400, formatZodIssues(error.issues), 'Bad Request'));
    }

    if (error instanceof AppError) {
      if (error.statusCode >= 500) {
        request.log.error({ err: error }, 'Operational server error');
      } else {
        request.log.warn({ err: error }, 'Application client error');
      }

      const message =
        error.statusCode >= 500 && !error.isOperational && isProduction
          ? 'Internal server error'
          : error.message;

      return reply
        .code(error.statusCode)
        .send(createErrorResponse(error.statusCode, message, error.error));
    }

    const fastifyError = error as FastifyError;

    if (isFastifyValidationError(fastifyError)) {
      return reply
        .code(400)
        .send(
          createErrorResponse(
            400,
            fastifyError.message || 'Invalid request data',
            'Bad Request',
          ),
        );
    }

    const statusCode =
      typeof fastifyError.statusCode === 'number'
        ? fastifyError.statusCode
        : 500;

    if (statusCode >= 400 && statusCode < 500) {
      request.log.warn({ err: fastifyError }, 'Client request error');
      return reply
        .code(statusCode)
        .send(
          createErrorResponse(
            statusCode,
            fastifyError.message || getHttpStatusText(statusCode),
          ),
        );
    }

    request.log.error({ err: error }, 'Unhandled request error');
    const message = isProduction
      ? 'Internal server error'
      : error instanceof Error && error.message.length > 0
        ? error.message
        : 'Internal server error';

    return reply
      .code(500)
      .send(createErrorResponse(500, message, 'Internal Server Error'));
  });

  const authService = createAuthService({
    supabase,
    passwordResetRedirectUrl: env.PASSWORD_RESET_REDIRECT_URL,
    logger: app.log,
  });

  await app.register(authMiddlewarePlugin, {
    authService,
  });

  const healthService = createHealthService({
    environment: env.NODE_ENV,
    checkDatabaseConnection: () => supabase.checkDatabaseConnection(),
  });

  await app.register(healthRoutes, {
    prefix: API_V1_PREFIX,
    healthService,
  });

  await app.register(authRoutes, {
    prefix: API_V1_PREFIX,
    authService,
    rateLimits: options.authRateLimits,
  });

  await app.register(resetPasswordPageRoutes, {
    isDevelopment: env.NODE_ENV === 'development',
  });

  const timeZone = options.timeZone ?? env.APP_TIMEZONE ?? 'UTC';

  const roomsService = createRoomsService({
    supabase,
    logger: app.log,
    timeZone,
    now: options.now,
  });

  const schedulesService = createSchedulesService({
    supabase,
    logger: app.log,
    timeZone,
    now: options.now,
  });

  const storageBucket =
    options.storageBucket ??
    env.SUPABASE_STORAGE_BUCKET ??
    DEFAULT_SCAN_STORAGE_BUCKET;

  const scansService = createScansService({
    supabase,
    logger: app.log,
    storageBucket,
    timeZone,
    now: options.now,
  });

  const reportsService = createReportsService({
    supabase,
    logger: app.log,
    storageBucket,
    timeZone,
    now: options.now,
  });

  const auditService = createAuditService({
    supabase,
    logger: app.log,
    now: options.now,
  });

  const staffService = createStaffService({
    supabase,
    logger: app.log,
  });

  await app.register(roomsRoutes, {
    prefix: API_V1_PREFIX,
    roomsService,
  });

  await app.register(schedulesRoutes, {
    prefix: API_V1_PREFIX,
    schedulesService,
  });

  await app.register(scansRoutes, {
    prefix: API_V1_PREFIX,
    scansService,
  });

  await app.register(reportsRoutes, {
    prefix: API_V1_PREFIX,
    reportsService,
  });

  await app.register(auditRoutes, {
    prefix: API_V1_PREFIX,
    auditService,
  });

  await app.register(staffRoutes, {
    prefix: API_V1_PREFIX,
    staffService,
  });

  return app;
}
