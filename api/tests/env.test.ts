import { describe, expect, it } from 'vitest';
import {
  EnvValidationError,
  parseCorsOrigins,
  parseEnv,
} from '../src/config/env.js';

const validRawEnv: Record<string, string | undefined> = {
  NODE_ENV: 'development',
  PORT: '4000',
  HOST: '0.0.0.0',
  SUPABASE_URL: 'https://example-project.supabase.co',
  SUPABASE_SECRET_KEY: 'sb_secret_test_placeholder',
  CORS_ORIGIN: 'http://localhost:5173',
};

describe('environment validation', () => {
  it('parses valid environment variables and applies defaults', () => {
    const parsed = parseEnv({
      SUPABASE_URL: validRawEnv.SUPABASE_URL,
      SUPABASE_SECRET_KEY: validRawEnv.SUPABASE_SECRET_KEY,
      CORS_ORIGIN: validRawEnv.CORS_ORIGIN,
    });

    expect(parsed).toEqual({
      NODE_ENV: 'development',
      PORT: 4000,
      HOST: '0.0.0.0',
      SUPABASE_URL: 'https://example-project.supabase.co',
      SUPABASE_SECRET_KEY: 'sb_secret_test_placeholder',
      CORS_ORIGIN: 'http://localhost:5173',
    });
  });

  it('rejects missing required variables with meaningful errors', () => {
    expect(() => parseEnv({})).toThrow(EnvValidationError);

    try {
      parseEnv({});
    } catch (error) {
      expect(error).toBeInstanceOf(EnvValidationError);
      const envError = error as EnvValidationError;
      expect(envError.message).toContain('SUPABASE_URL');
      expect(envError.message).toContain('SUPABASE_SECRET_KEY');
      expect(envError.message).toContain('CORS_ORIGIN');
    }
  });

  it('rejects invalid PORT values', () => {
    for (const invalidPort of ['', 'abc', '0', '65536', '4000.5', '-1']) {
      expect(() =>
        parseEnv({
          ...validRawEnv,
          PORT: invalidPort,
        }),
      ).toThrow(EnvValidationError);
    }
  });

  it('rejects invalid NODE_ENV values', () => {
    expect(() =>
      parseEnv({
        ...validRawEnv,
        NODE_ENV: 'staging',
      }),
    ).toThrow(EnvValidationError);
  });

  it('rejects invalid SUPABASE_URL values', () => {
    for (const invalidUrl of ['not-a-url', 'ftp://example.com', '']) {
      expect(() =>
        parseEnv({
          ...validRawEnv,
          SUPABASE_URL: invalidUrl,
        }),
      ).toThrow(EnvValidationError);
    }
  });

  it('validates single, wildcard, and comma-separated CORS_ORIGIN values', () => {
    const multi = parseEnv({
      ...validRawEnv,
      CORS_ORIGIN: 'http://localhost:5173, https://admin.orderking.eg/',
    });
    expect(parseCorsOrigins(multi.CORS_ORIGIN)).toEqual([
      'http://localhost:5173',
      'https://admin.orderking.eg',
    ]);

    const wildcard = parseEnv({
      ...validRawEnv,
      CORS_ORIGIN: '*',
    });
    expect(parseCorsOrigins(wildcard.CORS_ORIGIN)).toEqual(['*']);

    for (const invalidOrigin of [
      '',
      'not-a-url',
      'http://localhost:5173/extra-path',
      'ftp://localhost:5173',
    ]) {
      expect(() =>
        parseEnv({
          ...validRawEnv,
          CORS_ORIGIN: invalidOrigin,
        }),
      ).toThrow(EnvValidationError);
    }
  });

  it('validates optional SUPABASE_PUBLISHABLE_KEY and PASSWORD_RESET_REDIRECT_URL values', () => {
    const parsed = parseEnv({
      ...validRawEnv,
      SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test_key',
      PASSWORD_RESET_REDIRECT_URL: 'https://admin.orderking.eg/reset-password',
    });

    expect(parsed.SUPABASE_PUBLISHABLE_KEY).toBe('sb_publishable_test_key');
    expect(parsed.PASSWORD_RESET_REDIRECT_URL).toBe(
      'https://admin.orderking.eg/reset-password',
    );

    expect(() =>
      parseEnv({
        ...validRawEnv,
        PASSWORD_RESET_REDIRECT_URL: 'not-a-valid-url',
      }),
    ).toThrow(EnvValidationError);
  });

  it('validates optional APP_TIMEZONE IANA time zones', () => {
    const parsed = parseEnv({
      ...validRawEnv,
      APP_TIMEZONE: 'Africa/Cairo',
    });
    expect(parsed.APP_TIMEZONE).toBe('Africa/Cairo');

    expect(() =>
      parseEnv({
        ...validRawEnv,
        APP_TIMEZONE: 'Mars/Olympus_Mons',
      }),
    ).toThrow(EnvValidationError);
  });

  it('never leaks secret values in validation error messages', () => {
    const secret = 'sb_secret_super_sensitive_token_12345';

    try {
      parseEnv({
        ...validRawEnv,
        SUPABASE_SECRET_KEY: secret,
        SUPABASE_URL: 'invalid-url',
      });
      expect.unreachable('Expected parseEnv to throw');
    } catch (error) {
      expect(error).toBeInstanceOf(EnvValidationError);
      expect((error as Error).message).not.toContain(secret);
    }
  });
});
