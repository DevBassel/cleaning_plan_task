import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { useI18n, type TranslationKey } from "@/i18n";
import { radius, useTheme } from "@/theme";
import type {
  HistoryDateRangeFilter,
  HistoryPhotoFilter,
} from "@/types/scans";

const DATE_RANGE_OPTIONS: readonly {
  value: HistoryDateRangeFilter;
  labelKey: TranslationKey;
}[] = [
  { value: "all", labelKey: "historyFilter.allTime" },
  { value: "today", labelKey: "historyFilter.today" },
  { value: "7d", labelKey: "historyFilter.last7" },
  { value: "30d", labelKey: "historyFilter.last30" },
];

const PHOTO_FILTER_OPTIONS: readonly {
  value: HistoryPhotoFilter;
  labelKey: TranslationKey;
}[] = [
  { value: "all", labelKey: "historyFilter.allScans" },
  { value: "with_photo", labelKey: "historyFilter.withPhoto" },
  { value: "without_photo", labelKey: "historyFilter.noPhoto" },
];

type HistoryFilterBarProps = {
  dateRange: HistoryDateRangeFilter;
  onSelectDateRange: (value: HistoryDateRangeFilter) => void;
  photoFilter: HistoryPhotoFilter;
  onSelectPhotoFilter: (value: HistoryPhotoFilter) => void;
};

export function HistoryFilterBar({
  dateRange,
  onSelectDateRange,
  photoFilter,
  onSelectPhotoFilter,
}: HistoryFilterBarProps) {
  const { colors } = useTheme();
  const { t } = useI18n();

  return (
    <View style={styles.container}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.row}
      >
        {DATE_RANGE_OPTIONS.map((option) => {
          const isSelected = dateRange === option.value;
          const label = t(option.labelKey);
          return (
            <Pressable
              key={option.value}
              onPress={() => onSelectDateRange(option.value)}
              accessibilityRole="tab"
              accessibilityState={{ selected: isSelected }}
              accessibilityLabel={t("historyFilter.byDateA11y", { label })}
              style={({ pressed }) => [
                styles.datePill,
                {
                  backgroundColor: isSelected ? colors.primary : colors.card,
                  borderColor: isSelected ? colors.primary : colors.border,
                  opacity: pressed ? 0.84 : 1,
                },
              ]}
            >
              <Text
                style={[
                  styles.datePillText,
                  {
                    color: isSelected
                      ? colors.primaryForeground
                      : colors.mutedForeground,
                  },
                ]}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.row}
      >
        {PHOTO_FILTER_OPTIONS.map((option) => {
          const isSelected = photoFilter === option.value;
          const label = t(option.labelKey);
          return (
            <Pressable
              key={option.value}
              onPress={() => onSelectPhotoFilter(option.value)}
              accessibilityRole="tab"
              accessibilityState={{ selected: isSelected }}
              accessibilityLabel={t("historyFilter.photoA11y", { label })}
              style={({ pressed }) => [
                styles.photoPill,
                {
                  backgroundColor: isSelected ? colors.accent : colors.card,
                  borderColor: isSelected ? colors.ring : colors.border,
                  opacity: pressed ? 0.84 : 1,
                },
              ]}
            >
              {option.value === "with_photo" ? (
                <Ionicons
                  name="camera-outline"
                  size={13}
                  color={
                    isSelected
                      ? colors.accentForeground
                      : colors.mutedForeground
                  }
                />
              ) : null}
              <Text
                style={[
                  styles.photoPillText,
                  {
                    color: isSelected
                      ? colors.accentForeground
                      : colors.mutedForeground,
                  },
                ]}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 8,
    paddingBottom: 10,
  },
  row: {
    paddingHorizontal: 20,
    gap: 8,
    alignItems: "center",
  },
  datePill: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: radius.full,
    borderWidth: 1,
  },
  datePillText: {
    fontSize: 13,
    fontWeight: "600",
  },
  photoPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  photoPillText: {
    fontSize: 12,
    fontWeight: "600",
  },
});
