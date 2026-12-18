import { getActiveLocale, translate, type Locale } from "@/i18n";
import { en } from "@/i18n/translations/en";
import { ar } from "@/i18n/translations/ar";
import type {
  CleaningFrequency,
  RoomStatusFilter,
  StaffRoomItem,
  StaffScheduleWithStatus,
  TodayCleaningStatus,
} from "@/types/rooms";

const TIME_OF_DAY_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/;

const DICTIONARIES: Record<Locale, Record<string, string>> = {
  en: en as unknown as Record<string, string>,
  ar: ar as unknown as Record<string, string>,
};

const STATUS_SORT_PRIORITY: Record<TodayCleaningStatus, number> = {
  overdue: 0,
  due: 1,
  completed: 2,
  not_due: 3,
};

export function formatTimeOfDay(value: string): string {
  const trimmed = value.trim();
  return TIME_OF_DAY_PATTERN.test(trimmed) ? trimmed.slice(0, 5) : value;
}

export function formatTimeWindow(start: string, end: string): string {
  return `${formatTimeOfDay(start)} – ${formatTimeOfDay(end)}`;
}

export function getFrequencyLabel(
  frequency: CleaningFrequency,
  locale: Locale = getActiveLocale(),
): string {
  return translate(locale, `frequency.${frequency}`);
}

export function getRoomStatusLabel(
  status: TodayCleaningStatus,
  locale: Locale = getActiveLocale(),
): string {
  return translate(locale, `status.${status}`);
}

export function getTodaySchedules(
  room: StaffRoomItem,
): StaffScheduleWithStatus[] {
  return room.schedules.filter((schedule) => schedule.today_status !== "not_due");
}

export function getPrimarySchedule(
  room: StaffRoomItem,
): StaffScheduleWithStatus | null {
  if (room.schedules.length === 0) {
    return null;
  }

  return (
    room.schedules.find((schedule) => schedule.today_status === "overdue") ??
    room.schedules.find((schedule) => schedule.today_status === "due") ??
    room.schedules.find((schedule) => schedule.today_status === "completed") ??
    room.schedules[0] ??
    null
  );
}

export function getRoomTimeWindowLabel(
  room: StaffRoomItem,
  locale: Locale = getActiveLocale(),
): string {
  const primary = getPrimarySchedule(room);
  if (!primary) {
    return translate(locale, "rooms.noTimeWindow");
  }

  return formatTimeWindow(primary.window_start, primary.window_end);
}

function compareNatural(a: string, b: string): number {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
}

export function extractFloors(rooms: readonly StaffRoomItem[]): string[] {
  const seen = new Set<string>();
  const floors: string[] = [];

  for (const room of rooms) {
    const floor = room.floor.trim();
    if (floor && !seen.has(floor)) {
      seen.add(floor);
      floors.push(floor);
    }
  }

  return floors.sort(compareNatural);
}

export function sortAssignedRooms(
  rooms: readonly StaffRoomItem[],
): StaffRoomItem[] {
  return [...rooms].sort((a, b) => {
    const statusDiff =
      STATUS_SORT_PRIORITY[a.today_status] - STATUS_SORT_PRIORITY[b.today_status];
    if (statusDiff !== 0) {
      return statusDiff;
    }

    const windowA = getPrimarySchedule(a)?.window_start ?? "99:99";
    const windowB = getPrimarySchedule(b)?.window_start ?? "99:99";
    const windowDiff = windowA.localeCompare(windowB);
    if (windowDiff !== 0) {
      return windowDiff;
    }

    const floorDiff = compareNatural(a.floor, b.floor);
    if (floorDiff !== 0) {
      return floorDiff;
    }

    return compareNatural(a.name, b.name);
  });
}

export function matchesRoomSearch(
  room: StaffRoomItem,
  rawQuery: string,
  locale: Locale = getActiveLocale(),
): boolean {
  const query = rawQuery.trim().toLowerCase();
  if (!query) {
    return true;
  }

  if (room.name.toLowerCase().includes(query)) {
    return true;
  }

  if (room.floor.toLowerCase().includes(query)) {
    return true;
  }

  const statusLabel = getRoomStatusLabel(room.today_status, locale).toLowerCase();
  if (
    statusLabel.includes(query) ||
    room.today_status.toLowerCase().includes(query)
  ) {
    return true;
  }

  for (const schedule of room.schedules) {
    const windowLabel = formatTimeWindow(
      schedule.window_start,
      schedule.window_end,
    ).toLowerCase();
    const compactWindow =
      `${formatTimeOfDay(schedule.window_start)}-${formatTimeOfDay(schedule.window_end)}`.toLowerCase();
    const frequencyLabel = getFrequencyLabel(schedule.frequency, locale).toLowerCase();
    const altLocale: Locale = locale === "ar" ? "en" : "ar";
    const altFrequencyLabel =
      DICTIONARIES[altLocale][`frequency.${schedule.frequency}`]?.toLowerCase() ??
      "";

    if (
      windowLabel.includes(query) ||
      compactWindow.includes(query) ||
      frequencyLabel.includes(query) ||
      altFrequencyLabel.includes(query)
    ) {
      return true;
    }
  }

  return false;
}

export type RoomFilterCriteria = {
  searchQuery: string;
  status: RoomStatusFilter;
  floor: string | null;
  locale?: Locale;
};

export function filterAssignedRooms(
  rooms: readonly StaffRoomItem[],
  criteria: RoomFilterCriteria,
): StaffRoomItem[] {
  return rooms.filter((room) => {
    if (criteria.floor !== null && room.floor.trim() !== criteria.floor) {
      return false;
    }

    if (criteria.status !== "all" && room.today_status !== criteria.status) {
      return false;
    }

    return matchesRoomSearch(room, criteria.searchQuery, criteria.locale);
  });
}

export function countRoomsByStatus(
  rooms: readonly StaffRoomItem[],
): Record<RoomStatusFilter, number> {
  const counts: Record<RoomStatusFilter, number> = {
    all: rooms.length,
    due: 0,
    completed: 0,
    overdue: 0,
    not_due: 0,
  };

  for (const room of rooms) {
    counts[room.today_status] += 1;
  }

  return counts;
}
