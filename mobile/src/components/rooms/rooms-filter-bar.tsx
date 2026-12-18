import { useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { useI18n, type TranslationKey } from "@/i18n";
import { radius, useTheme, type ThemeColors } from "@/theme";
import type { RoomStatusFilter } from "@/types/rooms";

type StatusTabOption = {
  value: RoomStatusFilter;
  labelKey: TranslationKey;
};

const BASE_STATUS_TABS: readonly StatusTabOption[] = [
  { value: "all", labelKey: "roomsFilter.tab.all" },
  { value: "due", labelKey: "roomsFilter.tab.due" },
  { value: "completed", labelKey: "roomsFilter.tab.completed" },
  { value: "overdue", labelKey: "roomsFilter.tab.overdue" },
];

type RoomsFilterBarProps = {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  selectedStatus: RoomStatusFilter;
  onSelectStatus: (status: RoomStatusFilter) => void;
  statusCounts: Record<RoomStatusFilter, number>;
  showNotDueTab: boolean;
  floors: readonly string[];
  selectedFloor: string | null;
  onSelectFloor: (floor: string | null) => void;
};

function getStatusTabColors(
  status: RoomStatusFilter,
  selected: boolean,
  colors: ThemeColors,
) {
  if (!selected) {
    return {
      background: colors.card,
      border: colors.border,
      text: colors.mutedForeground,
      countBg: colors.secondary,
      countText: colors.mutedForeground,
    };
  }

  switch (status) {
    case "all":
      return {
        background: colors.primary,
        border: colors.primary,
        text: colors.primaryForeground,
        countBg: "rgba(7, 27, 19, 0.14)",
        countText: colors.primaryForeground,
      };
    case "due":
      return {
        background: colors.warningSurface,
        border: colors.warning,
        text: colors.warningForeground,
        countBg: colors.warningBorder,
        countText: colors.warningForeground,
      };
    case "completed":
      return {
        background: colors.accent,
        border: colors.ring,
        text: colors.accentForeground,
        countBg: colors.successBorder,
        countText: colors.accentForeground,
      };
    case "overdue":
      return {
        background: colors.destructiveSurface,
        border: colors.destructive,
        text: colors.destructive,
        countBg: colors.destructiveBorder,
        countText: colors.destructive,
      };
    case "not_due":
      return {
        background: colors.secondary,
        border: colors.mutedForeground,
        text: colors.foreground,
        countBg: colors.border,
        countText: colors.foreground,
      };
  }
}

export function RoomsFilterBar({
  searchQuery,
  onSearchChange,
  selectedStatus,
  onSelectStatus,
  statusCounts,
  showNotDueTab,
  floors,
  selectedFloor,
  onSelectFloor,
}: RoomsFilterBarProps) {
  const { colors } = useTheme();
  const { t } = useI18n();
  const [isSearchFocused, setIsSearchFocused] = useState(false);

  const statusTabs: readonly StatusTabOption[] = showNotDueTab
    ? [...BASE_STATUS_TABS, { value: "not_due", labelKey: "roomsFilter.tab.not_due" }]
    : BASE_STATUS_TABS;

  return (
    <View style={styles.container}>
      <View style={styles.searchWrapper}>
        <View
          style={[
            styles.searchBox,
            {
              backgroundColor: colors.card,
              borderColor: isSearchFocused ? colors.ring : colors.input,
            },
          ]}
        >
          <Ionicons
            name="search-outline"
            size={18}
            color={isSearchFocused ? colors.ring : colors.mutedForeground}
          />
          <TextInput
            value={searchQuery}
            onChangeText={onSearchChange}
            onFocus={() => setIsSearchFocused(true)}
            onBlur={() => setIsSearchFocused(false)}
            placeholder={t("roomsFilter.searchPlaceholder")}
            placeholderTextColor={colors.mutedForeground}
            returnKeyType="search"
            autoCapitalize="none"
            autoCorrect={false}
            accessibilityLabel={t("roomsFilter.searchA11y")}
            style={[styles.searchInput, { color: colors.foreground }]}
          />
          {searchQuery.length > 0 ? (
            <Pressable
              onPress={() => onSearchChange("")}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={t("roomsFilter.clearSearchA11y")}
              style={styles.clearButton}
            >
              <Ionicons
                name="close-circle"
                size={18}
                color={colors.mutedForeground}
              />
            </Pressable>
          ) : null}
        </View>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.tabsRow}
      >
        {statusTabs.map((tab) => {
          const isSelected = selectedStatus === tab.value;
          const palette = getStatusTabColors(tab.value, isSelected, colors);
          const count = statusCounts[tab.value];
          const tabLabel = t(tab.labelKey);

          return (
            <Pressable
              key={tab.value}
              onPress={() => onSelectStatus(tab.value)}
              accessibilityRole="tab"
              accessibilityState={{ selected: isSelected }}
              accessibilityLabel={t("roomsFilter.statusA11y", {
                label: tabLabel,
                count,
              })}
              style={({ pressed }) => [
                styles.statusTab,
                {
                  backgroundColor: palette.background,
                  borderColor: palette.border,
                  opacity: pressed ? 0.84 : 1,
                },
              ]}
            >
              <Text style={[styles.statusTabLabel, { color: palette.text }]}>
                {tabLabel}
              </Text>
              <View
                style={[styles.countPill, { backgroundColor: palette.countBg }]}
              >
                <Text
                  style={[styles.countText, { color: palette.countText }]}
                >
                  {count}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>

      {floors.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.tabsRow}
        >
          <Pressable
            onPress={() => onSelectFloor(null)}
            accessibilityRole="tab"
            accessibilityState={{ selected: selectedFloor === null }}
            accessibilityLabel={t("roomsFilter.allFloors")}
            style={({ pressed }) => [
              styles.floorTab,
              {
                backgroundColor:
                  selectedFloor === null ? colors.accent : colors.card,
                borderColor:
                  selectedFloor === null ? colors.ring : colors.border,
                opacity: pressed ? 0.84 : 1,
              },
            ]}
          >
            <Ionicons
              name="layers-outline"
              size={13}
              color={
                selectedFloor === null
                  ? colors.accentForeground
                  : colors.mutedForeground
              }
            />
            <Text
              style={[
                styles.floorTabLabel,
                {
                  color:
                    selectedFloor === null
                      ? colors.accentForeground
                      : colors.mutedForeground,
                },
              ]}
            >
              {t("roomsFilter.allFloors")}
            </Text>
          </Pressable>

          {floors.map((floor) => {
            const isSelected = selectedFloor === floor;
            return (
              <Pressable
                key={floor}
                onPress={() => onSelectFloor(isSelected ? null : floor)}
                accessibilityRole="tab"
                accessibilityState={{ selected: isSelected }}
                accessibilityLabel={t("roomsFilter.byFloor", { floor })}
                style={({ pressed }) => [
                  styles.floorTab,
                  {
                    backgroundColor: isSelected ? colors.accent : colors.card,
                    borderColor: isSelected ? colors.ring : colors.border,
                    opacity: pressed ? 0.84 : 1,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.floorTabLabel,
                    {
                      color: isSelected
                        ? colors.accentForeground
                        : colors.mutedForeground,
                    },
                  ]}
                >
                  {floor}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 10,
    paddingBottom: 10,
  },
  searchWrapper: {
    paddingHorizontal: 20,
  },
  searchBox: {
    height: 44,
    borderRadius: radius.md,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    height: "100%",
    fontSize: 14,
  },
  clearButton: {
    padding: 2,
  },
  tabsRow: {
    paddingHorizontal: 20,
    gap: 8,
    alignItems: "center",
  },
  statusTab: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingStart: 12,
    paddingEnd: 8,
    paddingVertical: 7,
    borderRadius: radius.full,
    borderWidth: 1,
  },
  statusTabLabel: {
    fontSize: 13,
    fontWeight: "600",
  },
  countPill: {
    minWidth: 20,
    height: 20,
    paddingHorizontal: 6,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  countText: {
    fontSize: 11,
    fontWeight: "700",
  },
  floorTab: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  floorTabLabel: {
    fontSize: 12,
    fontWeight: "600",
  },
});
