import { useCallback, useEffect, useRef, useState } from "react";

import { toApiError } from "@/api/client";
import { scansApi } from "@/api/scans.api";
import { buildDateRangeQueryBounds } from "@/lib/scans";
import type { PaginationMeta } from "@/types/rooms";
import type {
  HistoryDateRangeFilter,
  HistoryPhotoFilter,
  ScanWithRoom,
} from "@/types/scans";

const DEFAULT_PAGE_LIMIT = 20;

export type ScanHistoryFilters = {
  dateRange: HistoryDateRangeFilter;
  photoFilter: HistoryPhotoFilter;
  roomId?: string;
};

export type UseScanHistoryResult = {
  scans: ScanWithRoom[];
  pagination: PaginationMeta | null;
  hasMore: boolean;
  isLoading: boolean;
  isRefreshing: boolean;
  isLoadingMore: boolean;
  error: string | null;
  loadMoreError: string | null;
  refresh: () => Promise<void>;
  retry: () => Promise<void>;
  revalidate: () => Promise<void>;
  loadMore: () => Promise<void>;
};

function mergeUniqueScans(
  existing: readonly ScanWithRoom[],
  incoming: readonly ScanWithRoom[],
): ScanWithRoom[] {
  const seen = new Set<string>(existing.map((scan) => scan.id));
  const merged = [...existing];

  for (const scan of incoming) {
    if (!seen.has(scan.id)) {
      seen.add(scan.id);
      merged.push(scan);
    }
  }

  return merged;
}

export function useScanHistory(
  filters: ScanHistoryFilters,
): UseScanHistoryResult {
  const { dateRange, photoFilter, roomId } = filters;

  const [scans, setScans] = useState<ScanWithRoom[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [isLoadingMore, setIsLoadingMore] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);

  const mountedRef = useRef<boolean>(true);
  const requestIdRef = useRef<number>(0);
  const inFlightRef = useRef<boolean>(false);
  const loadingMoreRef = useRef<boolean>(false);
  const hasLoadedRef = useRef<boolean>(false);
  const scansCountRef = useRef<number>(0);
  const paginationRef = useRef<PaginationMeta | null>(null);

  const buildQueryParams = useCallback(
    (page: number) => {
      const { from, to } = buildDateRangeQueryBounds(dateRange);
      const hasPhoto =
        photoFilter === "with_photo"
          ? true
          : photoFilter === "without_photo"
            ? false
            : undefined;

      return {
        page,
        limit: DEFAULT_PAGE_LIMIT,
        ...(roomId ? { room_id: roomId } : {}),
        ...(from ? { from } : {}),
        ...(to ? { to } : {}),
        ...(hasPhoto !== undefined ? { has_photo: hasPhoto } : {}),
      };
    },
    [dateRange, photoFilter, roomId],
  );

  const fetchFirstPage = useCallback(
    async (silentErrorIfLoaded: boolean): Promise<void> => {
      const requestId = requestIdRef.current + 1;
      requestIdRef.current = requestId;
      inFlightRef.current = true;
      loadingMoreRef.current = false;

      try {
        const response = await scansApi.getMyScans(buildQueryParams(1));
        if (!mountedRef.current || requestId !== requestIdRef.current) {
          return;
        }

        scansCountRef.current = response.data.length;
        paginationRef.current = response.pagination;
        hasLoadedRef.current = true;
        setScans(response.data);
        setPagination(response.pagination);
        setError(null);
        setLoadMoreError(null);
      } catch (caughtError) {
        if (!mountedRef.current || requestId !== requestIdRef.current) {
          return;
        }

        if (!silentErrorIfLoaded || scansCountRef.current === 0) {
          setError(toApiError(caughtError).message);
        }
        hasLoadedRef.current = true;
      } finally {
        if (mountedRef.current && requestId === requestIdRef.current) {
          inFlightRef.current = false;
          setIsLoading(false);
          setIsRefreshing(false);
          setIsLoadingMore(false);
        }
      }
    },
    [buildQueryParams],
  );

  useEffect(() => {
    mountedRef.current = true;
    let cancelled = false;

    const loadInitial = async () => {
      const requestId = requestIdRef.current + 1;
      requestIdRef.current = requestId;
      inFlightRef.current = true;
      loadingMoreRef.current = false;

      setIsLoading(true);
      setIsRefreshing(false);
      setIsLoadingMore(false);
      setError(null);
      setLoadMoreError(null);

      try {
        const response = await scansApi.getMyScans(buildQueryParams(1));
        if (
          cancelled ||
          !mountedRef.current ||
          requestId !== requestIdRef.current
        ) {
          return;
        }

        scansCountRef.current = response.data.length;
        paginationRef.current = response.pagination;
        hasLoadedRef.current = true;
        setScans(response.data);
        setPagination(response.pagination);
        setError(null);
      } catch (caughtError) {
        if (
          cancelled ||
          !mountedRef.current ||
          requestId !== requestIdRef.current
        ) {
          return;
        }

        scansCountRef.current = 0;
        paginationRef.current = null;
        setScans([]);
        setPagination(null);
        setError(toApiError(caughtError).message);
        hasLoadedRef.current = true;
      } finally {
        if (
          !cancelled &&
          mountedRef.current &&
          requestId === requestIdRef.current
        ) {
          inFlightRef.current = false;
          setIsLoading(false);
        }
      }
    };

    void loadInitial();

    return () => {
      cancelled = true;
      mountedRef.current = false;
    };
  }, [buildQueryParams]);

  const refresh = useCallback(async () => {
    setIsRefreshing(true);
    setError(null);
    setLoadMoreError(null);
    await fetchFirstPage(false);
  }, [fetchFirstPage]);

  const retry = useCallback(async () => {
    if (scansCountRef.current === 0) {
      setIsLoading(true);
    } else {
      setIsRefreshing(true);
    }
    setError(null);
    setLoadMoreError(null);
    await fetchFirstPage(false);
  }, [fetchFirstPage]);

  const revalidate = useCallback(async () => {
    if (
      !hasLoadedRef.current ||
      inFlightRef.current ||
      loadingMoreRef.current
    ) {
      return;
    }

    // Keep pagination intact if user already scrolled past page 1; only silently
    // refresh page 1 so freshly submitted scans appear immediately.
    if ((paginationRef.current?.page ?? 1) > 1) {
      return;
    }

    await fetchFirstPage(true);
  }, [fetchFirstPage]);

  const loadMore = useCallback(async () => {
    const currentPagination = paginationRef.current;
    if (
      !currentPagination ||
      currentPagination.page >= currentPagination.totalPages ||
      inFlightRef.current ||
      loadingMoreRef.current
    ) {
      return;
    }

    const activeRequestId = requestIdRef.current;
    loadingMoreRef.current = true;
    setIsLoadingMore(true);
    setLoadMoreError(null);

    try {
      const response = await scansApi.getMyScans(
        buildQueryParams(currentPagination.page + 1),
      );
      if (!mountedRef.current || activeRequestId !== requestIdRef.current) {
        return;
      }

      paginationRef.current = response.pagination;
      setPagination(response.pagination);
      setScans((previous) => {
        const merged = mergeUniqueScans(previous, response.data);
        scansCountRef.current = merged.length;
        return merged;
      });
    } catch (caughtError) {
      if (!mountedRef.current || activeRequestId !== requestIdRef.current) {
        return;
      }

      setLoadMoreError(toApiError(caughtError).message);
    } finally {
      if (mountedRef.current && activeRequestId === requestIdRef.current) {
        loadingMoreRef.current = false;
        setIsLoadingMore(false);
      }
    }
  }, [buildQueryParams]);

  const hasMore =
    pagination !== null && pagination.page < pagination.totalPages;

  return {
    scans,
    pagination,
    hasMore,
    isLoading,
    isRefreshing,
    isLoadingMore,
    error,
    loadMoreError,
    refresh,
    retry,
    revalidate,
    loadMore,
  };
}
