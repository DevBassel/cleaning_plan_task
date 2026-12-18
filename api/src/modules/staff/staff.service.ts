import type { FastifyBaseLogger } from 'fastify';
import type { SupabaseClients } from '../../config/supabase.js';
import { AppError } from '../../utils/errors.js';
import { buildPaginationMeta } from '../rooms/rooms.utils.js';
import type { ListStaffQuery } from './staff.schemas.js';
import type { ListStaffResponse, StaffListItem } from './staff.types.js';
import {
  filterAndRankStaff,
  listAuthUsersEmailMap,
  logStaffDbError,
  parseStaffProfileRow,
} from './staff.utils.js';

export const STAFF_PROFILE_SELECT_COLUMNS =
  'id, name, role, created_at, updated_at' as const;

export interface StaffServiceDependencies {
  supabase: SupabaseClients;
  logger: FastifyBaseLogger;
}

export interface StaffService {
  listStaff(query: ListStaffQuery): Promise<ListStaffResponse>;
}

export function createStaffService(
  deps: StaffServiceDependencies,
): StaffService {
  const { supabase, logger } = deps;

  async function listStaff(query: ListStaffQuery): Promise<ListStaffResponse> {
    const [profilesResult, emailByUserId] = await Promise.all([
      supabase.serviceClient
        .from('profiles')
        .select(STAFF_PROFILE_SELECT_COLUMNS)
        .eq('role', 'staff')
        .order('name', { ascending: true })
        .order('id', { ascending: true }),
      listAuthUsersEmailMap(supabase, logger),
    ]);

    if (profilesResult.error) {
      logStaffDbError(logger, 'listStaff.loadProfiles', profilesResult.error, {
        page: query.page,
        limit: query.limit,
      });
      throw new AppError(
        503,
        'Unable to load staff accounts',
        'Service Unavailable',
      );
    }

    const staffItems: StaffListItem[] = (profilesResult.data ?? []).map(
      (rawProfile) => {
        const profile = parseStaffProfileRow(rawProfile);
        return {
          ...profile,
          email: emailByUserId.get(profile.id) ?? null,
        };
      },
    );

    const filtered = filterAndRankStaff(staffItems, query.search);
    const offset = (query.page - 1) * query.limit;
    const paged = filtered.slice(offset, offset + query.limit);

    return {
      data: paged,
      pagination: buildPaginationMeta(query.page, query.limit, filtered.length),
    };
  }

  return {
    listStaff,
  };
}
