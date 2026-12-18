import { authApi, type RegisterPayload, type RegisterResponse } from "./auth.api";
import { apiClient } from "./client";
import { reportsApi, type OverdueReportItem } from "./reports.api";
import {
  roomsApi,
  type AdminRoomItem,
  type CreateSchedulePayload,
  type PaginationMeta,
  type ScheduleRoomItem,
  type UpdateSchedulePayload,
} from "./rooms.api";
import {
  scansApi,
  type AdminScanItem,
  type ListAdminScansResponse,
} from "./scans.api";
import { shiftDateKey, dateKeyFromDate } from "@/lib/dashboard";
import type { UserRole } from "@/types/auth";

const PAGE_LIMIT = 100;
const OVERDUE_LOOKBACK_DAYS = 29;

export type StaffAccountItem = {
  id: string;
  name: string;
  email: string | null;
  role: "staff";
  created_at: string;
  updated_at: string;
};

export type ListStaffParams = {
  page?: number;
  limit?: number;
  search?: string;
};

export type ListStaffResponse = {
  data: StaffAccountItem[];
  pagination: PaginationMeta;
};

export type StaffRoomReference = {
  id: string;
  name: string;
  floor: string;
  is_active: boolean;
};

export type StaffDirectoryEntry = {
  id: string;
  name: string;
  role: UserRole;
  email: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  completedScansCount: number;
  overdueCount: number;
  missedCount: number;
  lastScanAt: string | null;
  lastScanRoom: StaffRoomReference | null;
  rooms: StaffRoomReference[];
  observedScheduleIds: string[];
  observedSchedulesCount: number;
  hasActivity: boolean;
  hasOverdueIssues: boolean;
};

export type AdminStaffDirectoryData = {
  staff: StaffDirectoryEntry[];
  rooms: AdminRoomItem[];
  overdueItems: OverdueReportItem[];
  scansTotal: number;
};

export type AdminStaffDetailData = {
  scans: AdminScanItem[];
  scansPagination: PaginationMeta;
  overdueItems: OverdueReportItem[];
};

async function fetchRemainingPages<TPage extends { pagination: PaginationMeta }>(
  firstPage: TPage,
  fetchPage: (page: number) => Promise<TPage>,
): Promise<TPage[]> {
  const { totalPages } = firstPage.pagination;
  if (totalPages <= 1) {
    return [];
  }

  const pageNumbers = Array.from(
    { length: totalPages - 1 },
    (_, index) => index + 2,
  );
  return Promise.all(pageNumbers.map((page) => fetchPage(page)));
}

async function fetchAllAdminRooms(signal?: AbortSignal): Promise<AdminRoomItem[]> {
  const firstPage = await roomsApi.listRooms(
    { page: 1, limit: PAGE_LIMIT },
    signal,
  );
  const remaining = await fetchRemainingPages(firstPage, (page) =>
    roomsApi.listRooms({ page, limit: PAGE_LIMIT }, signal),
  );
  return [firstPage, ...remaining].flatMap((page) => page.data);
}

async function fetchAllAdminScans(
  signal?: AbortSignal,
): Promise<{ items: AdminScanItem[]; total: number }> {
  const firstPage = await scansApi.listScans(
    { page: 1, limit: PAGE_LIMIT },
    signal,
  );
  const remaining = await fetchRemainingPages(firstPage, (page) =>
    scansApi.listScans({ page, limit: PAGE_LIMIT }, signal),
  );
  return {
    items: [firstPage, ...remaining].flatMap((page) => page.data),
    total: firstPage.pagination.total,
  };
}

export function buildStaffDirectoryEntries(params: {
  scans: readonly AdminScanItem[];
  overdueItems: readonly OverdueReportItem[];
}): StaffDirectoryEntry[] {
  const map = new Map<
    string,
    {
      id: string;
      name: string;
      role: UserRole;
      completedScansCount: number;
      overdueCount: number;
      missedCount: number;
      lastScanAt: string | null;
      lastScanRoom: StaffRoomReference | null;
      roomsById: Map<string, StaffRoomReference>;
      scheduleIds: Set<string>;
    }
  >();

  const ensureEntry = (staff: { id: string; name: string; role: UserRole }) => {
    let entry = map.get(staff.id);
    if (!entry) {
      entry = {
        id: staff.id,
        name: staff.name,
        role: staff.role,
        completedScansCount: 0,
        overdueCount: 0,
        missedCount: 0,
        lastScanAt: null,
        lastScanRoom: null,
        roomsById: new Map(),
        scheduleIds: new Set(),
      };
      map.set(staff.id, entry);
    }
    return entry;
  };

  for (const scan of params.scans) {
    const entry = ensureEntry(scan.staff);
    entry.completedScansCount += 1;
    entry.roomsById.set(scan.room.id, scan.room);

    if (
      !entry.lastScanAt ||
      new Date(scan.scanned_at).getTime() > new Date(entry.lastScanAt).getTime()
    ) {
      entry.lastScanAt = scan.scanned_at;
      entry.lastScanRoom = scan.room;
    }
  }

  for (const item of params.overdueItems) {
    const entry = ensureEntry(item.assigned_staff);
    entry.roomsById.set(item.room.id, item.room);
    entry.scheduleIds.add(item.schedule_id);
    if (item.status === "overdue") {
      entry.overdueCount += 1;
    } else {
      entry.missedCount += 1;
    }
  }

  return Array.from(map.values()).map((entry) => {
    const observedScheduleIds = Array.from(entry.scheduleIds);
    return {
      id: entry.id,
      name: entry.name,
      role: entry.role,
      email: null,
      createdAt: null,
      updatedAt: null,
      completedScansCount: entry.completedScansCount,
      overdueCount: entry.overdueCount,
      missedCount: entry.missedCount,
      lastScanAt: entry.lastScanAt,
      lastScanRoom: entry.lastScanRoom,
      rooms: Array.from(entry.roomsById.values()).sort((a, b) =>
        a.name.localeCompare(b.name),
      ),
      observedScheduleIds,
      observedSchedulesCount: observedScheduleIds.length,
      hasActivity: entry.completedScansCount > 0,
      hasOverdueIssues: entry.overdueCount > 0 || entry.missedCount > 0,
    };
  });
}

export const staffApi = {
  /**
   * Lists staff accounts for admins via GET /staff.
   * Supports optional search matching staff ID, name, or email.
   */
  listStaff: async (
    params: ListStaffParams = {},
    signal?: AbortSignal,
  ): Promise<ListStaffResponse> => {
    const response = await apiClient.get<ListStaffResponse>("staff", {
      params,
      signal,
    });
    return response.data;
  },

  /**
   * Loads observable staff data for admins using existing backend endpoints:
   * - GET /scans (returns `staff: { id, name, role }` and `room` per scan)
   * - GET /reports/overdue (returns `assigned_staff`, `room`, and `schedule_id` over the last 30 days)
   * - GET /rooms (provides active rooms for schedule assignment)
   */
  getAdminStaffDirectory: async (
    signal?: AbortSignal,
  ): Promise<AdminStaffDirectoryData> => {
    const todayKey = dateKeyFromDate(new Date());
    const fromKey = shiftDateKey(todayKey, -OVERDUE_LOOKBACK_DAYS);

    const [rooms, scansResult, overdueReport] = await Promise.all([
      fetchAllAdminRooms(signal),
      fetchAllAdminScans(signal),
      reportsApi.getOverdueReport({ from: fromKey, to: todayKey }, signal),
    ]);

    return {
      staff: buildStaffDirectoryEntries({
        scans: scansResult.items,
        overdueItems: overdueReport.data,
      }),
      rooms,
      overdueItems: overdueReport.data,
      scansTotal: scansResult.total,
    };
  },

  /**
   * Loads per-staff scans and overdue/missed schedule occurrences for admins.
   */
  getAdminStaffDetails: async (
    staffId: string,
    params: { page?: number; limit?: number } = {},
    signal?: AbortSignal,
  ): Promise<AdminStaffDetailData> => {
    const todayKey = dateKeyFromDate(new Date());
    const fromKey = shiftDateKey(todayKey, -OVERDUE_LOOKBACK_DAYS);

    const [scansResponse, overdueReport] = await Promise.all([
      scansApi.listScans(
        {
          staff_id: staffId,
          page: params.page ?? 1,
          limit: params.limit ?? 10,
        },
        signal,
      ),
      reportsApi.getOverdueReport(
        { staff_id: staffId, from: fromKey, to: todayKey },
        signal,
      ),
    ]);

    return {
      scans: scansResponse.data,
      scansPagination: scansResponse.pagination,
      overdueItems: overdueReport.data,
    };
  },

  /**
   * Loads a single page of scans filtered by staff_id for the admin details dialog.
   */
  listStaffScans: async (
    staffId: string,
    params: { page?: number; limit?: number } = {},
    signal?: AbortSignal,
  ): Promise<ListAdminScansResponse> => {
    return scansApi.listScans(
      {
        staff_id: staffId,
        page: params.page ?? 1,
        limit: params.limit ?? 10,
      },
      signal,
    );
  },

  /**
   * Creates a new staff account using the existing POST /auth/register endpoint.
   * The backend always assigns the `staff` role and rejects extra fields.
   */
  createStaffAccount: async (
    payload: RegisterPayload,
  ): Promise<RegisterResponse> => {
    return authApi.register(payload);
  },

  /**
   * Assigns a staff member to a room cleaning schedule via POST /rooms/:id/schedules.
   */
  assignStaffToRoomSchedule: async (
    roomId: string,
    payload: CreateSchedulePayload,
    signal?: AbortSignal,
  ): Promise<{ schedule: ScheduleRoomItem }> => {
    return roomsApi.createRoomSchedule(roomId, payload, signal);
  },

  /**
   * Updates an existing cleaning schedule assignment via PATCH /schedules/:id.
   */
  updateStaffScheduleAssignment: async (
    scheduleId: string,
    payload: UpdateSchedulePayload,
    signal?: AbortSignal,
  ): Promise<{ schedule: ScheduleRoomItem }> => {
    return roomsApi.updateSchedule(scheduleId, payload, signal);
  },
};
