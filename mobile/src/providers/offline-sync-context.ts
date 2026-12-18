import { createContext } from "react";

import type {
  QueuedOfflineScan,
  ScanChecklist,
  ScanRoomSummary,
  SelectedProofPhoto,
} from "@/types/scans";

export type EnqueueOfflineScanInput = {
  scan_id: string;
  qr_token: string;
  scanned_at: string;
  checklist: ScanChecklist;
  photo: SelectedProofPhoto | null;
  scan_synced?: boolean;
  synced_room?: ScanRoomSummary | null;
  last_error?: string | null;
  last_error_status_code?: number | null;
};

export type SyncRunSummary = {
  attempted: number;
  synced: number;
  duplicates: number;
  failed: number;
  remaining: number;
};

export type OfflineSyncContextValue = {
  /** Queue entries belonging to the currently signed-in staff user, newest first. */
  queuedScans: QueuedOfflineScan[];
  /** Count of scans waiting to sync or currently syncing for the current user. */
  pendingCount: number;
  /** Count of scans that permanently failed validation/auth and need user review. */
  failedCount: number;
  /** Total local items (pending + failed) for the current user. */
  totalQueuedCount: number;
  /** Whether the queue has finished hydrating from persistent storage. */
  isHydrated: boolean;
  /** Whether a sync batch is currently running. */
  isSyncing: boolean;
  /** Best-known API reachability status. */
  isOnline: boolean;
  /** ISO timestamp of the most recent completed sync that cleared at least one item. */
  lastSyncedAt: string | null;
  /** Monotonically increasing counter incremented whenever one or more scans sync successfully. */
  syncVersion: number;
  /** Enqueue a scan (or update an existing scan_id entry) in persistent local storage. */
  enqueueScan: (input: EnqueueOfflineScanInput) => Promise<QueuedOfflineScan | null>;
  /** Trigger a safe, idempotent sync of all retryable queued scans. */
  syncNow: (options?: { includeFailed?: boolean }) => Promise<SyncRunSummary>;
  /** Retry a single queued or failed scan by its client scan_id. */
  retryQueuedScan: (scanId: string) => Promise<void>;
  /** Discard a queued scan from local storage (e.g., an invalid QR scan). */
  removeQueuedScan: (scanId: string) => Promise<void>;
};

export const OfflineSyncContext = createContext<OfflineSyncContextValue | null>(
  null,
);
