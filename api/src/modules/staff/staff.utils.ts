import type { FastifyBaseLogger } from 'fastify';
import type { SupabaseClients } from '../../config/supabase.js';
import { AppError } from '../../utils/errors.js';
import {
  staffProfileRowSchema,
  type StaffProfileRow,
} from './staff.schemas.js';
import type { StaffListItem } from './staff.types.js';

const AUTH_USERS_PER_PAGE = 200;
const MAX_AUTH_USER_PAGES = 50;

export function logStaffDbError(
  logger: FastifyBaseLogger,
  operation: string,
  error: { code?: string; status?: number },
  meta: Record<string, string | number> = {},
): void {
  logger.error(
    {
      operation,
      dbCode: error.code,
      status: error.status,
      ...meta,
    },
    'Error in staff service',
  );
}

export function parseStaffProfileRow(raw: unknown): StaffProfileRow {
  const parsed = staffProfileRowSchema.safeParse(raw);
  if (!parsed.success) {
    throw new AppError(
      500,
      'Failed to parse staff profile record',
      'Internal Server Error',
    );
  }
  return parsed.data;
}

export async function listAuthUsersEmailMap(
  supabase: SupabaseClients,
  logger: FastifyBaseLogger,
): Promise<Map<string, string>> {
  const emailByUserId = new Map<string, string>();

  for (let page = 1; page <= MAX_AUTH_USER_PAGES; page += 1) {
    const { data, error } = await supabase.serviceClient.auth.admin.listUsers({
      page,
      perPage: AUTH_USERS_PER_PAGE,
    });

    if (error) {
      logStaffDbError(logger, 'listAuthUsersEmailMap', error, { page });
      throw new AppError(
        503,
        'Unable to load staff accounts',
        'Service Unavailable',
      );
    }

    const users = data?.users ?? [];
    for (const user of users) {
      if (typeof user.id === 'string' && typeof user.email === 'string') {
        const trimmedEmail = user.email.trim();
        if (trimmedEmail.length > 0) {
          emailByUserId.set(user.id, trimmedEmail);
        }
      }
    }

    if (users.length < AUTH_USERS_PER_PAGE) {
      break;
    }
  }

  return emailByUserId;
}

export async function findAuthUserIdByEmail(
  supabase: SupabaseClients,
  email: string,
  logger: FastifyBaseLogger,
): Promise<string | null> {
  const normalizedTarget = email.trim().toLowerCase();

  for (let page = 1; page <= MAX_AUTH_USER_PAGES; page += 1) {
    const { data, error } = await supabase.serviceClient.auth.admin.listUsers({
      page,
      perPage: AUTH_USERS_PER_PAGE,
    });

    if (error) {
      logStaffDbError(logger, 'findAuthUserIdByEmail', error, { page });
      throw new AppError(
        503,
        'Unable to verify assigned staff profile',
        'Service Unavailable',
      );
    }

    const users = data?.users ?? [];
    for (const user of users) {
      if (
        typeof user.id === 'string' &&
        typeof user.email === 'string' &&
        user.email.trim().toLowerCase() === normalizedTarget
      ) {
        return user.id;
      }
    }

    if (users.length < AUTH_USERS_PER_PAGE) {
      break;
    }
  }

  return null;
}

function getSearchMatchRank(item: StaffListItem, needle: string): number {
  const idLower = item.id.toLowerCase();
  const nameLower = item.name.toLowerCase();
  const emailLower = item.email?.toLowerCase() ?? '';

  if (idLower === needle || emailLower === needle || nameLower === needle) {
    return 0;
  }
  if (
    nameLower.startsWith(needle) ||
    emailLower.startsWith(needle) ||
    idLower.startsWith(needle)
  ) {
    return 1;
  }
  return 2;
}

export function filterAndRankStaff(
  items: readonly StaffListItem[],
  search: string | undefined,
): StaffListItem[] {
  if (!search) {
    return [...items];
  }

  const needle = search.trim().toLowerCase();
  if (!needle) {
    return [...items];
  }

  const matched = items.filter((item) => {
    const idMatches = item.id.toLowerCase().includes(needle);
    const nameMatches = item.name.toLowerCase().includes(needle);
    const emailMatches =
      item.email !== null && item.email.toLowerCase().includes(needle);
    return idMatches || nameMatches || emailMatches;
  });

  return matched.sort((a, b) => {
    const rankDiff =
      getSearchMatchRank(a, needle) - getSearchMatchRank(b, needle);
    if (rankDiff !== 0) {
      return rankDiff;
    }
    const nameDiff = a.name.localeCompare(b.name);
    return nameDiff !== 0 ? nameDiff : a.id.localeCompare(b.id);
  });
}
