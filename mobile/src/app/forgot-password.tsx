import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";

import { toApiError } from "@/api/client";
import { useToast } from "@/components/feedback/toast-provider";
import { LanguageToggle } from "@/components/language-toggle";
import { ThemeToggle } from "@/components/theme-toggle";
import { useAuth } from "@/hooks/use-auth";
import { useI18n, type TranslateFn } from "@/i18n";
import { radius, useTheme } from "@/theme";

const MAX_EMAIL_LENGTH = 254;
const RESEND_COOLDOWN_SECONDS = 60;

function validateEmail(email: string, t: TranslateFn): string | undefined {
  const trimmedEmail = email.trim();

  if (!trimmedEmail) {
    return t("validation.emailRequired");
  }

  if (trimmedEmail.length > MAX_EMAIL_LENGTH) {
    return t("validation.emailTooLong", { max: MAX_EMAIL_LENGTH });
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
    return t("validation.emailInvalid");
  }

  return undefined;
}

export default function ForgotPasswordScreen() {
  const { forgotPassword } = useAuth();
  const { colors, isDark } = useTheme();
  const { t, isRTL } = useI18n();
  const { showError } = useToast();
  const router = useRouter();
  const params = useLocalSearchParams<{ email?: string }>();

  const paramEmail = typeof params.email === "string" ? params.email : "";
  const [emailDraft, setEmailDraft] = useState<string | null>(null);
  const email = emailDraft ?? paramEmail;
  const [isEmailFocused, setIsEmailFocused] = useState(false);
  const [fieldError, setFieldError] = useState<string | undefined>(undefined);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedEmail, setSubmittedEmail] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [wasResent, setWasResent] = useState(false);
  const [cooldownEndsAt, setCooldownEndsAt] = useState<number | null>(null);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);

  const linkColor = isDark ? colors.primary : colors.accentForeground;
  const isSent = submittedEmail !== null && successMessage !== null;

  useEffect(() => {
    if (cooldownEndsAt === null) {
      return;
    }

    const syncRemaining = () => {
      const remaining = Math.max(
        0,
        Math.ceil((cooldownEndsAt - Date.now()) / 1000),
      );
      setCooldownSeconds(remaining);
      if (remaining === 0) {
        setCooldownEndsAt(null);
      }
    };

    const intervalId = setInterval(syncRemaining, 1000);
    const appStateSubscription = AppState.addEventListener(
      "change",
      (nextState) => {
        if (nextState === "active") {
          syncRemaining();
        }
      },
    );

    return () => {
      clearInterval(intervalId);
      appStateSubscription.remove();
    };
  }, [cooldownEndsAt]);

  const navigateToSignIn = () => {
    if (submittedEmail) {
      router.dismissTo({
        pathname: "/sign-in",
        params: { email: submittedEmail },
      });
      return;
    }

    if (router.canGoBack()) {
      router.back();
      return;
    }

    router.replace("/sign-in");
  };

  const requestReset = async (targetEmail: string, isResend: boolean) => {
    setIsSubmitting(true);
    if (isResend) {
      setWasResent(false);
    }

    try {
      const response = await forgotPassword(targetEmail);
      const message = response.message?.trim() || t("forgot.fallbackSuccess");
      setSubmittedEmail(targetEmail);
      setSuccessMessage(message);
      setWasResent(isResend);
      setCooldownSeconds(RESEND_COOLDOWN_SECONDS);
      setCooldownEndsAt(Date.now() + RESEND_COOLDOWN_SECONDS * 1000);
    } catch (error) {
      showError(toApiError(error).message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = async () => {
    if (isSubmitting) return;

    const validationError = validateEmail(email, t);
    setFieldError(validationError);

    if (validationError) {
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    await requestReset(normalizedEmail, false);
  };

  const handleResend = async () => {
    if (isSubmitting || cooldownSeconds > 0 || !submittedEmail) return;
    await requestReset(submittedEmail, true);
  };

  const handleUseDifferentEmail = () => {
    if (isSubmitting) return;
    setEmailDraft(submittedEmail ?? email);
    setSubmittedEmail(null);
    setSuccessMessage(null);
    setWasResent(false);
    setFieldError(undefined);
    setCooldownEndsAt(null);
    setCooldownSeconds(0);
  };

  const getEmailBorderColor = () => {
    if (fieldError) return colors.destructive;
    if (isEmailFocused) return colors.ring;
    return colors.input;
  };

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: colors.background }]}
    >
      <View style={styles.topBar}>
        <Pressable
          onPress={navigateToSignIn}
          disabled={isSubmitting}
          accessibilityRole="button"
          accessibilityLabel={t("forgot.backA11y")}
          hitSlop={8}
          style={({ pressed }) => [
            styles.backButton,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
              opacity: pressed ? 0.75 : 1,
            },
          ]}
        >
          <Ionicons
            name={isRTL ? "arrow-forward" : "arrow-back"}
            size={18}
            color={colors.foreground}
          />
        </Pressable>
        <View style={styles.topBarActions}>
          <LanguageToggle />
          <ThemeToggle />
        </View>
      </View>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.brand}>
            <View
              style={[styles.brandBadge, { backgroundColor: colors.primary }]}
            >
              <Ionicons
                name="sparkles"
                size={18}
                color={colors.primaryForeground}
              />
            </View>
            <View>
              <Text style={[styles.brandTitle, { color: colors.foreground }]}>
                {t("brand.title")}
              </Text>
              <Text
                style={[styles.brandSubtitle, { color: colors.mutedForeground }]}
              >
                {t("brand.subtitle")}
              </Text>
            </View>
          </View>

          <View
            style={[
              styles.card,
              {
                backgroundColor: colors.card,
                borderColor: colors.border,
              },
            ]}
          >
            {isSent ? (
              <View style={styles.sentContainer}>
                <View style={styles.sentHeader}>
                  <View
                    style={[
                      styles.statusBadge,
                      {
                        backgroundColor: colors.accent,
                        borderColor: colors.ring,
                      },
                    ]}
                  >
                    <Ionicons
                      name="mail-outline"
                      size={22}
                      color={colors.accentForeground}
                    />
                  </View>
                  <Text
                    style={[styles.title, { color: colors.cardForeground }]}
                  >
                    {t("forgot.sentTitle")}
                  </Text>
                  <Text
                    style={[
                      styles.description,
                      { color: colors.mutedForeground },
                    ]}
                  >
                    {successMessage}
                  </Text>
                </View>

                <View
                  style={[
                    styles.emailPill,
                    {
                      backgroundColor: colors.muted,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <Ionicons
                    name="at-outline"
                    size={16}
                    color={colors.mutedForeground}
                  />
                  <Text
                    numberOfLines={1}
                    ellipsizeMode="middle"
                    style={[
                      styles.emailPillText,
                      { color: colors.cardForeground },
                    ]}
                  >
                    {submittedEmail}
                  </Text>
                </View>

                {wasResent ? (
                  <View
                    style={[
                      styles.noticeBanner,
                      {
                        backgroundColor: colors.accent,
                        borderColor: colors.ring,
                      },
                    ]}
                  >
                    <Ionicons
                      name="checkmark-circle-outline"
                      size={18}
                      color={colors.accentForeground}
                      style={styles.bannerIcon}
                    />
                    <Text
                      style={[
                        styles.bannerText,
                        { color: colors.accentForeground },
                      ]}
                    >
                      {t("forgot.resentNotice")}
                    </Text>
                  </View>
                ) : null}

                <Text
                  style={[styles.helperText, { color: colors.mutedForeground }]}
                >
                  {t("forgot.helper")}
                </Text>

                <View style={styles.sentActions}>
                  <Pressable
                    onPress={navigateToSignIn}
                    disabled={isSubmitting}
                    accessibilityRole="button"
                    accessibilityState={{ disabled: isSubmitting }}
                    style={({ pressed }) => [
                      styles.submitButton,
                      {
                        backgroundColor: colors.primary,
                        opacity: isSubmitting ? 0.7 : pressed ? 0.88 : 1,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.submitText,
                        { color: colors.primaryForeground },
                      ]}
                    >
                      {t("forgot.backToSignIn")}
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() => void handleResend()}
                    disabled={isSubmitting || cooldownSeconds > 0}
                    accessibilityRole="button"
                    accessibilityState={{
                      disabled: isSubmitting || cooldownSeconds > 0,
                      busy: isSubmitting,
                    }}
                    style={({ pressed }) => [
                      styles.secondaryButton,
                      {
                        backgroundColor: colors.secondary,
                        borderColor: colors.border,
                        opacity:
                          isSubmitting || cooldownSeconds > 0
                            ? 0.6
                            : pressed
                              ? 0.82
                              : 1,
                      },
                    ]}
                  >
                    {isSubmitting ? (
                      <ActivityIndicator
                        size="small"
                        color={colors.secondaryForeground}
                      />
                    ) : null}
                    <Text
                      style={[
                        styles.secondaryButtonText,
                        { color: colors.secondaryForeground },
                      ]}
                    >
                      {isSubmitting
                        ? t("forgot.resending")
                        : cooldownSeconds > 0
                          ? t("forgot.resendIn", { seconds: cooldownSeconds })
                          : t("forgot.resend")}
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={handleUseDifferentEmail}
                    disabled={isSubmitting}
                    hitSlop={8}
                    accessibilityRole="button"
                    style={styles.textActionButton}
                  >
                    <Text style={[styles.footerLink, { color: linkColor }]}>
                      {t("forgot.useDifferentEmail")}
                    </Text>
                  </Pressable>
                </View>
              </View>
            ) : (
              <>
                <View style={styles.cardHeader}>
                  <Text
                    style={[styles.title, { color: colors.cardForeground }]}
                  >
                    {t("forgot.title")}
                  </Text>
                  <Text
                    style={[
                      styles.description,
                      { color: colors.mutedForeground },
                    ]}
                  >
                    {t("forgot.description")}
                  </Text>
                </View>

                <View
                  style={[styles.separator, { backgroundColor: colors.border }]}
                />

                <View style={styles.form}>
                  <View style={styles.field}>
                    <Text
                      style={[styles.label, { color: colors.cardForeground }]}
                    >
                      {t("forgot.emailLabel")}
                    </Text>
                    <TextInput
                      value={email}
                      onChangeText={(value) => {
                        setEmailDraft(value);
                        if (fieldError) {
                          setFieldError(undefined);
                        }
                      }}
                      onFocus={() => setIsEmailFocused(true)}
                      onBlur={() => setIsEmailFocused(false)}
                      placeholder={t("forgot.emailPlaceholder")}
                      placeholderTextColor={colors.mutedForeground}
                      keyboardType="email-address"
                      autoCapitalize="none"
                      autoCorrect={false}
                      autoComplete="email"
                      textContentType="emailAddress"
                      maxLength={MAX_EMAIL_LENGTH}
                      returnKeyType="done"
                      editable={!isSubmitting}
                      onSubmitEditing={() => void handleSubmit()}
                      accessibilityLabel={t("forgot.emailLabel")}
                      style={[
                        styles.input,
                        {
                          backgroundColor: colors.background,
                          borderColor: getEmailBorderColor(),
                          color: colors.foreground,
                        },
                      ]}
                    />
                    {fieldError ? (
                      <Text
                        style={[
                          styles.fieldError,
                          { color: colors.destructive },
                        ]}
                      >
                        {fieldError}
                      </Text>
                    ) : null}
                  </View>

                  <Pressable
                    onPress={() => void handleSubmit()}
                    disabled={isSubmitting}
                    accessibilityRole="button"
                    accessibilityState={{
                      disabled: isSubmitting,
                      busy: isSubmitting,
                    }}
                    style={({ pressed }) => [
                      styles.submitButton,
                      {
                        backgroundColor: colors.primary,
                        opacity: isSubmitting ? 0.7 : pressed ? 0.88 : 1,
                      },
                    ]}
                  >
                    {isSubmitting ? (
                      <ActivityIndicator
                        size="small"
                        color={colors.primaryForeground}
                      />
                    ) : null}
                    <Text
                      style={[
                        styles.submitText,
                        { color: colors.primaryForeground },
                      ]}
                    >
                      {isSubmitting ? t("forgot.sending") : t("forgot.submit")}
                    </Text>
                  </Pressable>
                </View>
              </>
            )}
          </View>

          {!isSent ? (
            <View style={styles.footerRow}>
              <Text
                style={[styles.footerText, { color: colors.mutedForeground }]}
              >
                {t("forgot.footerPrompt")}
              </Text>
              <Pressable
                onPress={navigateToSignIn}
                disabled={isSubmitting}
                hitSlop={8}
                accessibilityRole="link"
              >
                <Text style={[styles.footerLink, { color: linkColor }]}>
                  {t("common.signIn")}
                </Text>
              </Pressable>
            </View>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: 8,
  },
  topBarActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: "center",
    paddingHorizontal: 20,
    paddingVertical: 20,
    paddingBottom: 32,
  },
  brand: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    marginBottom: 24,
  },
  brandBadge: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  brandTitle: {
    fontSize: 18,
    fontWeight: "700",
    letterSpacing: -0.3,
  },
  brandSubtitle: {
    fontSize: 12,
    fontWeight: "500",
  },
  card: {
    width: "100%",
    maxWidth: 420,
    alignSelf: "center",
    borderRadius: radius.xl,
    borderWidth: 1,
    padding: 24,
  },
  cardHeader: {
    gap: 6,
  },
  title: {
    fontSize: 24,
    fontWeight: "600",
    letterSpacing: -0.4,
  },
  description: {
    fontSize: 14,
    lineHeight: 20,
  },
  separator: {
    height: 1,
    marginVertical: 20,
  },
  form: {
    gap: 16,
  },
  sentContainer: {
    gap: 16,
  },
  sentHeader: {
    gap: 8,
  },
  statusBadge: {
    width: 44,
    height: 44,
    borderRadius: radius.lg,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  emailPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  emailPillText: {
    flex: 1,
    fontSize: 14,
    fontWeight: "500",
  },
  helperText: {
    fontSize: 13,
    lineHeight: 19,
  },
  sentActions: {
    gap: 10,
    marginTop: 4,
  },
  noticeBanner: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  bannerIcon: {
    marginTop: 1,
  },
  bannerText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
  },
  field: {
    gap: 6,
  },
  label: {
    fontSize: 14,
    fontWeight: "500",
  },
  input: {
    height: 48,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    fontSize: 15,
  },
  fieldError: {
    fontSize: 12,
  },
  submitButton: {
    height: 48,
    borderRadius: radius.md,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 4,
  },
  submitText: {
    fontSize: 15,
    fontWeight: "600",
  },
  secondaryButton: {
    height: 46,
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
  textActionButton: {
    alignSelf: "center",
    paddingVertical: 6,
  },
  footerRow: {
    marginTop: 20,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  footerText: {
    fontSize: 13,
  },
  footerLink: {
    fontSize: 13,
    fontWeight: "600",
  },
});
