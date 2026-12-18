import type {
  SupabaseClients,
  TypedSupabaseClient,
} from '../../config/supabase.js';
import type { AuthenticatedUser } from '../../types/auth.js';
import type { UserRole } from '../../types/database.js';
import { AppError } from '../../utils/errors.js';
import {
  forgotPasswordResponseSchema,
  loginResponseSchema,
  registerResponseSchema,
  resetPasswordResponseSchema,
  type ForgotPasswordInput,
  type ForgotPasswordResponse,
  type LoginInput,
  type LoginResponse,
  type RegisterInput,
  type RegisterResponse,
  type ResetPasswordInput,
  type ResetPasswordResponse,
} from './auth.schemas.js';
import {
  authServiceUnavailableError,
  formatSessionTokens,
  getSafeErrorName,
  invalidAccessTokenError,
  invalidCredentialsError,
  invalidResetTokenError,
  isUpstreamAuthFailure,
  mapLoginAuthError,
  mapProfileRowToAuthenticatedUser,
  mapRegisterAuthError,
  mapResetPasswordUpdateError,
  mapResetSessionAuthError,
  mapVerifyTokenAuthError,
  registrationFailedError,
  runAuthOperation,
  toSafeAuthErrorMeta,
  type AuthLogger,
} from './auth.utils.js';

export const GENERIC_FORGOT_PASSWORD_MESSAGE =
  'If an account exists for that email address, password reset instructions have been sent.';

export const PASSWORD_RESET_SUCCESS_MESSAGE =
  'Your password has been reset successfully. You can now sign in with your new password.';

const DEFAULT_REGISTERED_ROLE: UserRole = 'staff';

export interface AuthServiceDependencies {
  supabase: SupabaseClients;
  passwordResetRedirectUrl?: string;
  logger?: AuthLogger;
}

export interface AuthService {
  register(input: RegisterInput): Promise<RegisterResponse>;
  login(input: LoginInput): Promise<LoginResponse>;
  forgotPassword(input: ForgotPasswordInput): Promise<ForgotPasswordResponse>;
  resetPassword(input: ResetPasswordInput): Promise<ResetPasswordResponse>;
  verifyAccessTokenAndLoadUser(accessToken: string): Promise<AuthenticatedUser>;
}

export function createAuthService(
  dependencies: AuthServiceDependencies,
): AuthService {
  const { supabase, passwordResetRedirectUrl, logger } = dependencies;

  async function loadAuthoritativeUser(
    userClient: TypedSupabaseClient,
    userId: string,
    email: string,
  ): Promise<AuthenticatedUser> {
    const { data, error } = await runAuthOperation(
      'profile lookup',
      logger,
      async () =>
        userClient
          .from('profiles')
          .select('id, name, role, created_at, updated_at')
          .eq('id', userId)
          .maybeSingle(),
      { userId },
    );

    if (error) {
      logger?.error(
        { userId, code: error.code },
        'Failed to load authoritative user profile from database',
      );
      throw authServiceUnavailableError();
    }

    if (!data) {
      logger?.warn({ userId }, 'Authenticated user has no database profile');
      throw new AppError(401, 'User profile not found', 'Unauthorized');
    }

    return mapProfileRowToAuthenticatedUser(data, userId, email);
  }

  async function rollbackAuthUser(userId: string): Promise<void> {
    try {
      const { error } =
        await supabase.serviceClient.auth.admin.deleteUser(userId);
      if (error) {
        logger?.error(
          { userId, authError: toSafeAuthErrorMeta(error) },
          'Failed to roll back Supabase Auth user after profile creation failure',
        );
      }
    } catch (error) {
      logger?.error(
        { userId, errName: getSafeErrorName(error) },
        'Unexpected error rolling back Supabase Auth user',
      );
    }
  }

  return {
    async register(input: RegisterInput): Promise<RegisterResponse> {
      const { name, email, password } = input;

      // Privileged operation: creating auth users and initial staff profiles requires
      // service-role access because `profiles` INSERT RLS is restricted to admins.
      const { userId, resolvedEmail } = await runAuthOperation(
        'registration',
        logger,
        async () => {
          const { data, error } =
            await supabase.serviceClient.auth.admin.createUser({
              email,
              password,
              email_confirm: true,
              user_metadata: { name },
            });

          if (error) {
            throw mapRegisterAuthError(error, logger);
          }

          if (!data.user?.id) {
            logger?.error('Supabase Auth createUser returned no user record');
            throw authServiceUnavailableError();
          }

          return {
            userId: data.user.id,
            resolvedEmail: data.user.email ?? email,
          };
        },
      );

      // Always assign the `staff` role regardless of caller input.
      let createdProfile: unknown;
      let profileError: { code?: string; message?: string } | null;

      try {
        const result = await supabase.serviceClient
          .from('profiles')
          .insert({
            id: userId,
            name,
            role: DEFAULT_REGISTERED_ROLE,
          })
          .select('id, name, role, created_at, updated_at')
          .single();

        createdProfile = result.data;
        profileError = result.error;
      } catch (error) {
        logger?.error(
          { userId, errName: getSafeErrorName(error) },
          'Unexpected error inserting profile during registration',
        );
        await rollbackAuthUser(userId);
        throw registrationFailedError();
      }

      if (profileError || !createdProfile) {
        logger?.error(
          { userId, code: profileError?.code },
          'Profile creation failed during registration; rolling back auth user',
        );
        await rollbackAuthUser(userId);
        throw registrationFailedError();
      }

      const user = mapProfileRowToAuthenticatedUser(
        createdProfile,
        userId,
        resolvedEmail,
      );

      return registerResponseSchema.parse({ user });
    },

    async login(input: LoginInput): Promise<LoginResponse> {
      const { email, password } = input;
      const authClient = supabase.createAuthClient();

      const { session, userId, resolvedEmail } = await runAuthOperation(
        'login',
        logger,
        async () => {
          const { data, error } = await authClient.auth.signInWithPassword({
            email,
            password,
          });

          if (error) {
            throw mapLoginAuthError(error, logger);
          }

          if (!data.session || !data.user?.id || !data.session.access_token) {
            throw invalidCredentialsError();
          }

          return {
            session: data.session,
            userId: data.user.id,
            resolvedEmail: data.user.email ?? email,
          };
        },
      );

      const userClient = supabase.createUserClient(session.access_token);
      const user = await loadAuthoritativeUser(
        userClient,
        userId,
        resolvedEmail,
      );

      return loginResponseSchema.parse({
        session: formatSessionTokens(session),
        user,
      });
    },

    async forgotPassword(
      input: ForgotPasswordInput,
    ): Promise<ForgotPasswordResponse> {
      const { email } = input;
      const authClient = supabase.createAuthClient();

      await runAuthOperation('password recovery', logger, async () => {
        const options = passwordResetRedirectUrl
          ? { redirectTo: passwordResetRedirectUrl }
          : undefined;

        const { error } = await authClient.auth.resetPasswordForEmail(
          email,
          options,
        );

        if (!error) {
          return;
        }

        if (isUpstreamAuthFailure(error)) {
          logger?.error(
            { authError: toSafeAuthErrorMeta(error) },
            'Supabase Auth unavailable during password recovery',
          );
          throw authServiceUnavailableError();
        }

        // Suppress account-existence and per-email rate-limit errors so responses
        // remain indistinguishable whether or not the account exists.
        logger?.warn(
          { authError: toSafeAuthErrorMeta(error) },
          'Suppressed non-fatal password recovery error',
        );
      });

      return forgotPasswordResponseSchema.parse({
        message: GENERIC_FORGOT_PASSWORD_MESSAGE,
      });
    },

    async resetPassword(
      input: ResetPasswordInput,
    ): Promise<ResetPasswordResponse> {
      const authClient = supabase.createAuthClient();

      await runAuthOperation('password reset', logger, async () => {
        if (input.tokenHash) {
          const { data, error } = await authClient.auth.verifyOtp({
            token_hash: input.tokenHash,
            type: 'recovery',
          });

          if (error) {
            throw mapResetSessionAuthError(error, logger);
          }

          if (!data.session?.access_token || !data.user?.id) {
            throw invalidResetTokenError();
          }
        } else if (input.accessToken && input.refreshToken) {
          const { data, error } = await authClient.auth.setSession({
            access_token: input.accessToken,
            refresh_token: input.refreshToken,
          });

          if (error) {
            throw mapResetSessionAuthError(error, logger);
          }

          if (!data.session?.access_token || !data.user?.id) {
            throw invalidResetTokenError();
          }
        } else {
          throw invalidResetTokenError();
        }

        const { error: updateError } = await authClient.auth.updateUser({
          password: input.password,
        });

        if (updateError) {
          throw mapResetPasswordUpdateError(updateError, logger);
        }
      });

      // Best-effort revocation of temporary recovery and prior sessions.
      try {
        const { error: signOutError } = await authClient.auth.signOut({
          scope: 'global',
        });
        if (signOutError) {
          logger?.warn(
            { authError: toSafeAuthErrorMeta(signOutError) },
            'Best-effort session sign-out failed after password reset',
          );
        }
      } catch (error) {
        logger?.warn(
          { errName: getSafeErrorName(error) },
          'Unexpected error during post-reset session sign-out',
        );
      }

      return resetPasswordResponseSchema.parse({
        message: PASSWORD_RESET_SUCCESS_MESSAGE,
      });
    },

    async verifyAccessTokenAndLoadUser(
      accessToken: string,
    ): Promise<AuthenticatedUser> {
      const userClient = supabase.createUserClient(accessToken);

      const { userId, resolvedEmail } = await runAuthOperation(
        'JWT verification',
        logger,
        async () => {
          const { data, error } = await userClient.auth.getUser(accessToken);

          if (error) {
            throw mapVerifyTokenAuthError(error, logger);
          }

          if (!data.user?.id || !data.user.email) {
            throw invalidAccessTokenError();
          }

          return {
            userId: data.user.id,
            resolvedEmail: data.user.email,
          };
        },
      );

      // Role is ALWAYS resolved from the authoritative `public.profiles` table,
      // never from JWT user_metadata, app_metadata, or client request fields.
      return loadAuthoritativeUser(userClient, userId, resolvedEmail);
    },
  };
}
