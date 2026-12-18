import type { FastifyBaseLogger } from 'fastify';
import type {
  CleaningFrequency,
  CleaningScheduleUpdate,
} from '../../types/database.js';
import { AppError } from '../../utils/errors.js';
import {
  canFrequenciesCoincide,
  doTimeWindowsOverlap,
  parseTimeToSeconds,
} from './schedule-status.js';
import {
  scheduleAssigneeProfileRowSchema,
  scheduleRowSchema,
  type ScheduleAssigneeProfileRow,
  type UpdateScheduleInput,
} from './schedules.schemas.js';
import type { ScheduleResponseItem } from './schedules.types.js';

export interface ScheduleConflictCandidate {
  readonly frequency: CleaningFrequency;
  readonly windowStart: string;
  readonly windowEnd: string;
  readonly startDate: string;
  readonly excludeScheduleId?: string;
}

export interface ExistingScheduleSlot {
  readonly id: string;
  readonly frequency: CleaningFrequency;
  readonly window_start: string;
  readonly window_end: string;
  readonly start_date: string;
}

export function logSchedulesDbError(
  logger: FastifyBaseLogger,
  operation: string,
  error: { code?: string; message?: string },
  meta: Record<string, string | number>,
): void {
  logger.error(
    {
      operation,
      dbCode: error.code,
      ...meta,
    },
    'Database error in schedules service',
  );
}

export function parseScheduleRow(raw: unknown): ScheduleResponseItem {
  const parsed = scheduleRowSchema.safeParse(raw);
  if (!parsed.success) {
    throw new AppError(
      500,
      'Failed to parse cleaning schedule record',
      'Internal Server Error',
    );
  }
  return parsed.data;
}

export function parseScheduleAssigneeProfileRow(
  raw: unknown,
): ScheduleAssigneeProfileRow {
  const parsed = scheduleAssigneeProfileRowSchema.safeParse(raw);
  if (!parsed.success) {
    throw new AppError(
      500,
      'Failed to parse assigned staff profile record',
      'Internal Server Error',
    );
  }
  return parsed.data;
}

export function hasOverlappingSchedule(
  existingSchedules: readonly ExistingScheduleSlot[],
  candidate: ScheduleConflictCandidate,
): boolean {
  for (const existing of existingSchedules) {
    if (
      candidate.excludeScheduleId &&
      existing.id === candidate.excludeScheduleId
    ) {
      continue;
    }

    const windowsOverlap = doTimeWindowsOverlap(
      existing.window_start,
      existing.window_end,
      candidate.windowStart,
      candidate.windowEnd,
    );

    if (
      windowsOverlap &&
      canFrequenciesCoincide(
        { frequency: existing.frequency, start_date: existing.start_date },
        { frequency: candidate.frequency, start_date: candidate.startDate },
      )
    ) {
      return true;
    }
  }

  return false;
}

export function resolveEffectiveScheduleState(
  existing: ScheduleResponseItem,
  input: UpdateScheduleInput,
) {
  const effective = {
    assignedTo: input.assigned_to ?? existing.assigned_to,
    frequency: input.frequency ?? existing.frequency,
    windowStart: input.window_start ?? existing.window_start,
    windowEnd: input.window_end ?? existing.window_end,
    startDate: input.start_date ?? existing.start_date,
    isActive: input.is_active ?? existing.is_active,
  };

  if (
    parseTimeToSeconds(effective.windowStart) >=
    parseTimeToSeconds(effective.windowEnd)
  ) {
    throw new AppError(
      400,
      'window_start must be earlier than window_end',
      'Bad Request',
    );
  }

  return effective;
}

export function buildScheduleUpdatePayload(
  input: UpdateScheduleInput,
): CleaningScheduleUpdate {
  const payload: CleaningScheduleUpdate = {};
  if (input.assigned_to !== undefined) {
    payload.assigned_to = input.assigned_to;
  }
  if (input.frequency !== undefined) {
    payload.frequency = input.frequency;
  }
  if (input.window_start !== undefined) {
    payload.window_start = input.window_start;
  }
  if (input.window_end !== undefined) {
    payload.window_end = input.window_end;
  }
  if (input.start_date !== undefined) {
    payload.start_date = input.start_date;
  }
  if (input.is_active !== undefined) {
    payload.is_active = input.is_active;
  }
  return payload;
}
