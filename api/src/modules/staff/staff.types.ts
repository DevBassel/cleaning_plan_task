import type { PaginationMeta } from '../rooms/rooms.types.js';

export interface StaffListItem {
  readonly id: string;
  readonly name: string;
  readonly email: string | null;
  readonly role: 'staff';
  readonly created_at: string;
  readonly updated_at: string;
}

export interface ListStaffResponse {
  readonly data: StaffListItem[];
  readonly pagination: PaginationMeta;
}
