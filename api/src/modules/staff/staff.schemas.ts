import { z } from 'zod';

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;
const MAX_SEARCH_LENGTH = 120;

const pageQuerySchema = z
  .union([z.string(), z.number()])
  .optional()
  .default(DEFAULT_PAGE)
  .transform((value, ctx) => {
    const raw = typeof value === 'number' ? String(value) : value.trim();
    if (!/^\d+$/.test(raw)) {
      ctx.addIssue({
        code: 'custom',
        message: 'page must be a positive integer',
      });
      return z.NEVER;
    }
    const parsed = Number.parseInt(raw, 10);
    if (parsed < 1) {
      ctx.addIssue({
        code: 'custom',
        message: 'page must be at least 1',
      });
      return z.NEVER;
    }
    return parsed;
  });

const limitQuerySchema = z
  .union([z.string(), z.number()])
  .optional()
  .default(DEFAULT_LIMIT)
  .transform((value, ctx) => {
    const raw = typeof value === 'number' ? String(value) : value.trim();
    if (!/^\d+$/.test(raw)) {
      ctx.addIssue({
        code: 'custom',
        message: `limit must be an integer between 1 and ${MAX_LIMIT}`,
      });
      return z.NEVER;
    }
    const parsed = Number.parseInt(raw, 10);
    if (parsed < 1 || parsed > MAX_LIMIT) {
      ctx.addIssue({
        code: 'custom',
        message: `limit must be between 1 and ${MAX_LIMIT}`,
      });
      return z.NEVER;
    }
    return parsed;
  });

const optionalSearchQuerySchema = z
  .string()
  .trim()
  .max(
    MAX_SEARCH_LENGTH,
    `search must not exceed ${MAX_SEARCH_LENGTH} characters`,
  )
  .optional()
  .transform((value) => (value && value.length > 0 ? value : undefined));

export const listStaffQuerySchema = z
  .object({
    page: pageQuerySchema,
    limit: limitQuerySchema,
    search: optionalSearchQuerySchema,
  })
  .strict();

export const staffProfileRowSchema = z.object({
  id: z.uuid(),
  name: z.string().min(1),
  role: z.literal('staff'),
  created_at: z.string().min(1),
  updated_at: z.string().min(1),
});

export type ListStaffQuery = z.infer<typeof listStaffQuerySchema>;
export type StaffProfileRow = z.infer<typeof staffProfileRowSchema>;
