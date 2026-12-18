import { useState } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { useI18n } from "@/i18n";
import {
  formatChecklistSummaryLabels,
  formatScanDateAndTime,
  formatScanRelativeDay,
  formatScanShortTime,
  maskQrToken,
} from "@/lib/scans";
import { radius, useTheme } from "@/theme";
import type { QueuedOfflineScan } from "@/types/scans";

type PendingScanCardProps = {
  queuedScan: QueuedOfflineScan;
  isGlobalSyncing: boolean;
  onRetry: (scanId: string) => void;
  onDiscard: (scanId: string) => void;
};

export function PendingScanCard({
  queuedScan,
  isGlobalSyncing,
  onRetry,
  onDiscard,
}: PendingScanCardProps) {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const [expanded, setExpanded] = useState(false);

  const isFailed = queuedScan.status === "failed";
  const isSyncing = queuedScan.status === "syncing";
  const { completedLabels, notes } = formatChecklistSummaryLabels(
    queuedScan.checklist,
    locale,
  );

  const relativeDay = formatScanRelativeDay(
    queuedScan.scanned_at,
    new Date(),
    locale,
  );
  const shortTime = formatScanShortTime(queuedScan.scanned_at, locale);

  const accentBarColor = isFailed ? colors.destructive : colors.warning;
  const badgeSurface = isFailed
    ? colors.destructiveSurface
    : colors.warningSurface;
  const badgeBorder = isFailed
    ? colors.destructiveBorder
    : colors.warningBorder;
  const badgeTextColor = isFailed
    ? colors.destructive
    : colors.warningForeground;

  const badgeLabel = isSyncing
    ? t("common.syncing")
    : isFailed
      ? t("pendingScan.syncFailed")
      : t("pendingScan.pendingSync");

  const title = queuedScan.synced_room
    ? queuedScan.synced_room.name
    : t("pendingScan.queuedQr", {
        token: maskQrToken(queuedScan.qr_token),
      });

  const subtitleLabel = queuedScan.synced_room
    ? queuedScan.synced_room.floor
    : queuedScan.scan_synced
      ? t("pendingScan.photoPendingUpload")
      : t("pendingScan.roomResolvesOnSync");

  return (
    <Pressable
      onPress={() => setExpanded((prev) => !prev)}
      accessibilityRole="button"
      accessibilityState={{ expanded }}
      accessibilityLabel={t("pendingScan.a11y", {
        title,
        status: badgeLabel,
        relativeDay,
        time: shortTime,
      })}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: colors.card,
          borderColor: isFailed
            ? colors.destructiveBorder
            : colors.warningBorder,
          opacity: pressed ? 0.94 : 1,
        },
      ]}
    >
      <View style={[styles.accentBar, { backgroundColor: accentBarColor }]} />

      <View style={styles.body}>
        <View style={styles.headerRow}>
          <Text
            numberOfLines={2}
            style={[styles.roomName, { color: colors.cardForeground }]}
          >
            {title}
          </Text>

          <View
            style={[
              styles.statusBadge,
              {
                backgroundColor: badgeSurface,
                borderColor: badgeBorder,
              },
            ]}
          >
            {isSyncing ? (
              <ActivityIndicator size="small" color={badgeTextColor} />
            ) : (
              <Ionicons
                name={isFailed ? "alert-circle" : "cloud-offline-outline"}
                size={13}
                color={isFailed ? colors.destructive : colors.warning}
              />
            )}
            <Text style={[styles.statusBadgeText, { color: badgeTextColor }]}>
              {badgeLabel}
            </Text>
          </View>
        </View>

        <View style={styles.metaRow}>
          <View
            style={[styles.metaChip, { backgroundColor: colors.secondary }]}
          >
            <Ionicons
              name={
                queuedScan.synced_room ? "layers-outline" : "qr-code-outline"
              }
              size={13}
              color={colors.mutedForeground}
            />
            <Text
              numberOfLines={1}
              style={[
                styles.metaChipText,
                { color: colors.secondaryForeground },
              ]}
            >
              {subtitleLabel}
            </Text>
          </View>

          <View style={styles.timeMeta}>
            <Ionicons
              name="time-outline"
              size={14}
              color={colors.mutedForeground}
            />
            <Text
              numberOfLines={1}
              style={[styles.timeText, { color: colors.cardForeground }]}
            >
              {relativeDay} · {shortTime}
            </Text>
          </View>
        </View>

        {queuedScan.last_error ? (
          <View
            style={[
              styles.errorNote,
              {
                backgroundColor: isFailed
                  ? colors.destructiveSurface
                  : colors.warningSurface,
                borderColor: isFailed
                  ? colors.destructiveBorder
                  : colors.warningBorder,
              },
            ]}
          >
            <Ionicons
              name={isFailed ? "alert-circle-outline" : "information-circle-outline"}
              size={15}
              color={isFailed ? colors.destructive : colors.warning}
            />
            <Text
              numberOfLines={expanded ? undefined : 2}
              style={[styles.errorNoteText, { color: badgeTextColor }]}
            >
              {queuedScan.last_error}
            </Text>
          </View>
        ) : null}

        {queuedScan.photo ? (
          <Image
            source={{ uri: queuedScan.photo.uri }}
            style={[styles.photoPreview, { borderColor: colors.border }]}
            resizeMode="cover"
            accessibilityLabel={t("pendingScan.photoPreviewA11y")}
          />
        ) : null}

        <View style={[styles.divider, { backgroundColor: colors.border }]} />

        <View style={styles.footerRow}>
          <View style={styles.footerPills}>
            <Text
              numberOfLines={1}
              style={[styles.scanIdMono, { color: colors.mutedForeground }]}
            >
              {t("pendingScan.id", { id: queuedScan.scan_id.slice(0, 8) })}
            </Text>

            {queuedScan.photo ? (
              <View
                style={[
                  styles.photoBadge,
                  {
                    backgroundColor: colors.warningSurface,
                    borderColor: colors.warningBorder,
                  },
                ]}
              >
                <Ionicons
                  name="camera-outline"
                  size={12}
                  color={colors.warning}
                />
                <Text
                  style={[
                    styles.photoBadgeText,
                    { color: colors.warningForeground },
                  ]}
                >
                  {t("pendingScan.photoQueued")}
                </Text>
              </View>
            ) : null}
          </View>

          <View style={styles.footerActions}>
            <Pressable
              onPress={() => onRetry(queuedScan.scan_id)}
              disabled={isGlobalSyncing || isSyncing}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel={t("pendingScan.retryA11y")}
              style={({ pressed }) => [
                styles.actionChip,
                {
                  backgroundColor: colors.secondary,
                  borderColor: colors.border,
                  opacity: pressed || isGlobalSyncing || isSyncing ? 0.65 : 1,
                },
              ]}
            >
              <Ionicons
                name="sync-outline"
                size={13}
                color={colors.secondaryForeground}
              />
              <Text
                style={[
                  styles.actionChipText,
                  { color: colors.secondaryForeground },
                ]}
              >
                {t("pendingScan.retry")}
              </Text>
            </Pressable>

            {isFailed ? (
              <Pressable
                onPress={() => onDiscard(queuedScan.scan_id)}
                disabled={isSyncing}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel={t("pendingScan.removeA11y")}
                style={({ pressed }) => [
                  styles.actionChip,
                  {
                    backgroundColor: colors.destructiveSurface,
                    borderColor: colors.destructiveBorder,
                    opacity: pressed || isSyncing ? 0.65 : 1,
                  },
                ]}
              >
                <Ionicons
                  name="trash-outline"
                  size={13}
                  color={colors.destructive}
                />
                <Text
                  style={[
                    styles.actionChipText,
                    { color: colors.destructive },
                  ]}
                >
                  {t("pendingScan.remove")}
                </Text>
              </Pressable>
            ) : null}

            <Ionicons
              name={expanded ? "chevron-up" : "chevron-down"}
              size={16}
              color={colors.mutedForeground}
            />
          </View>
        </View>

        {expanded ? (
          <View
            style={[
              styles.detailsContainer,
              {
                backgroundColor: colors.background,
                borderColor: colors.border,
              },
            ]}
          >
            <View style={styles.detailRow}>
              <Text
                style={[styles.detailLabel, { color: colors.mutedForeground }]}
              >
                {t("pendingScan.scanned")}
              </Text>
              <Text
                style={[styles.detailValue, { color: colors.cardForeground }]}
              >
                {formatScanDateAndTime(queuedScan.scanned_at, locale)}
              </Text>
            </View>

            <View style={styles.detailRow}>
              <Text
                style={[styles.detailLabel, { color: colors.mutedForeground }]}
              >
                {t("pendingScan.clientScanId")}
              </Text>
              <Text
                style={[styles.detailMono, { color: colors.mutedForeground }]}
              >
                {queuedScan.scan_id.slice(0, 13)}…
              </Text>
            </View>

            <View style={styles.detailRow}>
              <Text
                style={[styles.detailLabel, { color: colors.mutedForeground }]}
              >
                {t("pendingScan.qrToken")}
              </Text>
              <Text
                style={[styles.detailMono, { color: colors.mutedForeground }]}
              >
                {maskQrToken(queuedScan.qr_token)}
              </Text>
            </View>

            {completedLabels.length > 0 ? (
              <View
                style={[
                  styles.checklistSection,
                  { borderTopColor: colors.border },
                ]}
              >
                <Text
                  style={[
                    styles.detailLabel,
                    { color: colors.mutedForeground },
                  ]}
                >
                  {t("pendingScan.checklist", {
                    count: completedLabels.length,
                  })}
                </Text>
                <View style={styles.checklistItems}>
                  {completedLabels.map((label) => (
                    <View key={label} style={styles.checklistItemRow}>
                      <Ionicons
                        name="checkmark-circle"
                        size={15}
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
                </View>
              </View>
            ) : null}

            {notes ? (
              <View
                style={[
                  styles.notesBox,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.border,
                  },
                ]}
              >
                <Text
                  style={[styles.notesLabel, { color: colors.mutedForeground }]}
                >
                  {t("card.notes")}
                </Text>
                <Text
                  style={[styles.notesText, { color: colors.cardForeground }]}
                >
                  {notes}
                </Text>
              </View>
            ) : null}
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    borderRadius: radius.xl,
    borderWidth: 1,
    overflow: "hidden",
  },
  accentBar: {
    width: 4,
  },
  body: {
    flex: 1,
    padding: 16,
    gap: 11,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
  },
  roomName: {
    flex: 1,
    fontSize: 15,
    fontWeight: "600",
    lineHeight: 21,
    letterSpacing: -0.2,
  },
  statusBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: radius.full,
    borderWidth: 1,
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: "700",
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 10,
  },
  metaChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: radius.sm,
  },
  metaChipText: {
    fontSize: 12,
    fontWeight: "600",
  },
  timeMeta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  timeText: {
    fontSize: 13,
    fontWeight: "600",
  },
  errorNote: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 7,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  errorNoteText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "500",
  },
  photoPreview: {
    width: "100%",
    height: 130,
    borderRadius: radius.lg,
    borderWidth: 1,
  },
  divider: {
    height: 1,
  },
  footerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  footerPills: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
  },
  scanIdMono: {
    fontSize: 12,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  photoBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.full,
    borderWidth: 1,
  },
  photoBadgeText: {
    fontSize: 11,
    fontWeight: "700",
  },
  footerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  actionChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  actionChipText: {
    fontSize: 11,
    fontWeight: "700",
  },
  detailsContainer: {
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: 12,
    gap: 8,
  },
  detailRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  detailLabel: {
    fontSize: 12,
    fontWeight: "500",
  },
  detailValue: {
    fontSize: 12,
    fontWeight: "600",
  },
  detailMono: {
    fontSize: 12,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  checklistSection: {
    borderTopWidth: 1,
    paddingTop: 8,
    gap: 6,
  },
  checklistItems: {
    gap: 6,
  },
  checklistItemRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  checklistItemText: {
    flex: 1,
    fontSize: 12,
    fontWeight: "500",
  },
  notesBox: {
    borderRadius: radius.md,
    borderWidth: 1,
    padding: 10,
    gap: 3,
  },
  notesLabel: {
    fontSize: 11,
    fontWeight: "600",
  },
  notesText: {
    fontSize: 12,
    lineHeight: 17,
  },
});
