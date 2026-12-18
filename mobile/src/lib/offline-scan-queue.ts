import { Platform } from "react-native";
import { Directory, File, Paths } from "expo-file-system";

import type {
  QueuedOfflineScan,
  QueuedScanSyncStatus,
  ScanChecklist,
  ScanRoomSummary,
  SelectedProofPhoto,
} from "@/types/scans";

const QUEUE_STORAGE_KEY = "cleaning-staff-offline-scan-queue-v1";
const QUEUE_DIR_NAME = "offline-scans";
const QUEUE_FILE_NAME = "queue.json";
const QUEUE_PHOTOS_DIR_NAME = "photos";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isSupportedMimeType(
  value: unknown,
): value is SelectedProofPhoto["mimeType"] {
  return (
    value === "image/jpeg" || value === "image/png" || value === "image/webp"
  );
}

function isQueuedStatus(value: unknown): value is QueuedScanSyncStatus {
  return value === "pending" || value === "syncing" || value === "failed";
}

function parseSelectedProofPhoto(value: unknown): SelectedProofPhoto | null {
  if (!isRecord(value)) {
    return null;
  }

  if (
    typeof value.uri !== "string" ||
    value.uri.length === 0 ||
    !isSupportedMimeType(value.mimeType) ||
    typeof value.fileName !== "string" ||
    value.fileName.length === 0
  ) {
    return null;
  }

  return {
    uri: value.uri,
    mimeType: value.mimeType,
    fileName: value.fileName,
    ...(typeof value.fileSize === "number" ? { fileSize: value.fileSize } : {}),
  };
}

function parseScanRoomSummary(value: unknown): ScanRoomSummary | null {
  if (!isRecord(value)) {
    return null;
  }

  if (
    typeof value.id !== "string" ||
    typeof value.name !== "string" ||
    typeof value.floor !== "string" ||
    typeof value.is_active !== "boolean"
  ) {
    return null;
  }

  return {
    id: value.id,
    name: value.name,
    floor: value.floor,
    is_active: value.is_active,
  };
}

function parseChecklist(value: unknown): ScanChecklist {
  if (!isRecord(value)) {
    return {};
  }

  const checklist: ScanChecklist = {};
  for (const [key, entry] of Object.entries(value)) {
    if (
      typeof entry === "boolean" ||
      typeof entry === "string" ||
      (typeof entry === "number" && Number.isFinite(entry)) ||
      entry === null
    ) {
      checklist[key] = entry;
    }
  }
  return checklist;
}

function parseQueuedScan(raw: unknown): QueuedOfflineScan | null {
  if (!isRecord(raw)) {
    return null;
  }

  if (
    typeof raw.scan_id !== "string" ||
    raw.scan_id.length === 0 ||
    typeof raw.user_id !== "string" ||
    raw.user_id.length === 0 ||
    typeof raw.qr_token !== "string" ||
    raw.qr_token.length === 0 ||
    typeof raw.scanned_at !== "string" ||
    raw.scanned_at.length === 0
  ) {
    return null;
  }

  const nowIso = new Date().toISOString();
  const status = isQueuedStatus(raw.status) ? raw.status : "pending";

  return {
    scan_id: raw.scan_id,
    user_id: raw.user_id,
    qr_token: raw.qr_token,
    scanned_at: raw.scanned_at,
    checklist: parseChecklist(raw.checklist),
    photo: parseSelectedProofPhoto(raw.photo),
    scan_synced: Boolean(raw.scan_synced),
    photo_synced: Boolean(raw.photo_synced),
    synced_room: parseScanRoomSummary(raw.synced_room),
    // Recover items left in "syncing" if the app terminated mid-flight.
    status: status === "syncing" ? "pending" : status,
    attempts: typeof raw.attempts === "number" && raw.attempts >= 0 ? raw.attempts : 0,
    last_error: typeof raw.last_error === "string" ? raw.last_error : null,
    last_error_status_code:
      typeof raw.last_error_status_code === "number"
        ? raw.last_error_status_code
        : null,
    queued_at: typeof raw.queued_at === "string" ? raw.queued_at : nowIso,
    updated_at: typeof raw.updated_at === "string" ? raw.updated_at : nowIso,
  };
}

function getQueueDirectory(): Directory {
  return new Directory(Paths.document, QUEUE_DIR_NAME);
}

function getPhotosDirectory(): Directory {
  return new Directory(Paths.document, QUEUE_DIR_NAME, QUEUE_PHOTOS_DIR_NAME);
}

function getQueueFile(): File {
  return new File(Paths.document, QUEUE_DIR_NAME, QUEUE_FILE_NAME);
}

function getPhotoExtension(mimeType: SelectedProofPhoto["mimeType"]): string {
  switch (mimeType) {
    case "image/png":
      return "png";
    case "image/webp":
      return "webp";
    case "image/jpeg":
      return "jpg";
  }
}

export async function readOfflineScanQueue(): Promise<QueuedOfflineScan[]> {
  try {
    let rawText: string | null = null;

    if (Platform.OS === "web") {
      rawText =
        typeof localStorage !== "undefined"
          ? localStorage.getItem(QUEUE_STORAGE_KEY)
          : null;
    } else {
      const file = getQueueFile();
      if (!file.exists) {
        return [];
      }
      rawText = await file.text();
    }

    if (!rawText) {
      return [];
    }

    const parsed: unknown = JSON.parse(rawText);
    if (!Array.isArray(parsed)) {
      return [];
    }

    const deduped = new Map<string, QueuedOfflineScan>();
    for (const item of parsed) {
      const normalized = parseQueuedScan(item);
      if (normalized && !deduped.has(normalized.scan_id)) {
        deduped.set(normalized.scan_id, normalized);
      }
    }

    return Array.from(deduped.values());
  } catch {
    return [];
  }
}

export async function writeOfflineScanQueue(
  queue: readonly QueuedOfflineScan[],
): Promise<void> {
  const serialized = JSON.stringify(queue);

  if (Platform.OS === "web") {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(QUEUE_STORAGE_KEY, serialized);
    }
    return;
  }

  const queueDir = getQueueDirectory();
  queueDir.create({ intermediates: true, idempotent: true });

  const file = getQueueFile();
  if (!file.exists) {
    file.create({ intermediates: true, overwrite: true });
  }
  await file.write(serialized);
}

/**
 * Copies a picker/camera temporary photo into the app's persistent document
 * directory so queued proof photos survive OS cache cleanup and app restarts.
 */
export async function persistQueuedPhoto(
  scanId: string,
  photo: SelectedProofPhoto,
): Promise<SelectedProofPhoto> {
  if (Platform.OS === "web") {
    return photo;
  }

  try {
    const photosDir = getPhotosDirectory();
    photosDir.create({ intermediates: true, idempotent: true });

    const extension = getPhotoExtension(photo.mimeType);
    const destFile = new File(photosDir, `${scanId}.${extension}`);

    if (photo.uri === destFile.uri) {
      return photo;
    }

    const sourceFile = new File(photo.uri);
    await sourceFile.copy(destFile, { overwrite: true });

    return {
      ...photo,
      uri: destFile.uri,
    };
  } catch {
    // Fall back to original URI if copy fails (e.g., restricted content:// URI).
    return photo;
  }
}

export function deleteQueuedPhotoFile(
  photo: SelectedProofPhoto | null | undefined,
): void {
  if (!photo || Platform.OS === "web") {
    return;
  }

  try {
    const photosDir = getPhotosDirectory();
    if (!photo.uri.startsWith(photosDir.uri)) {
      return;
    }
    const file = new File(photo.uri);
    if (file.exists) {
      file.delete();
    }
  } catch {
    // Ignore cleanup errors for already-removed local files.
  }
}

/**
 * True when an error is a network/connectivity failure or transient server
 * error where queueing locally and retrying later is safe and expected.
 */
export function isRetryableSyncStatusCode(statusCode: number): boolean {
  return (
    statusCode === 0 ||
    statusCode === 408 ||
    statusCode === 429 ||
    statusCode >= 500
  );
}

/**
 * True when an error is a non-retryable client validation/authorization error
 * (e.g., invalid QR token, unauthorized room, inactive room).
 */
export function isPermanentScanFailure(statusCode: number): boolean {
  return (
    statusCode >= 400 &&
    statusCode < 500 &&
    statusCode !== 401 &&
    statusCode !== 408 &&
    statusCode !== 429
  );
}
