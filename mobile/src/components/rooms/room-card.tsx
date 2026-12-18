import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { useI18n } from "@/i18n";
import {
  formatTimeWindow,
  getFrequencyLabel,
  getPrimarySchedule,
  getRoomStatusLabel,
  getRoomTimeWindowLabel,
  getTodaySchedules,
} from "@/lib/rooms";
import { radius, useTheme } from "@/theme";
import type { StaffRoomItem } from "@/types/rooms";
import { getStatusPalette, RoomStatusBadge } from "./room-status-badge";

type RoomCardProps = {
  room: StaffRoomItem;
  onScanPress?: (room: StaffRoomItem) => void;
};

export function RoomCard({ room, onScanPress }: RoomCardProps) {
  const { colors } = useTheme();
  const { t, tp, locale } = useI18n();
  const statusPalette = getStatusPalette(room.today_status, colors);
  const primarySchedule = getPrimarySchedule(room);
  const todaySchedules = getTodaySchedules(room);
  const timeWindowLabel = getRoomTimeWindowLabel(room, locale);
  const statusLabel = getRoomStatusLabel(room.today_status, locale);
  const needsCleaning =
    room.today_status === "due" || room.today_status === "overdue";

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.card,
          borderColor:
            room.today_status === "overdue"
              ? colors.destructiveBorder
              : colors.border,
        },
      ]}
    >
      <View
        style={[styles.accentBar, { backgroundColor: statusPalette.accent }]}
      />

      <View style={styles.body}>
        <View
          accessible
          accessibilityLabel={t("roomCard.a11y", {
            name: room.name,
            floor: room.floor,
            timeWindow: timeWindowLabel,
            status: statusLabel,
          })}
          style={styles.summarySection}
        >
          <View style={styles.headerRow}>
            <Text
              numberOfLines={2}
              style={[styles.roomName, { color: colors.cardForeground }]}
            >
              {room.name}
            </Text>
            <RoomStatusBadge status={room.today_status} />
          </View>

          <View style={styles.metaRow}>
            <View
              style={[styles.metaChip, { backgroundColor: colors.secondary }]}
            >
              <Ionicons
                name="layers-outline"
                size={14}
                color={colors.mutedForeground}
              />
              <Text
                numberOfLines={1}
                style={[
                  styles.metaChipText,
                  { color: colors.secondaryForeground },
                ]}
              >
                {room.floor}
              </Text>
            </View>

            <View style={styles.timeMeta}>
              <Ionicons
                name="time-outline"
                size={15}
                color={
                  room.today_status === "overdue"
                    ? colors.destructive
                    : colors.mutedForeground
                }
              />
              <Text
                numberOfLines={1}
                style={[
                  styles.timeText,
                  {
                    color:
                      room.today_status === "overdue"
                        ? colors.destructive
                        : colors.cardForeground,
                  },
                ]}
              >
                {timeWindowLabel}
              </Text>
            </View>
          </View>
        </View>

        {todaySchedules.length > 1 ? (
          <View style={styles.scheduleList}>
            {todaySchedules.map((schedule) => {
              const schedulePalette = getStatusPalette(
                schedule.today_status,
                colors,
              );
              return (
                <View
                  key={schedule.id}
                  style={[
                    styles.schedulePill,
                    {
                      backgroundColor: schedulePalette.background,
                      borderColor: schedulePalette.border,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.scheduleDot,
                      { backgroundColor: schedulePalette.accent },
                    ]}
                  />
                  <Text
                    style={[
                      styles.schedulePillText,
                      { color: schedulePalette.foreground },
                    ]}
                  >
                    {formatTimeWindow(
                      schedule.window_start,
                      schedule.window_end,
                    )}
                    {" · "}
                    {getRoomStatusLabel(schedule.today_status, locale)}
                  </Text>
                </View>
              );
            })}
          </View>
        ) : null}

        <View style={[styles.divider, { backgroundColor: colors.border }]} />

        <View style={styles.footerRow}>
          <View style={styles.frequencyGroup}>
            <Ionicons
              name="repeat-outline"
              size={14}
              color={colors.mutedForeground}
            />
            <Text
              numberOfLines={1}
              style={[styles.frequencyText, { color: colors.mutedForeground }]}
            >
              {primarySchedule
                ? getFrequencyLabel(primarySchedule.frequency, locale)
                : t("roomCard.assigned")}
              {todaySchedules.length > 1
                ? tp("roomCard.windowsToday", todaySchedules.length)
                : ""}
            </Text>
          </View>

          {needsCleaning && onScanPress ? (
            <Pressable
              onPress={() => onScanPress(room)}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel={t("roomCard.scanQrA11y", { name: room.name })}
              style={({ pressed }) => [
                styles.scanButton,
                {
                  backgroundColor: colors.primary,
                  opacity: pressed ? 0.84 : 1,
                },
              ]}
            >
              <Ionicons
                name="qr-code-outline"
                size={14}
                color={colors.primaryForeground}
              />
              <Text
                style={[
                  styles.scanButtonText,
                  { color: colors.primaryForeground },
                ]}
              >
                {t("roomCard.scanQr")}
              </Text>
            </Pressable>
          ) : room.today_status === "completed" ? (
            <View style={styles.footerStatus}>
              <Ionicons
                name="checkmark-done-outline"
                size={15}
                color={colors.accentForeground}
              />
              <Text
                style={[
                  styles.footerStatusText,
                  { color: colors.accentForeground },
                ]}
              >
                {t("roomCard.completedToday")}
              </Text>
            </View>
          ) : (
            <Text
              style={[
                styles.footerStatusText,
                { color: colors.mutedForeground },
              ]}
            >
              {t("roomCard.offToday")}
            </Text>
          )}
        </View>
      </View>
    </View>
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
    gap: 12,
  },
  summarySection: {
    gap: 10,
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
  scheduleList: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  schedulePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radius.sm,
    borderWidth: 1,
  },
  scheduleDot: {
    width: 6,
    height: 6,
    borderRadius: radius.full,
  },
  schedulePillText: {
    fontSize: 11,
    fontWeight: "600",
  },
  divider: {
    height: 1,
  },
  footerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  frequencyGroup: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  frequencyText: {
    flex: 1,
    fontSize: 12,
    fontWeight: "500",
  },
  scanButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.md,
  },
  scanButtonText: {
    fontSize: 12,
    fontWeight: "700",
  },
  footerStatus: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  footerStatusText: {
    fontSize: 12,
    fontWeight: "600",
  },
});
