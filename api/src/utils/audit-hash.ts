import { createHash } from "node:crypto";

export interface AuditHashInput {
  prevHash: string | null;
  scanId: string;
  actorId: string;
  action: string;
  createdAt: string | Date;
}

export function normalizeAuditTimestamp(timestamp: string | Date): string {
  const parsed = timestamp instanceof Date ? timestamp : new Date(timestamp);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error(`Invalid audit timestamp: ${String(timestamp)}`);
  }
  return parsed.toISOString();
}

export function buildAuditHashPayload(input: AuditHashInput): string {
  const action = input.action.trim();
  if (action.length === 0) {
    throw new Error("Audit action must be a non-empty string");
  }

  return JSON.stringify([
    input.prevHash,
    input.scanId,
    input.actorId,
    action,
    normalizeAuditTimestamp(input.createdAt),
  ]);
}

export function computeAuditHash(input: AuditHashInput): string {
  const payload = buildAuditHashPayload(input);
  return createHash("sha256").update(payload, "utf8").digest("hex");
}

export interface AuditChainRecord {
  scan_id: string;
  actor_id: string;
  action: string;
  created_at: string;
  prev_hash: string | null;
  hash: string;
}

export interface AuditChainVerificationResult {
  valid: boolean;
  checkedCount: number;
  brokenIndex: number | null;
  reason: string | null;
}

/**
 * Verifies an ordered sequence of audit_log entries starting from the genesis
 * entry (`prev_hash === null`) through the latest entry.
 */
export function verifyAuditChain(
  entries: readonly AuditChainRecord[],
): AuditChainVerificationResult {
  let expectedPrevHash: string | null = null;

  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i];
    if (!entry) {
      continue;
    }

    if (entry.prev_hash !== expectedPrevHash) {
      return {
        valid: false,
        checkedCount: i,
        brokenIndex: i,
        reason: `Entry ${i} prev_hash mismatch: expected ${String(expectedPrevHash)}, got ${String(entry.prev_hash)}`,
      };
    }

    const expectedHash = computeAuditHash({
      prevHash: entry.prev_hash,
      scanId: entry.scan_id,
      actorId: entry.actor_id,
      action: entry.action,
      createdAt: entry.created_at,
    });

    if (entry.hash !== expectedHash) {
      return {
        valid: false,
        checkedCount: i,
        brokenIndex: i,
        reason: `Entry ${i} hash mismatch: stored digest does not match canonical payload`,
      };
    }

    expectedPrevHash = entry.hash;
  }

  return {
    valid: true,
    checkedCount: entries.length,
    brokenIndex: null,
    reason: null,
  };
}
