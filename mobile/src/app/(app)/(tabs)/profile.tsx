import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { SafeAreaView } from "react-native-safe-area-context";

import { ScreenHeader } from "@/components/screen-header";
import { useAuth } from "@/hooks/use-auth";
import { useI18n } from "@/i18n";
import { radius, useTheme } from "@/theme";

export default function ProfileScreen() {
  const { user, logout } = useAuth();
  const { colors } = useTheme();
  const { t, isRTL } = useI18n();

  return (
    <SafeAreaView
      edges={["top", "left", "right"]}
      style={[styles.safeArea, { backgroundColor: colors.background }]}
    >
      <ScreenHeader title={t("profile.title")} subtitle={t("profile.subtitle")} />

      <View style={styles.content}>
        <View
          style={[
            styles.card,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <View style={styles.userHeader}>
            <View style={styles.userMeta}>
              <Text style={[styles.greeting, { color: colors.mutedForeground }]}>
                {t("profile.signedInAs")}
              </Text>
              <Text style={[styles.name, { color: colors.cardForeground }]}>
                {user?.name ?? t("profile.staffMember")}
              </Text>
              <Text style={[styles.email, { color: colors.mutedForeground }]}>
                {user?.email}
              </Text>
            </View>
            <View
              style={[styles.rolePill, { backgroundColor: colors.accent }]}
            >
              <Text
                style={[styles.roleText, { color: colors.accentForeground }]}
              >
                {user?.role === "staff" ? t("profile.staff") : (user?.role ?? t("profile.staff"))}
              </Text>
            </View>
          </View>

          <View style={[styles.separator, { backgroundColor: colors.border }]} />

          <Pressable
            onPress={() => void logout()}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.logoutButton,
              {
                backgroundColor: colors.secondary,
                borderColor: colors.border,
                opacity: pressed ? 0.8 : 1,
              },
            ]}
          >
            <Ionicons
              name="log-out-outline"
              size={18}
              color={colors.secondaryForeground}
              style={isRTL ? styles.mirroredIcon : undefined}
            />
            <Text
              style={[
                styles.logoutText,
                { color: colors.secondaryForeground },
              ]}
            >
              {t("profile.signOut")}
            </Text>
          </Pressable>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  content: {
    flex: 1,
    padding: 20,
  },
  card: {
    borderRadius: radius.xl,
    borderWidth: 1,
    padding: 20,
  },
  userHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
  },
  userMeta: {
    flex: 1,
    gap: 2,
  },
  greeting: {
    fontSize: 12,
    fontWeight: "500",
  },
  name: {
    fontSize: 20,
    fontWeight: "600",
  },
  email: {
    fontSize: 13,
  },
  rolePill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.full,
  },
  roleText: {
    fontSize: 12,
    fontWeight: "600",
    textTransform: "capitalize",
  },
  separator: {
    height: 1,
    marginVertical: 16,
  },
  logoutButton: {
    height: 44,
    borderRadius: radius.md,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  logoutText: {
    fontSize: 14,
    fontWeight: "600",
  },
  mirroredIcon: {
    transform: [{ scaleX: -1 }],
  },
});
