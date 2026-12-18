import { apiClient } from "./client";
import type { PaginationMeta } from "./rooms.api";

export type ScanRoomSummary = {
  id: string;
  name: string;
  floor: string;
  is_active: boolean;
};

export type ScanStaffSummary = {
  id: string;
  name: string;
  role: "admin" | "staff";
};

export type ScanStatus = "completed";

export type ScanRecord = {
  id: string;
  room_id: string;
  user_id: string;
  scanned_at: string;
  synced_at: string;
  checklist: Record<string, unknown>;
  photo_url: string | null;
  created_at: string;
};

export type AdminScanItem = ScanRecord & {
  status: ScanStatus;
  room: ScanRoomSummary;
  staff: ScanStaffSummary;
};

export type ListAdminScansResponse = {
  data: AdminScanItem[];
  pagination: PaginationMeta;
};

export type ListScansParams = {
  page?: number;
  limit?: number;
  room_id?: string;
  staff_id?: string;
  from?: string;
  to?: string;
};

export const scansApi = {
  listScans: async (
    params: ListScansParams = {},
    signal?: AbortSignal,
  ): Promise<ListAdminScansResponse> => {
    const response = await apiClient.get<ListAdminScansResponse>("scans", {
      params,
      signal,
    });
    return response.data;
  },
};
