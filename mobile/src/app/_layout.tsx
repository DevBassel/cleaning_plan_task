import type { PropsWithChildren } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { LocaleProvider, Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { SplashScreenController } from "@/components/splash-screen-controller";
import { ToastProvider } from "@/components/feedback/toast-provider";
import { useAuth } from "@/hooks/use-auth";
import { I18nProvider, useI18n } from "@/i18n";
import { AuthProvider } from "@/providers/auth-provider";
import { OfflineSyncProvider } from "@/providers/offline-sync-provider";
import { ThemeProvider, useTheme } from "@/theme";

function LocalizedRoot({ children }: PropsWithChildren) {
  const { direction } = useI18n();

  return (
    <LocaleProvider direction={direction}>
      <View style={[styles.root, { direction }]}>{children}</View>
    </LocaleProvider>
  );
}

function RootNavigator() {
  const { isAuthenticated, isLoading } = useAuth();
  const { colors, isDark } = useTheme();

  if (isLoading) {
    return (
      <View style={[styles.loading, { backgroundColor: colors.background }]}>
        <StatusBar style={isDark ? "light" : "dark"} />
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <>
      <StatusBar style={isDark ? "light" : "dark"} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Protected guard={isAuthenticated} redirectTo="sign-in">
          <Stack.Screen name="(app)" />
        </Stack.Protected>

        <Stack.Protected guard={!isAuthenticated} redirectTo="(app)">
          <Stack.Screen name="sign-in" />
          <Stack.Screen name="sign-up" />
          <Stack.Screen name="forgot-password" />
        </Stack.Protected>
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <I18nProvider>
          <LocalizedRoot>
            <ToastProvider>
              <AuthProvider>
                <OfflineSyncProvider>
                  <SplashScreenController />
                  <RootNavigator />
                </OfflineSyncProvider>
              </AuthProvider>
            </ToastProvider>
          </LocalizedRoot>
        </I18nProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  loading: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
});
