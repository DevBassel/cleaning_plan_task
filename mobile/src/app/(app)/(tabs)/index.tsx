import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  FlatList,
  RefreshControl,
  StyleSheet,
  View,
  type ListRenderItemInfo,
} from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";

import { useToast } from "@/components/feedback/toast-provider";
import { PendingSyncBanner } from "@/components/pending-sync-banner";
import { RoomCard } from "@/components/rooms/room-card";
import { RoomsEmptyState } from "@/components/rooms/rooms-empty-state";
import { RoomsFilterBar } from "@/components/rooms/rooms-filter-bar";
import { RoomsSkeleton } from "@/components/rooms/rooms-skeleton";
import { ScreenHeader } from "@/components/screen-header";
import { useAssignedRooms } from "@/hooks/use-assigned-rooms";
import { useOfflineSync } from "@/hooks/use-offline-sync";
import { useI18n, type I18nContextValue } from "@/i18n";
import {
  countRoomsByStatus,
  extractFloors,
  filterAssignedRooms,
} from "@/lib/rooms";
import { useTheme } from "@/theme";
import type { RoomStatusFilter, StaffRoomItem } from "@/types/rooms";

function buildHeaderSubtitle(
  isLoading: boolean,
  counts: Record<RoomStatusFilter, number>,
  t: I18nContextValue["t"],
  tp: I18nContextValue["tp"],
): string {
  if (isLoading) {
    return t("rooms.subtitle.default");
  }

  if (counts.all === 0) {
    return t("rooms.subtitle.default");
  }

  const parts: string[] = [tp("rooms.subtitle.count", counts.all)];

  if (counts.overdue > 0) {
    parts.push(t("rooms.subtitle.overdue", { count: counts.overdue }));
  }
  if (counts.due > 0) {
    parts.push(t("rooms.subtitle.due", { count: counts.due }));
  }
  if (counts.overdue === 0 && counts.due === 0 && counts.completed > 0) {
    parts.push(t("rooms.subtitle.allDone"));
  }

  return parts.join(" · ");
}

function ItemSeparator() {
  return <View style={styles.separator} />;
}

export default function RoomsScreen() {
  const { colors } = useTheme();
  const { t, tp, locale } = useI18n();
  const { showError } = useToast();
  const router = useRouter();
  const { pendingCount, syncVersion, syncNow } = useOfflineSync();
  const { rooms, isLoading, isRefreshing, error, refresh, retry, revalidate } =
    useAssignedRooms();

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<RoomStatusFilter>("all");
  const [selectedFloor, setSelectedFloor] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      void revalidate();
      if (pendingCount > 0) {
        void syncNow();
      }
    }, [pendingCount, revalidate, syncNow]),
  );

  // Revalidate assigned room statuses whenever queued offline scans finish syncing.
  const lastSeenSyncVersionRef = useRef(syncVersion);
  useEffect(() => {
    if (syncVersion !== lastSeenSyncVersionRef.current) {
      lastSeenSyncVersionRef.current = syncVersion;
      void revalidate();
    }
  }, [syncVersion, revalidate]);

  const lastShownErrorRef = useRef<string | null>(null);
  useEffect(() => {
    if (!error) {
      lastShownErrorRef.current = null;
      return;
    }
    if (lastShownErrorRef.current === error) {
      return;
    }
    lastShownErrorRef.current = error;
    showError(error, {
      title: t("rooms.errorTitle"),
      action: {
        label: t("common.retry"),
        onPress: () => void retry(),
      },
    });
  }, [error, retry, showError, t]);

  const floors = useMemo(() => extractFloors(rooms), [rooms]);
  const activeFloor =
    selectedFloor !== null && floors.includes(selectedFloor)
      ? selectedFloor
      : null;

  const overallCounts = useMemo(() => countRoomsByStatus(rooms), [rooms]);
  const hasNotDueRooms = overallCounts.not_due > 0;
  const activeStatus: RoomStatusFilter =
    statusFilter === "not_due" && !hasNotDueRooms ? "all" : statusFilter;

  const statusCounts = useMemo(() => {
    const scopedRooms = filterAssignedRooms(rooms, {
      searchQuery,
      status: "all",
      floor: activeFloor,
      locale,
    });
    return countRoomsByStatus(scopedRooms);
  }, [rooms, searchQuery, activeFloor, locale]);

  const filteredRooms = useMemo(
    () =>
      filterAssignedRooms(rooms, {
        searchQuery,
        status: activeStatus,
        floor: activeFloor,
        locale,
      }),
    [rooms, searchQuery, activeStatus, activeFloor, locale],
  );

  const headerSubtitle = useMemo(
    () => buildHeaderSubtitle(isLoading, overallCounts, t, tp),
    [isLoading, overallCounts, t, tp],
  );

  const handleOpenScan = useCallback(() => {
    router.navigate("/scan");
  }, [router]);

  const handleOpenHistory = useCallback(() => {
    router.navigate("/history");
  }, [router]);

  const handleRefreshAll = useCallback(async () => {
    if (pendingCount > 0) {
      await syncNow();
    }
    await refresh();
  }, [pendingCount, refresh, syncNow]);

  const handleClearFilters = useCallback(() => {
    setSearchQuery("");
    setStatusFilter("all");
    setSelectedFloor(null);
  }, []);

  const renderRoomItem = useCallback(
    ({ item }: ListRenderItemInfo<StaffRoomItem>) => (
      <RoomCard room={item} onScanPress={handleOpenScan} />
    ),
    [handleOpenScan],
  );

  const keyExtractor = useCallback((item: StaffRoomItem) => item.id, []);

  return (
    <SafeAreaView
      edges={["top", "left", "right"]}
      style={[styles.safeArea, { backgroundColor: colors.background }]}
    >
      <ScreenHeader title={t("rooms.title")} subtitle={headerSubtitle} />

      <PendingSyncBanner onOpenQueue={handleOpenHistory} />

      {isLoading ? (
        <RoomsSkeleton />
      ) : (
        <View style={styles.content}>
          {rooms.length > 0 ? (
            <RoomsFilterBar
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              selectedStatus={activeStatus}
              onSelectStatus={setStatusFilter}
              statusCounts={statusCounts}
              showNotDueTab={hasNotDueRooms}
              floors={floors}
              selectedFloor={activeFloor}
              onSelectFloor={setSelectedFloor}
            />
          ) : null}

          <FlatList
            data={filteredRooms}
            keyExtractor={keyExtractor}
            renderItem={renderRoomItem}
            ItemSeparatorComponent={ItemSeparator}
            keyboardDismissMode="on-drag"
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={[
              styles.listContent,
              filteredRooms.length === 0 && styles.emptyListContent,
            ]}
            refreshControl={
              <RefreshControl
                refreshing={isRefreshing}
                onRefresh={() => void handleRefreshAll()}
                tintColor={colors.primary}
                colors={[colors.primary]}
                progressBackgroundColor={colors.card}
              />
            }
            ListEmptyComponent={
              error && rooms.length === 0 ? (
                <RoomsEmptyState
                  variant="error"
                  onRetry={() => void retry()}
                />
              ) : rooms.length === 0 ? (
                <RoomsEmptyState
                  variant="no-rooms"
                  onRefresh={() => void refresh()}
                  onScanPress={handleOpenScan}
                />
              ) : (
                <RoomsEmptyState
                  variant="no-results"
                  onClearFilters={handleClearFilters}
                />
              )
            }
          />
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  content: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: 20,
    paddingTop: 4,
    paddingBottom: 24,
  },
  emptyListContent: {
    flexGrow: 1,
  },
  separator: {
    height: 12,
  },
});
