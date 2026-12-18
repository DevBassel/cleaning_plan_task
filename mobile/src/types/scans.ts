import type { PaginationMeta } from "./rooms";

export type ChecklistValue = boolean | string | number | null;

export type ScanChecklist = Record<string, ChecklistValue>;

export type ScanRoomSummary = {
  id: string;
  name: string;
  floor: string;
  is_active: boolean;
};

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

export type ScanWithRoom = ScanRecord & {
  room: ScanRoomSummary;
};

export type ConfirmScanPayload = {
  scan_id: string;
  qr_token: string;
  scanned_at: string;
  checklist?: ScanChecklist;
};

export type ConfirmScanResponse = {
  scan: ScanWithRoom;
  duplicate: boolean;
};

export type BatchSyncScanItem = {
  scan_id: string;
  qr_token: string;
  scanned_at: string;
  checklist?: ScanChecklist;
};

export type BatchSyncSuccessItem = {
  index: number;
  scan_id: string;
  status: "synced" | "duplicate";
  scan: ScanWithRoom;
};

export type BatchSyncFailureItem = {
  index: number;
  scan_id: string | null;
  status: "failed";
  error: {
    statusCode: number;
    error: string;
    message: string;
  };
};

export type BatchSyncResultItem = BatchSyncSuccessItem | BatchSyncFailureItem;

export type BatchSyncSummary = {
  total: number;
  synced: number;
  duplicate: number;
  failed: number;
};

export type BatchSyncResponse = {
  summary: BatchSyncSummary;
  results: BatchSyncResultItem[];
};

export type QueuedScanSyncStatus = "pending" | "syncing" | "failed";

export type QueuedOfflineScan = {
  scan_id: string;
  user_id: string;
  qr_token: string;
  scanned_at: string;
  checklist: ScanChecklist;
  photo: SelectedProofPhoto | null;
  scan_synced: boolean;
  photo_synced: boolean;
  synced_room: ScanRoomSummary | null;
  status: QueuedScanSyncStatus;
  attempts: number;
  last_error: string | null;
  last_error_status_code: number | null;
  queued_at: string;
  updated_at: string;
};

export type UploadScanPhotoResponse = {
  scan: ScanRecord;
  storage_path: string;
};

export type SelectedProofPhoto = {
  uri: string;
  mimeType: "image/jpeg" | "image/png" | "image/webp";
  fileName: string;
  fileSize?: number;
};

export type CapturedQrEntry = {
  scanId: string;
  qrToken: string;
  scannedAt: string;
};

export type HistoryDateRangeFilter = "all" | "today" | "7d" | "30d";

export type HistoryPhotoFilter = "all" | "with_photo" | "without_photo";

export type GetMyScansParams = {
  page?: number;
  limit?: number;
  room_id?: string;
  from?: string;
  to?: string;
  has_photo?: boolean;
};

export type ListMyScansResponse = {
  data: ScanWithRoom[];
  pagination: PaginationMeta;
};
