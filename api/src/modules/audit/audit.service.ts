import type { FastifyBaseLogger } from 'fastify';
import { z } from 'zod';
import type { SupabaseClients } from '../../config/supabase.js';
import { computeAuditHash } from '../../utils/audit-hash.js';
import { AppError } from '../../utils/errors.js';
import type { AuditLogRow, AuditVerifyResponse } from './audit.types.js';

export const AUDIT_LOG_SELECT_COLUMNS =
  'id, scan_id, actor_id, action, created_at, prev_hash, hash' as const;

const AUDIT_FETCH_BATCH_SIZE = 1000;

const auditLogRowSchema = z.object({
  id: z.uuid(),
  scan_id: z.uuid(),
  actor_id: z.uuid(),
  action: z.string(),
  created_at: z.string(),
  prev_hash: z.string().nullable(),
  hash: z.string(),
});

function parseAuditLogRow(raw: unknown): AuditLogRow {
  const parsed = auditLogRowSchema.safeParse(raw);
  if (!parsed.success) {
    throw new AppError(
      500,
      'Failed to parse audit log entry',
      'Internal Server Error',
    );
  }
  return parsed.data;
}

/**
 * Pure read-only hash-chain verification over chronologically ordered audit_log
 * entries using the exact canonical SHA-256 algorithm in `src/utils/audit-hash.ts`
 * and `006_scan_ingestion_rpc.sql`.
 */
export function verifyAuditLogEntries(
  entries: readonly AuditLogRow[],
  verifiedAtIso: string,
): AuditVerifyResponse {
  let expectedPrevHash: string | null = null;

  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i]!;

    if (entry.prev_hash !== expectedPrevHash) {
      const isGenesis = i === 0;
      return {
        valid: false,
        total_records: entries.length,
        verified_records: i,
        first_failure: {
          index: i,
          entry_id: entry.id,
          scan_id: entry.scan_id,
          type: isGenesis ? 'invalid_initial_hash' : 'broken_prev_hash_link',
          reason: isGenesis
            ? `Genesis entry at index 0 must have prev_hash = null, got ${String(entry.prev_hash)}`
            : `Entry at index ${i} prev_hash mismatch: expected ${String(expectedPrevHash)}, got ${String(entry.prev_hash)}`,
          expected_prev_hash: expectedPrevHash,
          actual_prev_hash: entry.prev_hash,
          expected_hash: null,
          actual_hash: entry.hash,
        },
        verified_at: verifiedAtIso,
      };
    }

    let expectedHash: string;
    try {
      expectedHash = computeAuditHash({
        prevHash: entry.prev_hash,
        scanId: entry.scan_id,
        actorId: entry.actor_id,
        action: entry.action,
        createdAt: entry.created_at,
      });
    } catch (error) {
      return {
        valid: false,
        total_records: entries.length,
        verified_records: i,
        first_failure: {
          index: i,
          entry_id: entry.id,
          scan_id: entry.scan_id,
          type: 'hash_mismatch',
          reason:
            error instanceof Error
              ? `Entry at index ${i} canonical payload error: ${error.message}`
              : `Entry at index ${i} canonical payload is invalid`,
          expected_prev_hash: expectedPrevHash,
          actual_prev_hash: entry.prev_hash,
          expected_hash: null,
          actual_hash: entry.hash,
        },
        verified_at: verifiedAtIso,
      };
    }

    if (entry.hash !== expectedHash) {
      return {
        valid: false,
        total_records: entries.length,
        verified_records: i,
        first_failure: {
          index: i,
          entry_id: entry.id,
          scan_id: entry.scan_id,
          type: 'hash_mismatch',
          reason: `Entry at index ${i} hash mismatch: stored digest does not match recalculated SHA-256 hash`,
          expected_prev_hash: expectedPrevHash,
          actual_prev_hash: entry.prev_hash,
          expected_hash: expectedHash,
          actual_hash: entry.hash,
        },
        verified_at: verifiedAtIso,
      };
    }

    expectedPrevHash = entry.hash;
  }

  return {
    valid: true,
    total_records: entries.length,
    verified_records: entries.length,
    first_failure: null,
    verified_at: verifiedAtIso,
  };
}

export interface AuditServiceDependencies {
  supabase: SupabaseClients;
  logger: FastifyBaseLogger;
  now?: () => Date;
  batchSize?: number;
}

export interface AuditService {
  verifyAuditLog(): Promise<AuditVerifyResponse>;
}

export function createAuditService(
  deps: AuditServiceDependencies,
): AuditService {
  const { supabase, logger } = deps;
  const getNow = deps.now ?? (() => new Date());
  const batchSize = deps.batchSize ?? AUDIT_FETCH_BATCH_SIZE;

  async function verifyAuditLog(): Promise<AuditVerifyResponse> {
    const entries: AuditLogRow[] = [];
    let offset = 0;

    for (;;) {
      const { data, error } = await supabase.serviceClient
        .from('audit_log')
        .select(AUDIT_LOG_SELECT_COLUMNS)
        .order('created_at', { ascending: true })
        .order('id', { ascending: true })
        .range(offset, offset + batchSize - 1);

      if (error) {
        logger.error(
          {
            operation: 'verifyAuditLog.loadEntries',
            dbCode: error.code,
            offset,
          },
          'Database error in audit service',
        );
        throw new AppError(
          503,
          'Unable to load audit log for verification',
          'Service Unavailable',
        );
      }

      const rows = (data ?? []).map(parseAuditLogRow);
      entries.push(...rows);

      if (rows.length < batchSize) {
        break;
      }

      offset += batchSize;
    }

    return verifyAuditLogEntries(entries, getNow().toISOString());
  }

  return {
    verifyAuditLog,
  };
}
