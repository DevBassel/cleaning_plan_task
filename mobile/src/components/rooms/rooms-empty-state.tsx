import type { ComponentProps } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { useI18n } from "@/i18n";
import { radius, useTheme } from "@/theme";

type IoniconName = ComponentProps<typeof Ionicons>["name"];

type RoomsEmptyStateProps =
  | {
      variant: "no-rooms";
      onRefresh: () => void;
      onScanPress: () => void;
    }
  | {
      variant: "no-results";
      onClearFilters: () => void;
    }
  | {
      variant: "error";
      onRetry: () => void;
    };

export function RoomsEmptyState(props: RoomsEmptyStateProps) {
  const { colors } = useTheme();
  const { t } = useI18n();

  let icon: IoniconName;
  let iconBg: string;
  let iconColor: string;
  let title: string;
  let description: string;
  let primaryLabel: string;
  let primaryIcon: IoniconName;
  let onPrimaryPress: () => void;

  if (props.variant === "error") {
    icon = "cloud-offline-outline";
    iconBg = colors.destructiveSurface;
    iconColor = colors.destructive;
    title = t("rooms.errorTitle");
    description = t("common.loadErrorDesc");
    primaryLabel = t("rooms.tryAgain");
    primaryIcon = "refresh-outline";
    onPrimaryPress = props.onRetry;
  } else if (props.variant === "no-results") {
    icon = "search-outline";
    iconBg = colors.secondary;
    iconColor = colors.secondaryForeground;
    title = t("rooms.noResultsTitle");
    description = t("rooms.noResultsDesc");
    primaryLabel = t("rooms.clearFilters");
    primaryIcon = "close-circle-outline";
    onPrimaryPress = props.onClearFilters;
  } else {
    icon = "business-outline";
    iconBg = colors.accent;
    iconColor = colors.accentForeground;
    title = t("rooms.noRoomsTitle");
    description = t("rooms.noRoomsDesc");
    primaryLabel = t("common.refresh");
    primaryIcon = "refresh-outline";
    onPrimaryPress = props.onRefresh;
  }

  return (
    <View style={styles.wrapper}>
      <View
        style={[
          styles.card,
          { backgroundColor: colors.card, borderColor: colors.border },
        ]}
      >
        <View style={[styles.iconBadge, { backgroundColor: iconBg }]}>
          <Ionicons name={icon} size={24} color={iconColor} />
        </View>

        <View style={styles.copy}>
          <Text style={[styles.title, { color: colors.cardForeground }]}>
            {title}
          </Text>
          <Text
            style={[styles.description, { color: colors.mutedForeground }]}
          >
            {description}
          </Text>
        </View>

        <View style={styles.actions}>
          <Pressable
            onPress={onPrimaryPress}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.primaryButton,
              {
                backgroundColor: colors.primary,
                opacity: pressed ? 0.85 : 1,
              },
            ]}
          >
            <Ionicons
              name={primaryIcon}
              size={18}
              color={colors.primaryForeground}
            />
            <Text
              style={[
                styles.primaryButtonText,
                { color: colors.primaryForeground },
              ]}
            >
              {primaryLabel}
            </Text>
          </Pressable>

          {props.variant === "no-rooms" ? (
            <Pressable
              onPress={props.onScanPress}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.secondaryButton,
                {
                  backgroundColor: colors.secondary,
                  borderColor: colors.border,
                  opacity: pressed ? 0.82 : 1,
                },
              ]}
            >
              <Ionicons
                name="qr-code-outline"
                size={18}
                color={colors.secondaryForeground}
              />
              <Text
                style={[
                  styles.secondaryButtonText,
                  { color: colors.secondaryForeground },
                ]}
              >
                {t("rooms.scanRoomQr")}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    flex: 1,
    justifyContent: "center",
    paddingVertical: 20,
  },
  card: {
    borderRadius: radius.xl,
    borderWidth: 1,
    padding: 20,
    gap: 16,
  },
  iconBadge: {
    width: 48,
    height: 48,
    borderRadius: radius.lg,
    alignItems: "center",
    justifyContent: "center",
  },
  copy: {
    gap: 6,
  },
  title: {
    fontSize: 18,
    fontWeight: "600",
  },
  description: {
    fontSize: 14,
    lineHeight: 20,
  },
  actions: {
    gap: 10,
  },
  primaryButton: {
    height: 44,
    borderRadius: radius.md,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  primaryButtonText: {
    fontSize: 14,
    fontWeight: "600",
  },
  secondaryButton: {
    height: 44,
    borderRadius: radius.md,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  secondaryButtonText: {
    fontSize: 14,
    fontWeight: "600",
  },
});
