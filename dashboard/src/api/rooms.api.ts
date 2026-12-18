import { apiClient } from "./client";

export type PaginationMeta = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

export type CleaningFrequency =
  | "daily"
  | "weekdays"
  | "weekends"
  | "weekly"
  | "biweekly"
  | "monthly";

export type TodayCleaningStatus = "due" | "completed" | "overdue" | "not_due";

export type AdminRoomItem = {
  id: string;
  name: string;
  floor: string;
  qr_token: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type ScheduleAssigneeSummary = {
  id: string;
  name: string;
  email: string | null;
  role: "admin" | "staff";
};

export type ScheduleRoomItem = {
  id: string;
  room_id: string;
  assigned_to: string;
  frequency: CleaningFrequency;
  window_start: string;
  window_end: string;
  start_date: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  assigned_staff?: ScheduleAssigneeSummary | null;
};

export type ListRoomsResponse = {
  data: AdminRoomItem[];
  pagination: PaginationMeta;
};

export type ListRoomSchedulesResponse = {
  data: ScheduleRoomItem[];
  pagination: PaginationMeta;
};

export type AdminRoomResponse = {
  room: AdminRoomItem;
};

export type ScheduleResponse = {
  schedule: ScheduleRoomItem;
};

export type ListRoomsParams = {
  page?: number;
  limit?: number;
  search?: string;
  floor?: string;
  is_active?: boolean;
};

export type ListRoomSchedulesParams = {
  page?: number;
  limit?: number;
  is_active?: boolean;
  assigned_to?: string;
};

export type CreateRoomPayload = {
  name: string;
  floor: string;
};

export type UpdateRoomPayload = {
  name?: string;
  floor?: string;
  is_active?: boolean;
  regenerateQr?: boolean;
};

export type CreateSchedulePayload = {
  assigned_to: string;
  frequency: CleaningFrequency;
  window_start: string;
  window_end: string;
  start_date?: string;
};

export type UpdateSchedulePayload = {
  assigned_to?: string;
  frequency?: CleaningFrequency;
  window_start?: string;
  window_end?: string;
  start_date?: string;
  is_active?: boolean;
};

export const roomsApi = {
  listRooms: async (
    params: ListRoomsParams = {},
    signal?: AbortSignal,
  ): Promise<ListRoomsResponse> => {
    const response = await apiClient.get<ListRoomsResponse>("rooms", {
      params,
      signal,
    });
    return response.data;
  },

  createRoom: async (
    payload: CreateRoomPayload,
    signal?: AbortSignal,
  ): Promise<AdminRoomResponse> => {
    const response = await apiClient.post<AdminRoomResponse>(
      "rooms",
      payload,
      { signal },
    );
    return response.data;
  },

  updateRoom: async (
    roomId: string,
    payload: UpdateRoomPayload,
    signal?: AbortSignal,
  ): Promise<AdminRoomResponse> => {
    const response = await apiClient.patch<AdminRoomResponse>(
      `rooms/${encodeURIComponent(roomId)}`,
      payload,
      { signal },
    );
    return response.data;
  },

  listRoomSchedules: async (
    roomId: string,
    params: ListRoomSchedulesParams = {},
    signal?: AbortSignal,
  ): Promise<ListRoomSchedulesResponse> => {
    const response = await apiClient.get<ListRoomSchedulesResponse>(
      `rooms/${encodeURIComponent(roomId)}/schedules`,
      {
        params,
        signal,
      },
    );
    return response.data;
  },

  createRoomSchedule: async (
    roomId: string,
    payload: CreateSchedulePayload,
    signal?: AbortSignal,
  ): Promise<ScheduleResponse> => {
    const response = await apiClient.post<ScheduleResponse>(
      `rooms/${encodeURIComponent(roomId)}/schedules`,
      payload,
      { signal },
    );
    return response.data;
  },

  updateSchedule: async (
    scheduleId: string,
    payload: UpdateSchedulePayload,
    signal?: AbortSignal,
  ): Promise<ScheduleResponse> => {
    const response = await apiClient.patch<ScheduleResponse>(
      `schedules/${encodeURIComponent(scheduleId)}`,
      payload,
      { signal },
    );
    return response.data;
  },

  deleteSchedule: async (
    scheduleId: string,
    signal?: AbortSignal,
  ): Promise<void> => {
    await apiClient.delete(`schedules/${encodeURIComponent(scheduleId)}`, {
      signal,
    });
  },
};
