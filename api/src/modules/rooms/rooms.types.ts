import type {
  StaffScheduleWithStatus,
  TodayCleaningStatus,
} from '../schedules/schedules.types.js';

export interface PaginationMeta {
  readonly page: number;
  readonly limit: number;
  readonly total: number;
  readonly totalPages: number;
}

export interface AdminRoomItem {
  readonly id: string;
  readonly name: string;
  readonly floor: string;
  readonly qr_token: string;
  readonly is_active: boolean;
  readonly created_at: string;
  readonly updated_at: string;
}

export interface StaffRoomItem {
  readonly id: string;
  readonly name: string;
  readonly floor: string;
  readonly is_active: boolean;
  readonly created_at: string;
  readonly updated_at: string;
  readonly today_status: TodayCleaningStatus;
  readonly schedules: readonly StaffScheduleWithStatus[];
}

export interface ListAdminRoomsResponse {
  readonly data: readonly AdminRoomItem[];
  readonly pagination: PaginationMeta;
}

export interface ListMyRoomsResponse {
  readonly data: readonly StaffRoomItem[];
  readonly pagination: PaginationMeta;
}

export interface AdminRoomResponse {
  readonly room: AdminRoomItem;
}
