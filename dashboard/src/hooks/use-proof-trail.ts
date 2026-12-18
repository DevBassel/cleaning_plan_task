import { useCallback, useEffect, useState } from "react";

import { toApiError, type ApiError } from "@/api/client";
import {
  reportsApi,
  type OverdueReportParams,
  type OverdueReportResponse,
} from "@/api/reports.api";
import type { AdminRoomItem } from "@/api/rooms.api";
import {
  scansApi,
  type ListAdminScansResponse,
  type ListScansParams,
} from "@/api/scans.api";
import { staffApi, type StaffDirectoryEntry } from "@/api/staff.api";
import type { ProofTrailFilters } from "@/lib/proof-trail";

export type ResourceState<T> = {
  status: "idle" | "loading" | "success" | "error";
  data: T | null;
  error: ApiError | null;
};

const IDLE_STATE: ResourceState<never> = {
  status: "idle",
  data: null,
  error: null,
};

export type ProofTrailFilterOptionsData = {
  rooms: AdminRoomItem[];
  staff: StaffDirectoryEntry[];
};

/**
 * Loads filter options (all rooms + observable staff) once for admin users.
 * Reuses staffApi.getAdminStaffDirectory which already aggregates all rooms
 * and observable staff from backend scans & overdue reports.
 */
export function useProofTrailFilterOptions(enabled: boolean) {
  const [state, setState] =
    useState<ResourceState<ProofTrailFilterOptionsData>>(IDLE_STATE);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    if (!enabled) {
      setState(IDLE_STATE);
      return;
    }

    const controller = new AbortController();
    setState((prev) => ({
      status: "loading",
      data: prev.data,
      error: null,
    }));

    staffApi
      .getAdminStaffDirectory(controller.signal)
      .then((directory) => {
        if (controller.signal.aborted) return;
        setState({
          status: "success",
          data: {
            rooms: directory.rooms,
            staff: directory.staff,
          },
          error: null,
        });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setState((prev) => ({
          status: "error",
          data: prev.data,
          error: toApiError(error),
        }));
      });

    return () => controller.abort();
  }, [enabled, retryKey]);

  const refresh = useCallback(() => {
    setRetryKey((current) => current + 1);
  }, []);

  return { state, refresh };
}

/**
 * Loads paginated cleaning audit history via GET /scans.
 */
export function useProofTrailScans(params: {
  filters: ProofTrailFilters;
  page: number;
  limit: number;
  enabled: boolean;
}) {
  const { filters, page, limit, enabled } = params;
  const { roomId, staffId, dateRange } = filters;
  const { from, to } = dateRange;

  const [state, setState] =
    useState<ResourceState<ListAdminScansResponse>>(IDLE_STATE);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    if (!enabled) {
      setState(IDLE_STATE);
      return;
    }

    const controller = new AbortController();
    setState((prev) => ({
      status: "loading",
      data: prev.data,
      error: null,
    }));

    const query: ListScansParams = {
      page,
      limit,
      ...(roomId ? { room_id: roomId } : {}),
      ...(staffId ? { staff_id: staffId } : {}),
      ...(from ? { from } : {}),
      ...(to ? { to } : {}),
    };

    scansApi
      .listScans(query, controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        setState({ status: "success", data, error: null });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setState({ status: "error", data: null, error: toApiError(error) });
      });

    return () => controller.abort();
  }, [enabled, roomId, staffId, from, to, page, limit, retryKey]);

  const refresh = useCallback(() => {
    setRetryKey((current) => current + 1);
  }, []);

  return { state, refresh };
}

/**
 * Loads overdue and missed cleaning records via GET /reports/overdue.
 * Independent of scans pagination so changing table pages does not re-fetch overdue data.
 */
export function useProofTrailOverdue(params: {
  filters: ProofTrailFilters;
  enabled: boolean;
}) {
  const { filters, enabled } = params;
  const { roomId, staffId, dateRange } = filters;
  const { from, to } = dateRange;

  const [state, setState] =
    useState<ResourceState<OverdueReportResponse>>(IDLE_STATE);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    if (!enabled) {
      setState(IDLE_STATE);
      return;
    }

    const controller = new AbortController();
    setState((prev) => ({
      status: "loading",
      data: prev.data,
      error: null,
    }));

    const query: OverdueReportParams = {
      ...(roomId ? { room_id: roomId } : {}),
      ...(staffId ? { staff_id: staffId } : {}),
      ...(from ? { from } : {}),
      ...(to ? { to } : {}),
    };

    reportsApi
      .getOverdueReport(query, controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        setState({ status: "success", data, error: null });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setState({ status: "error", data: null, error: toApiError(error) });
      });

    return () => controller.abort();
  }, [enabled, roomId, staffId, from, to, retryKey]);

  const refresh = useCallback(() => {
    setRetryKey((current) => current + 1);
  }, []);

  return { state, refresh };
}
