import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type PropsWithChildren,
} from "react";
import {
  AccessibilityInfo,
  Animated,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useI18n } from "@/i18n";
import { radius, useTheme } from "@/theme";

export type ToastVariant = "error" | "success" | "info";

export type ToastAction = {
  label: string;
  onPress: () => void;
};

export type ToastOptions = {
  title?: string;
  action?: ToastAction;
  /** Auto-dismiss delay in milliseconds. Use `null` to keep the toast visible. */
  duration?: number | null;
  onDismiss?: () => void;
};

type IoniconName = ComponentProps<typeof Ionicons>["name"];

type ToastPalette = {
  border: string;
  icon: IoniconName;
  iconColor: string;
  iconBackground: string;
  titleColor: string;
  actionBackground: string;
  actionColor: string;
};

type ToastItem = {
  id: number;
  variant: ToastVariant;
  message: string;
  title?: string;
  action?: ToastAction;
  onDismiss?: () => void;
};

export type ToastContextValue = {
  showError: (message: string, options?: ToastOptions) => void;
  showSuccess: (message: string, options?: ToastOptions) => void;
  showInfo: (message: string, options?: ToastOptions) => void;
  dismiss: () => void;
};

const ToastContext = createContext<ToastContextValue | null>(null);

const DEFAULT_DURATIONS: Record<ToastVariant, number> = {
  error: 5000,
  success: 3500,
  info: 4000,
};

const HIDDEN_TRANSLATE_Y = -14;
const USE_NATIVE_DRIVER = Platform.OS !== "web";

export function ToastProvider({ children }: PropsWithChildren) {
  const { colors } = useTheme();
  const { t, isRTL } = useI18n();
  const insets = useSafeAreaInsets();
  const [current, setCurrent] = useState<ToastItem | null>(null);

  const currentRef = useRef<ToastItem | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isVisibleRef = useRef(false);
  const sequenceRef = useRef(0);
  const idRef = useRef(0);
  const [opacity] = useState(() => new Animated.Value(0));
  const [translateY] = useState(
    () => new Animated.Value(HIDDEN_TRANSLATE_Y),
  );

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const dismiss = useCallback(() => {
    clearTimer();
    const item = currentRef.current;
    if (!item) {
      return;
    }

    currentRef.current = null;
    isVisibleRef.current = false;
    item.onDismiss?.();

    const sequence = ++sequenceRef.current;
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 0,
        duration: 160,
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
      Animated.timing(translateY, {
        toValue: HIDDEN_TRANSLATE_Y,
        duration: 160,
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
    ]).start(() => {
      if (sequence === sequenceRef.current) {
        setCurrent(null);
      }
    });
  }, [clearTimer, opacity, translateY]);

  const show = useCallback(
    (variant: ToastVariant, message: string, options?: ToastOptions) => {
      clearTimer();

      const previous = currentRef.current;
      if (previous) {
        previous.onDismiss?.();
      }

      sequenceRef.current += 1;

      const item: ToastItem = {
        id: ++idRef.current,
        variant,
        message,
        title: options?.title,
        action: options?.action,
        onDismiss: options?.onDismiss,
      };

      currentRef.current = item;
      setCurrent(item);

      const wasVisible = isVisibleRef.current;
      isVisibleRef.current = true;
      opacity.stopAnimation();
      translateY.stopAnimation();

      if (wasVisible) {
        opacity.setValue(1);
        translateY.setValue(0);
      } else {
        opacity.setValue(0);
        translateY.setValue(HIDDEN_TRANSLATE_Y);
        Animated.parallel([
          Animated.timing(opacity, {
            toValue: 1,
            duration: 180,
            useNativeDriver: USE_NATIVE_DRIVER,
          }),
          Animated.timing(translateY, {
            toValue: 0,
            duration: 180,
            useNativeDriver: USE_NATIVE_DRIVER,
          }),
        ]).start();
      }

      const duration =
        options?.duration === undefined
          ? DEFAULT_DURATIONS[variant]
          : options.duration;
      if (duration !== null) {
        timerRef.current = setTimeout(() => {
          timerRef.current = null;
          dismiss();
        }, Math.max(0, duration));
      }

      const announcement = options?.title
        ? `${options.title}. ${message}`
        : message;
      AccessibilityInfo.announceForAccessibility(announcement);
    },
    [clearTimer, dismiss, opacity, translateY],
  );

  useEffect(
    () => () => {
      clearTimer();
    },
    [clearTimer],
  );

  const value = useMemo<ToastContextValue>(
    () => ({
      showError: (message, options) => show("error", message, options),
      showSuccess: (message, options) => show("success", message, options),
      showInfo: (message, options) => show("info", message, options),
      dismiss,
    }),
    [dismiss, show],
  );

  let palette: ToastPalette = {
    border: colors.destructiveBorder,
    icon: "alert-circle",
    iconColor: colors.destructive,
    iconBackground: colors.destructiveSurface,
    titleColor: colors.destructive,
    actionBackground: colors.destructiveSurface,
    actionColor: colors.destructive,
  };

  if (current?.variant === "success") {
    palette = {
      border: colors.successBorder,
      icon: "checkmark-circle",
      iconColor: colors.accentForeground,
      iconBackground: colors.accent,
      titleColor: colors.accentForeground,
      actionBackground: colors.accent,
      actionColor: colors.accentForeground,
    };
  } else if (current?.variant === "info") {
    palette = {
      border: colors.border,
      icon: "information-circle",
      iconColor: colors.secondaryForeground,
      iconBackground: colors.secondary,
      titleColor: colors.foreground,
      actionBackground: colors.secondary,
      actionColor: colors.secondaryForeground,
    };
  }

  return (
    <ToastContext.Provider value={value}>
      {children}
      <View
        pointerEvents="box-none"
        style={[styles.viewport, { top: insets.top + 8 }]}
      >
        {current ? (
          <Animated.View
            accessibilityRole="alert"
            accessibilityLiveRegion="assertive"
            style={[
              styles.toast,
              {
                backgroundColor: colors.popover,
                borderColor: palette.border,
                opacity,
                transform: [{ translateY }],
                flexDirection: isRTL ? "row-reverse" : "row",
              },
            ]}
          >
            <View
              style={[
                styles.iconBadge,
                { backgroundColor: palette.iconBackground },
              ]}
            >
              <Ionicons
                name={palette.icon}
                size={18}
                color={palette.iconColor}
              />
            </View>

            <View
              style={[
                styles.content,
                { alignItems: isRTL ? "flex-end" : "flex-start" },
              ]}
            >
              {current.title ? (
                <Text
                  style={[
                    styles.title,
                    {
                      color: palette.titleColor,
                      textAlign: isRTL ? "right" : "left",
                    },
                  ]}
                >
                  {current.title}
                </Text>
              ) : null}
              <Text
                style={[
                  styles.message,
                  {
                    color: colors.popoverForeground,
                    textAlign: isRTL ? "right" : "left",
                  },
                ]}
              >
                {current.message}
              </Text>

              {current.action ? (
                <Pressable
                  onPress={() => {
                    const action = current.action;
                    dismiss();
                    action?.onPress();
                  }}
                  hitSlop={6}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    styles.actionButton,
                    {
                      backgroundColor: palette.actionBackground,
                      opacity: pressed ? 0.75 : 1,
                      alignSelf: isRTL ? "flex-end" : "flex-start",
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.actionText,
                      { color: palette.actionColor },
                    ]}
                  >
                    {current.action.label}
                  </Text>
                </Pressable>
              ) : null}
            </View>

            <Pressable
              onPress={dismiss}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={t("common.dismiss")}
              style={({ pressed }) => [
                styles.closeButton,
                { opacity: pressed ? 0.6 : 1 },
              ]}
            >
              <Ionicons
                name="close"
                size={18}
                color={colors.mutedForeground}
              />
            </Pressable>
          </Animated.View>
        ) : null}
      </View>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error("useToast must be used within a ToastProvider");
  }
  return context;
}

const styles = StyleSheet.create({
  viewport: {
    position: "absolute",
    left: 16,
    right: 16,
    zIndex: 1000,
    elevation: 1000,
    alignItems: "center",
  },
  toast: {
    width: "100%",
    maxWidth: 520,
    alignItems: "flex-start",
    gap: 10,
    borderWidth: 1,
    borderRadius: radius.lg,
    paddingHorizontal: 12,
    paddingVertical: 12,
    shadowColor: "#000000",
    shadowOpacity: 0.24,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 10,
  },
  iconBadge: {
    width: 28,
    height: 28,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
  },
  content: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  title: {
    fontSize: 13,
    fontWeight: "700",
  },
  message: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: "500",
  },
  actionButton: {
    marginTop: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.sm,
  },
  actionText: {
    fontSize: 12,
    fontWeight: "700",
  },
  closeButton: {
    padding: 2,
    marginTop: 1,
  },
});
