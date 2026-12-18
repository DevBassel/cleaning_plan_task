import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
  type ListRenderItemInfo,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";

import { useToast } from "@/components/feedback/toast-provider";
import { HistoryEmptyState } from "@/components/history/history-empty-state";
import { HistoryFilterBar } from "@/components/history/history-filter-bar";
import { HistoryPhotoPreviewModal } from "@/components/history/history-photo-preview-modal";
import { HistoryScanCard } from "@/components/history/history-scan-card";
import { HistorySkeleton } from "@/components/history/history-skeleton";
import { PendingScanCard } from "@/components/history/pending-scan-card";
import { PendingSyncBanner } from "@/components/pending-sync-banner";
import { ScreenHeader } from "@/components/screen-header";
import { useOfflineSync } from "@/hooks/use-offline-sync";
import { useScanHistory } from "@/hooks/use-scan-history";
import { useI18n, type I18nContextValue } from "@/i18n";
import { radius, useTheme } from "@/theme";
import type {
  HistoryDateRangeFilter,
  HistoryPhotoFilter,
  ScanWithRoom,
} from "@/types/scans";

function buildHeaderSubtitle(
  isLoading: boolean,
  total: number | undefined,
  hasActiveFilters: boolean,
  pendingCount: number,
  t: I18nContextValue["t"],
  tp: I18nContextValue["tp"],
): string {
  const pendingSuffix =
    pendingCount > 0
      ? t("history.subtitle.pendingSuffix", { count: pendingCount })
      : "";

  if (isLoading || total === undefined) {
    return `${t("history.subtitle.completed")}${pendingSuffix}`;
  }

  if (total === 0) {
    if (pendingCount > 0) {
      return tp("history.subtitle.pending", pendingCount);
    }
    return hasActiveFilters
      ? t("history.subtitle.noneMatching")
      : t("history.subtitle.completed");
  }

  const base = hasActiveFilters
    ? tp("history.subtitle.matching", total)
    : tp("history.subtitle.completedCount", total);
  return `${base}${pendingSuffix}`;
}

function ItemSeparator() {
  return <View style={styles.separator} />;
}

export default function HistoryScreen() {
  const { colors } = useTheme();
  const { t, tp } = useI18n();
  const { showError } = useToast();
  const router = useRouter();
  const {
    queuedScans,
    pendingCount,
    isSyncing,
    syncVersion,
    syncNow,
    retryQueuedScan,
    removeQueuedScan,
  } = useOfflineSync();

  const [dateRange, setDateRange] = useState<HistoryDateRangeFilter>("all");
  const [photoFilter, setPhotoFilter] = useState<HistoryPhotoFilter>("all");
  const [previewScan, setPreviewScan] = useState<ScanWithRoom | null>(null);

  const hasActiveFilters = dateRange !== "all" || photoFilter !== "all";

  const {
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
  } = useScanHistory({ dateRange, photoFilter });

  useFocusEffect(
    useCallback(() => {
      void revalidate();
      if (pendingCount > 0) {
        void syncNow();
      }
    }, [pendingCount, revalidate, syncNow]),
  );

  // Automatically refresh server history as soon as any queued offline scans sync.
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
      title: t("historyEmpty.errorTitle"),
      action: {
        label: t("common.retry"),
        onPress: () => void retry(),
      },
    });
  }, [error, retry, showError, t]);

  const lastShownLoadMoreErrorRef = useRef<string | null>(null);
  useEffect(() => {
    if (!loadMoreError) {
      lastShownLoadMoreErrorRef.current = null;
      return;
    }
    if (lastShownLoadMoreErrorRef.current === loadMoreError) {
      return;
    }
    lastShownLoadMoreErrorRef.current = loadMoreError;
    showError(loadMoreError, {
      action: {
        label: t("common.retry"),
        onPress: () => void loadMore(),
      },
    });
  }, [loadMoreError, loadMore, showError, t]);

  const headerSubtitle = useMemo(
    () =>
      buildHeaderSubtitle(
        isLoading,
        pagination?.total,
        hasActiveFilters,
        pendingCount,
        t,
        tp,
      ),
    [isLoading, pagination?.total, hasActiveFilters, pendingCount, t, tp],
  );

  const handleOpenScan = useCallback(() => {
    router.navigate("/scan");
  }, [router]);

  const handleClearFilters = useCallback(() => {
    setDateRange("all");
    setPhotoFilter("all");
  }, []);

  const handleRefreshAll = useCallback(async () => {
    if (pendingCount > 0) {
      await syncNow();
    }
    await refresh();
  }, [pendingCount, refresh, syncNow]);

  const handleDiscardQueuedScan = useCallback(
    (scanId: string) => {
      Alert.alert(t("history.discardTitle"), t("history.discardMessage"), [
        { text: t("common.cancel"), style: "cancel" },
        {
          text: t("common.remove"),
          style: "destructive",
          onPress: () => void removeQueuedScan(scanId),
        },
      ]);
    },
    [removeQueuedScan, t],
  );

  const handleEndReached = useCallback(() => {
    if (hasMore && !isLoadingMore && !loadMoreError) {
      void loadMore();
    }
  }, [hasMore, isLoadingMore, loadMoreError, loadMore]);

  const renderScanItem = useCallback(
    ({ item }: ListRenderItemInfo<ScanWithRoom>) => (
      <HistoryScanCard scan={item} onPreviewPhoto={setPreviewScan} />
    ),
    [],
  );

  const keyExtractor = useCallback((item: ScanWithRoom) => item.id, []);

  const listHeader = useMemo(() => {
    if (queuedScans.length === 0) {
      return undefined;
    }

    return (
      <View style={styles.queuedSection}>
        <View style={styles.queuedSectionHeader}>
          <View style={styles.queuedSectionTitleRow}>
            <Text
              style={[
                styles.queuedSectionTitle,
                { color: colors.foreground },
              ]}
            >
              {t("history.offlineQueue")}
            </Text>
            <View
              style={[
                styles.queuedCountPill,
                {
                  backgroundColor: colors.warningSurface,
                  borderColor: colors.warningBorder,
                },
              ]}
            >
              <Text
                style={[
                  styles.queuedCountText,
                  { color: colors.warningForeground },
                ]}
              >
                {tp("history.pendingCount", queuedScans.length)}
              </Text>
            </View>
          </View>

          <Pressable
            onPress={() => void syncNow({ includeFailed: true })}
            disabled={isSyncing}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={t("history.syncAllA11y")}
            style={({ pressed }) => [
              styles.syncAllButton,
              {
                backgroundColor: colors.card,
                borderColor: colors.border,
                opacity: pressed || isSyncing ? 0.65 : 1,
              },
            ]}
          >
            {isSyncing ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : (
              <Ionicons
                name="sync-outline"
                size={14}
                color={colors.foreground}
              />
            )}
            <Text
              style={[
                styles.syncAllButtonText,
                { color: colors.foreground },
              ]}
            >
              {isSyncing ? t("common.syncing") : t("history.syncAll")}
            </Text>
          </Pressable>
        </View>

        <View style={styles.queuedCardsList}>
          {queuedScans.map((item) => (
            <PendingScanCard
              key={item.scan_id}
              queuedScan={item}
              isGlobalSyncing={isSyncing}
              onRetry={(scanId) => void retryQueuedScan(scanId)}
              onDiscard={handleDiscardQueuedScan}
            />
          ))}
        </View>

        {scans.length > 0 ? (
          <Text
            style={[
              styles.syncedSectionLabel,
              { color: colors.mutedForeground },
            ]}
          >
            {t("history.syncedHistory")}
          </Text>
        ) : null}
      </View>
    );
  }, [
    queuedScans,
    colors,
    isSyncing,
    scans.length,
    syncNow,
    retryQueuedScan,
    handleDiscardQueuedScan,
    t,
    tp,
  ]);

  const listFooter = useMemo(() => {
    if (scans.length === 0) {
      return undefined;
    }

    if (isLoadingMore) {
      return (
        <View style={styles.footerLoader}>
          <ActivityIndicator size="small" color={colors.primary} />
          <Text style={[styles.footerText, { color: colors.mutedForeground }]}>
            {t("history.loadingMore")}
          </Text>
        </View>
      );
    }

    if (hasMore) {
      return (
        <Pressable
          onPress={() => void loadMore()}
          accessibilityRole="button"
          accessibilityLabel={t("history.loadMoreA11y")}
          style={({ pressed }) => [
            styles.loadMoreButton,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
              opacity: pressed ? 0.82 : 1,
            },
          ]}
        >
          <Text
            style={[styles.loadMoreButtonText, { color: colors.foreground }]}
          >
            {t("history.loadMore")}
          </Text>
        </Pressable>
      );
    }

    return undefined;
  }, [
    scans.length,
    isLoadingMore,
    hasMore,
    colors,
    loadMore,
    t,
  ]);

  return (
    <SafeAreaView
      edges={["top", "left", "right"]}
      style={[styles.safeArea, { backgroundColor: colors.background }]}
    >
      <ScreenHeader title={t("history.title")} subtitle={headerSubtitle} />

      <PendingSyncBanner />

      <HistoryFilterBar
        dateRange={dateRange}
        onSelectDateRange={setDateRange}
        photoFilter={photoFilter}
        onSelectPhotoFilter={setPhotoFilter}
      />

      {isLoading ? (
        <HistorySkeleton />
      ) : (
        <View style={styles.content}>
          <FlatList
            data={scans}
            keyExtractor={keyExtractor}
            renderItem={renderScanItem}
            ItemSeparatorComponent={ItemSeparator}
            showsVerticalScrollIndicator={false}
            onEndReached={handleEndReached}
            onEndReachedThreshold={0.4}
            ListHeaderComponent={listHeader}
            ListFooterComponent={listFooter}
            contentContainerStyle={[
              styles.listContent,
              scans.length === 0 &&
                queuedScans.length === 0 &&
                styles.emptyListContent,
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
              queuedScans.length > 0 ? undefined : error &&
                scans.length === 0 ? (
                <HistoryEmptyState
                  variant="error"
                  onRetry={() => void retry()}
                />
              ) : hasActiveFilters ? (
                <HistoryEmptyState
                  variant="no-results"
                  onClearFilters={handleClearFilters}
                />
              ) : (
                <HistoryEmptyState
                  variant="no-scans"
                  onScanPress={handleOpenScan}
                  onRefresh={() => void handleRefreshAll()}
                />
              )
            }
          />
        </View>
      )}

      <HistoryPhotoPreviewModal
        scan={previewScan}
        onClose={() => setPreviewScan(null)}
      />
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
  queuedSection: {
    marginBottom: 16,
    gap: 12,
  },
  queuedSectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  queuedSectionTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  queuedSectionTitle: {
    fontSize: 15,
    fontWeight: "700",
  },
  queuedCountPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.full,
    borderWidth: 1,
  },
  queuedCountText: {
    fontSize: 11,
    fontWeight: "700",
  },
  syncAllButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  syncAllButtonText: {
    fontSize: 12,
    fontWeight: "600",
  },
  queuedCardsList: {
    gap: 12,
  },
  syncedSectionLabel: {
    fontSize: 12,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.4,
    marginTop: 4,
  },
  footerLoader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 18,
  },
  footerText: {
    fontSize: 13,
    fontWeight: "500",
  },
  loadMoreButton: {
    marginTop: 14,
    height: 42,
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  loadMoreButtonText: {
    fontSize: 13,
    fontWeight: "600",
  },
});
