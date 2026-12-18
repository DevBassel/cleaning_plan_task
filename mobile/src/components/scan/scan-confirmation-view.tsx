import {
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
} from "@/lib/scans";
import { radius, useTheme } from "@/theme";
import type { ScanWithRoom, SelectedProofPhoto } from "@/types/scans";

type ScanConfirmationViewProps = {
  scan: ScanWithRoom;
  duplicate: boolean;
  localPhoto: SelectedProofPhoto | null;
  photoUploaded: boolean;
  onScanNext: () => void;
  onBackToRooms: () => void;
};

export function ScanConfirmationView({
  scan,
  duplicate,
  localPhoto,
  photoUploaded,
  onScanNext,
  onBackToRooms,
}: ScanConfirmationViewProps) {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const { completedLabels, notes } = formatChecklistSummaryLabels(
    scan.checklist,
    locale,
  );
  const hasPendingPhoto = localPhoto !== null && !photoUploaded;

  return (
    <ScrollView
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
    >
      {/* Hero Confirmation Card */}
      <View
        style={[
          styles.heroCard,
          {
            backgroundColor: colors.card,
            borderColor: colors.successBorder,
          },
        ]}
      >
        <View
          style={[styles.successBadge, { backgroundColor: colors.accent }]}
        >
          <Ionicons
            name="checkmark-circle"
            size={44}
            color={colors.accentForeground}
          />
        </View>

        <View style={styles.heroCopy}>
          <Text style={[styles.heroTitle, { color: colors.cardForeground }]}>
            {duplicate ? t("confirm.duplicateTitle") : t("confirm.title")}
          </Text>
          <Text
            style={[styles.heroSubtitle, { color: colors.mutedForeground }]}
          >
            {t("confirm.subtitle")}
          </Text>
        </View>

        <View
          style={[
            styles.roomPill,
            { backgroundColor: colors.background, borderColor: colors.border },
          ]}
        >
          <View style={styles.roomRow}>
            <Ionicons
              name="business-outline"
              size={18}
              color={colors.accentForeground}
            />
            <Text style={[styles.roomName, { color: colors.cardForeground }]}>
              {scan.room.name}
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
              {scan.room.floor}
            </Text>
          </View>
        </View>
      </View>

      {/* Details Card */}
      <View
        style={[
          styles.detailsCard,
          { backgroundColor: colors.card, borderColor: colors.border },
        ]}
      >
        <Text style={[styles.cardSectionTitle, { color: colors.cardForeground }]}>
          {t("confirm.verificationSummary")}
        </Text>

        <View style={styles.detailRow}>
          <Text style={[styles.detailLabel, { color: colors.mutedForeground }]}>
            {t("confirm.entryScanned")}
          </Text>
          <Text style={[styles.detailValue, { color: colors.cardForeground }]}>
            {formatScanDateAndTime(scan.scanned_at, locale)}
          </Text>
        </View>

        <View style={[styles.divider, { backgroundColor: colors.border }]} />

        <View style={styles.detailRow}>
          <Text style={[styles.detailLabel, { color: colors.mutedForeground }]}>
            {t("confirm.recorded")}
          </Text>
          <Text style={[styles.detailValue, { color: colors.cardForeground }]}>
            {formatScanDateAndTime(scan.synced_at, locale)}
          </Text>
        </View>

        <View style={[styles.divider, { backgroundColor: colors.border }]} />

        <View style={styles.detailRow}>
          <Text style={[styles.detailLabel, { color: colors.mutedForeground }]}>
            {t("confirm.scanId")}
          </Text>
          <Text style={[styles.detailMono, { color: colors.cardForeground }]}>
            {scan.id.slice(0, 8)}…
          </Text>
        </View>

        <View style={[styles.divider, { backgroundColor: colors.border }]} />

        <View style={styles.detailRow}>
          <Text style={[styles.detailLabel, { color: colors.mutedForeground }]}>
            {t("confirm.proofPhoto")}
          </Text>
          <Text
            style={[
              styles.detailValue,
              {
                color: photoUploaded
                  ? colors.accentForeground
                  : hasPendingPhoto
                    ? colors.warning
                    : colors.mutedForeground,
              },
            ]}
          >
            {photoUploaded
              ? t("confirm.attached")
              : hasPendingPhoto
                ? t("confirm.uploadPending")
                : t("confirm.none")}
          </Text>
        </View>

        {localPhoto ? (
          <Image
            source={{ uri: localPhoto.uri }}
            style={[styles.photoThumb, { borderColor: colors.border }]}
            resizeMode="cover"
            accessibilityLabel={t("confirm.photoA11y")}
          />
        ) : null}

        {completedLabels.length > 0 || notes ? (
          <>
            <View style={[styles.divider, { backgroundColor: colors.border }]} />
            <View style={styles.checklistSummary}>
              <Text
                style={[styles.detailLabel, { color: colors.mutedForeground }]}
              >
                {t("confirm.checklist", {
                  count: completedLabels.length,
                })}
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

      {/* Action Buttons */}
      <View style={styles.actions}>
        <Pressable
          onPress={onScanNext}
          accessibilityRole="button"
          accessibilityLabel={t("confirm.scanNextA11y")}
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
            {t("confirm.scanNext")}
          </Text>
        </Pressable>

        <Pressable
          onPress={onBackToRooms}
          accessibilityRole="button"
          accessibilityLabel={t("confirm.backToRoomsA11y")}
          style={({ pressed }) => [
            styles.secondaryButton,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
              opacity: pressed ? 0.8 : 1,
            },
          ]}
        >
          <Ionicons
            name="business-outline"
            size={18}
            color={colors.cardForeground}
          />
          <Text
            style={[
              styles.secondaryButtonText,
              { color: colors.cardForeground },
            ]}
          >
            {t("confirm.backToRooms")}
          </Text>
        </Pressable>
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
    gap: 14,
  },
  successBadge: {
    width: 72,
    height: 72,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  heroCopy: {
    alignItems: "center",
    gap: 4,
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
  secondaryButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    borderRadius: radius.lg,
    borderWidth: 1,
  },
  secondaryButtonText: {
    fontSize: 15,
    fontWeight: "600",
  },
});
