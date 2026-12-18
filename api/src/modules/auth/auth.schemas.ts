import { z } from 'zod';
import { USER_ROLES } from '../../types/database.js';

const MAX_EMAIL_LENGTH = 254;
const MAX_NAME_LENGTH = 120;
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 128;
const MAX_RECOVERY_TOKEN_LENGTH = 4096;

export const userRoleSchema = z.enum(USER_ROLES);

const emailSchema = z
  .string({ error: 'Email is required' })
  .trim()
  .toLowerCase()
  .min(1, 'Email is required')
  .max(MAX_EMAIL_LENGTH, `Email must not exceed ${MAX_EMAIL_LENGTH} characters`)
  .pipe(z.email({ error: 'Email must be a valid email address' }));

const nameSchema = z
  .string({ error: 'Name is required' })
  .trim()
  .min(1, 'Name is required')
  .max(MAX_NAME_LENGTH, `Name must not exceed ${MAX_NAME_LENGTH} characters`);

const registerPasswordSchema = z
  .string({ error: 'Password is required' })
  .min(
    MIN_PASSWORD_LENGTH,
    `Password must be at least ${MIN_PASSWORD_LENGTH} characters`,
  )
  .max(
    MAX_PASSWORD_LENGTH,
    `Password must not exceed ${MAX_PASSWORD_LENGTH} characters`,
  )
  .refine(
    (value) => /[a-z]/.test(value) && /[A-Z]/.test(value) && /\d/.test(value),
    {
      message:
        'Password must include at least one uppercase letter, one lowercase letter, and one number',
    },
  );

const loginPasswordSchema = z
  .string({ error: 'Password is required' })
  .min(1, 'Password is required')
  .max(
    MAX_PASSWORD_LENGTH,
    `Password must not exceed ${MAX_PASSWORD_LENGTH} characters`,
  );

/**
 * Request schemas use `.strict()` to reject unexpected client-supplied fields
 * such as `role` (preventing role-escalation attempts at the input boundary).
 */
export const registerRequestSchema = z
  .object({
    name: nameSchema,
    email: emailSchema,
    password: registerPasswordSchema,
  })
  .strict();

export const loginRequestSchema = z
  .object({
    email: emailSchema,
    password: loginPasswordSchema,
  })
  .strict();

const recoveryTokenSchema = z
  .string()
  .trim()
  .min(1, 'Reset token must not be empty')
  .max(
    MAX_RECOVERY_TOKEN_LENGTH,
    `Reset token must not exceed ${MAX_RECOVERY_TOKEN_LENGTH} characters`,
  )
  .refine((value) => !/[\r\n\s]/.test(value), {
    message: 'Reset token contains invalid characters',
  });

export const forgotPasswordRequestSchema = z
  .object({
    email: emailSchema,
  })
  .strict();

export const resetPasswordRequestSchema = z
  .object({
    accessToken: recoveryTokenSchema.optional(),
    refreshToken: recoveryTokenSchema.optional(),
    tokenHash: recoveryTokenSchema.optional(),
    password: registerPasswordSchema,
  })
  .strict()
  .superRefine((data, ctx) => {
    const hasSessionTokens =
      data.accessToken !== undefined || data.refreshToken !== undefined;
    const hasTokenHash = data.tokenHash !== undefined;

    if (hasSessionTokens && hasTokenHash) {
      ctx.addIssue({
        code: 'custom',
        message:
          'Provide either accessToken and refreshToken or tokenHash, not both',
      });
      return;
    }

    if (hasTokenHash) {
      return;
    }

    if (!data.accessToken || !data.refreshToken) {
      ctx.addIssue({
        code: 'custom',
        message: 'A valid password reset token is required',
      });
    }
  });

/**
 * Authoritative database profile row schema (`public.profiles`).
 */
export const profileRowSchema = z.object({
  id: z.uuid(),
  name: z.string().min(1),
  role: userRoleSchema,
  created_at: z.string().min(1),
  updated_at: z.string().min(1),
});

export const authUserResponseSchema = z.object({
  id: z.uuid(),
  email: z.email(),
  name: z.string().min(1),
  role: userRoleSchema,
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});

export const sessionTokensResponseSchema = z.object({
  accessToken: z.string().min(1),
  tokenType: z.literal('bearer'),
  expiresIn: z.number().int().nonnegative(),
  expiresAt: z.number().int().positive(),
});

export const registerResponseSchema = z.object({
  user: authUserResponseSchema,
});

export const loginResponseSchema = z.object({
  session: sessionTokensResponseSchema,
  user: authUserResponseSchema,
});

export const forgotPasswordResponseSchema = z.object({
  message: z.string().min(1),
});

export const resetPasswordResponseSchema = z.object({
  message: z.string().min(1),
});

export const meResponseSchema = z.object({
  user: authUserResponseSchema,
});

export type RegisterInput = z.infer<typeof registerRequestSchema>;
export type LoginInput = z.infer<typeof loginRequestSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordRequestSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordRequestSchema>;

export type RegisterResponse = z.infer<typeof registerResponseSchema>;
export type LoginResponse = z.infer<typeof loginResponseSchema>;
export type ForgotPasswordResponse = z.infer<typeof forgotPasswordResponseSchema>;
export type ResetPasswordResponse = z.infer<typeof resetPasswordResponseSchema>;
export type MeResponse = z.infer<typeof meResponseSchema>;
