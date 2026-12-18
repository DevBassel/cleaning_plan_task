import { z } from 'zod';
import type { JsonObject } from '../../types/database.js';

export const MAX_BATCH_SYNC_SIZE = 100;
export const MAX_PHOTO_SIZE_BYTES = 5 * 1024 * 1024;
export const MAX_CHECKLIST_KEYS = 50;
export const MAX_FUTURE_CLOCK_SKEW_MS = 5 * 60 * 1000;

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;
const DATE_KEY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

function isValidCalendarDate(value: string): boolean {
  const match = DATE_KEY_PATTERN.exec(value);
  if (!match) {
    return false;
  }

  const year = Number.parseInt(match[1]!, 10);
  const month = Number.parseInt(match[2]!, 10);
  const day = Number.parseInt(match[3]!, 10);

  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }

  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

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
      message: 'has_photo must be true or false',
    });
    return z.NEVER;
  });

export const dateOrTimestampQuerySchema = z
  .string()
  .trim()
  .refine(
    (value) => {
      if (DATE_KEY_PATTERN.test(value)) {
        return isValidCalendarDate(value);
      }
      return z.iso.datetime({ offset: true }).safeParse(value).success;
    },
    {
      message:
        'Must be a valid YYYY-MM-DD calendar date or ISO-8601 timestamp with timezone offset',
    },
  );

const checklistValueSchema = z.union([
  z.boolean(),
  z.string().max(500, 'Checklist string value must not exceed 500 characters'),
  z.number().finite(),
  z.null(),
]);

export const checklistSchema = z
  .record(
    z
      .string()
      .trim()
      .min(1, 'Checklist key cannot be empty')
      .max(120, 'Checklist key must not exceed 120 characters'),
    checklistValueSchema,
  )
  .refine((obj) => Object.keys(obj).length <= MAX_CHECKLIST_KEYS, {
    message: `checklist must not exceed ${MAX_CHECKLIST_KEYS} keys`,
  })
  .transform((obj) => obj as JsonObject);

const qrTokenSchema = z
  .string({ error: 'qr_token is required' })
  .trim()
  .min(16, 'qr_token must be at least 16 characters')
  .max(256, 'qr_token must not exceed 256 characters');

const isoDateTimeWithOffsetSchema = z.iso.datetime({
  offset: true,
  error: 'scanned_at must be a valid ISO-8601 timestamp with timezone offset',
});

export const scanIdParamsSchema = z
  .object({
    id: z.uuid({ error: 'Scan ID must be a valid UUID' }),
  })
  .strict();

/**
 * `.strict()` rejects client-supplied `user_id`, `staff_id`, or `synced_at`.
 */
export const confirmScanRequestSchema = z
  .object({
    scan_id: z.uuid({ error: 'scan_id must be a valid UUID' }),
    qr_token: qrTokenSchema,
    scanned_at: isoDateTimeWithOffsetSchema.optional(),
    checklist: checklistSchema.optional().default({}),
  })
  .strict();

/**
 * Individual offline batch item schema.
 * `.strict()` rejects client-supplied `user_id`, `staff_id`, or `synced_at`.
 */
export const syncScanItemSchema = z
  .object({
    scan_id: z.uuid({ error: 'scan_id must be a valid UUID' }),
    qr_token: qrTokenSchema,
    scanned_at: isoDateTimeWithOffsetSchema,
    checklist: checklistSchema.optional().default({}),
  })
  .strict();

/**
 * Outer batch sync envelope validates array bounds without rejecting the entire
 * batch when an individual scan entry is malformed.
 */
export const batchSyncRequestSchema = z
  .object({
    scans: z
      .array(z.unknown(), { error: 'scans must be an array' })
      .min(1, 'scans must contain at least 1 item')
      .max(
        MAX_BATCH_SYNC_SIZE,
        `scans must not exceed ${MAX_BATCH_SYNC_SIZE} items per batch`,
      ),
  })
  .strict();

/**
 * Staff `/scans/my` query schema uses `.strict()` so client-supplied
 * `user_id` or `staff_id` filters are always rejected.
 */
export const myScansQuerySchema = z
  .object({
    page: pageQuerySchema,
    limit: limitQuerySchema,
    room_id: z.uuid({ error: 'room_id must be a valid UUID' }).optional(),
    from: dateOrTimestampQuerySchema.optional(),
    to: dateOrTimestampQuerySchema.optional(),
    has_photo: optionalBooleanQuerySchema,
  })
  .strict();

export const adminScansQuerySchema = z
  .object({
    page: pageQuerySchema,
    limit: limitQuerySchema,
    room_id: z.uuid({ error: 'room_id must be a valid UUID' }).optional(),
    staff_id: z.uuid({ error: 'staff_id must be a valid UUID' }).optional(),
    from: dateOrTimestampQuerySchema.optional(),
    to: dateOrTimestampQuerySchema.optional(),
  })
  .strict();

export const scanRowSchema = z.object({
  id: z.uuid(),
  room_id: z.uuid(),
  user_id: z.uuid(),
  scanned_at: z.string().min(1),
  synced_at: z.string().min(1),
  checklist: z.record(z.string(), z.unknown()).transform((v) => v as JsonObject),
  photo_url: z.string().min(1).nullable(),
  created_at: z.string().min(1),
});

export const scanRoomSummarySchema = z.object({
  id: z.uuid(),
  name: z.string().min(1),
  floor: z.string().min(1),
  is_active: z.boolean(),
});

export const scanStaffSummarySchema = z.object({
  id: z.uuid(),
  name: z.string().min(1),
  role: z.enum(['admin', 'staff']),
});

export const recordScanRpcResultSchema = z.discriminatedUnion('status', [
  z.object({
    status: z.literal('created'),
    scan: scanRowSchema,
  }),
  z.object({
    status: z.literal('duplicate'),
    scan: scanRowSchema,
  }),
  z.object({
    status: z.literal('conflict'),
    scan: z.null(),
  }),
]);

const batchRecordScanRpcItemSchema = z.discriminatedUnion('status', [
  z.object({
    scan_id: z.uuid(),
    status: z.literal('created'),
    scan: scanRowSchema,
  }),
  z.object({
    scan_id: z.uuid(),
    status: z.literal('duplicate'),
    scan: scanRowSchema,
  }),
  z.object({
    scan_id: z.uuid(),
    status: z.literal('conflict'),
    scan: z.null(),
  }),
  z.object({
    scan_id: z.uuid(),
    status: z.literal('error'),
    scan: z.null(),
  }),
]);

export const batchRecordScansRpcResultSchema = z.array(
  batchRecordScanRpcItemSchema,
);

export const attachPhotoRpcResultSchema = z.discriminatedUnion('status', [
  z.object({
    status: z.literal('updated'),
    scan: scanRowSchema,
    previous_photo_url: z.string().nullable().optional(),
  }),
  z.object({
    status: z.literal('not_found'),
    scan: z.null(),
    previous_photo_url: z.null().optional(),
  }),
  z.object({
    status: z.literal('forbidden'),
    scan: z.null(),
    previous_photo_url: z.null().optional(),
  }),
]);

export type ConfirmScanInput = z.infer<typeof confirmScanRequestSchema>;
export type SyncScanItemInput = z.infer<typeof syncScanItemSchema>;
export type BatchSyncInput = z.infer<typeof batchSyncRequestSchema>;
export type MyScansQuery = z.infer<typeof myScansQuerySchema>;
export type AdminScansQuery = z.infer<typeof adminScansQuerySchema>;
export type RecordScanRpcResult = z.infer<typeof recordScanRpcResultSchema>;
export type BatchRecordScansRpcResult = z.infer<
  typeof batchRecordScansRpcResultSchema
>;
export type BatchRecordScanRpcItem =
  BatchRecordScansRpcResult[number];
export type AttachPhotoRpcResult = z.infer<typeof attachPhotoRpcResultSchema>;
