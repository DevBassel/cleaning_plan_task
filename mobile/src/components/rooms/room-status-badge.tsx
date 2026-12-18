import type { ComponentProps } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { useI18n } from "@/i18n";
import { getRoomStatusLabel } from "@/lib/rooms";
import { radius, useTheme, type ThemeColors } from "@/theme";
import type { TodayCleaningStatus } from "@/types/rooms";

type IoniconName = ComponentProps<typeof Ionicons>["name"];

export type StatusPalette = {
  icon: IoniconName;
  accent: string;
  foreground: string;
  background: string;
  border: string;
};

export function getStatusPalette(
  status: TodayCleaningStatus,
  colors: ThemeColors,
): StatusPalette {
  switch (status) {
    case "overdue":
      return {
        icon: "alert-circle",
        accent: colors.destructive,
        foreground: colors.destructive,
        background: colors.destructiveSurface,
        border: colors.destructiveBorder,
      };
    case "due":
      return {
        icon: "time",
        accent: colors.warning,
        foreground: colors.warningForeground,
        background: colors.warningSurface,
        border: colors.warningBorder,
      };
    case "completed":
      return {
        icon: "checkmark-circle",
        accent: colors.ring,
        foreground: colors.accentForeground,
        background: colors.accent,
        border: colors.successBorder,
      };
    case "not_due":
      return {
        icon: "calendar-outline",
        accent: colors.mutedForeground,
        foreground: colors.mutedForeground,
        background: colors.muted,
        border: colors.border,
      };
  }
}

type RoomStatusBadgeProps = {
  status: TodayCleaningStatus;
  compact?: boolean;
};

export function RoomStatusBadge({
  status,
  compact = false,
}: RoomStatusBadgeProps) {
  const { colors } = useTheme();
  const { locale } = useI18n();
  const palette = getStatusPalette(status, colors);
  const label = getRoomStatusLabel(status, locale);

  return (
    <View
      style={[
        styles.badge,
        compact && styles.badgeCompact,
        {
          backgroundColor: palette.background,
          borderColor: palette.border,
        },
      ]}
    >
      <Ionicons
        name={palette.icon}
        size={compact ? 12 : 14}
        color={palette.foreground}
      />
      <Text
        style={[
          styles.label,
          compact && styles.labelCompact,
          { color: palette.foreground },
        ]}
      >
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: "row",
    alignItems: "center",
    flexShrink: 0,
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.full,
    borderWidth: 1,
  },
  badgeCompact: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    gap: 4,
  },
  label: {
    fontSize: 12,
    fontWeight: "600",
  },
  labelCompact: {
    fontSize: 11,
  },
});
