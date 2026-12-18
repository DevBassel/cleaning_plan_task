import { useRef, useState, type ComponentRef } from "react";
import {
  ActivityIndicator,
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

type FieldErrors = {
  email?: string;
  password?: string;
};

function validate(
  email: string,
  password: string,
  t: TranslateFn,
): FieldErrors {
  const errors: FieldErrors = {};
  const trimmedEmail = email.trim();

  if (!trimmedEmail) {
    errors.email = t("validation.emailRequired");
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
    errors.email = t("validation.emailInvalid");
  }

  if (!password) {
    errors.password = t("validation.passwordRequired");
  }

  return errors;
}

export default function SignInScreen() {
  const { login } = useAuth();
  const { colors, isDark } = useTheme();
  const { t } = useI18n();
  const { showError } = useToast();
  const router = useRouter();
  const params = useLocalSearchParams<{
    email?: string;
    registered?: string;
  }>();
  const passwordInputRef = useRef<ComponentRef<typeof TextInput>>(null);

  const paramEmail = typeof params.email === "string" ? params.email : "";
  const [lastParamEmail, setLastParamEmail] = useState(paramEmail);
  const [email, setEmail] = useState(paramEmail);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [focusedField, setFocusedField] = useState<"email" | "password" | null>(
    null,
  );
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (paramEmail !== lastParamEmail) {
    setLastParamEmail(paramEmail);
    if (paramEmail) {
      setEmail(paramEmail);
      if (fieldErrors.email) {
        setFieldErrors((current) => ({ ...current, email: undefined }));
      }
    }
  }

  const showRegisteredNotice = params.registered === "1";
  const linkColor = isDark ? colors.primary : colors.accentForeground;

  const handleForgotPassword = () => {
    const trimmedEmail = email.trim();
    if (trimmedEmail) {
      router.push({
        pathname: "/forgot-password",
        params: { email: trimmedEmail },
      });
      return;
    }

    router.push("/forgot-password");
  };

  const handleSubmit = async () => {
    if (isSubmitting) return;

    const errors = validate(email, password, t);
    setFieldErrors(errors);

    if (errors.email || errors.password) {
      return;
    }

    setIsSubmitting(true);
    try {
      await login({
        email: email.trim().toLowerCase(),
        password,
      });
    } catch (error) {
      showError(toApiError(error).message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const getBorderColor = (field: "email" | "password") => {
    if (fieldErrors[field]) return colors.destructive;
    if (focusedField === field) return colors.ring;
    return colors.input;
  };

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: colors.background }]}
    >
      <View style={styles.topBar}>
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
            <View style={styles.cardHeader}>
              <Text style={[styles.title, { color: colors.cardForeground }]}>
                {t("signIn.title")}
              </Text>
              <Text
                style={[styles.description, { color: colors.mutedForeground }]}
              >
                {t("signIn.description")}
              </Text>
            </View>

            <View
              style={[styles.separator, { backgroundColor: colors.border }]}
            />

            <View style={styles.form}>
              {showRegisteredNotice ? (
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
                    {t("signIn.registeredNotice")}
                  </Text>
                </View>
              ) : null}

              <View style={styles.field}>
                <Text style={[styles.label, { color: colors.cardForeground }]}>
                  {t("signIn.emailLabel")}
                </Text>
                <TextInput
                  value={email}
                  onChangeText={(value) => {
                    setEmail(value);
                    if (fieldErrors.email) {
                      setFieldErrors((current) => ({
                        ...current,
                        email: undefined,
                      }));
                    }
                  }}
                  onFocus={() => setFocusedField("email")}
                  onBlur={() => setFocusedField(null)}
                  placeholder={t("signIn.emailPlaceholder")}
                  placeholderTextColor={colors.mutedForeground}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="email"
                  textContentType="emailAddress"
                  returnKeyType="next"
                  editable={!isSubmitting}
                  onSubmitEditing={() => passwordInputRef.current?.focus()}
                  accessibilityLabel={t("signIn.emailLabel")}
                  style={[
                    styles.input,
                    {
                      backgroundColor: colors.background,
                      borderColor: getBorderColor("email"),
                      color: colors.foreground,
                    },
                  ]}
                />
                {fieldErrors.email ? (
                  <Text
                    style={[styles.fieldError, { color: colors.destructive }]}
                  >
                    {fieldErrors.email}
                  </Text>
                ) : null}
              </View>

              <View style={styles.field}>
                <View style={styles.labelRow}>
                  <Text style={[styles.label, { color: colors.cardForeground }]}>
                    {t("signIn.passwordLabel")}
                  </Text>
                  <Pressable
                    onPress={handleForgotPassword}
                    disabled={isSubmitting}
                    hitSlop={8}
                    accessibilityRole="link"
                  >
                    <Text style={[styles.forgotLink, { color: linkColor }]}>
                      {t("signIn.forgotLink")}
                    </Text>
                  </Pressable>
                </View>
                <View
                  style={[
                    styles.passwordWrapper,
                    {
                      backgroundColor: colors.background,
                      borderColor: getBorderColor("password"),
                    },
                  ]}
                >
                  <TextInput
                    ref={passwordInputRef}
                    value={password}
                    onChangeText={(value) => {
                      setPassword(value);
                      if (fieldErrors.password) {
                        setFieldErrors((current) => ({
                          ...current,
                          password: undefined,
                        }));
                      }
                    }}
                    onFocus={() => setFocusedField("password")}
                    onBlur={() => setFocusedField(null)}
                    placeholder={t("signIn.passwordPlaceholder")}
                    placeholderTextColor={colors.mutedForeground}
                    secureTextEntry={!showPassword}
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="current-password"
                    textContentType="password"
                    returnKeyType="done"
                    editable={!isSubmitting}
                    onSubmitEditing={() => void handleSubmit()}
                    accessibilityLabel={t("signIn.passwordLabel")}
                    style={[styles.passwordInput, { color: colors.foreground }]}
                  />
                  <Pressable
                    onPress={() => setShowPassword((prev) => !prev)}
                    disabled={isSubmitting}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel={
                      showPassword
                        ? t("signIn.hidePassword")
                        : t("signIn.showPassword")
                    }
                    style={styles.eyeButton}
                  >
                    <Ionicons
                      name={showPassword ? "eye-off-outline" : "eye-outline"}
                      size={20}
                      color={colors.mutedForeground}
                    />
                  </Pressable>
                </View>
                {fieldErrors.password ? (
                  <Text
                    style={[styles.fieldError, { color: colors.destructive }]}
                  >
                    {fieldErrors.password}
                  </Text>
                ) : null}
              </View>

              <Pressable
                onPress={() => void handleSubmit()}
                disabled={isSubmitting}
                accessibilityRole="button"
                accessibilityState={{ disabled: isSubmitting, busy: isSubmitting }}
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
                  {isSubmitting ? t("signIn.signingIn") : t("signIn.submit")}
                </Text>
              </Pressable>
            </View>
          </View>

          <View style={styles.footerRow}>
            <Text
              style={[styles.footerText, { color: colors.mutedForeground }]}
            >
              {t("signIn.footerPrompt")}
            </Text>
            <Pressable
              onPress={() => router.push("/sign-up")}
              disabled={isSubmitting}
              hitSlop={8}
              accessibilityRole="link"
            >
              <Text style={[styles.footerLink, { color: linkColor }]}>
                {t("signIn.footerLink")}
              </Text>
            </Pressable>
          </View>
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
    paddingHorizontal: 20,
    paddingTop: 8,
    alignItems: "flex-end",
  },
  topBarActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: "center",
    paddingHorizontal: 20,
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
    gap: 4,
  },
  title: {
    fontSize: 24,
    fontWeight: "600",
    letterSpacing: -0.4,
  },
  description: {
    fontSize: 14,
  },
  separator: {
    height: 1,
    marginVertical: 20,
  },
  form: {
    gap: 16,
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
  labelRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  label: {
    fontSize: 14,
    fontWeight: "500",
  },
  forgotLink: {
    fontSize: 13,
    fontWeight: "600",
  },
  input: {
    height: 48,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    fontSize: 15,
  },
  passwordWrapper: {
    height: 48,
    borderWidth: 1,
    borderRadius: radius.md,
    flexDirection: "row",
    alignItems: "center",
    paddingStart: 14,
    paddingEnd: 10,
  },
  passwordInput: {
    flex: 1,
    height: "100%",
    fontSize: 15,
  },
  eyeButton: {
    padding: 4,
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
