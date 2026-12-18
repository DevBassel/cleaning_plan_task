import { randomUUID } from 'node:crypto';
import type { FastifyBaseLogger } from 'fastify';
import { AppError } from '../../utils/errors.js';
import { getLocalDayUtcBounds } from '../schedules/schedule-status.js';
import {
  attachPhotoRpcResultSchema,
  batchRecordScansRpcResultSchema,
  MAX_FUTURE_CLOCK_SKEW_MS,
  MAX_PHOTO_SIZE_BYTES,
  recordScanRpcResultSchema,
  scanRoomSummarySchema,
  scanRowSchema,
  scanStaffSummarySchema,
  type AttachPhotoRpcResult,
  type BatchRecordScansRpcResult,
  type RecordScanRpcResult,
} from './scans.schemas.js';
import {
  ALLOWED_PHOTO_MIME_TYPES,
  type AllowedPhotoMimeType,
  type ScanRecord,
  type ScanRoomSummary,
  type ScanStaffSummary,
  type UploadScanPhotoInput,
} from './scans.types.js';
import type { SupabaseClients } from '../../config/supabase.js';

const MIN_VALID_SCAN_TIMESTAMP_MS = Date.UTC(2020, 0, 1, 0, 0, 0, 0);
const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const MIME_TO_EXTENSION: Readonly<Record<AllowedPhotoMimeType, 'jpg' | 'png' | 'webp'>> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

const ALLOWED_MIME_SET = new Set<string>(ALLOWED_PHOTO_MIME_TYPES);

/**
 * Inspects file magic bytes to verify the actual image format regardless of
 * client-supplied MIME headers or filenames.
 */
export function detectImageMimeType(buffer: Buffer): AllowedPhotoMimeType | null {
  if (buffer.length < 12) {
    return null;
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }

  // WebP: RIFF....WEBP
  if (
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return 'image/webp';
  }

  return null;
}

export function normalizeDeclaredMimeType(rawMime: string): string {
  const base = rawMime.split(';')[0]?.trim().toLowerCase() ?? '';
  if (base === 'image/jpg') {
    return 'image/jpeg';
  }
  return base;
}

export function validatePhotoUpload(input: UploadScanPhotoInput): {
  mimeType: AllowedPhotoMimeType;
  extension: 'jpg' | 'png' | 'webp';
} {
  if (input.buffer.length === 0) {
    throw new AppError(400, 'Photo file cannot be empty', 'Bad Request');
  }

  if (input.buffer.length > MAX_PHOTO_SIZE_BYTES) {
    throw new AppError(
      413,
      `Photo exceeds maximum allowed size of ${MAX_PHOTO_SIZE_BYTES / (1024 * 1024)} MB`,
      'Payload Too Large',
    );
  }

  const declaredMime = normalizeDeclaredMimeType(input.mimeType);
  if (
    declaredMime !== 'application/octet-stream' &&
    !ALLOWED_MIME_SET.has(declaredMime)
  ) {
    throw new AppError(
      400,
      `Unsupported image format. Allowed formats: ${ALLOWED_PHOTO_MIME_TYPES.join(', ')}`,
      'Bad Request',
    );
  }

  const detectedMime = detectImageMimeType(input.buffer);
  if (!detectedMime) {
    throw new AppError(
      400,
      'Uploaded file content does not match a supported image format',
      'Bad Request',
    );
  }

  return {
    mimeType: detectedMime,
    extension: MIME_TO_EXTENSION[detectedMime],
  };
}

/**
 * Generates a predictable, collision-resistant storage key that never trusts
 * client-supplied filenames.
 */
export function buildScanPhotoStoragePath(
  userId: string,
  scanId: string,
  extension: 'jpg' | 'png' | 'webp',
): string {
  return `scans/${userId}/${scanId}/${randomUUID()}.${extension}`;
}

export function validateScannedAtTimestamp(
  scannedAtIso: string,
  now: Date,
): string {
  const parsed = new Date(scannedAtIso);
  const ms = parsed.getTime();
  if (Number.isNaN(ms)) {
    throw new AppError(400, 'Invalid scanned_at timestamp', 'Bad Request');
  }

  if (ms < MIN_VALID_SCAN_TIMESTAMP_MS) {
    throw new AppError(
      400,
      'scanned_at timestamp is earlier than allowed range',
      'Bad Request',
    );
  }

  if (ms > now.getTime() + MAX_FUTURE_CLOCK_SKEW_MS) {
    throw new AppError(
      400,
      'scanned_at timestamp cannot be in the future',
      'Bad Request',
    );
  }

  return parsed.toISOString();
}

export interface ParsedDateBound {
  readonly iso: string;
  readonly inclusive: boolean;
  readonly ms: number;
}

export function parseDateRangeBound(
  value: string,
  bound: 'from' | 'to',
  timeZone: string,
): ParsedDateBound {
  if (DATE_KEY_PATTERN.test(value)) {
    // Use midday UTC on the target calendar date so getLocalDayUtcBounds resolves the exact date in timeZone
    const [year, month, day] = value.split('-').map((n) => Number.parseInt(n, 10));
    const anchor = new Date(Date.UTC(year!, month! - 1, day!, 12, 0, 0));
    const { startIso, endIso } = getLocalDayUtcBounds(anchor, timeZone);
    if (bound === 'from') {
      return { iso: startIso, inclusive: true, ms: Date.parse(startIso) };
    }
    return { iso: endIso, inclusive: false, ms: Date.parse(endIso) - 1 };
  }

  const parsed = new Date(value);
  const iso = parsed.toISOString();
  return { iso, inclusive: true, ms: parsed.getTime() };
}

export function extractRawScanId(rawItem: unknown): string | null {
  if (
    typeof rawItem === 'object' &&
    rawItem !== null &&
    'scan_id' in rawItem &&
    typeof (rawItem as { scan_id: unknown }).scan_id === 'string'
  ) {
    const trimmed = (rawItem as { scan_id: string }).scan_id.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  return null;
}

export function parseScanRow(raw: unknown): ScanRecord {
  const parsed = scanRowSchema.safeParse(raw);
  if (!parsed.success) {
    throw new AppError(
      500,
      'Failed to parse scan record',
      'Internal Server Error',
    );
  }
  return parsed.data;
}

export function parseScanRoomSummary(raw: unknown): ScanRoomSummary {
  const parsed = scanRoomSummarySchema.safeParse(raw);
  if (!parsed.success) {
    throw new AppError(
      500,
      'Failed to parse room summary record',
      'Internal Server Error',
    );
  }
  return parsed.data;
}

export function parseScanStaffSummary(raw: unknown): ScanStaffSummary {
  const parsed = scanStaffSummarySchema.safeParse(raw);
  if (!parsed.success) {
    throw new AppError(
      500,
      'Failed to parse staff summary record',
      'Internal Server Error',
    );
  }
  return parsed.data;
}

const DEFAULT_SIGNED_PHOTO_TTL_SECONDS = 3600;
const HTTP_URL_PATTERN = /^https?:\/\//i;

/**
 * Resolves relative Supabase Storage paths to short-lived signed URLs in a single
 * batch call without ever exposing service-role credentials.
 * Already-qualified http(s) URLs are preserved as-is; if signing is unavailable
 * or fails for a path, the stored path is returned as a safe fallback.
 */
export async function resolveProofPhotoUrls(params: {
  supabase: SupabaseClients;
  storageBucket: string;
  photoUrls: readonly (string | null)[];
  logger: FastifyBaseLogger;
  expiresInSeconds?: number;
}): Promise<Map<string, string>> {
  const {
    supabase,
    storageBucket,
    photoUrls,
    logger,
    expiresInSeconds = DEFAULT_SIGNED_PHOTO_TTL_SECONDS,
  } = params;

  const resolved = new Map<string, string>();
  const relativePaths: string[] = [];

  for (const raw of photoUrls) {
    if (!raw) {
      continue;
    }
    if (HTTP_URL_PATTERN.test(raw)) {
      resolved.set(raw, raw);
    } else if (!resolved.has(raw)) {
      resolved.set(raw, raw);
      relativePaths.push(raw);
    }
  }

  if (relativePaths.length === 0) {
    return resolved;
  }

  try {
    const bucketClient = supabase.serviceClient.storage?.from(storageBucket);
    if (!bucketClient || typeof bucketClient.createSignedUrls !== 'function') {
      return resolved;
    }

    const { data, error } = await bucketClient.createSignedUrls(
      relativePaths,
      expiresInSeconds,
    );

    if (error || !Array.isArray(data)) {
      logger.warn(
        { bucket: storageBucket, pathCount: relativePaths.length },
        'Unable to generate signed proof photo URLs; falling back to stored paths',
      );
      return resolved;
    }

    for (const item of data) {
      if (
        item &&
        typeof item.path === 'string' &&
        typeof item.signedUrl === 'string' &&
        item.signedUrl.length > 0 &&
        !item.error
      ) {
        resolved.set(item.path, item.signedUrl);
      }
    }
  } catch {
    logger.warn(
      { bucket: storageBucket, pathCount: relativePaths.length },
      'Exception while generating signed proof photo URLs; falling back to stored paths',
    );
  }

  return resolved;
}

export function parseRecordScanRpcResult(raw: unknown): RecordScanRpcResult {
  const parsed = recordScanRpcResultSchema.safeParse(raw);
  if (!parsed.success) {
    throw new AppError(
      500,
      'Failed to parse scan ingestion result',
      'Internal Server Error',
    );
  }
  return parsed.data;
}

export function parseBatchRecordScansRpcResult(
  raw: unknown,
): BatchRecordScansRpcResult {
  const parsed = batchRecordScansRpcResultSchema.safeParse(raw);
  if (!parsed.success) {
    throw new AppError(
      500,
      'Failed to parse batch scan ingestion result',
      'Internal Server Error',
    );
  }
  return parsed.data;
}

export function parseAttachPhotoRpcResult(raw: unknown): AttachPhotoRpcResult {
  const parsed = attachPhotoRpcResultSchema.safeParse(raw);
  if (!parsed.success) {
    throw new AppError(
      500,
      'Failed to parse photo attachment result',
      'Internal Server Error',
    );
  }
  return parsed.data;
}

export function logScansDbError(
  logger: FastifyBaseLogger,
  operation: string,
  error: { code?: string },
  meta: Record<string, string | number>,
): void {
  logger.error(
    {
      operation,
      dbCode: error.code,
      ...meta,
    },
    'Database error in scans service',
  );
}
