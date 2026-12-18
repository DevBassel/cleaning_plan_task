import { useState } from "react";
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { SafeAreaView } from "react-native-safe-area-context";

import { useI18n } from "@/i18n";
import { formatScanDateAndTime } from "@/lib/scans";
import { radius, useTheme } from "@/theme";
import type { ScanWithRoom } from "@/types/scans";

type HistoryPhotoPreviewModalProps = {
  scan: ScanWithRoom | null;
  onClose: () => void;
};

export function HistoryPhotoPreviewModal({
  scan,
  onClose,
}: HistoryPhotoPreviewModalProps) {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null);

  const photoUrl = scan?.photo_url ?? null;
  const isImageReady = photoUrl !== null && loadedUrl === photoUrl;
  const hasImageError = photoUrl !== null && failedUrl === photoUrl;

  return (
    <Modal
      visible={scan !== null && Boolean(photoUrl)}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <SafeAreaView
        style={styles.backdrop}
        edges={["top", "bottom", "left", "right"]}
      >
        <View style={styles.topBar}>
          <View style={styles.captionGroup}>
            <Text numberOfLines={1} style={styles.roomTitle}>
              {scan?.room.name ?? ""}
            </Text>
            {scan ? (
              <Text numberOfLines={1} style={styles.roomMeta}>
                {scan.room.floor} ·{" "}
                {formatScanDateAndTime(scan.scanned_at, locale)}
              </Text>
            ) : null}
          </View>

          <Pressable
            onPress={onClose}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={t("photoPreview.closeA11y")}
            style={({ pressed }) => [
              styles.closeButton,
              { opacity: pressed ? 0.75 : 1 },
            ]}
          >
            <Ionicons name="close" size={22} color="#ffffff" />
          </Pressable>
        </View>

        <View style={styles.imageStage}>
          {photoUrl && !hasImageError ? (
            <>
              <Image
                source={{ uri: photoUrl }}
                style={styles.fullImage}
                resizeMode="contain"
                onLoadEnd={() => setLoadedUrl(photoUrl)}
                onError={() => setFailedUrl(photoUrl)}
                accessibilityLabel={
                  scan
                    ? t("photoPreview.photoA11y", { room: scan.room.name })
                    : t("photoPreview.cleaningPhotoA11y")
                }
              />
              {!isImageReady ? (
                <View style={styles.loaderOverlay}>
                  <ActivityIndicator size="large" color={colors.primary} />
                </View>
              ) : null}
            </>
          ) : (
            <View
              style={[
                styles.errorBox,
                {
                  backgroundColor: colors.card,
                  borderColor: colors.border,
                },
              ]}
            >
              <Ionicons
                name="image-outline"
                size={32}
                color={colors.mutedForeground}
              />
              <Text
                style={[styles.errorTitle, { color: colors.cardForeground }]}
              >
                {t("photoPreview.unable")}
              </Text>
              <Text
                style={[
                  styles.errorSubtitle,
                  { color: colors.mutedForeground },
                ]}
              >
                {t("photoPreview.unableDesc")}
              </Text>
            </View>
          )}
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(7, 11, 20, 0.94)",
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 14,
    gap: 12,
  },
  captionGroup: {
    flex: 1,
    gap: 2,
  },
  roomTitle: {
    color: "#f8fafc",
    fontSize: 16,
    fontWeight: "700",
  },
  roomMeta: {
    color: "#9aa3b2",
    fontSize: 12,
    fontWeight: "500",
  },
  closeButton: {
    width: 38,
    height: 38,
    borderRadius: radius.full,
    backgroundColor: "rgba(255, 255, 255, 0.14)",
    alignItems: "center",
    justifyContent: "center",
  },
  imageStage: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
    paddingBottom: 24,
  },
  fullImage: {
    width: "100%",
    height: "100%",
  },
  loaderOverlay: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  errorBox: {
    borderRadius: radius.xl,
    borderWidth: 1,
    paddingHorizontal: 24,
    paddingVertical: 20,
    alignItems: "center",
    gap: 6,
    maxWidth: 300,
  },
  errorTitle: {
    fontSize: 15,
    fontWeight: "600",
    marginTop: 4,
  },
  errorSubtitle: {
    fontSize: 13,
    lineHeight: 18,
    textAlign: "center",
  },
});
