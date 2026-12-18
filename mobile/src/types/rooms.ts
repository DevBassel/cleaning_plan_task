export type CleaningFrequency =
  | "daily"
  | "weekdays"
  | "weekends"
  | "weekly"
  | "biweekly"
  | "monthly";

export type TodayCleaningStatus = "due" | "completed" | "overdue" | "not_due";

export type RoomStatusFilter = "all" | TodayCleaningStatus;

export type StaffScheduleWithStatus = {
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
  today_status: TodayCleaningStatus;
};

export type StaffRoomItem = {
  id: string;
  name: string;
  floor: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  today_status: TodayCleaningStatus;
  schedules: StaffScheduleWithStatus[];
};

export type PaginationMeta = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

export type ListMyRoomsResponse = {
  data: StaffRoomItem[];
  pagination: PaginationMeta;
};
