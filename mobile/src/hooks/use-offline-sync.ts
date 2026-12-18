import { useContext } from "react";

import {
  OfflineSyncContext,
  type OfflineSyncContextValue,
} from "@/providers/offline-sync-context";

export function useOfflineSync(): OfflineSyncContextValue {
  const context = useContext(OfflineSyncContext);
  if (!context) {
    throw new Error("useOfflineSync must be used within an OfflineSyncProvider");
  }
  return context;
}
