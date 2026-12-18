import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { useI18n } from "@/i18n";
import {
  formatChecklistSummaryLabels,
  formatScanDateAndTime,
  maskQrToken,
} from "@/lib/scans";
import { radius, useTheme } from "@/theme";
import type { QueuedOfflineScan } from "@/types/scans";

type ScanQueuedViewProps = {
  queuedScan: QueuedOfflineScan;
  isSyncing: boolean;
  isSyncedNow?: boolean;
  onSyncNow: () => void;
  onScanNext: () => void;
  onViewHistory: () => void;
};

export function ScanQueuedView({
  queuedScan,
  isSyncing,
  isSyncedNow = false,
  onSyncNow,
  onScanNext,
  onViewHistory,
}: ScanQueuedViewProps) {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const { completedLabels, notes } = formatChecklistSummaryLabels(
    queuedScan.checklist,
    locale,
  );

  const isPhotoOnlyPending = queuedScan.scan_synced && queuedScan.photo !== null;
  const heroBorderColor = isSyncedNow
    ? colors.successBorder
    : colors.warningBorder;
  const badgeBackground = isSyncedNow ? colors.accent : colors.warningSurface;
  const badgeBorder = isSyncedNow ? colors.successBorder : colors.warningBorder;
  const badgeColor = isSyncedNow
    ? colors.accentForeground
    : colors.warningForeground;
  const iconColor = isSyncedNow ? colors.accentForeground : colors.warning;

  return (
    <ScrollView
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
    >
      {/* Hero Queued Card */}
      <View
        style={[
          styles.heroCard,
          {
            backgroundColor: colors.card,
            borderColor: heroBorderColor,
          },
        ]}
      >
        <View
          style={[
            styles.iconBadge,
            { backgroundColor: badgeBackground },
          ]}
        >
          <Ionicons
            name={isSyncedNow ? "checkmark-circle" : "cloud-offline-outline"}
            size={40}
            color={iconColor}
          />
        </View>

        <View
          style={[
            styles.pendingBadge,
            {
              backgroundColor: badgeBackground,
              borderColor: badgeBorder,
            },
          ]}
        >
          <Ionicons
            name={isSyncedNow ? "cloud-done-outline" : "time-outline"}
            size={14}
            color={iconColor}
          />
          <Text
            style={[
              styles.pendingBadgeText,
              { color: badgeColor },
            ]}
          >
            {isSyncedNow ? t("queued.synced") : t("queued.pendingSync")}
          </Text>
        </View>

        <View style={styles.heroCopy}>
          <Text style={[styles.heroTitle, { color: colors.cardForeground }]}>
            {isSyncedNow
              ? t("queued.titleSynced")
              : isPhotoOnlyPending
                ? t("queued.titlePhotoQueued")
                : t("queued.titleLocal")}
          </Text>
          <Text
            style={[styles.heroSubtitle, { color: colors.mutedForeground }]}
          >
            {isSyncedNow
              ? t("queued.subtitleSynced")
              : isPhotoOnlyPending
                ? t("queued.subtitlePhoto")
                : t("queued.subtitleLocal")}
          </Text>
        </View>

        {queuedScan.synced_room ? (
          <View
            style={[
              styles.roomPill,
              {
                backgroundColor: colors.background,
                borderColor: colors.border,
              },
            ]}
          >
            <View style={styles.roomRow}>
              <Ionicons
                name="business-outline"
                size={18}
                color={colors.warning}
              />
              <Text style={[styles.roomName, { color: colors.cardForeground }]}>
                {queuedScan.synced_room.name}
              </Text>
            </View>
            <View
              style={[styles.floorChip, { backgroundColor: colors.secondary }]}
            >
              <Text
                style={[
                  styles.floorChipText,
                  { color: colors.secondaryForeground },
                ]}
              >
                {queuedScan.synced_room.floor}
              </Text>
            </View>
          </View>
        ) : null}
      </View>

      {/* Queued Verification Details */}
      <View
        style={[
          styles.detailsCard,
          { backgroundColor: colors.card, borderColor: colors.border },
        ]}
      >
        <Text style={[styles.cardSectionTitle, { color: colors.cardForeground }]}>
          {t("queued.detailsTitle")}
        </Text>

        <View style={styles.detailRow}>
          <Text style={[styles.detailLabel, { color: colors.mutedForeground }]}>
            {t("queued.syncStatus")}
          </Text>
          <View
            style={[
              styles.inlineStatusPill,
              {
                backgroundColor: badgeBackground,
                borderColor: badgeBorder,
              },
            ]}
          >
            <Text
              style={[
                styles.inlineStatusText,
                { color: badgeColor },
              ]}
            >
              {isSyncedNow
                ? t("queued.synced")
                : t("queued.pendingSyncLower")}
            </Text>
          </View>
        </View>

        <View style={[styles.divider, { backgroundColor: colors.border }]} />

        <View style={styles.detailRow}>
          <Text style={[styles.detailLabel, { color: colors.mutedForeground }]}>
            {t("queued.entryScanned")}
          </Text>
          <Text style={[styles.detailValue, { color: colors.cardForeground }]}>
            {formatScanDateAndTime(queuedScan.scanned_at, locale)}
          </Text>
        </View>

        <View style={[styles.divider, { backgroundColor: colors.border }]} />

        <View style={styles.detailRow}>
          <Text style={[styles.detailLabel, { color: colors.mutedForeground }]}>
            {t("queued.clientScanId")}
          </Text>
          <Text style={[styles.detailMono, { color: colors.cardForeground }]}>
            {queuedScan.scan_id.slice(0, 8)}…
          </Text>
        </View>

        <View style={[styles.divider, { backgroundColor: colors.border }]} />

        <View style={styles.detailRow}>
          <Text style={[styles.detailLabel, { color: colors.mutedForeground }]}>
            {t("queued.qrToken")}
          </Text>
          <Text style={[styles.detailMono, { color: colors.cardForeground }]}>
            {maskQrToken(queuedScan.qr_token)}
          </Text>
        </View>

        <View style={[styles.divider, { backgroundColor: colors.border }]} />

        <View style={styles.detailRow}>
          <Text style={[styles.detailLabel, { color: colors.mutedForeground }]}>
            {t("queued.proofPhoto")}
          </Text>
          <Text
            style={[
              styles.detailValue,
              {
                color: queuedScan.photo
                  ? colors.warningForeground
                  : colors.mutedForeground,
              },
            ]}
          >
            {queuedScan.photo
              ? t("queued.savedLocallyPending")
              : t("queued.none")}
          </Text>
        </View>

        {queuedScan.photo ? (
          <Image
            source={{ uri: queuedScan.photo.uri }}
            style={[styles.photoThumb, { borderColor: colors.border }]}
            resizeMode="cover"
            accessibilityLabel={t("queued.photoA11y")}
          />
        ) : null}

        {completedLabels.length > 0 || notes ? (
          <>
            <View style={[styles.divider, { backgroundColor: colors.border }]} />
            <View style={styles.checklistSummary}>
              <Text
                style={[styles.detailLabel, { color: colors.mutedForeground }]}
              >
                {t("queued.checklist", { count: completedLabels.length })}
              </Text>
              {completedLabels.map((label) => (
                <View key={label} style={styles.checklistItemRow}>
                  <Ionicons
                    name="checkmark-circle"
                    size={16}
                    color={colors.accentForeground}
                  />
                  <Text
                    style={[
                      styles.checklistItemText,
                      { color: colors.cardForeground },
                    ]}
                  >
                    {label}
                  </Text>
                </View>
              ))}
              {notes ? (
                <View
                  style={[
                    styles.notesBox,
                    {
                      backgroundColor: colors.background,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.notesText,
                      { color: colors.cardForeground },
                    ]}
                  >
                    {notes}
                  </Text>
                </View>
              ) : null}
            </View>
          </>
        ) : null}
      </View>

      {/* Actions */}
      <View style={styles.actions}>
        <Pressable
          onPress={onScanNext}
          accessibilityRole="button"
          accessibilityLabel={t("queued.scanNextA11y")}
          style={({ pressed }) => [
            styles.primaryButton,
            {
              backgroundColor: colors.primary,
              opacity: pressed ? 0.85 : 1,
            },
          ]}
        >
          <Ionicons
            name="qr-code-outline"
            size={18}
            color={colors.primaryForeground}
          />
          <Text
            style={[
              styles.primaryButtonText,
              { color: colors.primaryForeground },
            ]}
          >
            {t("queued.scanNext")}
          </Text>
        </Pressable>

        <View style={styles.secondaryRow}>
          {!isSyncedNow ? (
            <Pressable
              onPress={onSyncNow}
              disabled={isSyncing}
              accessibilityRole="button"
              accessibilityLabel={t("queued.retrySyncA11y")}
              style={({ pressed }) => [
                styles.secondaryHalfButton,
                {
                  backgroundColor: colors.card,
                  borderColor: colors.warningBorder,
                  opacity: pressed || isSyncing ? 0.75 : 1,
                },
              ]}
            >
              {isSyncing ? (
                <ActivityIndicator
                  size="small"
                  color={colors.warningForeground}
                />
              ) : (
                <Ionicons
                  name="sync-outline"
                  size={17}
                  color={colors.warningForeground}
                />
              )}
              <Text
                style={[
                  styles.secondaryButtonText,
                  { color: colors.warningForeground },
                ]}
              >
                {isSyncing ? t("common.syncing") : t("queued.retrySync")}
              </Text>
            </Pressable>
          ) : null}

          <Pressable
            onPress={onViewHistory}
            accessibilityRole="button"
            accessibilityLabel={
              isSyncedNow
                ? t("queued.viewSyncedHistoryA11y")
                : t("queued.viewPendingHistoryA11y")
            }
            style={({ pressed }) => [
              styles.secondaryHalfButton,
              {
                backgroundColor: colors.card,
                borderColor: colors.border,
                opacity: pressed ? 0.8 : 1,
              },
            ]}
          >
            <Ionicons
              name="time-outline"
              size={17}
              color={colors.cardForeground}
            />
            <Text
              style={[
                styles.secondaryButtonText,
                { color: colors.cardForeground },
              ]}
            >
              {isSyncedNow ? t("queued.viewHistory") : t("queued.viewQueue")}
            </Text>
          </Pressable>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 28,
    gap: 16,
  },
  heroCard: {
    borderRadius: radius.xl,
    borderWidth: 1,
    padding: 22,
    alignItems: "center",
    gap: 12,
  },
  iconBadge: {
    width: 72,
    height: 72,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  pendingBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: radius.full,
    borderWidth: 1,
  },
  pendingBadgeText: {
    fontSize: 12,
    fontWeight: "700",
  },
  heroCopy: {
    alignItems: "center",
    gap: 6,
  },
  heroTitle: {
    fontSize: 20,
    fontWeight: "700",
    textAlign: "center",
  },
  heroSubtitle: {
    fontSize: 13,
    lineHeight: 19,
    textAlign: "center",
  },
  roomPill: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    borderRadius: radius.lg,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginTop: 4,
  },
  roomRow: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  roomName: {
    flex: 1,
    fontSize: 15,
    fontWeight: "700",
  },
  floorChip: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: radius.sm,
  },
  floorChipText: {
    fontSize: 12,
    fontWeight: "600",
  },
  detailsCard: {
    borderRadius: radius.xl,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  cardSectionTitle: {
    fontSize: 15,
    fontWeight: "700",
  },
  detailRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  detailLabel: {
    fontSize: 13,
    fontWeight: "500",
  },
  detailValue: {
    fontSize: 13,
    fontWeight: "600",
  },
  detailMono: {
    fontSize: 13,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  inlineStatusPill: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: radius.full,
    borderWidth: 1,
  },
  inlineStatusText: {
    fontSize: 11,
    fontWeight: "700",
  },
  divider: {
    height: 1,
  },
  photoThumb: {
    width: "100%",
    height: 160,
    borderRadius: radius.lg,
    borderWidth: 1,
    marginTop: 2,
  },
  checklistSummary: {
    gap: 8,
  },
  checklistItemRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  checklistItemText: {
    flex: 1,
    fontSize: 13,
    fontWeight: "500",
  },
  notesBox: {
    borderRadius: radius.md,
    borderWidth: 1,
    padding: 10,
    marginTop: 2,
  },
  notesText: {
    fontSize: 13,
    lineHeight: 18,
  },
  actions: {
    gap: 10,
  },
  primaryButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 15,
    borderRadius: radius.lg,
  },
  primaryButtonText: {
    fontSize: 15,
    fontWeight: "700",
  },
  secondaryRow: {
    flexDirection: "row",
    gap: 10,
  },
  secondaryHalfButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    paddingVertical: 13,
    borderRadius: radius.lg,
    borderWidth: 1,
  },
  secondaryButtonText: {
    fontSize: 14,
    fontWeight: "600",
  },
});
