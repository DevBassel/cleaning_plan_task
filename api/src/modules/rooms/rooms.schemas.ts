import { z } from 'zod';

const MAX_ROOM_NAME_LENGTH = 120;
const MAX_FLOOR_LENGTH = 60;
const MAX_SEARCH_LENGTH = 120;
const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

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

const optionalBooleanQuerySchema = z
  .union([z.boolean(), z.string()])
  .optional()
  .transform((value, ctx) => {
    if (value === undefined) {
      return undefined;
    }
    if (typeof value === 'boolean') {
      return value;
    }
    const normalized = value.trim().toLowerCase();
    if (normalized === 'true') {
      return true;
    }
    if (normalized === 'false') {
      return false;
    }
    ctx.addIssue({
      code: 'custom',
      message: 'is_active must be true or false',
    });
    return z.NEVER;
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

const roomNameSchema = z
  .string({ error: 'name is required' })
  .trim()
  .min(1, 'name is required')
  .max(
    MAX_ROOM_NAME_LENGTH,
    `name must not exceed ${MAX_ROOM_NAME_LENGTH} characters`,
  );

const roomFloorSchema = z
  .string({ error: 'floor is required' })
  .trim()
  .min(1, 'floor is required')
  .max(
    MAX_FLOOR_LENGTH,
    `floor must not exceed ${MAX_FLOOR_LENGTH} characters`,
  );

export const roomIdParamsSchema = z
  .object({
    id: z.uuid({ error: 'Room ID must be a valid UUID' }),
  })
  .strict();

/**
 * Staff `/rooms/my` query schema uses `.strict()` so client-supplied
 * `user_id` or `assigned_to` query parameters are always rejected.
 */
export const myRoomsQuerySchema = z
  .object({
    page: pageQuerySchema,
    limit: limitQuerySchema,
  })
  .strict();

export const listRoomsQuerySchema = z
  .object({
    page: pageQuerySchema,
    limit: limitQuerySchema,
    search: optionalSearchQuerySchema,
    floor: z
      .string()
      .trim()
      .min(1, 'floor filter cannot be empty')
      .max(MAX_FLOOR_LENGTH)
      .optional(),
    is_active: optionalBooleanQuerySchema,
  })
  .strict();

/**
 * Room creation schema uses `.strict()` to reject client-supplied `qr_token`
 * or other unaccepted fields.
 */
export const createRoomRequestSchema = z
  .object({
    name: roomNameSchema,
    floor: roomFloorSchema,
  })
  .strict();

/**
 * Room update schema uses `.strict()` to reject direct `qr_token` injection.
 * QR regeneration requires explicit `regenerateQr: true`.
 */
export const updateRoomRequestSchema = z
  .object({
    name: roomNameSchema.optional(),
    floor: roomFloorSchema.optional(),
    is_active: z
      .boolean({ error: 'is_active must be a boolean' })
      .optional(),
    regenerateQr: z
      .boolean({ error: 'regenerateQr must be a boolean' })
      .optional(),
  })
  .strict()
  .refine(
    (data) =>
      data.name !== undefined ||
      data.floor !== undefined ||
      data.is_active !== undefined ||
      data.regenerateQr === true,
    {
      message: 'At least one updatable field or regenerateQr: true must be provided',
    },
  );

export const adminRoomRowSchema = z.object({
  id: z.uuid(),
  name: z.string().min(1),
  floor: z.string().min(1),
  qr_token: z.string().min(16),
  is_active: z.boolean(),
  created_at: z.string().min(1),
  updated_at: z.string().min(1),
});

export const staffRoomRowSchema = z.object({
  id: z.uuid(),
  name: z.string().min(1),
  floor: z.string().min(1),
  is_active: z.boolean(),
  created_at: z.string().min(1),
  updated_at: z.string().min(1),
});

export type MyRoomsQuery = z.infer<typeof myRoomsQuerySchema>;
export type ListRoomsQuery = z.infer<typeof listRoomsQuerySchema>;
export type CreateRoomInput = z.infer<typeof createRoomRequestSchema>;
export type UpdateRoomInput = z.infer<typeof updateRoomRequestSchema>;
