import type { ComponentProps } from "react";
import type { ColorValue } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Tabs } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useOfflineSync } from "@/hooks/use-offline-sync";
import { useI18n } from "@/i18n";
import { useTheme } from "@/theme";

type IoniconName = ComponentProps<typeof Ionicons>["name"];

function TabIcon({
  name,
  color,
  fallbackColor,
  size,
}: {
  name: IoniconName;
  color: ColorValue;
  fallbackColor: string;
  size: number;
}) {
  return (
    <Ionicons
      name={name}
      size={size}
      color={typeof color === "string" ? color : fallbackColor}
    />
  );
}

export default function TabsLayout() {
  const { colors, isDark } = useTheme();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const { totalQueuedCount, failedCount } = useOfflineSync();

  const bottomInset = Math.max(insets.bottom, 8);
  const activeTintColor = isDark ? colors.primary : colors.accentForeground;
  const historyBadge =
    totalQueuedCount > 0
      ? totalQueuedCount > 99
        ? "99+"
        : totalQueuedCount
      : undefined;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: colors.background },
        tabBarActiveTintColor: activeTintColor,
        tabBarInactiveTintColor: colors.mutedForeground,
        tabBarHideOnKeyboard: true,
        tabBarStyle: {
          backgroundColor: colors.card,
          borderTopColor: colors.border,
          borderTopWidth: 1,
          height: 60 + bottomInset,
          paddingTop: 6,
          paddingBottom: bottomInset,
          elevation: 0,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: "600",
          marginTop: 2,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t("tabs.rooms"),
          tabBarLabel: t("tabs.rooms"),
          tabBarAccessibilityLabel: t("tabs.roomsA11y"),
          tabBarIcon: ({ color, focused, size }) => (
            <TabIcon
              name={focused ? "business" : "business-outline"}
              color={color}
              fallbackColor={focused ? activeTintColor : colors.mutedForeground}
              size={size}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="scan"
        options={{
          title: t("tabs.scan"),
          tabBarLabel: t("tabs.scan"),
          tabBarAccessibilityLabel: t("tabs.scanA11y"),
          tabBarIcon: ({ color, focused, size }) => (
            <TabIcon
              name={focused ? "qr-code" : "qr-code-outline"}
              color={color}
              fallbackColor={focused ? activeTintColor : colors.mutedForeground}
              size={size}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="history"
        options={{
          title: t("tabs.history"),
          tabBarLabel: t("tabs.history"),
          tabBarAccessibilityLabel:
            totalQueuedCount > 0
              ? t("tabs.historyPendingA11y", { count: totalQueuedCount })
              : t("tabs.historyA11y"),
          tabBarBadge: historyBadge,
          tabBarBadgeStyle: {
            backgroundColor:
              failedCount > 0 ? colors.destructive : colors.warning,
            color: colors.primaryForeground,
            fontSize: 10,
            fontWeight: "700",
          },
          tabBarIcon: ({ color, focused, size }) => (
            <TabIcon
              name={focused ? "time" : "time-outline"}
              color={color}
              fallbackColor={focused ? activeTintColor : colors.mutedForeground}
              size={size}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: t("tabs.profile"),
          tabBarLabel: t("tabs.profile"),
          tabBarAccessibilityLabel: t("tabs.profileA11y"),
          tabBarIcon: ({ color, focused, size }) => (
            <TabIcon
              name={focused ? "person" : "person-outline"}
              color={color}
              fallbackColor={focused ? activeTintColor : colors.mutedForeground}
              size={size}
            />
          ),
        }}
      />
    </Tabs>
  );
}
