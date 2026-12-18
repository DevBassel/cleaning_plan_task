import type { FastifyBaseLogger } from 'fastify';
import { z } from 'zod';
import type { SupabaseClients } from '../../config/supabase.js';
import { AppError } from '../../utils/errors.js';
import { buildPaginationMeta } from '../rooms/rooms.utils.js';
import {
  findAuthUserIdByEmail,
  listAuthUsersEmailMap,
} from '../staff/staff.utils.js';
import { getLocalDateTimeParts } from './schedule-status.js';
import type {
  CreateScheduleInput,
  ListRoomSchedulesQuery,
  UpdateScheduleInput,
} from './schedules.schemas.js';
import type {
  AdminRoomScheduleItem,
  ListRoomSchedulesResponse,
  ScheduleAssigneeSummary,
  ScheduleResponse,
  ScheduleResponseItem,
} from './schedules.types.js';
import {
  buildScheduleUpdatePayload,
  hasOverlappingSchedule,
  logSchedulesDbError,
  parseScheduleAssigneeProfileRow,
  parseScheduleRow,
  resolveEffectiveScheduleState,
} from './schedules.utils.js';

export const SCHEDULE_SELECT_COLUMNS =
  'id, room_id, assigned_to, frequency, window_start, window_end, start_date, is_active, created_at, updated_at' as const;

const SCHEDULE_ASSIGNEE_PROFILE_COLUMNS = 'id, name, role' as const;

export interface SchedulesServiceDependencies {
  supabase: SupabaseClients;
  logger: FastifyBaseLogger;
  timeZone?: string;
  now?: () => Date;
}

export interface SchedulesService {
  listRoomSchedules(
    roomId: string,
    query: ListRoomSchedulesQuery,
  ): Promise<ListRoomSchedulesResponse>;
  createSchedule(
    roomId: string,
    input: CreateScheduleInput,
  ): Promise<ScheduleResponse>;
  updateSchedule(
    scheduleId: string,
    input: UpdateScheduleInput,
  ): Promise<ScheduleResponse>;
  deleteSchedule(scheduleId: string): Promise<void>;
}

export function createSchedulesService(
  deps: SchedulesServiceDependencies,
): SchedulesService {
  const { supabase, logger } = deps;
  const timeZone = deps.timeZone ?? 'UTC';
  const getNow = deps.now ?? (() => new Date());

  async function assertValidStaffProfileById(profileId: string): Promise<string> {
    const { data: profile, error } = await supabase.serviceClient
      .from('profiles')
      .select('id, role')
      .eq('id', profileId)
      .maybeSingle();

    if (error) {
      logSchedulesDbError(logger, 'assertValidStaffProfileById', error, {
        assignedTo: profileId,
      });
      throw new AppError(
        503,
        'Unable to verify assigned staff profile',
        'Service Unavailable',
      );
    }

    if (!profile) {
      throw new AppError(400, 'Assigned staff profile does not exist', 'Bad Request');
    }

    if (profile.role !== 'staff') {
      throw new AppError(
        400,
        'Cleaning schedules can only be assigned to staff accounts',
        'Bad Request',
      );
    }

    return profile.id;
  }

  async function resolveValidStaffAssignee(assignedTo: string): Promise<string> {
    const trimmed = assignedTo.trim();

    if (z.uuid().safeParse(trimmed).success) {
      return assertValidStaffProfileById(trimmed);
    }

    if (trimmed.includes('@')) {
      const authUserId = await findAuthUserIdByEmail(supabase, trimmed, logger);
      if (!authUserId) {
        throw new AppError(
          400,
          'Assigned staff profile does not exist',
          'Bad Request',
        );
      }
      return assertValidStaffProfileById(authUserId);
    }

    const { data: profiles, error } = await supabase.serviceClient
      .from('profiles')
      .select('id, name, role');

    if (error) {
      logSchedulesDbError(logger, 'resolveValidStaffAssignee.byName', error, {});
      throw new AppError(
        503,
        'Unable to verify assigned staff profile',
        'Service Unavailable',
      );
    }

    const normalizedTarget = trimmed.toLowerCase();
    const exactMatches = (profiles ?? []).filter(
      (profile) =>
        typeof profile.name === 'string' &&
        profile.name.trim().toLowerCase() === normalizedTarget,
    );
    const staffMatches = exactMatches.filter((profile) => profile.role === 'staff');

    if (staffMatches.length === 1) {
      return staffMatches[0]!.id;
    }

    if (staffMatches.length > 1) {
      throw new AppError(
        400,
        'Multiple staff accounts match this name. Specify the staff ID or email instead.',
        'Bad Request',
      );
    }

    if (exactMatches.length > 0) {
      throw new AppError(
        400,
        'Cleaning schedules can only be assigned to staff accounts',
        'Bad Request',
      );
    }

    throw new AppError(400, 'Assigned staff profile does not exist', 'Bad Request');
  }

  async function assertNoOverlappingActiveSchedule(params: {
    roomId: string;
    assignedTo: string;
    frequency: ScheduleResponseItem['frequency'];
    windowStart: string;
    windowEnd: string;
    startDate: string;
    excludeScheduleId?: string;
  }): Promise<void> {
    const { data: existingSchedules, error } = await supabase.serviceClient
      .from('cleaning_schedules')
      .select('id, frequency, window_start, window_end, start_date')
      .eq('room_id', params.roomId)
      .eq('assigned_to', params.assignedTo)
      .eq('is_active', true);

    if (error) {
      logSchedulesDbError(logger, 'assertNoOverlappingActiveSchedule', error, {
        roomId: params.roomId,
      });
      throw new AppError(
        503,
        'Unable to validate schedule conflicts',
        'Service Unavailable',
      );
    }

    if (hasOverlappingSchedule(existingSchedules ?? [], params)) {
      throw new AppError(
        409,
        'Schedule overlaps with an existing active schedule for this room and staff member',
        'Conflict',
      );
    }
  }

  async function listRoomSchedules(
    roomId: string,
    query: ListRoomSchedulesQuery,
  ): Promise<ListRoomSchedulesResponse> {
    const { data: room, error: roomError } = await supabase.serviceClient
      .from('rooms')
      .select('id')
      .eq('id', roomId)
      .maybeSingle();

    if (roomError) {
      logSchedulesDbError(logger, 'listRoomSchedules.loadRoom', roomError, {
        roomId,
      });
      throw new AppError(
        503,
        'Unable to verify target room',
        'Service Unavailable',
      );
    }

    if (!room) {
      throw new AppError(404, 'Room not found', 'Not Found');
    }

    const offset = (query.page - 1) * query.limit;

    let dbQuery = supabase.serviceClient
      .from('cleaning_schedules')
      .select(SCHEDULE_SELECT_COLUMNS, { count: 'exact' })
      .eq('room_id', roomId);

    if (query.is_active !== undefined) {
      dbQuery = dbQuery.eq('is_active', query.is_active);
    }

    if (query.assigned_to !== undefined) {
      dbQuery = dbQuery.eq('assigned_to', query.assigned_to);
    }

    const {
      data: rawSchedules,
      error: schedulesError,
      count,
    } = await dbQuery
      .order('is_active', { ascending: false })
      .order('window_start', { ascending: true })
      .order('id', { ascending: true })
      .range(offset, offset + query.limit - 1);

    if (schedulesError) {
      logSchedulesDbError(
        logger,
        'listRoomSchedules.loadSchedules',
        schedulesError,
        {
          roomId,
          page: query.page,
          limit: query.limit,
        },
      );
      throw new AppError(
        503,
        'Unable to load cleaning schedules',
        'Service Unavailable',
      );
    }

    const schedules = (rawSchedules ?? []).map(parseScheduleRow);
    const pagination = buildPaginationMeta(
      query.page,
      query.limit,
      count ?? schedules.length,
    );

    if (schedules.length === 0) {
      return { data: [], pagination };
    }

    const uniqueAssigneeIds = Array.from(
      new Set(schedules.map((schedule) => schedule.assigned_to)),
    );

    const [profilesResult, emailByUserId] = await Promise.all([
      supabase.serviceClient
        .from('profiles')
        .select(SCHEDULE_ASSIGNEE_PROFILE_COLUMNS)
        .in('id', uniqueAssigneeIds),
      listAuthUsersEmailMap(supabase, logger).catch(() => {
        logger.warn(
          { operation: 'listRoomSchedules.loadEmails', roomId },
          'Unable to enrich room schedules with staff emails; continuing without emails',
        );
        return new Map<string, string>();
      }),
    ]);

    if (profilesResult.error) {
      logSchedulesDbError(
        logger,
        'listRoomSchedules.loadAssignees',
        profilesResult.error,
        { roomId },
      );
      throw new AppError(
        503,
        'Unable to load assigned staff details for cleaning schedules',
        'Service Unavailable',
      );
    }

    const assigneeById = new Map<string, ScheduleAssigneeSummary>();
    for (const rawProfile of profilesResult.data ?? []) {
      const profile = parseScheduleAssigneeProfileRow(rawProfile);
      assigneeById.set(profile.id, {
        ...profile,
        email: emailByUserId.get(profile.id) ?? null,
      });
    }

    const data: AdminRoomScheduleItem[] = schedules.map((schedule) => ({
      ...schedule,
      assigned_staff: assigneeById.get(schedule.assigned_to) ?? null,
    }));

    return { data, pagination };
  }

  async function createSchedule(
    roomId: string,
    input: CreateScheduleInput,
  ): Promise<ScheduleResponse> {
    const { data: room, error: roomError } = await supabase.serviceClient
      .from('rooms')
      .select('id, is_active')
      .eq('id', roomId)
      .maybeSingle();

    if (roomError) {
      logSchedulesDbError(logger, 'createSchedule.loadRoom', roomError, { roomId });
      throw new AppError(503, 'Unable to verify target room', 'Service Unavailable');
    }

    if (!room) {
      throw new AppError(404, 'Room not found', 'Not Found');
    }

    if (!room.is_active) {
      throw new AppError(
        400,
        'Cannot create a cleaning schedule for an inactive room',
        'Bad Request',
      );
    }

    const assignedToId = await resolveValidStaffAssignee(input.assigned_to);

    const effectiveStartDate =
      input.start_date ?? getLocalDateTimeParts(getNow(), timeZone).dateKey;

    await assertNoOverlappingActiveSchedule({
      roomId,
      assignedTo: assignedToId,
      frequency: input.frequency,
      windowStart: input.window_start,
      windowEnd: input.window_end,
      startDate: effectiveStartDate,
    });

    const { data: created, error: insertError } = await supabase.serviceClient
      .from('cleaning_schedules')
      .insert({
        room_id: roomId,
        assigned_to: assignedToId,
        frequency: input.frequency,
        window_start: input.window_start,
        window_end: input.window_end,
        start_date: effectiveStartDate,
        is_active: true,
      })
      .select(SCHEDULE_SELECT_COLUMNS)
      .single();

    if (insertError || !created) {
      logSchedulesDbError(
        logger,
        'createSchedule.insert',
        insertError ?? { message: 'Missing inserted row' },
        { roomId },
      );

      if (insertError?.code === '23514') {
        throw new AppError(400, 'Invalid schedule configuration', 'Bad Request');
      }

      throw new AppError(
        503,
        'Unable to create cleaning schedule',
        'Service Unavailable',
      );
    }

    return { schedule: parseScheduleRow(created) };
  }

  async function updateSchedule(
    scheduleId: string,
    input: UpdateScheduleInput,
  ): Promise<ScheduleResponse> {
    const { data: existingRaw, error: loadError } = await supabase.serviceClient
      .from('cleaning_schedules')
      .select(SCHEDULE_SELECT_COLUMNS)
      .eq('id', scheduleId)
      .maybeSingle();

    if (loadError) {
      logSchedulesDbError(logger, 'updateSchedule.load', loadError, { scheduleId });
      throw new AppError(
        503,
        'Unable to load cleaning schedule',
        'Service Unavailable',
      );
    }

    if (!existingRaw) {
      throw new AppError(404, 'Cleaning schedule not found', 'Not Found');
    }

    const existing = parseScheduleRow(existingRaw);
    const initialEffective = resolveEffectiveScheduleState(existing, input);

    const resolvedAssignedTo =
      input.assigned_to !== undefined
        ? await resolveValidStaffAssignee(input.assigned_to)
        : undefined;

    const resolvedInput: UpdateScheduleInput =
      resolvedAssignedTo !== undefined
        ? { ...input, assigned_to: resolvedAssignedTo }
        : input;

    const effective =
      resolvedAssignedTo !== undefined
        ? { ...initialEffective, assignedTo: resolvedAssignedTo }
        : initialEffective;

    if (effective.isActive) {
      await assertNoOverlappingActiveSchedule({
        roomId: existing.room_id,
        assignedTo: effective.assignedTo,
        frequency: effective.frequency,
        windowStart: effective.windowStart,
        windowEnd: effective.windowEnd,
        startDate: effective.startDate,
        excludeScheduleId: existing.id,
      });
    }

    const { data: updated, error: updateError } = await supabase.serviceClient
      .from('cleaning_schedules')
      .update(buildScheduleUpdatePayload(resolvedInput))
      .eq('id', scheduleId)
      .select(SCHEDULE_SELECT_COLUMNS)
      .maybeSingle();

    if (updateError) {
      logSchedulesDbError(logger, 'updateSchedule.update', updateError, {
        scheduleId,
      });

      if (updateError.code === '23514') {
        throw new AppError(400, 'Invalid schedule configuration', 'Bad Request');
      }

      throw new AppError(
        503,
        'Unable to update cleaning schedule',
        'Service Unavailable',
      );
    }

    if (!updated) {
      throw new AppError(404, 'Cleaning schedule not found', 'Not Found');
    }

    return { schedule: parseScheduleRow(updated) };
  }

  async function deleteSchedule(scheduleId: string): Promise<void> {
    const { data: deleted, error: deleteError } = await supabase.serviceClient
      .from('cleaning_schedules')
      .delete()
      .eq('id', scheduleId)
      .select('id')
      .maybeSingle();

    if (deleteError) {
      logSchedulesDbError(logger, 'deleteSchedule.delete', deleteError, {
        scheduleId,
      });

      if (deleteError.code === '23503') {
        throw new AppError(
          409,
          'Cleaning schedule cannot be deleted because it is referenced by other records',
          'Conflict',
        );
      }

      throw new AppError(
        503,
        'Unable to delete cleaning schedule',
        'Service Unavailable',
      );
    }

    if (!deleted) {
      throw new AppError(404, 'Cleaning schedule not found', 'Not Found');
    }
  }

  return {
    listRoomSchedules,
    createSchedule,
    updateSchedule,
    deleteSchedule,
  };
}
