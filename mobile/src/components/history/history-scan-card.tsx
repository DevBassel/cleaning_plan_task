import { useState } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { useI18n } from "@/i18n";
import {
  formatChecklistSummaryLabels,
  formatScanDateAndTime,
  formatScanRelativeDay,
  formatScanShortTime,
} from "@/lib/scans";
import { radius, useTheme } from "@/theme";
import type { ScanWithRoom } from "@/types/scans";

const HTTP_URL_PATTERN = /^https?:\/\//i;

type HistoryScanCardProps = {
  scan: ScanWithRoom;
  onPreviewPhoto?: (scan: ScanWithRoom) => void;
};

export function HistoryScanCard({
  scan,
  onPreviewPhoto,
}: HistoryScanCardProps) {
  const { colors } = useTheme();
  const { t, tp, locale } = useI18n();
  const [expanded, setExpanded] = useState(false);
  const [failedPhotoUrl, setFailedPhotoUrl] = useState<string | null>(null);

  const { completedLabels, notes } = formatChecklistSummaryLabels(
    scan.checklist,
    locale,
  );
  const hasPhoto = Boolean(scan.photo_url);
  const previewablePhotoUrl =
    scan.photo_url && HTTP_URL_PATTERN.test(scan.photo_url)
      ? scan.photo_url
      : null;
  const thumbFailed =
    previewablePhotoUrl !== null && failedPhotoUrl === previewablePhotoUrl;
  const hasChecklistDetails = completedLabels.length > 0 || Boolean(notes);
  const relativeDay = formatScanRelativeDay(
    scan.scanned_at,
    new Date(),
    locale,
  );
  const shortTime = formatScanShortTime(scan.scanned_at, locale);

  const checklistSummaryText =
    completedLabels.length > 0
      ? tp("card.taskChecked", completedLabels.length)
      : notes
        ? t("card.notesAdded")
        : t("card.qrVerified");

  return (
    <Pressable
      onPress={() => setExpanded((prev) => !prev)}
      accessibilityRole="button"
      accessibilityState={{ expanded }}
      accessibilityLabel={t("card.a11y", {
        room: scan.room.name,
        floor: scan.room.floor,
        relativeDay,
        time: shortTime,
      })}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: colors.card,
          borderColor: expanded ? colors.successBorder : colors.border,
          opacity: pressed ? 0.94 : 1,
        },
      ]}
    >
      <View style={[styles.accentBar, { backgroundColor: colors.ring }]} />

      <View style={styles.body}>
        <View style={styles.headerRow}>
          <Text
            numberOfLines={2}
            style={[styles.roomName, { color: colors.cardForeground }]}
          >
            {scan.room.name}
          </Text>

          <View
            style={[
              styles.verifiedBadge,
              {
                backgroundColor: colors.accent,
                borderColor: colors.successBorder,
              },
            ]}
          >
            <Ionicons
              name="checkmark-circle"
              size={13}
              color={colors.accentForeground}
            />
            <Text
              style={[
                styles.verifiedBadgeText,
                { color: colors.accentForeground },
              ]}
            >
              {t("card.verified")}
            </Text>
          </View>
        </View>

        <View style={styles.metaRow}>
          <View
            style={[styles.metaChip, { backgroundColor: colors.secondary }]}
          >
            <Ionicons
              name="layers-outline"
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
              {scan.room.floor}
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

        {previewablePhotoUrl && !thumbFailed ? (
          <Pressable
            onPress={() => onPreviewPhoto?.(scan)}
            accessibilityRole="button"
            accessibilityLabel={t("card.previewPhotoA11y", {
              room: scan.room.name,
            })}
            style={({ pressed }) => [
              styles.photoPreviewWrapper,
              {
                backgroundColor: colors.muted,
                borderColor: colors.border,
                opacity: pressed ? 0.88 : 1,
              },
            ]}
          >
            <Image
              source={{ uri: previewablePhotoUrl }}
              style={styles.photoPreviewImage}
              resizeMode="cover"
              onError={() => setFailedPhotoUrl(previewablePhotoUrl)}
              accessibilityLabel={t("card.thumbA11y", {
                room: scan.room.name,
              })}
            />
            <View style={styles.photoPreviewOverlay}>
              <Ionicons name="expand-outline" size={14} color="#ffffff" />
            </View>
          </Pressable>
        ) : null}

        <View style={[styles.divider, { backgroundColor: colors.border }]} />

        <View style={styles.footerRow}>
          <View style={styles.footerPills}>
            <View style={styles.footerMetaItem}>
              <Ionicons
                name={
                  hasChecklistDetails
                    ? "checkbox-outline"
                    : "shield-checkmark-outline"
                }
                size={14}
                color={colors.mutedForeground}
              />
              <Text
                numberOfLines={1}
                style={[
                  styles.footerMetaText,
                  { color: colors.mutedForeground },
                ]}
              >
                {checklistSummaryText}
              </Text>
            </View>

            {hasPhoto ? (
              <View
                style={[
                  styles.photoBadge,
                  {
                    backgroundColor: colors.accent,
                    borderColor: colors.successBorder,
                  },
                ]}
              >
                <Ionicons
                  name="camera-outline"
                  size={12}
                  color={colors.accentForeground}
                />
                <Text
                  style={[
                    styles.photoBadgeText,
                    { color: colors.accentForeground },
                  ]}
                >
                  {t("card.photo")}
                </Text>
              </View>
            ) : null}
          </View>

          <Ionicons
            name={expanded ? "chevron-up" : "chevron-down"}
            size={16}
            color={colors.mutedForeground}
          />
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
                {t("card.scanned")}
              </Text>
              <Text
                style={[styles.detailValue, { color: colors.cardForeground }]}
              >
                {formatScanDateAndTime(scan.scanned_at, locale)}
              </Text>
            </View>

            <View style={styles.detailRow}>
              <Text
                style={[styles.detailLabel, { color: colors.mutedForeground }]}
              >
                {t("card.synced")}
              </Text>
              <Text
                style={[styles.detailValue, { color: colors.cardForeground }]}
              >
                {formatScanDateAndTime(scan.synced_at, locale)}
              </Text>
            </View>

            <View style={styles.detailRow}>
              <Text
                style={[styles.detailLabel, { color: colors.mutedForeground }]}
              >
                {t("card.proofPhoto")}
              </Text>
              <Text
                style={[
                  styles.detailValue,
                  {
                    color: hasPhoto
                      ? colors.accentForeground
                      : colors.mutedForeground,
                  },
                ]}
              >
                {hasPhoto ? t("card.attached") : t("card.none")}
              </Text>
            </View>

            <View style={styles.detailRow}>
              <Text
                style={[styles.detailLabel, { color: colors.mutedForeground }]}
              >
                {t("card.scanId")}
              </Text>
              <Text
                style={[styles.detailMono, { color: colors.mutedForeground }]}
              >
                {scan.id.slice(0, 8)}…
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
                  {t("card.checklist", {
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
    fontSize: 16,
    fontWeight: "600",
    lineHeight: 22,
    letterSpacing: -0.2,
  },
  verifiedBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: radius.full,
    borderWidth: 1,
  },
  verifiedBadgeText: {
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
  photoPreviewWrapper: {
    width: "100%",
    height: 150,
    borderRadius: radius.lg,
    borderWidth: 1,
    overflow: "hidden",
  },
  photoPreviewImage: {
    width: "100%",
    height: "100%",
  },
  photoPreviewOverlay: {
    position: "absolute",
    end: 8,
    bottom: 8,
    width: 28,
    height: 28,
    borderRadius: radius.full,
    backgroundColor: "rgba(7, 11, 20, 0.65)",
    alignItems: "center",
    justifyContent: "center",
  },
  divider: {
    height: 1,
  },
  footerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  footerPills: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
  },
  footerMetaItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  footerMetaText: {
    fontSize: 12,
    fontWeight: "500",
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
