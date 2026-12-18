import type {
  AdminRoomItem,
  CleaningFrequency,
  CreateRoomPayload,
  CreateSchedulePayload,
  TodayCleaningStatus,
  UpdateRoomPayload,
} from "@/api/rooms.api";

export const ROOM_NAME_MAX_LENGTH = 120;
export const FLOOR_MAX_LENGTH = 60;
export const ASSIGNED_TO_MAX_LENGTH = 320;

export const CLEANING_FREQUENCY_OPTIONS: ReadonlyArray<{
  value: CleaningFrequency;
  label: string;
}> = [
  { value: "daily", label: "Daily" },
  { value: "weekdays", label: "Weekdays (Mon–Fri)" },
  { value: "weekends", label: "Weekends (Sat–Sun)" },
  { value: "weekly", label: "Weekly" },
  { value: "biweekly", label: "Every 2 weeks" },
  { value: "monthly", label: "Monthly" },
];

const FREQUENCY_LABELS: Record<CleaningFrequency, string> = {
  daily: "Daily",
  weekdays: "Weekdays (Mon–Fri)",
  weekends: "Weekends (Sat–Sun)",
  weekly: "Weekly",
  biweekly: "Every 2 weeks",
  monthly: "Monthly",
};

const TODAY_STATUS_LABELS: Record<TodayCleaningStatus, string> = {
  due: "Due today",
  completed: "Completed",
  overdue: "Overdue",
  not_due: "Not scheduled today",
};

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const TIME_OF_DAY_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/;
const CALENDAR_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export function getFrequencyLabel(frequency: CleaningFrequency): string {
  return FREQUENCY_LABELS[frequency];
}

export function getTodayStatusLabel(status: TodayCleaningStatus): string {
  return TODAY_STATUS_LABELS[status];
}

export function isValidUuid(value: string): boolean {
  return UUID_PATTERN.test(value.trim());
}

export function isValidTimeOfDay(value: string): boolean {
  return TIME_OF_DAY_PATTERN.test(value.trim());
}

export function timeToSeconds(value: string): number | null {
  const match = TIME_OF_DAY_PATTERN.exec(value.trim());
  if (!match) {
    return null;
  }

  const hours = Number.parseInt(match[1]!, 10);
  const minutes = Number.parseInt(match[2]!, 10);
  const seconds = match[3] ? Number.parseInt(match[3], 10) : 0;
  return hours * 3600 + minutes * 60 + seconds;
}

export function isValidCalendarDate(value: string): boolean {
  const match = CALENDAR_DATE_PATTERN.exec(value.trim());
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

export function formatTimeOfDay(value: string): string {
  const trimmed = value.trim();
  return TIME_OF_DAY_PATTERN.test(trimmed) ? trimmed.slice(0, 5) : value;
}

export function formatTimeWindow(start: string, end: string): string {
  return `${formatTimeOfDay(start)} – ${formatTimeOfDay(end)}`;
}

export function formatCalendarDate(value: string): string {
  if (!isValidCalendarDate(value)) {
    return value;
  }

  const [year, month, day] = value.split("-").map((part) => Number(part));
  return new Date(Date.UTC(year!, month! - 1, day!)).toLocaleDateString(
    undefined,
    {
      year: "numeric",
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    },
  );
}

export function validateRoomName(value: string): string | undefined {
  const trimmed = value.trim();
  if (!trimmed) {
    return "Room name is required";
  }
  if (trimmed.length > ROOM_NAME_MAX_LENGTH) {
    return `Room name must not exceed ${ROOM_NAME_MAX_LENGTH} characters`;
  }
  return undefined;
}

export function validateRoomFloor(value: string): string | undefined {
  const trimmed = value.trim();
  if (!trimmed) {
    return "Floor is required";
  }
  if (trimmed.length > FLOOR_MAX_LENGTH) {
    return `Floor must not exceed ${FLOOR_MAX_LENGTH} characters`;
  }
  return undefined;
}

export type RoomFormValues = {
  name: string;
  floor: string;
  isActive: boolean;
};

export function validateRoomFormValues(
  values: Pick<RoomFormValues, "name" | "floor">,
): { name?: string; floor?: string } {
  const errors: { name?: string; floor?: string } = {};
  const nameError = validateRoomName(values.name);
  const floorError = validateRoomFloor(values.floor);
  if (nameError) errors.name = nameError;
  if (floorError) errors.floor = floorError;
  return errors;
}

export function buildCreateRoomPayload(
  values: Pick<RoomFormValues, "name" | "floor">,
): CreateRoomPayload {
  return {
    name: values.name.trim(),
    floor: values.floor.trim(),
  };
}

export function buildRoomUpdatePayload(
  room: AdminRoomItem,
  values: RoomFormValues,
): UpdateRoomPayload {
  const payload: UpdateRoomPayload = {};
  const name = values.name.trim();
  const floor = values.floor.trim();

  if (name !== room.name) {
    payload.name = name;
  }
  if (floor !== room.floor) {
    payload.floor = floor;
  }
  if (values.isActive !== room.is_active) {
    payload.is_active = values.isActive;
  }

  return payload;
}

export type ScheduleFormValues = {
  assigned_to: string;
  frequency: CleaningFrequency;
  window_start: string;
  window_end: string;
  start_date: string;
};

export type ScheduleFormErrors = Partial<
  Record<keyof ScheduleFormValues, string>
>;

export function validateScheduleFormValues(
  values: ScheduleFormValues,
): ScheduleFormErrors {
  const errors: ScheduleFormErrors = {};
  const assignedTo = values.assigned_to.trim();

  if (!assignedTo) {
    errors.assigned_to = "Assigned staff is required";
  } else if (assignedTo.length > ASSIGNED_TO_MAX_LENGTH) {
    errors.assigned_to = `Assigned staff must not exceed ${ASSIGNED_TO_MAX_LENGTH} characters`;
  }

  if (!CLEANING_FREQUENCY_OPTIONS.some((o) => o.value === values.frequency)) {
    errors.frequency = "Select a valid cleaning frequency";
  }

  const start = values.window_start.trim();
  const end = values.window_end.trim();
  const startSeconds = timeToSeconds(start);
  const endSeconds = timeToSeconds(end);

  if (!start) {
    errors.window_start = "Window start is required";
  } else if (startSeconds === null) {
    errors.window_start =
      "Start time must use 24-hour HH:MM or HH:MM:SS format";
  }

  if (!end) {
    errors.window_end = "Window end is required";
  } else if (endSeconds === null) {
    errors.window_end = "End time must use 24-hour HH:MM or HH:MM:SS format";
  } else if (startSeconds !== null && startSeconds >= endSeconds) {
    errors.window_end = "Window end must be later than window start";
  }

  const startDate = values.start_date.trim();
  if (startDate && !isValidCalendarDate(startDate)) {
    errors.start_date = "Start date must be a valid YYYY-MM-DD date";
  }

  return errors;
}

export function buildCreateSchedulePayload(
  values: ScheduleFormValues,
): CreateSchedulePayload {
  const payload: CreateSchedulePayload = {
    assigned_to: values.assigned_to.trim(),
    frequency: values.frequency,
    window_start: values.window_start.trim(),
    window_end: values.window_end.trim(),
  };

  const startDate = values.start_date.trim();
  if (startDate) {
    payload.start_date = startDate;
  }

  return payload;
}

export type StaffLookupCandidate = {
  id: string;
  name: string;
  email: string | null;
};

function getStaffSearchMatchRank(
  item: StaffLookupCandidate,
  needle: string,
): number {
  const idLower = item.id.toLowerCase();
  const nameLower = item.name.toLowerCase();
  const emailLower = item.email?.toLowerCase() ?? "";

  if (idLower === needle || emailLower === needle || nameLower === needle) {
    return 0;
  }
  if (
    nameLower.startsWith(needle) ||
    emailLower.startsWith(needle) ||
    idLower.startsWith(needle)
  ) {
    return 1;
  }
  return 2;
}

export function filterAndRankStaffAccounts<T extends StaffLookupCandidate>(
  items: readonly T[],
  query: string,
): T[] {
  const needle = query.trim().toLowerCase();
  if (!needle) {
    return [...items];
  }

  const matched = items.filter((item) => {
    const idMatches = item.id.toLowerCase().includes(needle);
    const nameMatches = item.name.toLowerCase().includes(needle);
    const emailMatches =
      item.email !== null && item.email.toLowerCase().includes(needle);
    return idMatches || nameMatches || emailMatches;
  });

  return matched.sort((a, b) => {
    const rankDiff =
      getStaffSearchMatchRank(a, needle) - getStaffSearchMatchRank(b, needle);
    if (rankDiff !== 0) {
      return rankDiff;
    }
    const nameDiff = a.name.localeCompare(b.name);
    return nameDiff !== 0 ? nameDiff : a.id.localeCompare(b.id);
  });
}

export type ExactStaffMatchResult<T extends StaffLookupCandidate> =
  | { status: "matched"; staff: T }
  | { status: "ambiguous" }
  | { status: "none" };

export function resolveExactStaffMatch<T extends StaffLookupCandidate>(
  items: readonly T[],
  input: string,
): ExactStaffMatchResult<T> {
  const needle = input.trim().toLowerCase();
  if (!needle) {
    return { status: "none" };
  }

  const idMatch = items.find((item) => item.id.toLowerCase() === needle);
  if (idMatch) {
    return { status: "matched", staff: idMatch };
  }

  const emailMatch = items.find(
    (item) => item.email !== null && item.email.trim().toLowerCase() === needle,
  );
  if (emailMatch) {
    return { status: "matched", staff: emailMatch };
  }

  const nameMatches = items.filter(
    (item) => item.name.trim().toLowerCase() === needle,
  );
  if (nameMatches.length === 1) {
    return { status: "matched", staff: nameMatches[0]! };
  }
  if (nameMatches.length > 1) {
    return { status: "ambiguous" };
  }

  return { status: "none" };
}
