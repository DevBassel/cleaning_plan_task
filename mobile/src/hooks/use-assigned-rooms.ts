import { useCallback, useEffect, useRef, useState } from "react";

import { toApiError } from "@/api/client";
import { roomsApi } from "@/api/rooms.api";
import { sortAssignedRooms } from "@/lib/rooms";
import type { StaffRoomItem } from "@/types/rooms";

export type UseAssignedRoomsResult = {
  rooms: StaffRoomItem[];
  isLoading: boolean;
  isRefreshing: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  retry: () => Promise<void>;
  revalidate: () => Promise<void>;
};

export function useAssignedRooms(): UseAssignedRoomsResult {
  const [rooms, setRooms] = useState<StaffRoomItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const mountedRef = useRef<boolean>(true);
  const requestIdRef = useRef<number>(0);
  const inFlightRef = useRef<boolean>(false);
  const hasLoadedRef = useRef<boolean>(false);
  const roomsCountRef = useRef<number>(0);

  const executeFetch = useCallback(
    async (silentErrorIfLoaded: boolean): Promise<void> => {
      const requestId = requestIdRef.current + 1;
      requestIdRef.current = requestId;
      inFlightRef.current = true;

      try {
        const data = await roomsApi.getAllMyRooms();
        if (!mountedRef.current || requestId !== requestIdRef.current) {
          return;
        }

        const sorted = sortAssignedRooms(data);
        roomsCountRef.current = sorted.length;
        hasLoadedRef.current = true;
        setRooms(sorted);
        setError(null);
      } catch (caughtError) {
        if (!mountedRef.current || requestId !== requestIdRef.current) {
          return;
        }

        // Avoid interrupting the user with an error banner during silent focus
        // revalidation when rooms are already visible on screen.
        if (!silentErrorIfLoaded || roomsCountRef.current === 0) {
          setError(toApiError(caughtError).message);
        }
        hasLoadedRef.current = true;
      } finally {
        if (mountedRef.current && requestId === requestIdRef.current) {
          inFlightRef.current = false;
          setIsLoading(false);
          setIsRefreshing(false);
        }
      }
    },
    [],
  );

  useEffect(() => {
    mountedRef.current = true;
    let cancelled = false;

    const loadInitialRooms = async () => {
      const requestId = requestIdRef.current + 1;
      requestIdRef.current = requestId;
      inFlightRef.current = true;

      try {
        const data = await roomsApi.getAllMyRooms();
        if (
          cancelled ||
          !mountedRef.current ||
          requestId !== requestIdRef.current
        ) {
          return;
        }

        const sorted = sortAssignedRooms(data);
        roomsCountRef.current = sorted.length;
        hasLoadedRef.current = true;
        setRooms(sorted);
        setError(null);
      } catch (caughtError) {
        if (
          cancelled ||
          !mountedRef.current ||
          requestId !== requestIdRef.current
        ) {
          return;
        }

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

    void loadInitialRooms();

    return () => {
      cancelled = true;
      mountedRef.current = false;
    };
  }, []);

  const refresh = useCallback(async () => {
    setIsRefreshing(true);
    setError(null);
    await executeFetch(false);
  }, [executeFetch]);

  const retry = useCallback(async () => {
    if (roomsCountRef.current === 0) {
      setIsLoading(true);
    } else {
      setIsRefreshing(true);
    }
    setError(null);
    await executeFetch(false);
  }, [executeFetch]);

  const revalidate = useCallback(async () => {
    if (!hasLoadedRef.current || inFlightRef.current) {
      return;
    }
    await executeFetch(true);
  }, [executeFetch]);

  return {
    rooms,
    isLoading,
    isRefreshing,
    error,
    refresh,
    retry,
    revalidate,
  };
}
