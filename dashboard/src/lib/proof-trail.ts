import type {
  OverdueReportItem,
  OverdueStatus,
  ProofExportFormat,
} from "@/api/reports.api";
import type { AdminRoomItem } from "@/api/rooms.api";
import type { AdminScanItem } from "@/api/scans.api";
import type { StaffDirectoryEntry } from "@/api/staff.api";
import {
  dateKeyFromDate,
  formatRangeLabel,
  shiftDateKey,
  validateCustomDateRange,
} from "@/lib/dashboard";

export type ProofTrailDatePreset =
  | "today"
  | "yesterday"
  | "7d"
  | "30d"
  | "custom";

export type ProofTrailDateRange = {
  preset: ProofTrailDatePreset;
  from: string;
  to: string;
};

export type ProofTrailFilters = {
  roomId: string | null;
  staffId: string | null;
  dateRange: ProofTrailDateRange;
};

export type ProofScanSortKey =
  | "scanned_desc"
  | "scanned_asc"
  | "room_asc"
  | "staff_asc";

export type OverdueStatusFilter = "all" | OverdueStatus;

export type FilterRoomOption = {
  id: string;
  name: string;
  floor: string;
  isActive: boolean;
};

export type FilterStaffOption = {
  id: string;
  name: string;
  role: "admin" | "staff";
};

const HTTP_URL_PATTERN = /^https?:\/\//i;

export const PROOF_DATE_PRESET_OPTIONS: ReadonlyArray<{
  value: Exclude<ProofTrailDatePreset, "custom">;
  label: string;
}> = [
  { value: "today", label: "Today" },
  { value: "yesterday", label: "Yesterday" },
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
];

export function resolveProofDatePresetRange(
  preset: Exclude<ProofTrailDatePreset, "custom">,
  todayKey: string = dateKeyFromDate(new Date()),
): ProofTrailDateRange {
  switch (preset) {
    case "today":
      return { preset, from: todayKey, to: todayKey };
    case "yesterday": {
      const yesterdayKey = shiftDateKey(todayKey, -1);
      return { preset, from: yesterdayKey, to: yesterdayKey };
    }
    case "30d":
      return { preset, from: shiftDateKey(todayKey, -29), to: todayKey };
    case "7d":
    default:
      return { preset: "7d", from: shiftDateKey(todayKey, -6), to: todayKey };
  }
}

export function createDefaultProofTrailFilters(
  todayKey: string = dateKeyFromDate(new Date()),
): ProofTrailFilters {
  return {
    roomId: null,
    staffId: null,
    dateRange: resolveProofDatePresetRange("7d", todayKey),
  };
}

export function hasNonDefaultProofFilters(
  filters: ProofTrailFilters,
  todayKey: string = dateKeyFromDate(new Date()),
): boolean {
  const defaults = createDefaultProofTrailFilters(todayKey);
  return (
    filters.roomId !== null ||
    filters.staffId !== null ||
    filters.dateRange.preset !== defaults.dateRange.preset ||
    filters.dateRange.from !== defaults.dateRange.from ||
    filters.dateRange.to !== defaults.dateRange.to
  );
}

export function validateProofCustomRange(from: string, to: string): string | null {
  return validateCustomDateRange(from, to);
}

export function formatProofRangeLabel(range: ProofTrailDateRange): string {
  return formatRangeLabel(range.from, range.to);
}

export function getViewableProofPhotoUrl(
  photoUrl: string | null | undefined,
): string | null {
  if (!photoUrl) {
    return null;
  }
  const trimmed = photoUrl.trim();
  return HTTP_URL_PATTERN.test(trimmed) ? trimmed : null;
}

export function truncateIdentifier(id: string, visibleLength = 8): string {
  if (id.length <= visibleLength) {
    return id;
  }
  return `${id.slice(0, visibleLength)}…`;
}

export function formatChecklistEntries(
  checklist: Record<string, unknown> | null | undefined,
): Array<{ key: string; label: string; value: string; isBooleanTrue: boolean }> {
  if (!checklist || typeof checklist !== "object") {
    return [];
  }

  return Object.entries(checklist).map(([key, rawValue]) => {
    const label = key
      .replace(/[_-]+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .replace(/^\w/, (char) => char.toUpperCase());

    if (typeof rawValue === "boolean") {
      return {
        key,
        label: label || key,
        value: rawValue ? "Completed" : "Not completed",
        isBooleanTrue: rawValue,
      };
    }

    if (rawValue === null || rawValue === undefined) {
      return {
        key,
        label: label || key,
        value: "—",
        isBooleanTrue: false,
      };
    }

    return {
      key,
      label: label || key,
      value: String(rawValue),
      isBooleanTrue: false,
    };
  });
}

export function filterAndSortProofScans(params: {
  scans: readonly AdminScanItem[];
  search: string;
  sortKey: ProofScanSortKey;
}): AdminScanItem[] {
  const query = params.search.trim().toLowerCase();

  const filtered = query
    ? params.scans.filter((scan) => {
        const haystack = [
          scan.id,
          scan.room.id,
          scan.room.name,
          scan.room.floor,
          scan.staff.id,
          scan.staff.name,
          scan.status,
        ]
          .join(" ")
          .toLowerCase();
        return haystack.includes(query);
      })
    : [...params.scans];

  return filtered.sort((a, b) => {
    switch (params.sortKey) {
      case "scanned_asc":
        return (
          new Date(a.scanned_at).getTime() - new Date(b.scanned_at).getTime()
        );
      case "room_asc": {
        const byName = a.room.name.localeCompare(b.room.name);
        return byName !== 0
          ? byName
          : new Date(b.scanned_at).getTime() - new Date(a.scanned_at).getTime();
      }
      case "staff_asc": {
        const byStaff = a.staff.name.localeCompare(b.staff.name);
        return byStaff !== 0
          ? byStaff
          : new Date(b.scanned_at).getTime() - new Date(a.scanned_at).getTime();
      }
      case "scanned_desc":
      default:
        return (
          new Date(b.scanned_at).getTime() - new Date(a.scanned_at).getTime()
        );
    }
  });
}

export function filterOverdueItemsByStatus(
  items: readonly OverdueReportItem[],
  statusFilter: OverdueStatusFilter,
): OverdueReportItem[] {
  if (statusFilter === "all") {
    return [...items];
  }
  return items.filter((item) => item.status === statusFilter);
}

export function mergeRoomFilterOptions(params: {
  rooms: readonly AdminRoomItem[];
  scans: readonly AdminScanItem[];
  overdueItems: readonly OverdueReportItem[];
}): FilterRoomOption[] {
  const map = new Map<string, FilterRoomOption>();

  for (const room of params.rooms) {
    map.set(room.id, {
      id: room.id,
      name: room.name,
      floor: room.floor,
      isActive: room.is_active,
    });
  }

  for (const scan of params.scans) {
    if (!map.has(scan.room.id)) {
      map.set(scan.room.id, {
        id: scan.room.id,
        name: scan.room.name,
        floor: scan.room.floor,
        isActive: scan.room.is_active,
      });
    }
  }

  for (const item of params.overdueItems) {
    if (!map.has(item.room.id)) {
      map.set(item.room.id, {
        id: item.room.id,
        name: item.room.name,
        floor: item.room.floor,
        isActive: item.room.is_active,
      });
    }
  }

  return Array.from(map.values()).sort((a, b) => {
    const byName = a.name.localeCompare(b.name);
    return byName !== 0 ? byName : a.floor.localeCompare(b.floor);
  });
}

export function mergeStaffFilterOptions(params: {
  staffDirectory: readonly StaffDirectoryEntry[];
  scans: readonly AdminScanItem[];
  overdueItems: readonly OverdueReportItem[];
}): FilterStaffOption[] {
  const map = new Map<string, FilterStaffOption>();

  for (const member of params.staffDirectory) {
    map.set(member.id, {
      id: member.id,
      name: member.name,
      role: member.role,
    });
  }

  for (const scan of params.scans) {
    if (!map.has(scan.staff.id)) {
      map.set(scan.staff.id, {
        id: scan.staff.id,
        name: scan.staff.name,
        role: scan.staff.role,
      });
    }
  }

  for (const item of params.overdueItems) {
    if (!map.has(item.assigned_staff.id)) {
      map.set(item.assigned_staff.id, {
        id: item.assigned_staff.id,
        name: item.assigned_staff.name,
        role: item.assigned_staff.role,
      });
    }
  }

  return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
}

function sanitizeFilenameSegment(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

export function buildFallbackProofFilename(params: {
  format: ProofExportFormat;
  roomName?: string | null;
  roomId?: string | null;
  from?: string | null;
  to?: string | null;
}): string {
  const parts = ["cleaning-proof-report"];

  if (params.roomName) {
    const slug = sanitizeFilenameSegment(params.roomName);
    if (slug) {
      parts.push(slug);
    }
  } else if (params.roomId) {
    parts.push(`room-${sanitizeFilenameSegment(params.roomId.slice(0, 8))}`);
  }

  if (params.from && params.to) {
    parts.push(`${params.from}-to-${params.to}`);
  } else if (params.from) {
    parts.push(`from-${params.from}`);
  } else if (params.to) {
    parts.push(`to-${params.to}`);
  } else {
    parts.push(dateKeyFromDate(new Date()));
  }

  return `${parts.join("-")}.${params.format}`;
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const objectUrl = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = filename;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => {
    window.URL.revokeObjectURL(objectUrl);
  }, 1_000);
}
