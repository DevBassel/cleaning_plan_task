import { z } from 'zod';
import { CLEANING_FREQUENCIES } from '../../types/database.js';
import { parseTimeToSeconds } from './schedule-status.js';
import { TODAY_CLEANING_STATUSES } from './schedules.types.js';

const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/;
const DATE_KEY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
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

/**
 * Validates `HH:MM` or `HH:MM:SS` (24-hour clock) and normalizes to `HH:MM:SS`.
 */
export const timeOfDaySchema = z
  .string({ error: 'Time value is required' })
  .trim()
  .refine((value) => TIME_PATTERN.test(value), {
    message: 'Must be a valid 24-hour time in HH:MM or HH:MM:SS format',
  })
  .transform((value) => {
    const match = TIME_PATTERN.exec(value)!;
    const hours = match[1]!;
    const minutes = match[2]!;
    const seconds = match[3] ?? '00';
    return `${hours}:${minutes}:${seconds}`;
  });

export const calendarDateSchema = z
  .string({ error: 'Date must be a string in YYYY-MM-DD format' })
  .trim()
  .refine(isValidCalendarDate, {
    message: 'Must be a valid calendar date in YYYY-MM-DD format',
  });

export const cleaningFrequencySchema = z.enum(CLEANING_FREQUENCIES, {
  error: `Frequency must be one of: ${CLEANING_FREQUENCIES.join(', ')}`,
});

export const todayStatusSchema = z.enum(TODAY_CLEANING_STATUSES);

export const scheduleIdParamsSchema = z
  .object({
    id: z.uuid({ error: 'Schedule ID must be a valid UUID' }),
  })
  .strict();

export const roomScheduleParamsSchema = z
  .object({
    id: z.uuid({ error: 'Room ID must be a valid UUID' }),
  })
  .strict();

export const listRoomSchedulesQuerySchema = z
  .object({
    page: pageQuerySchema,
    limit: limitQuerySchema,
    is_active: optionalBooleanQuerySchema,
    assigned_to: z
      .uuid({ error: 'assigned_to must be a valid UUID' })
      .optional(),
  })
  .strict();

export const assignedToIdentifierSchema = z
  .string({ error: 'assigned_to is required' })
  .trim()
  .min(1, 'assigned_to is required')
  .max(320, 'assigned_to must not exceed 320 characters');

export const createScheduleRequestSchema = z
  .object({
    assigned_to: assignedToIdentifierSchema,
    frequency: cleaningFrequencySchema,
    window_start: timeOfDaySchema,
    window_end: timeOfDaySchema,
    start_date: calendarDateSchema.optional(),
  })
  .strict()
  .refine(
    (data) =>
      parseTimeToSeconds(data.window_start) <
      parseTimeToSeconds(data.window_end),
    {
      message: 'window_start must be earlier than window_end',
      path: ['window_end'],
    },
  );

export const updateScheduleRequestSchema = z
  .object({
    assigned_to: assignedToIdentifierSchema.optional(),
    frequency: cleaningFrequencySchema.optional(),
    window_start: timeOfDaySchema.optional(),
    window_end: timeOfDaySchema.optional(),
    start_date: calendarDateSchema.optional(),
    is_active: z
      .boolean({ error: 'is_active must be a boolean' })
      .optional(),
  })
  .strict()
  .refine(
    (data) =>
      data.assigned_to !== undefined ||
      data.frequency !== undefined ||
      data.window_start !== undefined ||
      data.window_end !== undefined ||
      data.start_date !== undefined ||
      data.is_active !== undefined,
    {
      message: 'At least one updatable field must be provided',
    },
  )
  .refine(
    (data) => {
      if (data.window_start !== undefined && data.window_end !== undefined) {
        return (
          parseTimeToSeconds(data.window_start) <
          parseTimeToSeconds(data.window_end)
        );
      }
      return true;
    },
    {
      message: 'window_start must be earlier than window_end',
      path: ['window_end'],
    },
  );

export const scheduleRowSchema = z.object({
  id: z.uuid(),
  room_id: z.uuid(),
  assigned_to: z.uuid(),
  frequency: cleaningFrequencySchema,
  window_start: z.string().min(1),
  window_end: z.string().min(1),
  start_date: z.string().min(1),
  is_active: z.boolean(),
  created_at: z.string().min(1),
  updated_at: z.string().min(1),
});

export const scheduleAssigneeProfileRowSchema = z.object({
  id: z.uuid(),
  name: z.string().min(1),
  role: z.enum(['admin', 'staff']),
});

export type ListRoomSchedulesQuery = z.infer<
  typeof listRoomSchedulesQuerySchema
>;
export type CreateScheduleInput = z.infer<typeof createScheduleRequestSchema>;
export type UpdateScheduleInput = z.infer<typeof updateScheduleRequestSchema>;
export type ScheduleAssigneeProfileRow = z.infer<
  typeof scheduleAssigneeProfileRowSchema
>;
