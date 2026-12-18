import type { FastifyBaseLogger } from 'fastify';
import type { RoomUpdate } from '../../types/database.js';
import { AppError } from '../../utils/errors.js';
import { evaluateRoomTodayStatus } from '../schedules/schedule-status.js';
import type {
  ScanTimestampSample,
  ScheduleResponseItem,
} from '../schedules/schedules.types.js';
export { parseScheduleRow } from '../schedules/schedules.utils.js';
import {
  adminRoomRowSchema,
  staffRoomRowSchema,
  type UpdateRoomInput,
} from './rooms.schemas.js';
import type {
  AdminRoomItem,
  PaginationMeta,
  StaffRoomItem,
} from './rooms.types.js';

export type StaffRoomRow = Omit<StaffRoomItem, 'today_status' | 'schedules'>;

export function isQrTokenUniqueViolation(error: {
  code?: string;
  message?: string;
  details?: string;
}): boolean {
  if (error.code !== '23505') {
    return false;
  }
  const combined = `${error.message ?? ''} ${error.details ?? ''}`.toLowerCase();
  return combined.includes('qr_token') || combined.includes('rooms_qr_token_key');
}

export function logRoomsDbError(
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
    'Database error in rooms service',
  );
}

export function filterRoomsBySearch(
  rooms: readonly AdminRoomItem[],
  search: string | undefined,
): AdminRoomItem[] {
  const needle = search?.trim().toLowerCase();
  if (!needle) {
    return [...rooms];
  }

  return rooms.filter(
    (room) =>
      room.name.toLowerCase().includes(needle) ||
      room.floor.toLowerCase().includes(needle) ||
      room.id.toLowerCase().includes(needle),
  );
}

export function parseAdminRoomRow(raw: unknown): AdminRoomItem {
  const parsed = adminRoomRowSchema.safeParse(raw);
  if (!parsed.success) {
    throw new AppError(
      500,
      'Failed to parse room record',
      'Internal Server Error',
    );
  }
  return parsed.data;
}

export function parseStaffRoomRow(raw: unknown): StaffRoomRow {
  const parsed = staffRoomRowSchema.safeParse(raw);
  if (!parsed.success) {
    throw new AppError(
      500,
      'Failed to parse assigned room record',
      'Internal Server Error',
    );
  }
  return parsed.data;
}

export function buildPaginationMeta(
  page: number,
  limit: number,
  total: number,
): PaginationMeta {
  return {
    page,
    limit,
    total,
    totalPages: total === 0 ? 0 : Math.ceil(total / limit),
  };
}

export function groupByRoomId<T extends { readonly room_id: string }>(
  items: readonly T[],
): Map<string, T[]> {
  const grouped = new Map<string, T[]>();
  for (const item of items) {
    const existing = grouped.get(item.room_id);
    if (existing) {
      existing.push(item);
    } else {
      grouped.set(item.room_id, [item]);
    }
  }
  return grouped;
}

export function buildRoomUpdatePayload(input: UpdateRoomInput): RoomUpdate {
  const payload: RoomUpdate = {};
  if (input.name !== undefined) {
    payload.name = input.name;
  }
  if (input.floor !== undefined) {
    payload.floor = input.floor;
  }
  if (input.is_active !== undefined) {
    payload.is_active = input.is_active;
  }
  return payload;
}

export function buildStaffRoomItems(params: {
  rooms: readonly StaffRoomRow[];
  schedulesByRoomId: ReadonlyMap<string, readonly ScheduleResponseItem[]>;
  scansByRoomId: ReadonlyMap<string, readonly ScanTimestampSample[]>;
  now: Date;
  timeZone: string;
}): StaffRoomItem[] {
  const { rooms, schedulesByRoomId, scansByRoomId, now, timeZone } = params;

  return rooms.map((room) => {
    const evaluated = evaluateRoomTodayStatus({
      schedules: schedulesByRoomId.get(room.id) ?? [],
      scans: scansByRoomId.get(room.id) ?? [],
      now,
      timeZone,
    });

    return {
      ...room,
      today_status: evaluated.todayStatus,
      schedules: evaluated.schedules,
    };
  });
}
