import type { JsonObject } from '../../types/database.js';
import type { PaginationMeta } from '../rooms/rooms.types.js';

export const ALLOWED_PHOTO_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export type AllowedPhotoMimeType = (typeof ALLOWED_PHOTO_MIME_TYPES)[number];

export interface ScanRoomSummary {
  readonly id: string;
  readonly name: string;
  readonly floor: string;
  readonly is_active: boolean;
}

export interface ScanStaffSummary {
  readonly id: string;
  readonly name: string;
  readonly role: 'admin' | 'staff';
}

export type ScanStatus = 'completed';

export interface ScanRecord {
  readonly id: string;
  readonly room_id: string;
  readonly user_id: string;
  readonly scanned_at: string;
  readonly synced_at: string;
  readonly checklist: JsonObject;
  readonly photo_url: string | null;
  readonly created_at: string;
}

export interface ScanWithRoom extends ScanRecord {
  readonly room: ScanRoomSummary;
}

export interface AdminScanItem extends ScanRecord {
  readonly status: ScanStatus;
  readonly room: ScanRoomSummary;
  readonly staff: ScanStaffSummary;
}

export interface ConfirmScanResponse {
  readonly scan: ScanWithRoom;
  readonly duplicate: boolean;
}

export interface BatchSyncSuccessItem {
  readonly index: number;
  readonly scan_id: string;
  readonly status: 'synced' | 'duplicate';
  readonly scan: ScanWithRoom;
}

export interface BatchSyncFailureItem {
  readonly index: number;
  readonly scan_id: string | null;
  readonly status: 'failed';
  readonly error: {
    readonly statusCode: number;
    readonly error: string;
    readonly message: string;
  };
}

export type BatchSyncResultItem = BatchSyncSuccessItem | BatchSyncFailureItem;

export interface BatchSyncSummary {
  readonly total: number;
  readonly synced: number;
  readonly duplicate: number;
  readonly failed: number;
}

export interface BatchSyncResponse {
  readonly summary: BatchSyncSummary;
  readonly results: readonly BatchSyncResultItem[];
}

export interface UploadScanPhotoInput {
  readonly buffer: Buffer;
  readonly mimeType: string;
  readonly originalFilename?: string;
}

export interface UploadScanPhotoResponse {
  readonly scan: ScanRecord;
  readonly storage_path: string;
}

export interface ListMyScansResponse {
  readonly data: readonly ScanWithRoom[];
  readonly pagination: PaginationMeta;
}

export interface ListAdminScansResponse {
  readonly data: readonly AdminScanItem[];
  readonly pagination: PaginationMeta;
}
