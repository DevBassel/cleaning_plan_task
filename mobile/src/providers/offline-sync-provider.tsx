import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from "react";
import { AppState, Platform } from "react-native";

import { toApiError } from "@/api/client";
import { scansApi } from "@/api/scans.api";
import { useAuth } from "@/hooks/use-auth";
import {
  deleteQueuedPhotoFile,
  persistQueuedPhoto,
  readOfflineScanQueue,
  writeOfflineScanQueue,
} from "@/lib/offline-scan-queue";
import {
  AUTO_SYNC_INTERVAL_MS,
  createEmptySyncSummary,
  createQueuedScanEntry,
  getInitialOnlineState,
  getSyncCandidates,
  getUserQueueItems,
  hasPendingQueuedScan,
  isWebBrowserOffline,
  sortNewestFirst,
  syncOfflineQueue,
} from "@/lib/offline-sync-utils";
import {
  OfflineSyncContext,
  type EnqueueOfflineScanInput,
  type OfflineSyncContextValue,
  type SyncRunSummary,
} from "@/providers/offline-sync-context";
import type { QueuedOfflineScan } from "@/types/scans";

export function OfflineSyncProvider({ children }: PropsWithChildren) {
  const { user, isAuthenticated } = useAuth();
  const activeUserId = isAuthenticated && user ? user.id : null;

  const [allQueuedScans, setAllQueuedScans] = useState<QueuedOfflineScan[]>([]);
  const [isHydrated, setIsHydrated] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isOnline, setIsOnline] = useState<boolean>(getInitialOnlineState);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [syncVersion, setSyncVersion] = useState<number>(0);

  const queueRef = useRef<QueuedOfflineScan[]>([]);
  const activeUserIdRef = useRef<string | null>(activeUserId);
  const isSyncingRef = useRef<boolean>(false);
  const mountedRef = useRef<boolean>(true);
  const writeChainRef = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    activeUserIdRef.current = activeUserId;
  }, [activeUserId]);

  const commitQueue = useCallback(
    async (
      updater: (current: QueuedOfflineScan[]) => QueuedOfflineScan[],
    ): Promise<QueuedOfflineScan[]> => {
      const nextQueue = sortNewestFirst(updater(queueRef.current));
      queueRef.current = nextQueue;
      if (mountedRef.current) {
        setAllQueuedScans(nextQueue);
      }

      const writeTask = writeChainRef.current.then(async () => {
        try {
          await writeOfflineScanQueue(queueRef.current);
        } catch {
          // Keep in-memory queue intact even if disk write transiently fails.
        }
      });
      writeChainRef.current = writeTask;
      await writeTask;
      return nextQueue;
    },
    [],
  );

  // Hydrate persisted offline queue on startup
  useEffect(() => {
    mountedRef.current = true;
    let cancelled = false;

    const hydrate = async () => {
      const loaded = sortNewestFirst(await readOfflineScanQueue());
      if (cancelled || !mountedRef.current) {
        return;
      }
      queueRef.current = loaded;
      setAllQueuedScans(loaded);
      setIsHydrated(true);
    };

    void hydrate();

    return () => {
      cancelled = true;
      mountedRef.current = false;
    };
  }, []);

  const syncNow = useCallback(
    async (options?: { includeFailed?: boolean }): Promise<SyncRunSummary> => {
      const userId = activeUserIdRef.current;
      const includeFailed = options?.includeFailed ?? false;

      if (!userId || isSyncingRef.current) {
        return createEmptySyncSummary(queueRef.current, userId);
      }

      const candidates = getSyncCandidates(
        queueRef.current,
        userId,
        includeFailed,
      );

      if (candidates.length === 0) {
        return createEmptySyncSummary(queueRef.current, userId);
      }

      isSyncingRef.current = true;
      if (mountedRef.current) {
        setIsSyncing(true);
      }

      try {
        const { summary, anySynced } = await syncOfflineQueue({
          userId,
          candidates,
          getQueue: () => queueRef.current,
          commitQueue,
          setOnline: (online) => {
            if (mountedRef.current) {
              setIsOnline(online);
            }
          },
        });

        if (anySynced && mountedRef.current) {
          setLastSyncedAt(new Date().toISOString());
          setSyncVersion((prev) => prev + 1);
        }

        return summary;
      } finally {
        isSyncingRef.current = false;
        if (mountedRef.current) {
          setIsSyncing(false);
        }
      }
    },
    [commitQueue],
  );

  const enqueueScan = useCallback(
    async (
      input: EnqueueOfflineScanInput,
    ): Promise<QueuedOfflineScan | null> => {
      const userId = activeUserIdRef.current;
      if (!userId) {
        return null;
      }

      if (input.last_error_status_code === 0 && mountedRef.current) {
        setIsOnline(false);
      }

      const persistedPhoto = input.photo
        ? await persistQueuedPhoto(input.scan_id, input.photo)
        : null;

      const nowIso = new Date().toISOString();
      const existing = queueRef.current.find(
        (item) => item.scan_id === input.scan_id,
      );

      const entry = createQueuedScanEntry({
        input,
        userId,
        existing,
        persistedPhoto,
        nowIso,
      });

      await commitQueue((current) => [
        ...current.filter((item) => item.scan_id !== entry.scan_id),
        entry,
      ]);

      return entry;
    },
    [commitQueue],
  );

  const retryQueuedScan = useCallback(
    async (scanId: string): Promise<void> => {
      const nowIso = new Date().toISOString();
      await commitQueue((current) =>
        current.map((item) =>
          item.scan_id === scanId
            ? {
                ...item,
                status: "pending",
                last_error: null,
                last_error_status_code: null,
                updated_at: nowIso,
              }
            : item,
        ),
      );

      await syncNow();
    },
    [commitQueue, syncNow],
  );

  const removeQueuedScan = useCallback(
    async (scanId: string): Promise<void> => {
      const target = queueRef.current.find((item) => item.scan_id === scanId);
      if (target) {
        deleteQueuedPhotoFile(target.photo);
      }
      await commitQueue((current) =>
        current.filter((item) => item.scan_id !== scanId),
      );
    },
    [commitQueue],
  );

  const queuedScans = useMemo(
    () => getUserQueueItems(allQueuedScans, activeUserId),
    [allQueuedScans, activeUserId],
  );

  const pendingCount = useMemo(
    () =>
      queuedScans.filter(
        (item) => item.status === "pending" || item.status === "syncing",
      ).length,
    [queuedScans],
  );

  const failedCount = useMemo(
    () => queuedScans.filter((item) => item.status === "failed").length,
    [queuedScans],
  );

  const totalQueuedCount = queuedScans.length;

  // Trigger an automatic sync once hydrated if the user has pending scans.
  useEffect(() => {
    if (!isHydrated || !activeUserId || pendingCount === 0) {
      return;
    }

    const probeAndSync = async () => {
      if (isSyncingRef.current) {
        return;
      }

      if (isWebBrowserOffline()) {
        setIsOnline(false);
        return;
      }

      try {
        await scansApi.pingHealth();
        if (!mountedRef.current) return;
        setIsOnline(true);
        await syncNow();
      } catch (error) {
        if (!mountedRef.current) return;
        const apiError = toApiError(error);
        if (apiError.statusCode === 0) {
          setIsOnline(false);
        }
      }
    };

    // Check immediately if we think we're online, and poll gently while pending items remain.
    const intervalId = setInterval(() => {
      void probeAndSync();
    }, AUTO_SYNC_INTERVAL_MS);

    return () => {
      clearInterval(intervalId);
    };
  }, [isHydrated, activeUserId, pendingCount, syncNow]);

  // Initial sync on hydration / sign-in when pending scans already exist from a prior session.
  const hasTriggeredInitialSyncRef = useRef<string | null>(null);
  useEffect(() => {
    if (!isHydrated || !activeUserId) {
      hasTriggeredInitialSyncRef.current = null;
      return;
    }

    if (hasTriggeredInitialSyncRef.current === activeUserId) {
      return;
    }
    hasTriggeredInitialSyncRef.current = activeUserId;

    if (hasPendingQueuedScan(queueRef.current, activeUserId)) {
      void syncNow();
    }
  }, [isHydrated, activeUserId, syncNow]);

  // Auto-sync whenever the app returns to the foreground.
  useEffect(() => {
    let previousState: string = AppState.currentState ?? "active";

    const subscription = AppState.addEventListener("change", (nextState) => {
      const becameActive =
        previousState !== "active" && nextState === "active";
      previousState = nextState;

      const userId = activeUserIdRef.current;
      if (!becameActive || !userId) {
        return;
      }

      if (hasPendingQueuedScan(queueRef.current, userId)) {
        void syncNow();
      }
    });

    return () => {
      subscription.remove();
    };
  }, [syncNow]);

  // Web browser online/offline listeners for instant auto-sync on web.
  useEffect(() => {
    if (Platform.OS !== "web" || typeof window === "undefined") {
      return;
    }

    const handleOnline = () => {
      setIsOnline(true);
      void syncNow();
    };

    const handleOffline = () => {
      setIsOnline(false);
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [syncNow]);

  const value = useMemo<OfflineSyncContextValue>(
    () => ({
      queuedScans,
      pendingCount,
      failedCount,
      totalQueuedCount,
      isHydrated,
      isSyncing,
      isOnline,
      lastSyncedAt,
      syncVersion,
      enqueueScan,
      syncNow,
      retryQueuedScan,
      removeQueuedScan,
    }),
    [
      queuedScans,
      pendingCount,
      failedCount,
      totalQueuedCount,
      isHydrated,
      isSyncing,
      isOnline,
      lastSyncedAt,
      syncVersion,
      enqueueScan,
      syncNow,
      retryQueuedScan,
      removeQueuedScan,
    ],
  );

  return (
    <OfflineSyncContext.Provider value={value}>
      {children}
    </OfflineSyncContext.Provider>
  );
}
