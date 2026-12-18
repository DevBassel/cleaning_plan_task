import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { useOfflineSync } from "@/hooks/use-offline-sync";
import { useI18n } from "@/i18n";
import { radius, useTheme } from "@/theme";

type PendingSyncBannerProps = {
  /** Optional tap handler (e.g. navigate to History to inspect queued scans). */
  onOpenQueue?: () => void;
};

export function PendingSyncBanner({ onOpenQueue }: PendingSyncBannerProps) {
  const { colors } = useTheme();
  const { t, tp, isRTL } = useI18n();
  const { pendingCount, failedCount, isSyncing, isOnline, syncNow } =
    useOfflineSync();

  const total = pendingCount + failedCount;
  if (total === 0) {
    return null;
  }

  const hasOnlyFailures = pendingCount === 0 && failedCount > 0;
  const surfaceColor = hasOnlyFailures
    ? colors.destructiveSurface
    : colors.warningSurface;
  const borderColor = hasOnlyFailures
    ? colors.destructiveBorder
    : colors.warningBorder;
  const accentColor = hasOnlyFailures
    ? colors.destructive
    : colors.warningForeground;
  const iconColor = hasOnlyFailures ? colors.destructive : colors.warning;

  const badgeLabel = isSyncing
    ? t("common.syncing")
    : hasOnlyFailures
      ? tp("syncBanner.issue", failedCount)
      : tp("syncBanner.pending", pendingCount);

  const description = isSyncing
    ? t("syncBanner.descSyncing")
    : hasOnlyFailures
      ? t("syncBanner.descFailed")
      : isOnline
        ? t("syncBanner.descOnline")
        : t("syncBanner.descOffline");

  return (
    <View style={styles.wrapper}>
      <Pressable
        onPress={onOpenQueue}
        disabled={!onOpenQueue}
        accessibilityRole={onOpenQueue ? "button" : "summary"}
        accessibilityLabel={`${badgeLabel}. ${description}`}
        style={({ pressed }) => [
          styles.banner,
          {
            backgroundColor: surfaceColor,
            borderColor,
            opacity: onOpenQueue && pressed ? 0.88 : 1,
          },
        ]}
      >
        <View style={styles.left}>
          <View
            style={[
              styles.badgePill,
              {
                backgroundColor: colors.card,
                borderColor,
              },
            ]}
          >
            {isSyncing ? (
              <ActivityIndicator size="small" color={iconColor} />
            ) : (
              <Ionicons
                name={
                  hasOnlyFailures
                    ? "alert-circle-outline"
                    : "cloud-offline-outline"
                }
                size={14}
                color={iconColor}
              />
            )}
            <Text style={[styles.badgeText, { color: accentColor }]}>
              {badgeLabel}
            </Text>
          </View>

          <Text
            numberOfLines={2}
            style={[styles.description, { color: accentColor }]}
          >
            {description}
          </Text>
        </View>

        {!hasOnlyFailures ? (
          <Pressable
            onPress={() => void syncNow()}
            disabled={isSyncing}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={t("syncBanner.syncNowA11y")}
            style={({ pressed }) => [
              styles.syncButton,
              {
                backgroundColor: colors.card,
                borderColor,
                opacity: pressed || isSyncing ? 0.7 : 1,
              },
            ]}
          >
            <Ionicons name="sync-outline" size={14} color={accentColor} />
            <Text style={[styles.syncButtonText, { color: accentColor }]}>
              {t("syncBanner.syncNow")}
            </Text>
          </Pressable>
        ) : onOpenQueue ? (
          <Ionicons
            name={isRTL ? "chevron-back" : "chevron-forward"}
            size={18}
            color={accentColor}
          />
        ) : null}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    paddingHorizontal: 20,
    paddingBottom: 10,
  },
  banner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    borderWidth: 1,
    borderRadius: radius.lg,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  left: {
    flex: 1,
    gap: 5,
  },
  badgePill: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.full,
    borderWidth: 1,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: "700",
  },
  description: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "500",
  },
  syncButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  syncButtonText: {
    fontSize: 12,
    fontWeight: "700",
  },
});
