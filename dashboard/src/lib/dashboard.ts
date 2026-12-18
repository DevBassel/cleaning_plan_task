import type { OverdueReportItem } from "@/api/reports.api";
import type { AdminScanItem } from "@/api/scans.api";

export type DashboardDatePreset = "today" | "7d" | "30d" | "custom";

export type DashboardDateRange = {
  preset: DashboardDatePreset;
  from: string;
  to: string;
};

export const MAX_DASHBOARD_RANGE_DAYS = 366;

const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MS_PER_DAY = 86_400_000;
const HTTP_URL_PATTERN = /^https?:\/\//i;

export type DashboardScanItem = {
  id: string;
  roomName: string;
  roomFloor: string;
  staffName: string | null;
  scannedAt: string;
  status: string;
  hasProof: boolean;
  proofUrl: string | null;
};

export type DailyActivityPoint = {
  date: string;
  label: string;
  completed: number;
  overdue: number;
  missed: number;
};

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

export function dateKeyFromDate(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function isValidDateKey(value: string): boolean {
  if (!DATE_KEY_PATTERN.test(value)) {
    return false;
  }

  const [year, month, day] = value.split("-").map((part) => Number(part));
  if (!year || !month || !day) {
    return false;
  }

  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export function shiftDateKey(dateKey: string, days: number): string {
  if (!isValidDateKey(dateKey)) {
    return dateKey;
  }

  const [year, month, day] = dateKey.split("-").map((part) => Number(part));
  const shifted = new Date(Date.UTC(year, month - 1, day) + days * MS_PER_DAY);
  return `${shifted.getUTCFullYear()}-${pad2(shifted.getUTCMonth() + 1)}-${pad2(shifted.getUTCDate())}`;
}

export function enumerateDateKeys(from: string, to: string): string[] {
  if (!isValidDateKey(from) || !isValidDateKey(to) || from > to) {
    return [];
  }

  const dates: string[] = [];
  let cursor = from;
  while (cursor <= to) {
    dates.push(cursor);
    cursor = shiftDateKey(cursor, 1);
  }
  return dates;
}

export function countRangeDays(from: string, to: string): number {
  if (!isValidDateKey(from) || !isValidDateKey(to) || from > to) {
    return 0;
  }
  const fromParts = from.split("-").map((part) => Number(part));
  const toParts = to.split("-").map((part) => Number(part));
  const fromMs = Date.UTC(fromParts[0], fromParts[1] - 1, fromParts[2]);
  const toMs = Date.UTC(toParts[0], toParts[1] - 1, toParts[2]);
  return Math.round((toMs - fromMs) / MS_PER_DAY) + 1;
}

export function resolvePresetRange(
  preset: Exclude<DashboardDatePreset, "custom">,
  todayKey: string = dateKeyFromDate(new Date()),
): DashboardDateRange {
  if (preset === "today") {
    return { preset, from: todayKey, to: todayKey };
  }

  if (preset === "30d") {
    return { preset, from: shiftDateKey(todayKey, -29), to: todayKey };
  }

  return { preset: "7d", from: shiftDateKey(todayKey, -6), to: todayKey };
}

export function validateCustomDateRange(from: string, to: string): string | null {
  if (!from || !to) {
    return "Select both a start and end date";
  }
  if (!isValidDateKey(from) || !isValidDateKey(to)) {
    return "Enter valid calendar dates";
  }
  if (from > to) {
    return "Start date must be on or before end date";
  }
  if (countRangeDays(from, to) > MAX_DASHBOARD_RANGE_DAYS) {
    return `Date range cannot exceed ${MAX_DASHBOARD_RANGE_DAYS} days`;
  }
  return null;
}

function formatDateKey(dateKey: string): string {
  if (!isValidDateKey(dateKey)) {
    return dateKey;
  }
  const [year, month, day] = dateKey.split("-").map((part) => Number(part));
  return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function formatRangeLabel(from: string, to: string): string {
  if (from === to) {
    return formatDateKey(from);
  }
  return `${formatDateKey(from)} – ${formatDateKey(to)}`;
}

export function formatChartDateLabel(dateKey: string): string {
  if (!isValidDateKey(dateKey)) {
    return dateKey;
  }
  const [year, month, day] = dateKey.split("-").map((part) => Number(part));
  return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export function getDateKeyForTimestamp(
  iso: string,
  timeZone?: string,
): string | null {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return null;
  }

  if (timeZone) {
    try {
      const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).formatToParts(date);
      const year = parts.find((part) => part.type === "year")?.value;
      const month = parts.find((part) => part.type === "month")?.value;
      const day = parts.find((part) => part.type === "day")?.value;
      if (year && month && day) {
        return `${year}-${month}-${day}`;
      }
    } catch {
      // Fall back to the browser's local calendar date when the API time zone is invalid.
    }
  }

  return dateKeyFromDate(date);
}

function getViewableProofUrl(photoUrl: string | null): string | null {
  return photoUrl && HTTP_URL_PATTERN.test(photoUrl) ? photoUrl : null;
}

export function mapAdminScanItem(item: AdminScanItem): DashboardScanItem {
  return {
    id: item.id,
    roomName: item.room.name,
    roomFloor: item.room.floor,
    staffName: item.staff.name,
    scannedAt: item.scanned_at,
    status: item.status,
    hasProof: Boolean(item.photo_url),
    proofUrl: getViewableProofUrl(item.photo_url),
  };
}

export function buildDailyActivity(
  scans: readonly DashboardScanItem[],
  overdueItems: readonly OverdueReportItem[],
  from: string,
  to: string,
  timeZone?: string,
): DailyActivityPoint[] {
  const dates = enumerateDateKeys(from, to);
  const buckets = new Map<
    string,
    { completed: number; overdue: number; missed: number }
  >();

  for (const date of dates) {
    buckets.set(date, { completed: 0, overdue: 0, missed: 0 });
  }

  for (const scan of scans) {
    const dateKey = getDateKeyForTimestamp(scan.scannedAt, timeZone);
    const bucket = dateKey ? buckets.get(dateKey) : undefined;
    if (bucket) {
      bucket.completed += 1;
    }
  }

  for (const item of overdueItems) {
    const bucket = buckets.get(item.scheduled_date);
    if (!bucket) {
      continue;
    }
    if (item.status === "overdue") {
      bucket.overdue += 1;
    } else {
      bucket.missed += 1;
    }
  }

  return dates.map((date) => {
    const bucket = buckets.get(date) ?? {
      completed: 0,
      overdue: 0,
      missed: 0,
    };
    return {
      date,
      label: formatChartDateLabel(date),
      ...bucket,
    };
  });
}
