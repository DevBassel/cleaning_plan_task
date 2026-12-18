import type { preHandlerAsyncHookHandler } from 'fastify';
import type { UserRole } from './database.js';

export interface AuthenticatedUser {
  readonly id: string;
  readonly email: string;
  readonly name: string;
  readonly role: UserRole;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface AuthSessionTokens {
  readonly accessToken: string;
  readonly tokenType: 'bearer';
  readonly expiresIn: number;
  readonly expiresAt: number;
}

declare module 'fastify' {
  interface FastifyRequest {
    user: AuthenticatedUser | null;
  }

  interface FastifyInstance {
    authenticate: preHandlerAsyncHookHandler;
    requireRole: (
      ...allowedRoles: readonly [UserRole, ...UserRole[]]
    ) => preHandlerAsyncHookHandler;
  }
}
