import type {
  CleaningFrequency,
  JsonObject,
  UserRole,
} from '../../src/types/database.js';
import { computeAuditHash } from '../../src/utils/audit-hash.js';

export interface SeedAccountSpec {
  readonly key: 'admin' | 'staff1' | 'staff2';
  readonly email: string;
  readonly password: string;
  readonly name: string;
  readonly role: UserRole;
}

export interface SeedRoomSpec {
  readonly id: string;
  readonly name: string;
  readonly floor: string;
  readonly qr_token: string;
  readonly is_active: boolean;
}

export interface SeedScheduleSpec {
  readonly id: string;
  readonly room_id: string;
  readonly assigned_to_key: 'staff1' | 'staff2';
  readonly frequency: CleaningFrequency;
  readonly window_start: string;
  readonly window_end: string;
}

export interface SeedScanBlueprint {
  readonly id: string;
  readonly room_id: string;
  readonly user_key: 'staff1' | 'staff2';
  readonly scanned_at: string;
  readonly synced_at: string;
  readonly checklist: JsonObject;
  readonly photo_url: string | null;
  readonly audit_id: string;
  readonly audit_action: 'scan_recorded';
  readonly audit_created_at: string;
}

/**
 * Fixed 7-day reference week for deterministic, idempotent development scans.
 * Using a fixed week guarantees re-running the seed script never creates new
 * timestamps or duplicate rows across days.
 */
const SEED_WEEK_DATES = [
  '2026-12-10',
  '2026-12-11',
  '2026-12-12',
  '2026-12-13',
  '2026-12-14',
  '2026-12-15',
  '2026-12-16',
] as const;

export const SEED_ROOMS: readonly SeedRoomSpec[] = [
  {
    id: '10000000-0000-4000-8000-000000000001',
    name: 'Main Lobby',
    floor: 'Floor 1',
    qr_token: 'cpm_dev_f1_main_lobby_8f4c2a1d9e7b3056',
    is_active: true,
  },
  {
    id: '10000000-0000-4000-8000-000000000002',
    name: 'Reception Desk',
    floor: 'Floor 1',
    qr_token: 'cpm_dev_f1_reception_3b7e91d4a6c28f05',
    is_active: true,
  },
  {
    id: '10000000-0000-4000-8000-000000000003',
    name: 'Restroom 1A',
    floor: 'Floor 1',
    qr_token: 'cpm_dev_f1_restroom1a_6d2f80c3b9e417a2',
    is_active: true,
  },
  {
    id: '10000000-0000-4000-8000-000000000004',
    name: 'Break Room 1',
    floor: 'Floor 1',
    qr_token: 'cpm_dev_f1_breakroom1_9c1a54e8d2f703b6',
    is_active: true,
  },
  {
    id: '10000000-0000-4000-8000-000000000005',
    name: 'Conference Room A',
    floor: 'Floor 2',
    qr_token: 'cpm_dev_f2_conf_a_4e8b27c1f9d506a3',
    is_active: true,
  },
  {
    id: '10000000-0000-4000-8000-000000000006',
    name: 'Conference Room B',
    floor: 'Floor 2',
    qr_token: 'cpm_dev_f2_conf_b_7a3d65f2e1c849b0',
    is_active: true,
  },
  {
    id: '10000000-0000-4000-8000-000000000007',
    name: 'Restroom 2A',
    floor: 'Floor 2',
    qr_token: 'cpm_dev_f2_restroom2a_2f9c18a7d4b630e5',
    is_active: true,
  },
  {
    id: '10000000-0000-4000-8000-000000000008',
    name: 'Open Office North',
    floor: 'Floor 2',
    qr_token: 'cpm_dev_f2_office_n_5b6e03d8a2f419c7',
    is_active: true,
  },
  {
    id: '10000000-0000-4000-8000-000000000009',
    name: 'Executive Suite',
    floor: 'Floor 3',
    qr_token: 'cpm_dev_f3_exec_suite_8d4a72b5c1e903f6',
    is_active: true,
  },
  {
    id: '10000000-0000-4000-8000-000000000010',
    name: 'Kitchenette 3',
    floor: 'Floor 3',
    qr_token: 'cpm_dev_f3_kitchen3_1c7f49e2b8d605a4',
    is_active: true,
  },
  {
    id: '10000000-0000-4000-8000-000000000011',
    name: 'Restroom 3A',
    floor: 'Floor 3',
    qr_token: 'cpm_dev_f3_restroom3a_6a2d83f5c9b104e8',
    is_active: true,
  },
  {
    id: '10000000-0000-4000-8000-000000000012',
    name: 'Storage Archive (Decommissioned)',
    floor: 'Floor 3',
    qr_token: 'cpm_dev_f3_archive_0e5b91a4d7c328f1',
    is_active: false,
  },
] as const;

export const SEED_SCHEDULES: readonly SeedScheduleSpec[] = [
  // Floor 1 — assigned to staff1
  {
    id: '20000000-0000-4000-8000-000000000001',
    room_id: '10000000-0000-4000-8000-000000000001',
    assigned_to_key: 'staff1',
    frequency: 'daily',
    window_start: '07:00:00',
    window_end: '08:00:00',
  },
  {
    id: '20000000-0000-4000-8000-000000000002',
    room_id: '10000000-0000-4000-8000-000000000002',
    assigned_to_key: 'staff1',
    frequency: 'weekdays',
    window_start: '08:00:00',
    window_end: '09:00:00',
  },
  {
    id: '20000000-0000-4000-8000-000000000003',
    room_id: '10000000-0000-4000-8000-000000000003',
    assigned_to_key: 'staff1',
    frequency: 'daily',
    window_start: '09:00:00',
    window_end: '10:00:00',
  },
  {
    id: '20000000-0000-4000-8000-000000000004',
    room_id: '10000000-0000-4000-8000-000000000003',
    assigned_to_key: 'staff1',
    frequency: 'daily',
    window_start: '15:00:00',
    window_end: '16:00:00',
  },
  {
    id: '20000000-0000-4000-8000-000000000005',
    room_id: '10000000-0000-4000-8000-000000000004',
    assigned_to_key: 'staff1',
    frequency: 'daily',
    window_start: '13:00:00',
    window_end: '14:00:00',
  },
  // Floor 2 — split between staff1 & staff2
  {
    id: '20000000-0000-4000-8000-000000000006',
    room_id: '10000000-0000-4000-8000-000000000005',
    assigned_to_key: 'staff1',
    frequency: 'weekdays',
    window_start: '10:30:00',
    window_end: '11:30:00',
  },
  {
    id: '20000000-0000-4000-8000-000000000007',
    room_id: '10000000-0000-4000-8000-000000000006',
    assigned_to_key: 'staff2',
    frequency: 'weekdays',
    window_start: '11:00:00',
    window_end: '12:00:00',
  },
  {
    id: '20000000-0000-4000-8000-000000000008',
    room_id: '10000000-0000-4000-8000-000000000007',
    assigned_to_key: 'staff2',
    frequency: 'daily',
    window_start: '08:30:00',
    window_end: '09:30:00',
  },
  {
    id: '20000000-0000-4000-8000-000000000009',
    room_id: '10000000-0000-4000-8000-000000000008',
    assigned_to_key: 'staff2',
    frequency: 'weekdays',
    window_start: '17:00:00',
    window_end: '18:30:00',
  },
  // Floor 3 — assigned to staff2
  {
    id: '20000000-0000-4000-8000-000000000010',
    room_id: '10000000-0000-4000-8000-000000000009',
    assigned_to_key: 'staff2',
    frequency: 'weekly',
    window_start: '07:30:00',
    window_end: '09:00:00',
  },
  {
    id: '20000000-0000-4000-8000-000000000011',
    room_id: '10000000-0000-4000-8000-000000000010',
    assigned_to_key: 'staff2',
    frequency: 'daily',
    window_start: '14:00:00',
    window_end: '15:00:00',
  },
  {
    id: '20000000-0000-4000-8000-000000000012',
    room_id: '10000000-0000-4000-8000-000000000011',
    assigned_to_key: 'staff2',
    frequency: 'daily',
    window_start: '10:00:00',
    window_end: '11:00:00',
  },
] as const;

interface DailyScanPattern {
  readonly room_id: string;
  readonly user_key: 'staff1' | 'staff2';
  readonly scan_time_utc: string;
  readonly sync_delay_minutes: number;
  readonly checklist: JsonObject;
  readonly photo_url: string | null;
  /** Zero-based day indices (0..6 in SEED_WEEK_DATES) intentionally missed for overdue tests. */
  readonly missed_day_indices: readonly number[];
}

const DAILY_SCAN_PATTERNS: readonly DailyScanPattern[] = [
  // Main Lobby: completed all 7 days (baseline full compliance)
  {
    room_id: '10000000-0000-4000-8000-000000000001',
    user_key: 'staff1',
    scan_time_utc: '07:20:00',
    sync_delay_minutes: 2,
    checklist: {
      floors_mopped: true,
      surfaces_sanitized: true,
      trash_emptied: true,
      glass_wiped: true,
    },
    photo_url: 'https://storage.local/scans/main-lobby-sample.jpg',
    missed_day_indices: [],
  },
  // Restroom 1A morning: missed on days 2 & 5 (overdue test case)
  {
    room_id: '10000000-0000-4000-8000-000000000003',
    user_key: 'staff1',
    scan_time_utc: '09:15:00',
    sync_delay_minutes: 15, // offline mobile sync delay simulation
    checklist: {
      floors_mopped: true,
      surfaces_sanitized: true,
      trash_emptied: true,
      soap_refilled: true,
      paper_towels_restocked: true,
    },
    photo_url: null,
    missed_day_indices: [2, 5],
  },
  // Break Room 1: missed on days 3 & 6 (overdue test case)
  {
    room_id: '10000000-0000-4000-8000-000000000004',
    user_key: 'staff1',
    scan_time_utc: '13:25:00',
    sync_delay_minutes: 3,
    checklist: {
      counters_wiped: true,
      sink_sanitized: true,
      trash_emptied: true,
      floors_swept: true,
    },
    photo_url: null,
    missed_day_indices: [3, 6],
  },
  // Restroom 2A: missed on day 4 (overdue test case)
  {
    room_id: '10000000-0000-4000-8000-000000000007',
    user_key: 'staff2',
    scan_time_utc: '08:50:00',
    sync_delay_minutes: 1,
    checklist: {
      floors_mopped: true,
      surfaces_sanitized: true,
      trash_emptied: true,
      soap_refilled: true,
    },
    photo_url: 'https://storage.local/scans/restroom-2a-sample.jpg',
    missed_day_indices: [4],
  },
  // Kitchenette 3: missed on days 1, 4, 6 (recurring overdue test case)
  {
    room_id: '10000000-0000-4000-8000-000000000010',
    user_key: 'staff2',
    scan_time_utc: '14:18:00',
    sync_delay_minutes: 45, // longer offline sync simulation
    checklist: {
      counters_wiped: true,
      appliances_cleaned: true,
      trash_emptied: true,
      floors_mopped: true,
    },
    photo_url: null,
    missed_day_indices: [1, 4, 6],
  },
  // Restroom 3A: completed 6 of 7 days (missed day 6 — most recent day overdue)
  {
    room_id: '10000000-0000-4000-8000-000000000011',
    user_key: 'staff2',
    scan_time_utc: '10:30:00',
    sync_delay_minutes: 4,
    checklist: {
      floors_mopped: true,
      surfaces_sanitized: true,
      trash_emptied: true,
      mirrors_cleaned: true,
    },
    photo_url: null,
    missed_day_indices: [6],
  },
  // Conference Room A (weekdays): missed on day 5 (Tuesday)
  {
    room_id: '10000000-0000-4000-8000-000000000005',
    user_key: 'staff1',
    scan_time_utc: '10:45:00',
    sync_delay_minutes: 2,
    checklist: {
      table_sanitized: true,
      whiteboard_wiped: true,
      trash_emptied: true,
    },
    photo_url: null,
    missed_day_indices: [2, 3, 5],
  },
];

function pad12(num: number): string {
  return String(num).padStart(12, '0');
}

function addMinutesIso(isoTimestamp: string, minutes: number): string {
  const date = new Date(isoTimestamp);
  date.setUTCMinutes(date.getUTCMinutes() + minutes);
  return date.toISOString();
}

/**
 * Generates deterministic, chronologically sorted 7-day scan history with
 * intentional missed windows (for overdue compliance reporting) and matching
 * audit_log IDs/timestamps.
 *
 * Notice:
 * - Room 10000000-...-0002 (Reception Desk), Room 10000000-...-0006 (Conference Room B),
 *   Room 10000000-...-0008 (Open Office North), and Room 10000000-...-0009 (Executive Suite)
 *   intentionally have zero scans across the week to test completely missed schedules.
 */
export function buildSeedScanBlueprints(): readonly SeedScanBlueprint[] {
  const raw: Array<Omit<SeedScanBlueprint, 'id' | 'audit_id'>> = [];

  for (let dayIndex = 0; dayIndex < SEED_WEEK_DATES.length; dayIndex += 1) {
    const dateStr = SEED_WEEK_DATES[dayIndex];
    if (!dateStr) {
      continue;
    }

    for (const pattern of DAILY_SCAN_PATTERNS) {
      if (pattern.missed_day_indices.includes(dayIndex)) {
        continue;
      }

      const scannedAt = `${dateStr}T${pattern.scan_time_utc}.000Z`;
      const syncedAt = addMinutesIso(scannedAt, pattern.sync_delay_minutes);

      raw.push({
        room_id: pattern.room_id,
        user_key: pattern.user_key,
        scanned_at: scannedAt,
        synced_at: syncedAt,
        checklist: pattern.checklist,
        photo_url: pattern.photo_url,
        audit_action: 'scan_recorded',
        audit_created_at: syncedAt,
      });
    }
  }

  raw.sort((a, b) => {
    const timeDiff = a.audit_created_at.localeCompare(b.audit_created_at);
    if (timeDiff !== 0) {
      return timeDiff;
    }
    return a.room_id.localeCompare(b.room_id);
  });

  return raw.map((item, idx) => {
    const seq = idx + 1;
    return {
      ...item,
      id: `30000000-0000-4000-8000-${pad12(seq)}`,
      audit_id: `40000000-0000-4000-8000-${pad12(seq)}`,
    };
  });
}

export interface ComputedSeedAuditRow {
  readonly id: string;
  readonly scan_id: string;
  readonly actor_id: string;
  readonly action: string;
  readonly created_at: string;
  readonly prev_hash: string | null;
  readonly hash: string;
}

/**
 * Computes valid SHA-256 hash-chained audit_log rows using the same canonical
 * algorithm (`computeAuditHash`) intended for the backend API.
 *
 * When `startingPrevHash` is provided (e.g., an existing chain tail in a non-empty
 * database), new entries link cleanly onto that tail rather than breaking the chain.
 */
export function buildChainedAuditRows(
  scans: readonly SeedScanBlueprint[],
  userIds: Record<'staff1' | 'staff2', string>,
  startingPrevHash: string | null = null,
): ComputedSeedAuditRow[] {
  let prevHash: string | null = startingPrevHash;
  const rows: ComputedSeedAuditRow[] = [];

  for (const scan of scans) {
    const actorId = userIds[scan.user_key];
    const hash = computeAuditHash({
      prevHash,
      scanId: scan.id,
      actorId,
      action: scan.audit_action,
      createdAt: scan.audit_created_at,
    });

    rows.push({
      id: scan.audit_id,
      scan_id: scan.id,
      actor_id: actorId,
      action: scan.audit_action,
      created_at: scan.audit_created_at,
      prev_hash: prevHash,
      hash,
    });

    prevHash = hash;
  }

  return rows;
}
