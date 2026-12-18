export type AuditVerificationFailureType =
  | 'invalid_initial_hash'
  | 'broken_prev_hash_link'
  | 'hash_mismatch';

export interface AuditVerificationFailure {
  readonly index: number;
  readonly entry_id: string;
  readonly scan_id: string;
  readonly type: AuditVerificationFailureType;
  readonly reason: string;
  readonly expected_prev_hash: string | null;
  readonly actual_prev_hash: string | null;
  readonly expected_hash: string | null;
  readonly actual_hash: string;
}

export interface AuditVerifyResponse {
  readonly valid: boolean;
  readonly total_records: number;
  readonly verified_records: number;
  readonly first_failure: AuditVerificationFailure | null;
  readonly verified_at: string;
}

export interface AuditLogRow {
  readonly id: string;
  readonly scan_id: string;
  readonly actor_id: string;
  readonly action: string;
  readonly created_at: string;
  readonly prev_hash: string | null;
  readonly hash: string;
}
