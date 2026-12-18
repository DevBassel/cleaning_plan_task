import { Platform } from "react-native";

import { toApiError } from "@/api/client";
import { scansApi } from "@/api/scans.api";
import {
  deleteQueuedPhotoFile,
  isPermanentScanFailure,
} from "@/lib/offline-scan-queue";
import type {
  EnqueueOfflineScanInput,
  SyncRunSummary,
} from "@/providers/offline-sync-context";
import type {
  BatchSyncScanItem,
  QueuedOfflineScan,
} from "@/types/scans";

export const AUTO_SYNC_INTERVAL_MS = 12_000;

const MAX_SYNC_BATCH_SIZE = 100;

export type QueueUpdater = (
  current: QueuedOfflineScan[],
) => QueuedOfflineScan[];

export type CommitQueue = (
  updater: QueueUpdater,
) => Promise<QueuedOfflineScan[]>;

export type SyncOfflineQueueParams = {
  userId: string;
  candidates: QueuedOfflineScan[];
  getQueue: () => QueuedOfflineScan[];
  commitQueue: CommitQueue;
  setOnline: (isOnline: boolean) => void;
};

export type SyncOfflineQueueResult = {
  summary: SyncRunSummary;
  anySynced: boolean;
};

type QueuedScanEntryParams = {
  input: EnqueueOfflineScanInput;
  userId: string;
  existing: QueuedOfflineScan | undefined;
  persistedPhoto: QueuedOfflineScan["photo"];
  nowIso: string;
};

export function sortNewestFirst(
  items: readonly QueuedOfflineScan[],
): QueuedOfflineScan[] {
  return [...items].sort((a, b) => {
    const timeDiff = Date.parse(b.scanned_at) - Date.parse(a.scanned_at);
    if (!Number.isNaN(timeDiff) && timeDiff !== 0) {
      return timeDiff;
    }
    return b.queued_at.localeCompare(a.queued_at);
  });
}

export function getInitialOnlineState(): boolean {
  if (
    Platform.OS === "web" &&
    typeof navigator !== "undefined" &&
    typeof navigator.onLine === "boolean"
  ) {
    return navigator.onLine;
  }
  return true;
}

export function isWebBrowserOffline(): boolean {
  return (
    Platform.OS === "web" &&
    typeof navigator !== "undefined" &&
    navigator.onLine === false
  );
}

export function getUserQueueItems(
  queue: readonly QueuedOfflineScan[],
  userId: string | null,
): QueuedOfflineScan[] {
  return queue.filter((item) => item.user_id === userId);
}

export function getSyncCandidates(
  queue: readonly QueuedOfflineScan[],
  userId: string,
  includeFailed: boolean,
): QueuedOfflineScan[] {
  return queue.filter(
    (item) =>
      item.user_id === userId &&
      (item.status === "pending" ||
        (includeFailed && item.status === "failed")),
  );
}

export function hasPendingQueuedScan(
  queue: readonly QueuedOfflineScan[],
  userId: string,
): boolean {
  return queue.some(
    (item) => item.user_id === userId && item.status === "pending",
  );
}

export function createEmptySyncSummary(
  queue: readonly QueuedOfflineScan[],
  userId: string | null,
): SyncRunSummary {
  return {
    attempted: 0,
    synced: 0,
    duplicates: 0,
    failed: 0,
    remaining: getUserQueueItems(queue, userId).length,
  };
}

export function createQueuedScanEntry({
  input,
  userId,
  existing,
  persistedPhoto,
  nowIso,
}: QueuedScanEntryParams): QueuedOfflineScan {
  return {
    scan_id: input.scan_id,
    user_id: userId,
    qr_token: input.qr_token,
    scanned_at: input.scanned_at,
    checklist: input.checklist,
    photo: persistedPhoto,
    scan_synced: input.scan_synced ?? existing?.scan_synced ?? false,
    photo_synced: persistedPhoto === null,
    synced_room: input.synced_room ?? existing?.synced_room ?? null,
    status: "pending",
    attempts: existing?.attempts ?? 0,
    last_error: input.last_error ?? null,
    last_error_status_code: input.last_error_status_code ?? null,
    queued_at: existing?.queued_at ?? nowIso,
    updated_at: nowIso,
  };
}

function buildBatchSyncPayload(
  chunk: readonly QueuedOfflineScan[],
): BatchSyncScanItem[] {
  return chunk.map((item) => ({
    scan_id: item.scan_id,
    qr_token: item.qr_token,
    scanned_at: item.scanned_at,
    checklist: item.checklist,
  }));
}

export async function syncOfflineQueue({
  userId,
  candidates,
  getQueue,
  commitQueue,
  setOnline,
}: SyncOfflineQueueParams): Promise<SyncOfflineQueueResult> {
  let syncedCount = 0;
  let duplicateCount = 0;
  let failedCount = 0;
  let anySynced = false;
  const candidateIds = new Set(candidates.map((item) => item.scan_id));
  const scanSyncedInThisRun = new Set<string>();

  const nowIso = new Date().toISOString();
  await commitQueue((current) =>
    current.map((item) =>
      candidateIds.has(item.scan_id)
        ? { ...item, status: "syncing", updated_at: nowIso }
        : item,
    ),
  );

  // 1. Batch-sync scans that have not yet been confirmed on the server.
  //    POST /scans/sync is idempotent by client scan_id (UUID).
  const unsyncedScans = candidates.filter((item) => !item.scan_synced);

  // Sort oldest-first so chronological cleaning order is preserved.
  const chronologicalUnsynced = [...unsyncedScans].sort(
    (a, b) => Date.parse(a.scanned_at) - Date.parse(b.scanned_at),
  );

  for (
    let offset = 0;
    offset < chronologicalUnsynced.length;
    offset += MAX_SYNC_BATCH_SIZE
  ) {
    const chunk = chronologicalUnsynced.slice(
      offset,
      offset + MAX_SYNC_BATCH_SIZE,
    );

    try {
      const response = await scansApi.syncOfflineScans(
        buildBatchSyncPayload(chunk),
      );

      setOnline(true);

      const resultByIndex = new Map(
        response.results.map((result) => [result.index, result]),
      );

      const completedIds = new Set<string>();
      const updates = new Map<string, Partial<QueuedOfflineScan>>();
      const processedAt = new Date().toISOString();

      for (let index = 0; index < chunk.length; index += 1) {
        const queuedItem = chunk[index]!;
        const result = resultByIndex.get(index);

        if (!result) {
          updates.set(queuedItem.scan_id, {
            status: "pending",
            attempts: queuedItem.attempts + 1,
            updated_at: processedAt,
          });
          continue;
        }

        if (result.status === "synced" || result.status === "duplicate") {
          anySynced = true;
          scanSyncedInThisRun.add(queuedItem.scan_id);
          if (result.status === "duplicate") {
            duplicateCount += 1;
          } else {
            syncedCount += 1;
          }

          const needsPhotoUpload =
            queuedItem.photo !== null &&
            !queuedItem.photo_synced &&
            result.scan.photo_url === null;

          if (!needsPhotoUpload) {
            completedIds.add(queuedItem.scan_id);
            deleteQueuedPhotoFile(queuedItem.photo);
          } else {
            updates.set(queuedItem.scan_id, {
              scan_synced: true,
              synced_room: result.scan.room,
              status: "syncing",
              last_error: null,
              last_error_status_code: null,
              updated_at: processedAt,
            });
          }
        } else if (result.status === "failed") {
          const statusCode = result.error.statusCode;
          if (isPermanentScanFailure(statusCode)) {
            failedCount += 1;
            updates.set(queuedItem.scan_id, {
              status: "failed",
              attempts: queuedItem.attempts + 1,
              last_error: result.error.message,
              last_error_status_code: statusCode,
              updated_at: processedAt,
            });
          } else {
            updates.set(queuedItem.scan_id, {
              status: "pending",
              attempts: queuedItem.attempts + 1,
              last_error: result.error.message,
              last_error_status_code: statusCode,
              updated_at: processedAt,
            });
          }
        }
      }

      await commitQueue((current) =>
        current
          .filter((item) => !completedIds.has(item.scan_id))
          .map((item) => {
            const patch = updates.get(item.scan_id);
            return patch ? { ...item, ...patch } : item;
          }),
      );
    } catch (caughtError) {
      const apiError = toApiError(caughtError);
      const failedAt = new Date().toISOString();

      if (apiError.statusCode === 0) {
        setOnline(false);
      }

      // Revert remaining syncing items back to pending so they retry next time.
      const remainingChunkIds = new Set(
        candidates
          .filter((item) => !item.scan_synced)
          .map((item) => item.scan_id),
      );
      await commitQueue((current) =>
        current.map((item) =>
          remainingChunkIds.has(item.scan_id) && item.status === "syncing"
            ? {
                ...item,
                status: "pending",
                attempts: item.attempts + 1,
                last_error: apiError.message,
                last_error_status_code: apiError.statusCode,
                updated_at: failedAt,
              }
            : item,
        ),
      );

      // Stop further network requests in this cycle when offline/unauthorized.
      break;
    }
  }

  // 2. Upload pending proof photos for scans that are now confirmed on the server.
  const pendingPhotoItems = getQueue().filter(
    (item) =>
      item.user_id === userId &&
      candidateIds.has(item.scan_id) &&
      item.scan_synced &&
      item.photo !== null &&
      !item.photo_synced,
  );

  for (const item of pendingPhotoItems) {
    if (!item.photo) {
      continue;
    }

    try {
      await scansApi.uploadScanPhoto(item.scan_id, item.photo);
      setOnline(true);
      deleteQueuedPhotoFile(item.photo);
      anySynced = true;
      if (!scanSyncedInThisRun.has(item.scan_id)) {
        syncedCount += 1;
      }
      await commitQueue((current) =>
        current.filter((entry) => entry.scan_id !== item.scan_id),
      );
    } catch (caughtError) {
      const apiError = toApiError(caughtError);
      const processedAt = new Date().toISOString();

      if (apiError.statusCode === 0) {
        setOnline(false);
        await commitQueue((current) =>
          current.map((entry) =>
            entry.scan_id === item.scan_id
              ? {
                  ...entry,
                  status: "pending",
                  attempts: entry.attempts + 1,
                  last_error: apiError.message,
                  last_error_status_code: apiError.statusCode,
                  updated_at: processedAt,
                }
              : entry,
          ),
        );
        break;
      }

      if (isPermanentScanFailure(apiError.statusCode)) {
        failedCount += 1;
        await commitQueue((current) =>
          current.map((entry) =>
            entry.scan_id === item.scan_id
              ? {
                  ...entry,
                  status: "failed",
                  attempts: entry.attempts + 1,
                  last_error: apiError.message,
                  last_error_status_code: apiError.statusCode,
                  updated_at: processedAt,
                }
              : entry,
          ),
        );
      } else {
        await commitQueue((current) =>
          current.map((entry) =>
            entry.scan_id === item.scan_id
              ? {
                  ...entry,
                  status: "pending",
                  attempts: entry.attempts + 1,
                  last_error: apiError.message,
                  last_error_status_code: apiError.statusCode,
                  updated_at: processedAt,
                }
              : entry,
          ),
        );
      }
    }
  }

  // Ensure no item from this run stays stuck in "syncing"
  await commitQueue((current) =>
    current.map((item) =>
      candidateIds.has(item.scan_id) && item.status === "syncing"
        ? { ...item, status: "pending", updated_at: new Date().toISOString() }
        : item,
    ),
  );

  return {
    anySynced,
    summary: {
      attempted: candidates.length,
      synced: syncedCount,
      duplicates: duplicateCount,
      failed: failedCount,
      remaining: getUserQueueItems(getQueue(), userId).length,
    },
  };
}
