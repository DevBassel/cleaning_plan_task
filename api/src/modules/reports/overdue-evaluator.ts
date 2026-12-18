import {
  getLocalDateTimeParts,
  getLocalDayUtcBounds,
  isScheduleApplicableOnDate,
  parseDateKey,
  parseTimeToSeconds,
} from '../schedules/schedule-status.js';
import type { ScheduleResponseItem } from '../schedules/schedules.types.js';
import type {
  ScanRoomSummary,
  ScanStaffSummary,
} from '../scans/scans.types.js';
import type {
  OverdueReportItem,
  OverdueReportSummary,
  OverdueStatus,
} from './reports.types.js';

const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MS_PER_DAY = 86_400_000;

export interface OverdueScanSample {
  readonly id: string;
  readonly room_id: string;
  readonly user_id: string;
  readonly scanned_at: string;
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

export function resolveCalendarDateKey(
  value: string,
  timeZone: string,
): string {
  if (DATE_KEY_PATTERN.test(value)) {
    return value;
  }
  return getLocalDateTimeParts(new Date(value), timeZone).dateKey;
}

export function countCalendarDaysInclusive(
  fromDateKey: string,
  toDateKey: string,
): number {
  const from = parseDateKey(fromDateKey);
  const to = parseDateKey(toDateKey);
  return Math.round((to.utcMidnightMs - from.utcMidnightMs) / MS_PER_DAY) + 1;
}

export function enumerateCalendarDates(
  fromDateKey: string,
  toDateKey: string,
): string[] {
  const from = parseDateKey(fromDateKey);
  const to = parseDateKey(toDateKey);
  if (from.utcMidnightMs > to.utcMidnightMs) {
    return [];
  }

  const dates: string[] = [];
  let cursorMs = from.utcMidnightMs;
  while (cursorMs <= to.utcMidnightMs) {
    const d = new Date(cursorMs);
    dates.push(
      `${String(d.getUTCFullYear()).padStart(4, '0')}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`,
    );
    cursorMs += MS_PER_DAY;
  }
  return dates;
}

export function getCalendarRangeUtcBounds(
  fromDateKey: string,
  toDateKey: string,
  timeZone: string,
): { startIso: string; endIso: string } {
  const fromParsed = parseDateKey(fromDateKey);
  const toParsed = parseDateKey(toDateKey);

  const fromMidday = new Date(
    Date.UTC(fromParsed.year, fromParsed.month - 1, fromParsed.day, 12, 0, 0),
  );
  const toMidday = new Date(
    Date.UTC(toParsed.year, toParsed.month - 1, toParsed.day, 12, 0, 0),
  );

  const fromBounds = getLocalDayUtcBounds(fromMidday, timeZone);
  const toBounds = getLocalDayUtcBounds(toMidday, timeZone);

  return {
    startIso: fromBounds.startIso,
    endIso: toBounds.endIso,
  };
}

interface LocalScanEntry {
  readonly id: string;
  readonly secondsSinceMidnight: number;
}

/**
 * Matches scans on a single room & calendar day to applicable schedules using
 * the exact same 2-pass window matching algorithm as `evaluateRoomTodayStatus`:
 * - Pass 1: exact in-window scans `[window_start, window_end]`
 * - Pass 2: late scans `>= window_start` and `< next applicable window_start`
 *
 * Returns a Map of `schedule.id -> matched scan.id`.
 */
export function matchScansToSchedulesForDay(
  applicableSchedulesSorted: readonly ScheduleResponseItem[],
  dayScansSorted: readonly LocalScanEntry[],
): Map<string, string> {
  const usedScanIds = new Set<string>();
  const matchedScheduleToScan = new Map<string, string>();

  // Pass 1: in-window scans [window_start, window_end]
  for (const schedule of applicableSchedulesSorted) {
    const startSec = parseTimeToSeconds(schedule.window_start);
    const endSec = parseTimeToSeconds(schedule.window_end);

    const match = dayScansSorted.find(
      (scan) =>
        !usedScanIds.has(scan.id) &&
        scan.secondsSinceMidnight >= startSec &&
        scan.secondsSinceMidnight <= endSec,
    );

    if (match) {
      usedScanIds.add(match.id);
      matchedScheduleToScan.set(schedule.id, match.id);
    }
  }

  // Pass 2: late scans at or after window_start and before the next applicable window_start
  for (let i = 0; i < applicableSchedulesSorted.length; i += 1) {
    const schedule = applicableSchedulesSorted[i]!;
    if (matchedScheduleToScan.has(schedule.id)) {
      continue;
    }

    const startSec = parseTimeToSeconds(schedule.window_start);
    const nextSchedule = applicableSchedulesSorted[i + 1];
    const nextStartSec = nextSchedule
      ? parseTimeToSeconds(nextSchedule.window_start)
      : Number.POSITIVE_INFINITY;

    const match = dayScansSorted.find(
      (scan) =>
        !usedScanIds.has(scan.id) &&
        scan.secondsSinceMidnight >= startSec &&
        scan.secondsSinceMidnight < nextStartSec,
    );

    if (match) {
      usedScanIds.add(match.id);
      matchedScheduleToScan.set(schedule.id, match.id);
    }
  }

  return matchedScheduleToScan;
}

export interface EvaluateOverdueParams {
  readonly schedules: readonly ScheduleResponseItem[];
  readonly scans: readonly OverdueScanSample[];
  readonly roomsById: ReadonlyMap<string, ScanRoomSummary>;
  readonly staffById: ReadonlyMap<string, ScanStaffSummary>;
  readonly fromDateKey: string;
  readonly toDateKey: string;
  readonly now: Date;
  readonly timeZone: string;
  readonly staffIdFilter?: string;
}

/**
 * Computes deduplicated overdue and missed cleaning occurrences across
 * `[fromDateKey, toDateKey]` in `timeZone`.
 *
 * Classification:
 * - Future dates (`dateKey > todayDateKey`): never overdue or missed.
 * - Today (`dateKey === todayDateKey`):
 *   - Completed if matched by a scan.
 *   - `overdue` if unmatched and `nowLocal.secondsSinceMidnight > window_end`.
 *   - Still due (excluded) if `nowLocal.secondsSinceMidnight <= window_end`.
 * - Past dates (`dateKey < todayDateKey`):
 *   - Completed if matched by a scan.
 *   - `missed` if unmatched (calendar day ended without completion).
 */
export function evaluateOverdueOccurrences(params: EvaluateOverdueParams): {
  items: OverdueReportItem[];
  summary: OverdueReportSummary;
} {
  const {
    schedules,
    scans,
    roomsById,
    staffById,
    fromDateKey,
    toDateKey,
    now,
    timeZone,
    staffIdFilter,
  } = params;

  const nowLocal = getLocalDateTimeParts(now, timeZone);
  const effectiveToDateKey =
    toDateKey > nowLocal.dateKey ? nowLocal.dateKey : toDateKey;

  if (fromDateKey > effectiveToDateKey) {
    return {
      items: [],
      summary: { total: 0, overdue: 0, missed: 0 },
    };
  }

  const dates = enumerateCalendarDates(fromDateKey, effectiveToDateKey);

  // Group active schedules for active rooms by room_id
  const schedulesByRoomId = new Map<string, ScheduleResponseItem[]>();
  for (const schedule of schedules) {
    if (!schedule.is_active) {
      continue;
    }
    const room = roomsById.get(schedule.room_id);
    if (!room || !room.is_active) {
      continue;
    }
    const list = schedulesByRoomId.get(schedule.room_id);
    if (list) {
      list.push(schedule);
    } else {
      schedulesByRoomId.set(schedule.room_id, [schedule]);
    }
  }

  // Sort each room's schedules deterministically once
  for (const roomSchedules of schedulesByRoomId.values()) {
    roomSchedules.sort((a, b) => {
      const diff =
        parseTimeToSeconds(a.window_start) - parseTimeToSeconds(b.window_start);
      return diff !== 0 ? diff : a.id.localeCompare(b.id);
    });
  }

  // Index scans by `${room_id}:${dateKey}`
  const scansByRoomAndDate = new Map<string, LocalScanEntry[]>();
  for (const scan of scans) {
    const scanDate = new Date(scan.scanned_at);
    if (Number.isNaN(scanDate.getTime())) {
      continue;
    }
    const local = getLocalDateTimeParts(scanDate, timeZone);
    if (local.dateKey < fromDateKey || local.dateKey > effectiveToDateKey) {
      continue;
    }
    const key = `${scan.room_id}:${local.dateKey}`;
    const bucket = scansByRoomAndDate.get(key);
    const entry: LocalScanEntry = {
      id: scan.id,
      secondsSinceMidnight: local.secondsSinceMidnight,
    };
    if (bucket) {
      bucket.push(entry);
    } else {
      scansByRoomAndDate.set(key, [entry]);
    }
  }

  for (const dayScans of scansByRoomAndDate.values()) {
    dayScans.sort((a, b) => a.secondsSinceMidnight - b.secondsSinceMidnight);
  }

  const seenOccurrenceKeys = new Set<string>();
  const items: OverdueReportItem[] = [];
  let overdueCount = 0;
  let missedCount = 0;

  for (const dateKey of dates) {
    const isToday = dateKey === nowLocal.dateKey;

    for (const [roomId, roomSchedules] of schedulesByRoomId.entries()) {
      const applicableSchedules = roomSchedules.filter((schedule) =>
        isScheduleApplicableOnDate(schedule, dateKey),
      );
      if (applicableSchedules.length === 0) {
        continue;
      }

      const dayScans = scansByRoomAndDate.get(`${roomId}:${dateKey}`) ?? [];
      const matched = matchScansToSchedulesForDay(
        applicableSchedules,
        dayScans,
      );

      const room = roomsById.get(roomId);
      if (!room) {
        continue;
      }

      for (const schedule of applicableSchedules) {
        if (matched.has(schedule.id)) {
          continue;
        }

        if (staffIdFilter !== undefined && schedule.assigned_to !== staffIdFilter) {
          continue;
        }

        let status: OverdueStatus;
        if (isToday) {
          const endSec = parseTimeToSeconds(schedule.window_end);
          if (nowLocal.secondsSinceMidnight <= endSec) {
            continue;
          }
          status = 'overdue';
        } else {
          status = 'missed';
        }

        const dedupeKey = `${schedule.id}:${dateKey}`;
        if (seenOccurrenceKeys.has(dedupeKey)) {
          continue;
        }
        seenOccurrenceKeys.add(dedupeKey);

        const staff = staffById.get(schedule.assigned_to);
        if (!staff) {
          continue;
        }

        if (status === 'overdue') {
          overdueCount += 1;
        } else {
          missedCount += 1;
        }

        items.push({
          schedule_id: schedule.id,
          scheduled_date: dateKey,
          window_start: schedule.window_start,
          window_end: schedule.window_end,
          frequency: schedule.frequency,
          status,
          room,
          assigned_staff: staff,
        });
      }
    }
  }

  items.sort((a, b) => {
    const dateDiff = b.scheduled_date.localeCompare(a.scheduled_date);
    if (dateDiff !== 0) {
      return dateDiff;
    }
    const windowDiff =
      parseTimeToSeconds(a.window_start) - parseTimeToSeconds(b.window_start);
    if (windowDiff !== 0) {
      return windowDiff;
    }
    const roomDiff = a.room.name.localeCompare(b.room.name);
    if (roomDiff !== 0) {
      return roomDiff;
    }
    return a.schedule_id.localeCompare(b.schedule_id);
  });

  return {
    items,
    summary: {
      total: items.length,
      overdue: overdueCount,
      missed: missedCount,
    },
  };
}
