import type { AuthError, Session } from '@supabase/supabase-js';
import type { FastifyBaseLogger } from 'fastify';
import type { AuthenticatedUser, AuthSessionTokens } from '../../types/auth.js';
import { AppError } from '../../utils/errors.js';
import {
  authUserResponseSchema,
  profileRowSchema,
  sessionTokensResponseSchema,
} from './auth.schemas.js';

export type AuthLogger = Pick<FastifyBaseLogger, 'info' | 'warn' | 'error'>;

const UPSTREAM_AUTH_ERROR_CODES = new Set([
  'unexpected_failure',
  'request_timeout',
  'hook_timeout',
  'hook_timeout_after_retry',
]);

const DUPLICATE_EMAIL_ERROR_CODES = new Set([
  'email_exists',
  'user_already_exists',
  'conflict',
]);

const REGISTRATION_VALIDATION_ERROR_CODES = new Set([
  'weak_password',
  'validation_failed',
  'email_address_invalid',
  'email_address_not_authorized',
]);

const INVALID_RESET_TOKEN_ERROR_CODES = new Set([
  'otp_expired',
  'bad_jwt',
  'session_expired',
  'session_not_found',
  'refresh_token_not_found',
  'refresh_token_already_used',
  'flow_state_expired',
  'flow_state_not_found',
]);

export function authServiceUnavailableError(): AppError {
  return new AppError(
    503,
    'Authentication service unavailable',
    'Service Unavailable',
  );
}

export function registrationFailedError(): AppError {
  return new AppError(
    500,
    'Failed to complete user registration',
    'Internal Server Error',
  );
}

export function invalidCredentialsError(): AppError {
  return new AppError(401, 'Invalid email or password', 'Unauthorized');
}

export function invalidAccessTokenError(): AppError {
  return new AppError(401, 'Invalid or expired access token', 'Unauthorized');
}

export function invalidResetTokenError(): AppError {
  return new AppError(
    400,
    'Invalid or expired password reset link. Please request a new one.',
    'Bad Request',
  );
}

export function getSafeErrorName(error: unknown): string {
  return error instanceof Error ? error.name : 'UnknownError';
}

export function toSafeAuthErrorMeta(error: AuthError): Record<string, unknown> {
  return {
    name: error.name,
    code: error.code,
    status: error.status,
  };
}

export function isUpstreamAuthFailure(error: AuthError): boolean {
  if (error.name === 'AuthRetryableFetchError') {
    return true;
  }

  if (
    typeof error.status === 'number' &&
    (error.status === 0 || error.status >= 500)
  ) {
    return true;
  }

  return (
    typeof error.code === 'string' && UPSTREAM_AUTH_ERROR_CODES.has(error.code)
  );
}

export function isRateLimitAuthError(error: AuthError): boolean {
  return error.status === 429 || error.code === 'over_request_rate_limit';
}

export function isDuplicateEmailError(error: AuthError): boolean {
  if (
    typeof error.code === 'string' &&
    DUPLICATE_EMAIL_ERROR_CODES.has(error.code)
  ) {
    return true;
  }

  if (error.status === 409) {
    return true;
  }

  return /already\s+(been\s+)?registered|user\s+already\s+exists|email\s+already\s+exists/i.test(
    error.message,
  );
}

export function isRegistrationValidationError(error: AuthError): boolean {
  return (
    typeof error.code === 'string' &&
    REGISTRATION_VALIDATION_ERROR_CODES.has(error.code)
  );
}

export function mapRegisterAuthError(
  error: AuthError,
  logger?: AuthLogger,
): AppError {
  if (isDuplicateEmailError(error)) {
    return new AppError(
      409,
      'An account with this email already exists',
      'Conflict',
    );
  }

  if (isRegistrationValidationError(error)) {
    return new AppError(
      400,
      'Registration details do not meet security requirements',
      'Bad Request',
    );
  }

  if (isRateLimitAuthError(error)) {
    return new AppError(
      429,
      'Too many registration attempts. Please try again later.',
      'Too Many Requests',
    );
  }

  logger?.error(
    { authError: toSafeAuthErrorMeta(error) },
    'Supabase Auth user creation failed during registration',
  );
  return authServiceUnavailableError();
}

export function mapLoginAuthError(
  error: AuthError,
  logger?: AuthLogger,
): AppError {
  if (isUpstreamAuthFailure(error)) {
    logger?.error(
      { authError: toSafeAuthErrorMeta(error) },
      'Supabase Auth unavailable during login',
    );
    return authServiceUnavailableError();
  }

  if (isRateLimitAuthError(error)) {
    return new AppError(
      429,
      'Too many authentication attempts. Please try again later.',
      'Too Many Requests',
    );
  }

  return invalidCredentialsError();
}

export function mapVerifyTokenAuthError(
  error: AuthError,
  logger?: AuthLogger,
): AppError {
  if (isUpstreamAuthFailure(error)) {
    logger?.error(
      { authError: toSafeAuthErrorMeta(error) },
      'Supabase Auth unavailable during JWT verification',
    );
    return authServiceUnavailableError();
  }

  return invalidAccessTokenError();
}

export function mapResetSessionAuthError(
  error: AuthError,
  logger?: AuthLogger,
): AppError {
  if (isUpstreamAuthFailure(error)) {
    logger?.error(
      { authError: toSafeAuthErrorMeta(error) },
      'Supabase Auth unavailable during password reset verification',
    );
    return authServiceUnavailableError();
  }

  if (isRateLimitAuthError(error)) {
    return new AppError(
      429,
      'Too many password reset attempts. Please try again later.',
      'Too Many Requests',
    );
  }

  return invalidResetTokenError();
}

export function mapResetPasswordUpdateError(
  error: AuthError,
  logger?: AuthLogger,
): AppError {
  if (isUpstreamAuthFailure(error)) {
    logger?.error(
      { authError: toSafeAuthErrorMeta(error) },
      'Supabase Auth unavailable during password update',
    );
    return authServiceUnavailableError();
  }

  if (isRateLimitAuthError(error)) {
    return new AppError(
      429,
      'Too many password reset attempts. Please try again later.',
      'Too Many Requests',
    );
  }

  if (error.code === 'same_password') {
    return new AppError(
      400,
      'New password must be different from your current password',
      'Bad Request',
    );
  }

  if (error.code === 'weak_password') {
    return new AppError(
      400,
      'Password does not meet security requirements',
      'Bad Request',
    );
  }

  if (
    (typeof error.code === 'string' &&
      INVALID_RESET_TOKEN_ERROR_CODES.has(error.code)) ||
    error.status === 401 ||
    error.status === 403
  ) {
    return invalidResetTokenError();
  }

  logger?.warn(
    { authError: toSafeAuthErrorMeta(error) },
    'Supabase Auth rejected password update',
  );
  return new AppError(
    400,
    'Unable to reset password. Please request a new reset link and try again.',
    'Bad Request',
  );
}

export async function runAuthOperation<T>(
  operationName: string,
  logger: AuthLogger | undefined,
  fn: () => Promise<T>,
  meta?: Record<string, unknown>,
): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }

    logger?.error(
      { ...meta, errName: getSafeErrorName(error) },
      `Unexpected Supabase Auth error during ${operationName}`,
    );
    throw authServiceUnavailableError();
  }
}

export function formatSessionTokens(session: Session): AuthSessionTokens {
  const expiresIn =
    typeof session.expires_in === 'number' &&
    Number.isFinite(session.expires_in) &&
    session.expires_in >= 0
      ? Math.trunc(session.expires_in)
      : 0;

  const expiresAt =
    typeof session.expires_at === 'number' &&
    Number.isFinite(session.expires_at) &&
    session.expires_at > 0
      ? Math.trunc(session.expires_at)
      : Math.floor(Date.now() / 1000) + expiresIn;

  return sessionTokensResponseSchema.parse({
    accessToken: session.access_token,
    tokenType: 'bearer',
    expiresIn,
    expiresAt,
  });
}

export function mapProfileRowToAuthenticatedUser(
  rawProfile: unknown,
  expectedUserId: string,
  email: string,
): AuthenticatedUser {
  const parsedProfile = profileRowSchema.safeParse(rawProfile);
  if (!parsedProfile.success || parsedProfile.data.id !== expectedUserId) {
    throw new AppError(
      500,
      'Invalid user profile data',
      'Internal Server Error',
    );
  }

  return authUserResponseSchema.parse({
    id: parsedProfile.data.id,
    email,
    name: parsedProfile.data.name,
    role: parsedProfile.data.role,
    createdAt: parsedProfile.data.created_at,
    updatedAt: parsedProfile.data.updated_at,
  });
}
