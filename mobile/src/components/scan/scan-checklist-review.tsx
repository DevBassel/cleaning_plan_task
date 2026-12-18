import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Image,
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
import * as ImagePicker from "expo-image-picker";

import { useToast } from "@/components/feedback/toast-provider";
import { useI18n, type TranslationKey } from "@/i18n";
import {
  buildChecklistPayload,
  buildProofPhotoFileName,
  DEFAULT_CHECKLIST_ITEMS,
  formatScanTimestamp,
  maskQrToken,
  MAX_CHECKLIST_NOTES_LENGTH,
  MAX_PHOTO_SIZE_BYTES,
  resolveSupportedPhotoMimeType,
} from "@/lib/scans";
import { radius, useTheme } from "@/theme";
import type {
  CapturedQrEntry,
  ScanChecklist,
  SelectedProofPhoto,
} from "@/types/scans";

type ScanChecklistReviewProps = {
  capturedEntry: CapturedQrEntry;
  isSubmitting: boolean;
  onRescan: () => void;
  onSubmit: (params: {
    checklist: ScanChecklist;
    photo: SelectedProofPhoto | null;
  }) => void;
};

export function ScanChecklistReview({
  capturedEntry,
  isSubmitting,
  onRescan,
  onSubmit,
}: ScanChecklistReviewProps) {
  const { colors } = useTheme();
  const { t, tp, locale } = useI18n();
  const { showError } = useToast();
  const [checkedItems, setCheckedItems] = useState<Record<string, boolean>>({});
  const [notes, setNotes] = useState("");
  const [photo, setPhoto] = useState<SelectedProofPhoto | null>(null);

  const checklistItems = DEFAULT_CHECKLIST_ITEMS.map((item) => ({
    ...item,
    label: t(`checklist.${item.key}.label` as TranslationKey),
    description: t(`checklist.${item.key}.description` as TranslationKey),
  }));

  const checkedCount = Object.values(checkedItems).filter(Boolean).length;

  const toggleItem = useCallback((key: string) => {
    setCheckedItems((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const handleSelectAsset = useCallback(
    (asset: ImagePicker.ImagePickerAsset) => {
      if (
        typeof asset.fileSize === "number" &&
        asset.fileSize > MAX_PHOTO_SIZE_BYTES
      ) {
        showError(t("review.photoTooLarge"));
        return;
      }

      const mimeType = resolveSupportedPhotoMimeType(asset.mimeType, asset.uri);
      if (!mimeType) {
        showError(t("review.photoFormat"));
        return;
      }

      setPhoto({
        uri: asset.uri,
        mimeType,
        fileName: asset.fileName?.trim() || buildProofPhotoFileName(mimeType),
        fileSize: asset.fileSize,
      });
    },
    [showError, t],
  );

  const handleTakePhoto = useCallback(async () => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      showError(t("review.cameraPermMsg"), {
        title: t("review.cameraPermTitle"),
      });
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ["images"],
      quality: 0.75,
      preferredAssetRepresentationMode:
        ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
    });

    if (!result.canceled && result.assets[0]) {
      handleSelectAsset(result.assets[0]);
    }
  }, [handleSelectAsset, showError, t]);

  const handlePickFromLibrary = useCallback(async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      showError(t("review.libraryPermMsg"), {
        title: t("review.libraryPermTitle"),
      });
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.75,
      preferredAssetRepresentationMode:
        ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
    });

    if (!result.canceled && result.assets[0]) {
      handleSelectAsset(result.assets[0]);
    }
  }, [handleSelectAsset, showError, t]);

  const handleConfirmPress = useCallback(() => {
    const checklist = buildChecklistPayload(checkedItems, notes);
    onSubmit({ checklist, photo });
  }, [checkedItems, notes, onSubmit, photo]);

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Verified QR Entry Banner */}
        <View
          style={[
            styles.verifiedCard,
            {
              backgroundColor: colors.accent,
              borderColor: colors.successBorder,
            },
          ]}
        >
          <View style={styles.verifiedLeft}>
            <View
              style={[styles.verifiedIcon, { backgroundColor: colors.primary }]}
            >
              <Ionicons
                name="qr-code"
                size={18}
                color={colors.primaryForeground}
              />
            </View>
            <View style={styles.verifiedCopy}>
              <Text
                style={[
                  styles.verifiedTitle,
                  { color: colors.accentForeground },
                ]}
              >
                {t("review.roomScanned")}
              </Text>
              <Text
                style={[
                  styles.verifiedMeta,
                  { color: colors.accentForeground },
                ]}
              >
                {t("review.entryMeta", {
                  time: formatScanTimestamp(capturedEntry.scannedAt, locale),
                  token: maskQrToken(capturedEntry.qrToken),
                })}
              </Text>
            </View>
          </View>

          <Pressable
            onPress={onRescan}
            disabled={isSubmitting}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={t("review.rescanA11y")}
            style={({ pressed }) => [
              styles.rescanButton,
              {
                backgroundColor: colors.card,
                borderColor: colors.border,
                opacity: pressed || isSubmitting ? 0.65 : 1,
              },
            ]}
          >
            <Ionicons
              name="refresh-outline"
              size={14}
              color={colors.cardForeground}
            />
            <Text style={[styles.rescanText, { color: colors.cardForeground }]}>
              {t("review.rescan")}
            </Text>
          </Pressable>
        </View>

        {/* Optional Checklist Section */}
        <View
          style={[
            styles.sectionCard,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <View style={styles.sectionHeader}>
            <View style={styles.sectionTitleGroup}>
              <Text
                style={[styles.sectionTitle, { color: colors.cardForeground }]}
              >
                {t("review.checklistTitle")}
              </Text>
              <Text
                style={[
                  styles.sectionSubtitle,
                  { color: colors.mutedForeground },
                ]}
              >
                {checkedCount > 0
                  ? tp("review.checklistSelected", checkedCount, {
                      total: DEFAULT_CHECKLIST_ITEMS.length,
                    })
                  : t("review.checklistOptionalHint")}
              </Text>
            </View>
            <View
              style={[
                styles.optionalBadge,
                { backgroundColor: colors.secondary },
              ]}
            >
              <Text
                style={[
                  styles.optionalBadgeText,
                  { color: colors.secondaryForeground },
                ]}
              >
                {t("common.optional")}
              </Text>
            </View>
          </View>

          <View style={styles.checklistList}>
            {checklistItems.map((item) => {
              const checked = Boolean(checkedItems[item.key]);
              return (
                <Pressable
                  key={item.key}
                  onPress={() => toggleItem(item.key)}
                  disabled={isSubmitting}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked }}
                  accessibilityLabel={item.label}
                  style={({ pressed }) => [
                    styles.checklistRow,
                    {
                      backgroundColor: checked
                        ? colors.accent
                        : colors.background,
                      borderColor: checked
                        ? colors.successBorder
                        : colors.border,
                      opacity: pressed ? 0.85 : 1,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.checkbox,
                      {
                        backgroundColor: checked ? colors.primary : colors.card,
                        borderColor: checked ? colors.primary : colors.border,
                      },
                    ]}
                  >
                    {checked ? (
                      <Ionicons
                        name="checkmark"
                        size={14}
                        color={colors.primaryForeground}
                      />
                    ) : null}
                  </View>
                  <View style={styles.checklistCopy}>
                    <Text
                      style={[
                        styles.checklistLabel,
                        { color: colors.cardForeground },
                      ]}
                    >
                      {item.label}
                    </Text>
                    <Text
                      style={[
                        styles.checklistDescription,
                        { color: colors.mutedForeground },
                      ]}
                    >
                      {item.description}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.notesField}>
            <Text
              style={[styles.notesLabel, { color: colors.mutedForeground }]}
            >
              {t("review.notesLabel")}
            </Text>
            <TextInput
              value={notes}
              onChangeText={setNotes}
              editable={!isSubmitting}
              placeholder={t("review.notesPlaceholder")}
              placeholderTextColor={colors.mutedForeground}
              multiline
              maxLength={MAX_CHECKLIST_NOTES_LENGTH}
              textAlignVertical="top"
              style={[
                styles.notesInput,
                {
                  backgroundColor: colors.background,
                  borderColor: colors.input,
                  color: colors.foreground,
                },
              ]}
            />
          </View>
        </View>

        {/* Optional Proof Photo Section */}
        <View
          style={[
            styles.sectionCard,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <View style={styles.sectionHeader}>
            <View style={styles.sectionTitleGroup}>
              <Text
                style={[styles.sectionTitle, { color: colors.cardForeground }]}
              >
                {t("review.proofPhoto")}
              </Text>
              <Text
                style={[
                  styles.sectionSubtitle,
                  { color: colors.mutedForeground },
                ]}
              >
                {t("review.proofPhotoDesc")}
              </Text>
            </View>
            <View
              style={[
                styles.optionalBadge,
                { backgroundColor: colors.secondary },
              ]}
            >
              <Text
                style={[
                  styles.optionalBadgeText,
                  { color: colors.secondaryForeground },
                ]}
              >
                {t("common.optional")}
              </Text>
            </View>
          </View>

          {photo ? (
            <View style={styles.photoPreviewContainer}>
              <Image
                source={{ uri: photo.uri }}
                style={[styles.photoPreview, { borderColor: colors.border }]}
                resizeMode="cover"
                accessibilityLabel={t("review.photoPreviewA11y")}
              />
              <View style={styles.photoActionsRow}>
                <Pressable
                  onPress={() => void handleTakePhoto()}
                  disabled={isSubmitting}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    styles.secondaryActionButton,
                    {
                      backgroundColor: colors.secondary,
                      opacity: pressed || isSubmitting ? 0.7 : 1,
                    },
                  ]}
                >
                  <Ionicons
                    name="camera-outline"
                    size={16}
                    color={colors.secondaryForeground}
                  />
                  <Text
                    style={[
                      styles.secondaryActionText,
                      { color: colors.secondaryForeground },
                    ]}
                  >
                    {t("review.retake")}
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => {
                    setPhoto(null);
                  }}
                  disabled={isSubmitting}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    styles.secondaryActionButton,
                    {
                      backgroundColor: colors.destructiveSurface,
                      borderColor: colors.destructiveBorder,
                      borderWidth: 1,
                      opacity: pressed || isSubmitting ? 0.7 : 1,
                    },
                  ]}
                >
                  <Ionicons
                    name="trash-outline"
                    size={16}
                    color={colors.destructive}
                  />
                  <Text
                    style={[
                      styles.secondaryActionText,
                      { color: colors.destructive },
                    ]}
                  >
                    {t("review.remove")}
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : (
            <View style={styles.photoActionsRow}>
              <Pressable
                onPress={() => void handleTakePhoto()}
                disabled={isSubmitting}
                accessibilityRole="button"
                accessibilityLabel={t("review.takePhotoA11y")}
                style={({ pressed }) => [
                  styles.photoPickerButton,
                  {
                    backgroundColor: colors.background,
                    borderColor: colors.border,
                    opacity: pressed || isSubmitting ? 0.75 : 1,
                  },
                ]}
              >
                <Ionicons
                  name="camera-outline"
                  size={20}
                  color={colors.accentForeground}
                />
                <Text
                  style={[
                    styles.photoPickerLabel,
                    { color: colors.cardForeground },
                  ]}
                >
                  {t("review.takePhoto")}
                </Text>
              </Pressable>

              <Pressable
                onPress={() => void handlePickFromLibrary()}
                disabled={isSubmitting}
                accessibilityRole="button"
                accessibilityLabel={t("review.choosePhotoA11y")}
                style={({ pressed }) => [
                  styles.photoPickerButton,
                  {
                    backgroundColor: colors.background,
                    borderColor: colors.border,
                    opacity: pressed || isSubmitting ? 0.75 : 1,
                  },
                ]}
              >
                <Ionicons
                  name="image-outline"
                  size={20}
                  color={colors.accentForeground}
                />
                <Text
                  style={[
                    styles.photoPickerLabel,
                    { color: colors.cardForeground },
                  ]}
                >
                  {t("review.choosePhoto")}
                </Text>
              </Pressable>
            </View>
          )}
        </View>

        {/* Submit Actions */}
        <View style={styles.submitGroup}>
          <Pressable
            onPress={handleConfirmPress}
            disabled={isSubmitting}
            accessibilityRole="button"
            accessibilityLabel={t("review.confirmA11y")}
            style={({ pressed }) => [
              styles.confirmButton,
              {
                backgroundColor: colors.primary,
                opacity: pressed || isSubmitting ? 0.8 : 1,
              },
            ]}
          >
            {isSubmitting ? (
              <>
                <ActivityIndicator
                  size="small"
                  color={colors.primaryForeground}
                />
                <Text
                  style={[
                    styles.confirmButtonText,
                    { color: colors.primaryForeground },
                  ]}
                >
                  {photo ? t("review.submittingPhoto") : t("review.recording")}
                </Text>
              </>
            ) : (
              <>
                <Ionicons
                  name="checkmark-circle"
                  size={20}
                  color={colors.primaryForeground}
                />
                <Text
                  style={[
                    styles.confirmButtonText,
                    { color: colors.primaryForeground },
                  ]}
                >
                  {t("review.confirm")}
                </Text>
              </>
            )}
          </Pressable>

          <Pressable
            onPress={onRescan}
            disabled={isSubmitting}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.cancelButton,
              {
                borderColor: colors.border,
                opacity: pressed || isSubmitting ? 0.65 : 1,
              },
            ]}
          >
            <Text
              style={[
                styles.cancelButtonText,
                { color: colors.mutedForeground },
              ]}
            >
              {t("review.cancelRescan")}
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 28,
    gap: 16,
  },
  verifiedCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    borderRadius: radius.xl,
    borderWidth: 1,
    padding: 14,
  },
  verifiedLeft: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  verifiedIcon: {
    width: 38,
    height: 38,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  verifiedCopy: {
    flex: 1,
    gap: 2,
  },
  verifiedTitle: {
    fontSize: 15,
    fontWeight: "700",
  },
  verifiedMeta: {
    fontSize: 12,
    fontWeight: "500",
    opacity: 0.9,
  },
  rescanButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  rescanText: {
    fontSize: 12,
    fontWeight: "600",
  },
  sectionCard: {
    borderRadius: radius.xl,
    borderWidth: 1,
    padding: 16,
    gap: 14,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 10,
  },
  sectionTitleGroup: {
    flex: 1,
    gap: 2,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "700",
  },
  sectionSubtitle: {
    fontSize: 12,
    fontWeight: "500",
  },
  optionalBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radius.sm,
  },
  optionalBadgeText: {
    fontSize: 11,
    fontWeight: "600",
  },
  checklistList: {
    gap: 10,
  },
  checklistRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: 12,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
  },
  checklistCopy: {
    flex: 1,
    gap: 2,
  },
  checklistLabel: {
    fontSize: 14,
    fontWeight: "600",
  },
  checklistDescription: {
    fontSize: 12,
    lineHeight: 16,
  },
  notesField: {
    gap: 6,
  },
  notesLabel: {
    fontSize: 12,
    fontWeight: "600",
  },
  notesInput: {
    minHeight: 74,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    lineHeight: 20,
  },
  photoPreviewContainer: {
    gap: 12,
  },
  photoPreview: {
    width: "100%",
    height: 200,
    borderRadius: radius.lg,
    borderWidth: 1,
  },
  photoActionsRow: {
    flexDirection: "row",
    gap: 10,
  },
  photoPickerButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: radius.lg,
    borderWidth: 1,
    paddingVertical: 14,
    paddingHorizontal: 12,
  },
  photoPickerLabel: {
    fontSize: 14,
    fontWeight: "600",
  },
  secondaryActionButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 11,
    borderRadius: radius.md,
  },
  secondaryActionText: {
    fontSize: 13,
    fontWeight: "600",
  },
  submitGroup: {
    gap: 10,
    marginTop: 4,
  },
  confirmButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 15,
    borderRadius: radius.lg,
  },
  confirmButtonText: {
    fontSize: 16,
    fontWeight: "700",
  },
  cancelButton: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    borderRadius: radius.lg,
    borderWidth: 1,
  },
  cancelButtonText: {
    fontSize: 14,
    fontWeight: "600",
  },
});
