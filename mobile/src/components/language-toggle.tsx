import { Pressable, StyleSheet, Text } from "react-native";

import { useI18n } from "@/i18n";
import { radius, useTheme } from "@/theme";

export function LanguageToggle() {
  const { colors } = useTheme();
  const { locale, t, toggleLocale } = useI18n();

  const label =
    locale === "ar" ? t("language.shortEnglish") : t("language.shortArabic");
  const accessibilityLabel =
    locale === "ar"
      ? t("language.switchToEnglish")
      : t("language.switchToArabic");

  return (
    <Pressable
      onPress={toggleLocale}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      hitSlop={8}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: colors.card,
          borderColor: colors.border,
          opacity: pressed ? 0.75 : 1,
        },
      ]}
    >
      <Text style={[styles.label, { color: colors.foreground }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  label: {
    fontSize: 14,
    fontWeight: "700",
  },
});
