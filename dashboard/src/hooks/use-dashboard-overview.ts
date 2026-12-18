import { useCallback, useEffect, useState } from "react";

import {
  getDashboardRangeData,
  getDashboardStaticData,
  type DashboardRangeData,
  type DashboardStaticData,
} from "@/api/dashboard.api";
import { toApiError, type ApiError } from "@/api/client";
import type { DashboardDateRange } from "@/lib/dashboard";
import type { AuthUser } from "@/types/auth";

export type DashboardResourceState<T> = {
  status: "idle" | "loading" | "success" | "error";
  data: T | null;
  error: ApiError | null;
};

const IDLE_STATE: DashboardResourceState<never> = {
  status: "idle",
  data: null,
  error: null,
};

export function useDashboardOverview(
  user: AuthUser | null,
  range: DashboardDateRange,
) {
  const isAdmin = user?.role === "admin";
  const userId = user?.id ?? null;

  const [staticState, setStaticState] = useState<
    DashboardResourceState<DashboardStaticData>
  >(IDLE_STATE);
  const [rangeState, setRangeState] = useState<
    DashboardResourceState<DashboardRangeData>
  >(IDLE_STATE);
  const [staticRetryKey, setStaticRetryKey] = useState(0);
  const [rangeRetryKey, setRangeRetryKey] = useState(0);

  useEffect(() => {
    if (!userId || !isAdmin) {
      setStaticState(IDLE_STATE);
      return;
    }

    const controller = new AbortController();
    setStaticState({ status: "loading", data: null, error: null });

    getDashboardStaticData(controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        setStaticState({ status: "success", data, error: null });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setStaticState({
          status: "error",
          data: null,
          error: toApiError(error),
        });
      });

    return () => controller.abort();
  }, [userId, isAdmin, staticRetryKey]);

  useEffect(() => {
    if (!userId || !isAdmin) {
      setRangeState(IDLE_STATE);
      return;
    }

    const controller = new AbortController();
    setRangeState({ status: "loading", data: null, error: null });

    getDashboardRangeData({
      from: range.from,
      to: range.to,
      signal: controller.signal,
    })
      .then((data) => {
        if (controller.signal.aborted) return;
        setRangeState({ status: "success", data, error: null });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setRangeState({
          status: "error",
          data: null,
          error: toApiError(error),
        });
      });

    return () => controller.abort();
  }, [userId, isAdmin, range.from, range.to, rangeRetryKey]);

  const retryStatic = useCallback(() => {
    setStaticRetryKey((current) => current + 1);
  }, []);

  const retryRange = useCallback(() => {
    setRangeRetryKey((current) => current + 1);
  }, []);

  return {
    staticState,
    rangeState,
    retryStatic,
    retryRange,
  };
}
