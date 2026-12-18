import {
  getActiveLocale,
  INTL_LOCALES,
  translate,
  type Locale,
  type TranslationKey,
} from "@/i18n";
import type {
  HistoryDateRangeFilter,
  ScanChecklist,
  SelectedProofPhoto,
} from "@/types/scans";

export const QR_TOKEN_MIN_LENGTH = 16;
export const QR_TOKEN_MAX_LENGTH = 256;
export const MAX_PHOTO_SIZE_BYTES = 5 * 1024 * 1024;
export const MAX_CHECKLIST_NOTES_LENGTH = 500;

export type ChecklistTemplateItem = {
  key: string;
  label: string;
  description: string;
};

export const DEFAULT_CHECKLIST_ITEMS: readonly ChecklistTemplateItem[] = [
  {
    key: "surfaces_sanitized",
    label: "Surfaces wiped & sanitized",
    description: "Desks, counters, handles, and high-touch points",
  },
  {
    key: "floor_cleaned",
    label: "Floor swept & mopped",
    description: "Vacuumed, swept, or wet-mopped clear of debris",
  },
  {
    key: "trash_emptied",
    label: "Trash bins emptied",
    description: "Waste removed and fresh liners installed",
  },
  {
    key: "restroom_restocked",
    label: "Supplies & restroom restocked",
    description: "Soap, paper towels, and essentials replenished",
  },
  {
    key: "glass_mirrors_cleaned",
    label: "Glass & mirrors cleaned",
    description: "Streak-free mirrors, partitions, and entry glass",
  },
] as const;

export function normalizeQrToken(rawData: string): string {
  return rawData.trim();
}

export function isValidQrTokenFormat(token: string): boolean {
  const normalized = normalizeQrToken(token);
  return (
    normalized.length >= QR_TOKEN_MIN_LENGTH &&
    normalized.length <= QR_TOKEN_MAX_LENGTH
  );
}

export function buildChecklistPayload(
  checkedKeys: Readonly<Record<string, boolean>>,
  notes: string,
): ScanChecklist {
  const payload: ScanChecklist = {};

  for (const item of DEFAULT_CHECKLIST_ITEMS) {
    if (checkedKeys[item.key]) {
      payload[item.key] = true;
    }
  }

  const trimmedNotes = notes.trim();
  if (trimmedNotes.length > 0) {
    payload.notes = trimmedNotes.slice(0, MAX_CHECKLIST_NOTES_LENGTH);
  }

  return payload;
}

export function resolveSupportedPhotoMimeType(
  mimeType: string | null | undefined,
  uri: string,
): SelectedProofPhoto["mimeType"] | null {
  const normalized = (mimeType ?? "").split(";")[0]?.trim().toLowerCase() ?? "";

  if (normalized === "image/jpeg" || normalized === "image/jpg") {
    return "image/jpeg";
  }
  if (normalized === "image/png") {
    return "image/png";
  }
  if (normalized === "image/webp") {
    return "image/webp";
  }

  const lowerUri = uri.toLowerCase();
  if (lowerUri.endsWith(".jpg") || lowerUri.endsWith(".jpeg")) {
    return "image/jpeg";
  }
  if (lowerUri.endsWith(".png")) {
    return "image/png";
  }
  if (lowerUri.endsWith(".webp")) {
    return "image/webp";
  }

  return null;
}

export function buildProofPhotoFileName(
  mimeType: SelectedProofPhoto["mimeType"],
): string {
  const extension =
    mimeType === "image/png"
      ? "png"
      : mimeType === "image/webp"
        ? "webp"
        : "jpg";
  return `cleaning-proof.${extension}`;
}

export function formatScanTimestamp(
  isoString: string,
  locale: Locale = getActiveLocale(),
): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return isoString;
  }

  return date.toLocaleTimeString(INTL_LOCALES[locale], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function formatScanDateAndTime(
  isoString: string,
  locale: Locale = getActiveLocale(),
): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return isoString;
  }

  return date.toLocaleString(INTL_LOCALES[locale], {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function maskQrToken(token: string): string {
  if (token.length <= 10) {
    return token;
  }
  return `${token.slice(0, 6)}…${token.slice(-4)}`;
}

export function formatChecklistSummaryLabels(
  checklist: Record<string, unknown>,
  locale: Locale = getActiveLocale(),
): { completedLabels: string[]; notes: string | null } {
  const knownKeys = new Set<string>(
    DEFAULT_CHECKLIST_ITEMS.map((item) => item.key),
  );

  const completedLabels: string[] = [];
  let notes: string | null = null;

  for (const [key, value] of Object.entries(checklist)) {
    if (key === "notes" && typeof value === "string" && value.trim()) {
      notes = value.trim();
      continue;
    }

    if (value === true) {
      if (knownKeys.has(key)) {
        completedLabels.push(
          translate(locale, `checklist.${key}.label` as TranslationKey),
        );
      } else {
        const formatted = key
          .replace(/[_-]+/g, " ")
          .replace(/\s+/g, " ")
          .trim()
          .replace(/^\w/, (char) => char.toUpperCase());
        completedLabels.push(formatted || key);
      }
    }
  }

  return { completedLabels, notes };
}

function padTwo(value: number): string {
  return String(value).padStart(2, "0");
}

function toLocalDateKey(date: Date): string {
  return `${date.getFullYear()}-${padTwo(date.getMonth() + 1)}-${padTwo(date.getDate())}`;
}

export function buildDateRangeQueryBounds(
  range: HistoryDateRangeFilter,
  now: Date = new Date(),
): { from?: string; to?: string } {
  if (range === "all") {
    return {};
  }

  const endOfToday = new Date(now);
  endOfToday.setHours(23, 59, 59, 999);

  const startDate = new Date(now);
  startDate.setHours(0, 0, 0, 0);

  if (range === "7d") {
    startDate.setDate(startDate.getDate() - 6);
  } else if (range === "30d") {
    startDate.setDate(startDate.getDate() - 29);
  }

  return {
    from: startDate.toISOString(),
    to: endOfToday.toISOString(),
  };
}

export function formatScanRelativeDay(
  isoString: string,
  now: Date = new Date(),
  locale: Locale = getActiveLocale(),
): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return isoString;
  }

  const targetKey = toLocalDateKey(date);
  const todayKey = toLocalDateKey(now);
  if (targetKey === todayKey) {
    return translate(locale, "date.today");
  }

  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (targetKey === toLocalDateKey(yesterday)) {
    return translate(locale, "date.yesterday");
  }

  const sameYear = date.getFullYear() === now.getFullYear();
  return date.toLocaleDateString(INTL_LOCALES[locale], {
    month: "short",
    day: "numeric",
    ...(sameYear ? {} : { year: "numeric" }),
  });
}

export function formatScanShortTime(
  isoString: string,
  locale: Locale = getActiveLocale(),
): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return isoString;
  }

  return date.toLocaleTimeString(INTL_LOCALES[locale], {
    hour: "2-digit",
    minute: "2-digit",
  });
}
