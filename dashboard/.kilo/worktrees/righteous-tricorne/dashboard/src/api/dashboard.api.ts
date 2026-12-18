import { reportsApi, type OverdueReportSummary } from "./reports.api";
import { roomsApi, type PaginationMeta } from "./rooms.api";
import { scansApi } from "./scans.api";
import {
  buildDailyActivity,
  mapAdminScanItem,
  type DailyActivityPoint,
  type DashboardScanItem,
} from "@/lib/dashboard";

const PAGE_LIMIT = 100;

export type DashboardStaticData = {
  roomCount: number;
};

export type DashboardRangeData = {
  completedCount: number;
  recentScans: DashboardScanItem[];
  daily: DailyActivityPoint[];
  overdueSummary: OverdueReportSummary;
};

async function fetchRemainingPages<TPage extends { pagination: PaginationMeta }>(
  firstPage: TPage,
  fetchPage: (page: number) => Promise<TPage>,
): Promise<TPage[]> {
  const { totalPages } = firstPage.pagination;
  if (totalPages <= 1) {
    return [];
  }

  const pageNumbers = Array.from(
    { length: totalPages - 1 },
    (_, index) => index + 2,
  );
  return Promise.all(pageNumbers.map((page) => fetchPage(page)));
}

async function fetchAllAdminScans(
  from: string,
  to: string,
  signal: AbortSignal,
) {
  const firstPage = await scansApi.listScans(
    { page: 1, limit: PAGE_LIMIT, from, to },
    signal,
  );
  const remainingPages = await fetchRemainingPages(firstPage, (page) =>
    scansApi.listScans({ page, limit: PAGE_LIMIT, from, to }, signal),
  );

  return {
    items: [firstPage, ...remainingPages].flatMap((page) => page.data),
    total: firstPage.pagination.total,
  };
}

export async function getDashboardStaticData(
  signal: AbortSignal,
): Promise<DashboardStaticData> {
  const response = await roomsApi.listRooms({ page: 1, limit: 1 }, signal);
  return {
    roomCount: response.pagination.total,
  };
}

export async function getDashboardRangeData(params: {
  from: string;
  to: string;
  signal: AbortSignal;
}): Promise<DashboardRangeData> {
  const { from, to, signal } = params;

  const [scansResult, overdueReport] = await Promise.all([
    fetchAllAdminScans(from, to, signal),
    reportsApi.getOverdueReport({ from, to }, signal),
  ]);

  const mappedScans = scansResult.items.map(mapAdminScanItem);
  const daily = buildDailyActivity(
    mappedScans,
    overdueReport.data,
    from,
    to,
    overdueReport.filters.time_zone,
  );

  return {
    completedCount: scansResult.total,
    recentScans: mappedScans.slice(0, 5),
    daily,
    overdueSummary: overdueReport.summary,
  };
}
