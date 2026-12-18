import type { CleaningFrequency, UserRole } from '../../types/database.js';
import type { PaginationMeta } from '../rooms/rooms.types.js';

export const TODAY_CLEANING_STATUSES = [
  'due',
  'completed',
  'overdue',
  'not_due',
] as const;

export type TodayCleaningStatus = (typeof TODAY_CLEANING_STATUSES)[number];

export interface ScheduleResponseItem {
  readonly id: string;
  readonly room_id: string;
  readonly assigned_to: string;
  readonly frequency: CleaningFrequency;
  readonly window_start: string;
  readonly window_end: string;
  readonly start_date: string;
  readonly is_active: boolean;
  readonly created_at: string;
  readonly updated_at: string;
}

export interface ScheduleAssigneeSummary {
  readonly id: string;
  readonly name: string;
  readonly email: string | null;
  readonly role: UserRole;
}

export interface AdminRoomScheduleItem extends ScheduleResponseItem {
  readonly assigned_staff: ScheduleAssigneeSummary | null;
}

export interface ListRoomSchedulesResponse {
  readonly data: readonly AdminRoomScheduleItem[];
  readonly pagination: PaginationMeta;
}

export interface StaffScheduleWithStatus extends ScheduleResponseItem {
  readonly today_status: TodayCleaningStatus;
}

export interface ScheduleResponse {
  readonly schedule: ScheduleResponseItem;
}

export interface ScanTimestampSample {
  readonly id: string;
  readonly room_id: string;
  readonly user_id: string;
  readonly scanned_at: string;
}
