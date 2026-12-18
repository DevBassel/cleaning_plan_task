import { useCallback, useEffect, useRef, useState } from "react";

import { toApiError, type ApiError } from "@/api/client";
import {
  roomsApi,
  type AdminRoomItem,
  type ListRoomSchedulesParams,
  type ListRoomsParams,
  type PaginationMeta,
  type ScheduleRoomItem,
} from "@/api/rooms.api";

export type RoomsResourceState<T> = {
  status: "idle" | "loading" | "success" | "error";
  data: T[];
  pagination: PaginationMeta | null;
  error: ApiError | null;
};

type InternalResourceState<T> = RoomsResourceState<T> & {
  contextKey: string | null;
};

const IDLE_STATE: InternalResourceState<never> = {
  status: "idle",
  data: [],
  pagination: null,
  error: null,
  contextKey: null,
};

function useRoomsResource<T>(
  load: (
    signal: AbortSignal,
  ) => Promise<{ data: T[]; pagination: PaginationMeta }>,
  enabled: boolean,
  resetKey?: string | null,
) {
  const [state, setState] = useState<InternalResourceState<T>>(IDLE_STATE);
  const [retryKey, setRetryKey] = useState(0);
  const prevResetKeyRef = useRef(resetKey);
  const contextKey = resetKey ?? null;

  useEffect(() => {
    if (!enabled) {
      prevResetKeyRef.current = resetKey;
      setState({ ...IDLE_STATE, contextKey: resetKey ?? null });
      return;
    }

    const didContextChange = prevResetKeyRef.current !== resetKey;
    prevResetKeyRef.current = resetKey;

    const controller = new AbortController();
    setState((current) => ({
      status: "loading",
      data: didContextChange ? [] : current.data,
      pagination: didContextChange ? null : current.pagination,
      error: null,
      contextKey: resetKey ?? null,
    }));

    load(controller.signal)
      .then((response) => {
        if (controller.signal.aborted) return;
        setState({
          status: "success",
          data: response.data,
          pagination: response.pagination,
          error: null,
          contextKey: resetKey ?? null,
        });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setState({
          status: "error",
          data: [],
          pagination: null,
          error: toApiError(error),
          contextKey: resetKey ?? null,
        });
      });

    return () => controller.abort();
  }, [enabled, load, resetKey, retryKey]);

  const refresh = useCallback(() => {
    setRetryKey((current) => current + 1);
  }, []);

  // Avoid exposing data loaded for a previous context (e.g. another room) for
  // the single render before the effect resets state for the new context key.
  const visibleState: RoomsResourceState<T> =
    state.contextKey === contextKey
      ? state
      : {
          status: enabled ? "loading" : "idle",
          data: [],
          pagination: null,
          error: null,
        };

  return { state: visibleState, refresh };
}

export function useAdminRooms(params: ListRoomsParams) {
  const page = params.page ?? 1;
  const limit = params.limit ?? 20;
  const search = params.search;
  const floor = params.floor;
  const isActive = params.is_active;

  const load = useCallback(
    (signal: AbortSignal) => {
      const query: ListRoomsParams = { page, limit };
      if (search) {
        query.search = search;
      }
      if (floor) {
        query.floor = floor;
      }
      if (isActive !== undefined) {
        query.is_active = isActive;
      }
      return roomsApi.listRooms(query, signal);
    },
    [page, limit, search, floor, isActive],
  );

  return useRoomsResource<AdminRoomItem>(load, true);
}

export function useAdminRoomSchedules(
  roomId: string | null,
  params: ListRoomSchedulesParams = {},
) {
  const page = params.page ?? 1;
  const limit = params.limit ?? 20;
  const isActive = params.is_active;
  const assignedTo = params.assigned_to;

  const load = useCallback(
    (signal: AbortSignal) => {
      if (!roomId) {
        return Promise.resolve({
          data: [] as ScheduleRoomItem[],
          pagination: { page: 1, limit, total: 0, totalPages: 0 },
        });
      }
      const query: ListRoomSchedulesParams = { page, limit };
      if (isActive !== undefined) {
        query.is_active = isActive;
      }
      if (assignedTo) {
        query.assigned_to = assignedTo;
      }
      return roomsApi.listRoomSchedules(roomId, query, signal);
    },
    [roomId, page, limit, isActive, assignedTo],
  );

  return useRoomsResource<ScheduleRoomItem>(load, Boolean(roomId), roomId);
}
