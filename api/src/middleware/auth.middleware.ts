import fp from 'fastify-plugin';
import type {
  FastifyPluginAsync,
  FastifyRequest,
  preHandlerAsyncHookHandler,
} from 'fastify';
import type { AuthService } from '../modules/auth/auth.service.js';
import '../types/auth.js';
import type { UserRole } from '../types/database.js';
import { AppError } from '../utils/errors.js';

const MAX_BEARER_TOKEN_LENGTH = 8192;
const BEARER_HEADER_PATTERN = /^Bearer\s+([^\s]+)$/i;
const PRINTABLE_ASCII_NO_SPACE = /^[\x21-\x7E]+$/;

/**
 * Safely extracts a Bearer token from the HTTP Authorization header.
 * Rejects missing, non-Bearer, multi-part, oversized, or non-ASCII headers.
 */
export function extractBearerToken(
  authorizationHeader: string | string[] | undefined,
): string | null {
  if (typeof authorizationHeader !== 'string') {
    return null;
  }

  const trimmedHeader = authorizationHeader.trim();
  const match = BEARER_HEADER_PATTERN.exec(trimmedHeader);
  const token = match?.[1];

  if (!token) {
    return null;
  }

  if (
    token.length > MAX_BEARER_TOKEN_LENGTH ||
    !PRINTABLE_ASCII_NO_SPACE.test(token)
  ) {
    return null;
  }

  return token;
}

/**
 * Creates a reusable Fastify `preHandler` that verifies the Bearer JWT via
 * Supabase Auth, loads the authoritative database profile from `public.profiles`,
 * and attaches `request.user`.
 */
export function createAuthenticatePreHandler(
  authService: Pick<AuthService, 'verifyAccessTokenAndLoadUser'>,
): preHandlerAsyncHookHandler {
  return async function authenticate(request: FastifyRequest): Promise<void> {
    request.user = null;

    const accessToken = extractBearerToken(request.headers.authorization);
    if (!accessToken) {
      throw new AppError(
        401,
        'Missing or invalid authorization header',
        'Unauthorized',
      );
    }

    request.user = await authService.verifyAccessTokenAndLoadUser(accessToken);
  };
}

/**
 * Creates a reusable Fastify `preHandler` that enforces authoritative database
 * role membership (`admin`, `staff`, or a combination).
 *
 * - Returns 401 when the request is unauthenticated (`request.user === null`).
 * - Returns 403 when the authenticated user lacks a permitted role.
 */
export function requireRole(
  ...allowedRoles: readonly [UserRole, ...UserRole[]]
): preHandlerAsyncHookHandler {
  const allowedRoleSet = new Set<UserRole>(allowedRoles);

  return async function authorizeRole(request: FastifyRequest): Promise<void> {
    if (!request.user) {
      throw new AppError(401, 'Authentication required', 'Unauthorized');
    }

    if (!allowedRoleSet.has(request.user.role)) {
      throw new AppError(
        403,
        'Insufficient permissions to access this resource',
        'Forbidden',
      );
    }
  };
}

export interface AuthMiddlewarePluginOptions {
  authService: Pick<AuthService, 'verifyAccessTokenAndLoadUser'>;
}

const authMiddlewarePluginImpl: FastifyPluginAsync<
  AuthMiddlewarePluginOptions
> = async (app, options) => {
  const authenticate = createAuthenticatePreHandler(options.authService);

  app.decorateRequest('user', null);
  app.decorate('authenticate', authenticate);
  app.decorate('requireRole', requireRole);
};

export const authMiddlewarePlugin = fp(authMiddlewarePluginImpl, {
  fastify: '5.x',
  name: 'auth-middleware-plugin',
});
