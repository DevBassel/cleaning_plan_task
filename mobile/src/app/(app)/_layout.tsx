import { Stack } from "expo-router";

import { useTheme } from "@/theme";

export const unstable_settings = {
  anchor: "(tabs)",
};

export default function AppLayout() {
  const { colors } = useTheme();

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Screen name="(tabs)" />
    </Stack>
  );
}
