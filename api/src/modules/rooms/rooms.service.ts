import type { FastifyBaseLogger } from 'fastify';
import type { SupabaseClients } from '../../config/supabase.js';
import type { RoomUpdate } from '../../types/database.js';
import { AppError } from '../../utils/errors.js';
import { getLocalDayUtcBounds } from '../schedules/schedule-status.js';
import { SCHEDULE_SELECT_COLUMNS } from '../schedules/schedules.service.js';
import type {
  CreateRoomInput,
  ListRoomsQuery,
  MyRoomsQuery,
  UpdateRoomInput,
} from './rooms.schemas.js';
import type {
  AdminRoomResponse,
  ListAdminRoomsResponse,
  ListMyRoomsResponse,
} from './rooms.types.js';
import {
  buildPaginationMeta,
  buildRoomUpdatePayload,
  buildStaffRoomItems,
  filterRoomsBySearch,
  groupByRoomId,
  isQrTokenUniqueViolation,
  logRoomsDbError,
  parseAdminRoomRow,
  parseScheduleRow,
  parseStaffRoomRow,
} from './rooms.utils.js';

export const ADMIN_ROOM_SELECT_COLUMNS =
  'id, name, floor, qr_token, is_active, created_at, updated_at' as const;

/**
 * Staff queries intentionally exclude `qr_token` at the SQL projection level.
 */
export const STAFF_ROOM_SELECT_COLUMNS =
  'id, name, floor, is_active, created_at, updated_at' as const;

const SCAN_TODAY_SELECT_COLUMNS = 'id, room_id, user_id, scanned_at' as const;
const MAX_QR_COLLISION_RETRIES = 3;

export interface RoomsServiceDependencies {
  supabase: SupabaseClients;
  logger: FastifyBaseLogger;
  timeZone?: string;
  now?: () => Date;
}

export interface RoomsService {
  getMyRooms(userId: string, query: MyRoomsQuery): Promise<ListMyRoomsResponse>;
  listRooms(query: ListRoomsQuery): Promise<ListAdminRoomsResponse>;
  createRoom(input: CreateRoomInput): Promise<AdminRoomResponse>;
  updateRoom(roomId: string, input: UpdateRoomInput): Promise<AdminRoomResponse>;
}

export function createRoomsService(
  deps: RoomsServiceDependencies,
): RoomsService {
  const { supabase, logger } = deps;
  const timeZone = deps.timeZone ?? 'UTC';
  const getNow = deps.now ?? (() => new Date());

  async function generateSecureQrToken(): Promise<string> {
    const { data, error } = await supabase.serviceClient.rpc('generate_qr_token');

    if (error || typeof data !== 'string' || data.trim().length < 16) {
      logRoomsDbError(
        logger,
        'generateSecureQrToken',
        error ?? { code: 'INVALID_TOKEN' },
        {},
      );
      throw new AppError(
        503,
        'Unable to generate secure QR token',
        'Service Unavailable',
      );
    }

    return data.trim();
  }

  async function getMyRooms(
    userId: string,
    query: MyRoomsQuery,
  ): Promise<ListMyRoomsResponse> {
    // Query 1: active cleaning schedules assigned to the authenticated user
    const { data: rawSchedules, error: schedulesError } =
      await supabase.serviceClient
        .from('cleaning_schedules')
        .select(SCHEDULE_SELECT_COLUMNS)
        .eq('assigned_to', userId)
        .eq('is_active', true)
        .order('window_start', { ascending: true })
        .order('id', { ascending: true });

    if (schedulesError) {
      logRoomsDbError(logger, 'getMyRooms.loadSchedules', schedulesError, {
        userId,
      });
      throw new AppError(
        503,
        'Unable to load assigned cleaning schedules',
        'Service Unavailable',
      );
    }

    const schedules = (rawSchedules ?? []).map(parseScheduleRow);
    if (schedules.length === 0) {
      return { data: [], pagination: buildPaginationMeta(query.page, query.limit, 0) };
    }

    const schedulesByRoomId = groupByRoomId(schedules);
    const assignedRoomIds = Array.from(schedulesByRoomId.keys());

    // Query 2: active rooms only, explicitly excluding `qr_token`
    const { data: rawRooms, error: roomsError } = await supabase.serviceClient
      .from('rooms')
      .select(STAFF_ROOM_SELECT_COLUMNS)
      .in('id', assignedRoomIds)
      .eq('is_active', true)
      .order('floor', { ascending: true })
      .order('name', { ascending: true })
      .order('id', { ascending: true });

    if (roomsError) {
      logRoomsDbError(logger, 'getMyRooms.loadRooms', roomsError, { userId });
      throw new AppError(
        503,
        'Unable to load assigned rooms',
        'Service Unavailable',
      );
    }

    const activeRooms = (rawRooms ?? []).map(parseStaffRoomRow);
    const pagination = buildPaginationMeta(query.page, query.limit, activeRooms.length);
    const offset = (query.page - 1) * query.limit;
    const pagedRooms = activeRooms.slice(offset, offset + query.limit);

    if (pagedRooms.length === 0) {
      return { data: [], pagination };
    }

    const now = getNow();
    const { startIso, endIso } = getLocalDayUtcBounds(now, timeZone);

    // Query 3: ONLY today's scans for the current page's rooms (no full history load, no N+1)
    const { data: rawScans, error: scansError } = await supabase.serviceClient
      .from('scans')
      .select(SCAN_TODAY_SELECT_COLUMNS)
      .in('room_id', pagedRooms.map((room) => room.id))
      .gte('scanned_at', startIso)
      .lt('scanned_at', endIso)
      .order('scanned_at', { ascending: true });

    if (scansError) {
      logRoomsDbError(logger, 'getMyRooms.loadTodayScans', scansError, { userId });
      throw new AppError(
        503,
        'Unable to evaluate today cleaning status',
        'Service Unavailable',
      );
    }

    const data = buildStaffRoomItems({
      rooms: pagedRooms,
      schedulesByRoomId,
      scansByRoomId: groupByRoomId(rawScans ?? []),
      now,
      timeZone,
    });

    return { data, pagination };
  }

  async function listRooms(
    query: ListRoomsQuery,
  ): Promise<ListAdminRoomsResponse> {
    let dbQuery = supabase.serviceClient
      .from('rooms')
      .select(ADMIN_ROOM_SELECT_COLUMNS);

    if (query.floor !== undefined) {
      dbQuery = dbQuery.eq('floor', query.floor);
    }
    if (query.is_active !== undefined) {
      dbQuery = dbQuery.eq('is_active', query.is_active);
    }

    const { data, error } = await dbQuery
      .order('floor', { ascending: true })
      .order('name', { ascending: true })
      .order('id', { ascending: true });

    if (error) {
      logRoomsDbError(logger, 'listRooms', error, {
        page: query.page,
        limit: query.limit,
      });
      throw new AppError(503, 'Unable to list rooms', 'Service Unavailable');
    }

    const rooms = (data ?? []).map(parseAdminRoomRow);
    const filteredRooms = filterRoomsBySearch(rooms, query.search);
    const offset = (query.page - 1) * query.limit;
    const pagedRooms = filteredRooms.slice(offset, offset + query.limit);

    return {
      data: pagedRooms,
      pagination: buildPaginationMeta(
        query.page,
        query.limit,
        filteredRooms.length,
      ),
    };
  }

  async function createRoom(input: CreateRoomInput): Promise<AdminRoomResponse> {
    for (let attempt = 1; attempt <= MAX_QR_COLLISION_RETRIES; attempt += 1) {
      // Omit `qr_token` so PostgreSQL generates it via `DEFAULT public.generate_qr_token()`.
      const { data, error } = await supabase.serviceClient
        .from('rooms')
        .insert({ name: input.name, floor: input.floor })
        .select(ADMIN_ROOM_SELECT_COLUMNS)
        .single();

      if (!error && data) {
        return { room: parseAdminRoomRow(data) };
      }

      if (error && isQrTokenUniqueViolation(error)) {
        logger.warn(
          { attempt, maxAttempts: MAX_QR_COLLISION_RETRIES },
          'QR token collision during room creation; retrying',
        );
        continue;
      }

      logRoomsDbError(logger, 'createRoom', error ?? { code: 'EMPTY_INSERT' }, {
        attempt,
      });

      if (error?.code === '23514') {
        throw new AppError(400, 'Invalid room data', 'Bad Request');
      }

      throw new AppError(503, 'Unable to create room', 'Service Unavailable');
    }

    throw new AppError(
      503,
      'Unable to generate a unique QR token; please retry',
      'Service Unavailable',
    );
  }

  async function updateRoom(
    roomId: string,
    input: UpdateRoomInput,
  ): Promise<AdminRoomResponse> {
    const baseUpdate = buildRoomUpdatePayload(input);
    const shouldRegenerateQr = input.regenerateQr === true;
    const maxAttempts = shouldRegenerateQr ? MAX_QR_COLLISION_RETRIES : 1;

    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      const updatePayload: RoomUpdate = { ...baseUpdate };
      if (shouldRegenerateQr) {
        updatePayload.qr_token = await generateSecureQrToken();
      }

      const { data, error } = await supabase.serviceClient
        .from('rooms')
        .update(updatePayload)
        .eq('id', roomId)
        .select(ADMIN_ROOM_SELECT_COLUMNS)
        .maybeSingle();

      if (error) {
        if (shouldRegenerateQr && isQrTokenUniqueViolation(error)) {
          logger.warn(
            { roomId, attempt, maxAttempts },
            'QR token collision during explicit regeneration; retrying',
          );
          continue;
        }

        logRoomsDbError(logger, 'updateRoom', error, { roomId, attempt });

        if (error.code === '23514') {
          throw new AppError(400, 'Invalid room update data', 'Bad Request');
        }

        throw new AppError(503, 'Unable to update room', 'Service Unavailable');
      }

      if (!data) {
        throw new AppError(404, 'Room not found', 'Not Found');
      }

      return { room: parseAdminRoomRow(data) };
    }

    throw new AppError(
      503,
      'Unable to regenerate a unique QR token; please retry',
      'Service Unavailable',
    );
  }

  return {
    getMyRooms,
    listRooms,
    createRoom,
    updateRoom,
  };
}
