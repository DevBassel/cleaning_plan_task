import { z } from 'zod';
import type { NodeEnvironment } from '../types/http.js';

function isValidCorsEntry(entry: string): boolean {
  if (entry === '*') {
    return true;
  }

  try {
    const parsed = new URL(entry);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return false;
    }

    const hasDisallowedParts =
      (parsed.pathname !== '/' && parsed.pathname !== '') ||
      parsed.search.length > 0 ||
      parsed.hash.length > 0 ||
      parsed.username.length > 0 ||
      parsed.password.length > 0;

    return !hasDisallowedParts;
  } catch {
    return false;
  }
}

function normalizeOriginEntry(entry: string): string {
  if (entry === '*') {
    return '*';
  }
  return new URL(entry).origin;
}

export function parseCorsOrigins(corsOrigin: string): string[] {
  const entries = corsOrigin
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item.length > 0);

  return Array.from(new Set(entries.map(normalizeOriginEntry)));
}

const portSchema = z
  .union([z.string(), z.number()])
  .optional()
  .default('4000')
  .transform((value, ctx) => {
    const raw = typeof value === 'number' ? String(value) : value.trim();
    if (!/^\d+$/.test(raw)) {
      ctx.addIssue({
        code: 'custom',
        message: 'PORT must be an integer between 1 and 65535',
      });
      return z.NEVER;
    }

    const parsed = Number.parseInt(raw, 10);
    if (parsed < 1 || parsed > 65535) {
      ctx.addIssue({
        code: 'custom',
        message: 'PORT must be between 1 and 65535',
      });
      return z.NEVER;
    }

    return parsed;
  });

const nodeEnvSchema: z.ZodType<NodeEnvironment> = z
  .enum(['development', 'test', 'production'])
  .default('development');

const optionalNonEmptyString = z
  .string()
  .trim()
  .transform((value) => (value.length === 0 ? undefined : value))
  .optional();

const optionalHttpUrl = z
  .string()
  .trim()
  .transform((value) => (value.length === 0 ? undefined : value))
  .pipe(
    z
      .url({
        protocol: /^https?$/,
        error: 'Must be a valid http or https URL',
      })
      .optional(),
  )
  .optional();

function isValidTimeZone(value: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

const optionalTimeZone = z
  .string()
  .trim()
  .transform((value) => (value.length === 0 ? undefined : value))
  .refine((value) => value === undefined || isValidTimeZone(value), {
    message: 'APP_TIMEZONE must be a valid IANA time zone (e.g. UTC, Africa/Cairo)',
  })
  .optional();

export const envSchema = z.object({
  NODE_ENV: nodeEnvSchema,
  PORT: portSchema,
  HOST: z
    .string()
    .trim()
    .min(1, 'HOST must be a non-empty string')
    .default('0.0.0.0'),
  SUPABASE_URL: z
    .string({ error: 'SUPABASE_URL is required' })
    .trim()
    .min(1, 'SUPABASE_URL is required')
    .pipe(
      z.url({
        protocol: /^https?$/,
        error: 'SUPABASE_URL must be a valid http or https URL',
      }),
    ),
  SUPABASE_SECRET_KEY: z
    .string({ error: 'SUPABASE_SECRET_KEY is required' })
    .trim()
    .min(1, 'SUPABASE_SECRET_KEY is required'),
  SUPABASE_PUBLISHABLE_KEY: optionalNonEmptyString,
  SUPABASE_STORAGE_BUCKET: optionalNonEmptyString,
  PASSWORD_RESET_REDIRECT_URL: optionalHttpUrl,
  APP_TIMEZONE: optionalTimeZone,
  CORS_ORIGIN: z
    .string({ error: 'CORS_ORIGIN is required' })
    .trim()
    .min(1, 'CORS_ORIGIN is required')
    .refine(
      (value) => {
        const entries = value
          .split(',')
          .map((item) => item.trim())
          .filter((item) => item.length > 0);
        return entries.length > 0 && entries.every(isValidCorsEntry);
      },
      {
        message:
          'CORS_ORIGIN must be "*" or a comma-separated list of valid http(s) origins (e.g. http://localhost:5173)',
      },
    ),
});

export type Env = z.infer<typeof envSchema>;

export class EnvValidationError extends Error {
  public readonly issues: readonly string[];

  constructor(issues: readonly string[]) {
    const details = issues.map((issue) => `  - ${issue}`).join('\n');
    super(`Invalid environment configuration:\n${details}`);
    this.name = 'EnvValidationError';
    this.issues = issues;
  }
}

export function parseEnv(rawEnv: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(rawEnv);

  if (!result.success) {
    const issues = result.error.issues.map((issue) => {
      const field = issue.path.map(String).join('.') || 'ENV';
      return `${field}: ${issue.message}`;
    });
    throw new EnvValidationError(issues);
  }

  return result.data;
}

export function loadEnv(
  rawEnv: Record<string, string | undefined> = process.env,
): Env {
  return parseEnv(rawEnv);
}
