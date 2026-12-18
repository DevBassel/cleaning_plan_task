import type { CleaningFrequency } from '../../types/database.js';
import type {
  ScanRoomSummary,
  ScanStaffSummary,
} from '../scans/scans.types.js';

export type OverdueStatus = 'overdue' | 'missed';

export interface OverdueReportItem {
  readonly schedule_id: string;
  readonly scheduled_date: string;
  readonly window_start: string;
  readonly window_end: string;
  readonly frequency: CleaningFrequency;
  readonly status: OverdueStatus;
  readonly room: ScanRoomSummary;
  readonly assigned_staff: ScanStaffSummary;
}

export interface OverdueReportSummary {
  readonly total: number;
  readonly overdue: number;
  readonly missed: number;
}

export interface OverdueReportFilters {
  readonly room_id: string | null;
  readonly staff_id: string | null;
  readonly from: string;
  readonly to: string;
  readonly time_zone: string;
}

export interface OverdueReportResponse {
  readonly data: readonly OverdueReportItem[];
  readonly summary: OverdueReportSummary;
  readonly filters: OverdueReportFilters;
}

export type ProofExportFormat = 'csv' | 'pdf';

export interface ProofScheduleSummary {
  readonly id: string;
  readonly frequency: CleaningFrequency;
  readonly window_start: string;
  readonly window_end: string;
}

export interface ProofExportRecord {
  readonly scan_id: string;
  readonly room_id: string;
  readonly room_name: string;
  readonly room_floor: string;
  readonly staff_id: string;
  readonly staff_name: string;
  readonly scanned_at: string;
  readonly synced_at: string;
  readonly status: 'completed';
  readonly photo_url: string | null;
  readonly schedule: ProofScheduleSummary | null;
}

export interface ProofExportMetadata {
  readonly generated_at: string;
  readonly time_zone: string;
  readonly room_id: string | null;
  readonly room_name: string | null;
  readonly from: string | null;
  readonly to: string | null;
  readonly total_records: number;
}

export interface ProofExportResult {
  readonly buffer: Buffer;
  readonly contentType: string;
  readonly filename: string;
}
