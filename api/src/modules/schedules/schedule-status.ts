import type { CleaningFrequency } from '../../types/database.js';
import type {
  ScanTimestampSample,
  ScheduleResponseItem,
  StaffScheduleWithStatus,
  TodayCleaningStatus,
} from './schedules.types.js';

const MS_PER_DAY = 86_400_000;

export interface LocalDateTimeParts {
  readonly year: number;
  readonly month: number;
  readonly day: number;
  readonly hour: number;
  readonly minute: number;
  readonly second: number;
  /** 0 = Sunday, 1 = Monday, ..., 6 = Saturday */
  readonly dayOfWeek: number;
  /** YYYY-MM-DD in target time zone */
  readonly dateKey: string;
  /** Seconds elapsed since local midnight (0..86399) */
  readonly secondsSinceMidnight: number;
}

export interface LocalDayUtcBounds {
  readonly dateKey: string;
  readonly startIso: string;
  readonly endIso: string;
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/**
 * Parses a calendar date `YYYY-MM-DD` into numeric year/month/day components.
 */
export function parseDateKey(dateKey: string): {
  year: number;
  month: number;
  day: number;
  dayOfWeek: number;
  utcMidnightMs: number;
} {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) {
    throw new Error(`Invalid calendar date key: ${dateKey}`);
  }

  const year = Number.parseInt(match[1]!, 10);
  const month = Number.parseInt(match[2]!, 10);
  const day = Number.parseInt(match[3]!, 10);
  const utcDate = new Date(Date.UTC(year, month - 1, day));

  return {
    year,
    month,
    day,
    dayOfWeek: utcDate.getUTCDay(),
    utcMidnightMs: utcDate.getTime(),
  };
}

/**
 * Parses a PostgreSQL TIME string (`HH:MM` or `HH:MM:SS` or `HH:MM:SS.sss`)
 * into seconds since midnight.
 */
export function parseTimeToSeconds(timeValue: string): number {
  const match = /^(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?$/.exec(
    timeValue.trim(),
  );
  if (!match) {
    throw new Error(`Invalid time value: ${timeValue}`);
  }

  const hours = Number.parseInt(match[1]!, 10);
  const minutes = Number.parseInt(match[2]!, 10);
  const seconds = match[3] ? Number.parseInt(match[3], 10) : 0;

  return hours * 3600 + minutes * 60 + seconds;
}

/**
 * Extracts local date/time components for a UTC instant in an IANA time zone.
 */
export function getLocalDateTimeParts(
  instant: Date,
  timeZone: string,
): LocalDateTimeParts {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });

  const parts = formatter.formatToParts(instant);
  const lookup = new Map<string, string>();
  for (const part of parts) {
    if (part.type !== 'literal') {
      lookup.set(part.type, part.value);
    }
  }

  const year = Number.parseInt(lookup.get('year') ?? '0', 10);
  const month = Number.parseInt(lookup.get('month') ?? '0', 10);
  const day = Number.parseInt(lookup.get('day') ?? '0', 10);
  const rawHour = Number.parseInt(lookup.get('hour') ?? '0', 10);
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = Number.parseInt(lookup.get('minute') ?? '0', 10);
  const second = Number.parseInt(lookup.get('second') ?? '0', 10);

  const dateKey = `${String(year).padStart(4, '0')}-${pad2(month)}-${pad2(day)}`;
  const dayOfWeek = new Date(Date.UTC(year, month - 1, day)).getUTCDay();

  return {
    year,
    month,
    day,
    hour,
    minute,
    second,
    dayOfWeek,
    dateKey,
    secondsSinceMidnight: hour * 3600 + minute * 60 + second,
  };
}

/**
 * Resolves the exact UTC instant corresponding to local midnight
 * (`year-month-day 00:00:00`) in `timeZone`.
 */
function zonedMidnightToUtc(
  year: number,
  month: number,
  day: number,
  timeZone: string,
): Date {
  const targetUtcMs = Date.UTC(year, month - 1, day, 0, 0, 0, 0);
  let guessMs = targetUtcMs;

  // Two iterations converge cleanly across DST transitions.
  for (let i = 0; i < 2; i += 1) {
    const local = getLocalDateTimeParts(new Date(guessMs), timeZone);
    const localAsUtcMs = Date.UTC(
      local.year,
      local.month - 1,
      local.day,
      local.hour,
      local.minute,
      local.second,
      0,
    );
    const diffMs = targetUtcMs - localAsUtcMs;
    if (diffMs === 0) {
      break;
    }
    guessMs += diffMs;
  }

  return new Date(guessMs);
}

/**
 * Computes `[startIso, endIso)` UTC timestamp bounds covering the entire local
 * calendar day of `instant` in `timeZone`, so SQL queries fetch only today's
 * scans instead of full scan history.
 */
export function getLocalDayUtcBounds(
  instant: Date,
  timeZone: string,
): LocalDayUtcBounds {
  const today = getLocalDateTimeParts(instant, timeZone);
  const startUtc = zonedMidnightToUtc(
    today.year,
    today.month,
    today.day,
    timeZone,
  );

  const nextCalendarDay = new Date(
    Date.UTC(today.year, today.month - 1, today.day + 1),
  );
  const endUtc = zonedMidnightToUtc(
    nextCalendarDay.getUTCFullYear(),
    nextCalendarDay.getUTCMonth() + 1,
    nextCalendarDay.getUTCDate(),
    timeZone,
  );

  return {
    dateKey: today.dateKey,
    startIso: startUtc.toISOString(),
    endIso: endUtc.toISOString(),
  };
}

/**
 * Determines whether a schedule applies on `targetDateKey` (`YYYY-MM-DD`)
 * given its `frequency`, `start_date` anchor, and `is_active` flag.
 */
export function isScheduleApplicableOnDate(
  schedule: Pick<ScheduleResponseItem, 'frequency' | 'start_date' | 'is_active'>,
  targetDateKey: string,
): boolean {
  if (!schedule.is_active) {
    return false;
  }

  const start = parseDateKey(schedule.start_date);
  const target = parseDateKey(targetDateKey);
  const diffDays = Math.round(
    (target.utcMidnightMs - start.utcMidnightMs) / MS_PER_DAY,
  );

  if (diffDays < 0) {
    return false;
  }

  switch (schedule.frequency) {
    case 'daily':
      return true;
    case 'weekdays':
      return target.dayOfWeek >= 1 && target.dayOfWeek <= 5;
    case 'weekends':
      return target.dayOfWeek === 0 || target.dayOfWeek === 6;
    case 'weekly':
      return diffDays % 7 === 0;
    case 'biweekly':
      return diffDays % 14 === 0;
    case 'monthly': {
      const clampedDay = Math.min(
        start.day,
        daysInMonth(target.year, target.month),
      );
      return target.day === clampedDay;
    }
  }
}

/**
 * Checks whether two frequencies can ever occur on the same calendar day.
 * Used to prevent contradictory overlapping schedules on the same room/staff.
 */
export function canFrequenciesCoincide(
  a: { frequency: CleaningFrequency; start_date: string },
  b: { frequency: CleaningFrequency; start_date: string },
): boolean {
  const pair = new Set<CleaningFrequency>([a.frequency, b.frequency]);

  if (pair.has('weekdays') && pair.has('weekends')) {
    return false;
  }

  if (
    (a.frequency === 'weekly' || a.frequency === 'biweekly') &&
    (b.frequency === 'weekly' || b.frequency === 'biweekly')
  ) {
    const startA = parseDateKey(a.start_date);
    const startB = parseDateKey(b.start_date);
    if (startA.dayOfWeek !== startB.dayOfWeek) {
      return false;
    }
    if (a.frequency === 'biweekly' && b.frequency === 'biweekly') {
      const diffWeeks = Math.abs(
        Math.round((startA.utcMidnightMs - startB.utcMidnightMs) / MS_PER_DAY) /
          7,
      );
      return diffWeeks % 2 === 0;
    }
  }

  if (
    (a.frequency === 'weekly' || a.frequency === 'biweekly') &&
    b.frequency === 'weekdays'
  ) {
    const dow = parseDateKey(a.start_date).dayOfWeek;
    return dow >= 1 && dow <= 5;
  }

  if (
    (b.frequency === 'weekly' || b.frequency === 'biweekly') &&
    a.frequency === 'weekdays'
  ) {
    const dow = parseDateKey(b.start_date).dayOfWeek;
    return dow >= 1 && dow <= 5;
  }

  if (
    (a.frequency === 'weekly' || a.frequency === 'biweekly') &&
    b.frequency === 'weekends'
  ) {
    const dow = parseDateKey(a.start_date).dayOfWeek;
    return dow === 0 || dow === 6;
  }

  if (
    (b.frequency === 'weekly' || b.frequency === 'biweekly') &&
    a.frequency === 'weekends'
  ) {
    const dow = parseDateKey(b.start_date).dayOfWeek;
    return dow === 0 || dow === 6;
  }

  return true;
}

/**
 * Checks whether two `[window_start, window_end)` intervals overlap.
 */
export function doTimeWindowsOverlap(
  aStart: string,
  aEnd: string,
  bStart: string,
  bEnd: string,
): boolean {
  const startA = parseTimeToSeconds(aStart);
  const endA = parseTimeToSeconds(aEnd);
  const startB = parseTimeToSeconds(bStart);
  const endB = parseTimeToSeconds(bEnd);
  return startA < endB && startB < endA;
}

/**
 * Evaluates today's cleaning status for all active schedules of a single room
 * and computes the room's aggregated `today_status`.
 *
 * Matching rules for today's scans:
 * - Only scans whose local calendar date in `timeZone` equals today's date are considered.
 * - Each scan can satisfy at most one applicable schedule occurrence.
 * - Pass 1 matches scans recorded inside a schedule's `[window_start, window_end]`.
 * - Pass 2 matches late scans recorded at or after `window_start` and before the next
 *   applicable schedule's `window_start`, so completing a single-window room slightly
 *   after `window_end` marks it `completed` without falsely completing a later window.
 *
 * Room aggregation priority across applicable schedules:
 *   `overdue` > `due` > `completed` > `not_due`
 */
export function evaluateRoomTodayStatus(params: {
  schedules: readonly ScheduleResponseItem[];
  scans: readonly ScanTimestampSample[];
  now: Date;
  timeZone: string;
}): {
  todayStatus: TodayCleaningStatus;
  schedules: StaffScheduleWithStatus[];
} {
  const { schedules, scans, now, timeZone } = params;
  const nowLocal = getLocalDateTimeParts(now, timeZone);

  const todayScans = scans
    .map((scan) => {
      const scanDate = new Date(scan.scanned_at);
      if (Number.isNaN(scanDate.getTime())) {
        return null;
      }
      const local = getLocalDateTimeParts(scanDate, timeZone);
      if (local.dateKey !== nowLocal.dateKey) {
        return null;
      }
      return {
        id: scan.id,
        secondsSinceMidnight: local.secondsSinceMidnight,
      };
    })
    .filter(
      (item): item is { id: string; secondsSinceMidnight: number } =>
        item !== null,
    )
    .sort((a, b) => a.secondsSinceMidnight - b.secondsSinceMidnight);

  const sortedSchedules = [...schedules].sort((a, b) => {
    const startDiff =
      parseTimeToSeconds(a.window_start) - parseTimeToSeconds(b.window_start);
    if (startDiff !== 0) {
      return startDiff;
    }
    return a.id.localeCompare(b.id);
  });

  const applicableIndices: number[] = [];
  for (let i = 0; i < sortedSchedules.length; i += 1) {
    const schedule = sortedSchedules[i]!;
    if (isScheduleApplicableOnDate(schedule, nowLocal.dateKey)) {
      applicableIndices.push(i);
    }
  }

  const usedScanIds = new Set<string>();
  const completedScheduleIds = new Set<string>();

  // Pass 1: exact in-window scans [window_start, window_end]
  for (const idx of applicableIndices) {
    const schedule = sortedSchedules[idx]!;
    const startSec = parseTimeToSeconds(schedule.window_start);
    const endSec = parseTimeToSeconds(schedule.window_end);

    const match = todayScans.find(
      (scan) =>
        !usedScanIds.has(scan.id) &&
        scan.secondsSinceMidnight >= startSec &&
        scan.secondsSinceMidnight <= endSec,
    );

    if (match) {
      usedScanIds.add(match.id);
      completedScheduleIds.add(schedule.id);
    }
  }

  // Pass 2: late scans at or after window_start and before the next applicable window_start
  for (let pos = 0; pos < applicableIndices.length; pos += 1) {
    const idx = applicableIndices[pos]!;
    const schedule = sortedSchedules[idx]!;
    if (completedScheduleIds.has(schedule.id)) {
      continue;
    }

    const startSec = parseTimeToSeconds(schedule.window_start);
    const nextIdx = applicableIndices[pos + 1];
    const nextStartSec =
      nextIdx !== undefined
        ? parseTimeToSeconds(sortedSchedules[nextIdx]!.window_start)
        : Number.POSITIVE_INFINITY;

    const match = todayScans.find(
      (scan) =>
        !usedScanIds.has(scan.id) &&
        scan.secondsSinceMidnight >= startSec &&
        scan.secondsSinceMidnight < nextStartSec,
    );

    if (match) {
      usedScanIds.add(match.id);
      completedScheduleIds.add(schedule.id);
    }
  }

  const applicableIndexSet = new Set<number>(applicableIndices);
  const evaluatedSchedules: StaffScheduleWithStatus[] = sortedSchedules.map(
    (schedule, idx) => {
      if (!applicableIndexSet.has(idx)) {
        return { ...schedule, today_status: 'not_due' };
      }

      if (completedScheduleIds.has(schedule.id)) {
        return { ...schedule, today_status: 'completed' };
      }

      const endSec = parseTimeToSeconds(schedule.window_end);
      const status: TodayCleaningStatus =
        nowLocal.secondsSinceMidnight > endSec ? 'overdue' : 'due';

      return { ...schedule, today_status: status };
    },
  );

  const applicableStatuses = evaluatedSchedules
    .filter((s) => s.today_status !== 'not_due')
    .map((s) => s.today_status);

  let todayStatus: TodayCleaningStatus;
  if (applicableStatuses.length === 0) {
    todayStatus = 'not_due';
  } else if (applicableStatuses.includes('overdue')) {
    todayStatus = 'overdue';
  } else if (applicableStatuses.includes('due')) {
    todayStatus = 'due';
  } else {
    todayStatus = 'completed';
  }

  return {
    todayStatus,
    schedules: evaluatedSchedules,
  };
}
