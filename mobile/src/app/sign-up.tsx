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
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";

import { toApiError } from "@/api/client";
import { useToast } from "@/components/feedback/toast-provider";
import { LanguageToggle } from "@/components/language-toggle";
import { ThemeToggle } from "@/components/theme-toggle";
import { useAuth } from "@/hooks/use-auth";
import { useI18n, type TranslateFn } from "@/i18n";
import { radius, useTheme } from "@/theme";

const MAX_NAME_LENGTH = 120;
const MAX_EMAIL_LENGTH = 254;
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 128;

type FieldName = "name" | "email" | "password";

type FieldErrors = {
  name?: string;
  email?: string;
  password?: string;
};

function getPasswordChecks(password: string, t: TranslateFn) {
  return [
    {
      key: "length",
      label: t("signUp.check.length"),
      met: password.length >= MIN_PASSWORD_LENGTH,
    },
    {
      key: "upper",
      label: t("signUp.check.upper"),
      met: /[A-Z]/.test(password),
    },
    {
      key: "lower",
      label: t("signUp.check.lower"),
      met: /[a-z]/.test(password),
    },
    {
      key: "number",
      label: t("signUp.check.number"),
      met: /\d/.test(password),
    },
  ];
}

function validate(
  name: string,
  email: string,
  password: string,
  t: TranslateFn,
): FieldErrors {
  const errors: FieldErrors = {};
  const trimmedName = name.trim();
  const trimmedEmail = email.trim();

  if (!trimmedName) {
    errors.name = t("validation.nameRequired");
  } else if (trimmedName.length > MAX_NAME_LENGTH) {
    errors.name = t("validation.nameTooLong", { max: MAX_NAME_LENGTH });
  }

  if (!trimmedEmail) {
    errors.email = t("validation.emailRequired");
  } else if (trimmedEmail.length > MAX_EMAIL_LENGTH) {
    errors.email = t("validation.emailTooLong", { max: MAX_EMAIL_LENGTH });
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
    errors.email = t("validation.emailInvalid");
  }

  if (!password) {
    errors.password = t("validation.passwordRequired");
  } else if (password.length < MIN_PASSWORD_LENGTH) {
    errors.password = t("validation.passwordTooShort", {
      min: MIN_PASSWORD_LENGTH,
    });
  } else if (password.length > MAX_PASSWORD_LENGTH) {
    errors.password = t("validation.passwordTooLong", {
      max: MAX_PASSWORD_LENGTH,
    });
  } else if (
    !/[a-z]/.test(password) ||
    !/[A-Z]/.test(password) ||
    !/\d/.test(password)
  ) {
    errors.password = t("validation.passwordComplexity");
  }

  return errors;
}

export default function SignUpScreen() {
  const { register } = useAuth();
  const { colors, isDark } = useTheme();
  const { t, isRTL } = useI18n();
  const { showError } = useToast();
  const router = useRouter();

  const emailInputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const passwordInputRef = useRef<ComponentRef<typeof TextInput>>(null);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [focusedField, setFocusedField] = useState<FieldName | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const passwordChecks = getPasswordChecks(password, t);
  const linkColor = isDark ? colors.primary : colors.accentForeground;

  const navigateToSignIn = () => {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace("/sign-in");
  };

  const handleSubmit = async () => {
    if (isSubmitting) return;

    const errors = validate(name, email, password, t);
    setFieldErrors(errors);

    if (errors.name || errors.email || errors.password) {
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();

    setIsSubmitting(true);
    try {
      const result = await register({
        name: name.trim(),
        email: normalizedEmail,
        password,
      });

      if (!result.signedIn) {
        router.replace({
          pathname: "/sign-in",
          params: { email: normalizedEmail, registered: "1" },
        });
      }
    } catch (error) {
      showError(toApiError(error).message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const getBorderColor = (field: FieldName) => {
    if (fieldErrors[field]) return colors.destructive;
    if (focusedField === field) return colors.ring;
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
          accessibilityLabel={t("signUp.backA11y")}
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
            <View style={styles.cardHeader}>
              <Text style={[styles.title, { color: colors.cardForeground }]}>
                {t("signUp.title")}
              </Text>
              <Text
                style={[styles.description, { color: colors.mutedForeground }]}
              >
                {t("signUp.description")}
              </Text>
            </View>

            <View
              style={[styles.separator, { backgroundColor: colors.border }]}
            />

            <View style={styles.form}>
              <View style={styles.field}>
                <Text style={[styles.label, { color: colors.cardForeground }]}>
                  {t("signUp.nameLabel")}
                </Text>
                <TextInput
                  value={name}
                  onChangeText={(value) => {
                    setName(value);
                    if (fieldErrors.name) {
                      setFieldErrors((current) => ({
                        ...current,
                        name: undefined,
                      }));
                    }
                  }}
                  onFocus={() => setFocusedField("name")}
                  onBlur={() => setFocusedField(null)}
                  placeholder={t("signUp.namePlaceholder")}
                  placeholderTextColor={colors.mutedForeground}
                  autoCapitalize="words"
                  autoCorrect={false}
                  autoComplete="name"
                  textContentType="name"
                  maxLength={MAX_NAME_LENGTH}
                  returnKeyType="next"
                  editable={!isSubmitting}
                  onSubmitEditing={() => emailInputRef.current?.focus()}
                  accessibilityLabel={t("signUp.nameLabel")}
                  style={[
                    styles.input,
                    {
                      backgroundColor: colors.background,
                      borderColor: getBorderColor("name"),
                      color: colors.foreground,
                    },
                  ]}
                />
                {fieldErrors.name ? (
                  <Text
                    style={[styles.fieldError, { color: colors.destructive }]}
                  >
                    {fieldErrors.name}
                  </Text>
                ) : null}
              </View>

              <View style={styles.field}>
                <Text style={[styles.label, { color: colors.cardForeground }]}>
                  {t("signUp.emailLabel")}
                </Text>
                <TextInput
                  ref={emailInputRef}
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
                  placeholder={t("signUp.emailPlaceholder")}
                  placeholderTextColor={colors.mutedForeground}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="email"
                  textContentType="emailAddress"
                  maxLength={MAX_EMAIL_LENGTH}
                  returnKeyType="next"
                  editable={!isSubmitting}
                  onSubmitEditing={() => passwordInputRef.current?.focus()}
                  accessibilityLabel={t("signUp.emailLabel")}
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
                <Text style={[styles.label, { color: colors.cardForeground }]}>
                  {t("signUp.passwordLabel")}
                </Text>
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
                    placeholder={t("signUp.passwordPlaceholder")}
                    placeholderTextColor={colors.mutedForeground}
                    secureTextEntry={!showPassword}
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="new-password"
                    textContentType="newPassword"
                    maxLength={MAX_PASSWORD_LENGTH}
                    returnKeyType="done"
                    editable={!isSubmitting}
                    onSubmitEditing={() => void handleSubmit()}
                    accessibilityLabel={t("signUp.passwordLabel")}
                    style={[styles.passwordInput, { color: colors.foreground }]}
                  />
                  <Pressable
                    onPress={() => setShowPassword((prev) => !prev)}
                    disabled={isSubmitting}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel={
                      showPassword
                        ? t("signUp.hidePassword")
                        : t("signUp.showPassword")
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

                <View style={styles.checksRow}>
                  {passwordChecks.map((check) => (
                    <View key={check.key} style={styles.checkItem}>
                      <Ionicons
                        name={
                          check.met ? "checkmark-circle" : "ellipse-outline"
                        }
                        size={14}
                        color={
                          check.met
                            ? colors.accentForeground
                            : colors.mutedForeground
                        }
                      />
                      <Text
                        style={[
                          styles.checkLabel,
                          {
                            color: check.met
                              ? colors.accentForeground
                              : colors.mutedForeground,
                          },
                        ]}
                      >
                        {check.label}
                      </Text>
                    </View>
                  ))}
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
                  {isSubmitting ? t("signUp.creating") : t("signUp.submit")}
                </Text>
              </Pressable>
            </View>
          </View>

          <View style={styles.footerRow}>
            <Text
              style={[styles.footerText, { color: colors.mutedForeground }]}
            >
              {t("signUp.footerPrompt")}
            </Text>
            <Pressable
              onPress={navigateToSignIn}
              disabled={isSubmitting}
              hitSlop={8}
              accessibilityRole="link"
            >
              <Text style={[styles.footerLink, { color: linkColor }]}>
                {t("signUp.footerLink")}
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
  checksRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    paddingTop: 2,
  },
  checkItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  checkLabel: {
    fontSize: 12,
    fontWeight: "500",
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
