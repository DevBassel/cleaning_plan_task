import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import {
  CameraView,
  useCameraPermissions,
  type BarcodeScanningResult,
} from "expo-camera";

import { useToast } from "@/components/feedback/toast-provider";
import { useI18n } from "@/i18n";
import { isValidQrTokenFormat, normalizeQrToken } from "@/lib/scans";
import { radius, useTheme } from "@/theme";

type QrCameraScannerProps = {
  isActive: boolean;
  onQrCaptured: (qrToken: string) => void;
};

export function QrCameraScanner({
  isActive,
  onQrCaptured,
}: QrCameraScannerProps) {
  const { colors } = useTheme();
  const { t } = useI18n();
  const { showError } = useToast();
  const [permission, requestPermission] = useCameraPermissions();
  const [torchEnabled, setTorchEnabled] = useState(false);
  const [prevIsActive, setPrevIsActive] = useState(isActive);
  const [mountError, setMountError] = useState<string | null>(null);
  const scanLockRef = useRef(false);

  if (prevIsActive !== isActive) {
    setPrevIsActive(isActive);
    if (!isActive) {
      setTorchEnabled(false);
    }
  }

  useEffect(() => {
    if (isActive) {
      scanLockRef.current = false;
    }
  }, [isActive]);

  const handleBarcodeScanned = useCallback(
    (result: BarcodeScanningResult) => {
      if (scanLockRef.current || !isActive) {
        return;
      }

      scanLockRef.current = true;
      const token = normalizeQrToken(result.data ?? "");

      if (!isValidQrTokenFormat(token)) {
        showError(t("scanner.invalidQr"), {
          action: {
            label: t("scanner.scanAgain"),
            onPress: () => {
              scanLockRef.current = false;
            },
          },
          onDismiss: () => {
            scanLockRef.current = false;
          },
        });
        return;
      }

      onQrCaptured(token);
    },
    [isActive, onQrCaptured, showError, t],
  );

  const handleMountError = useCallback(
    (message?: string) => {
      const errorMessage = message || t("scanner.mountErrorFallback");
      setMountError(errorMessage);
      showError(errorMessage, {
        title: t("scanner.cameraUnavailable"),
        duration: null,
        action: {
          label: t("scanner.retryCamera"),
          onPress: () => {
            scanLockRef.current = false;
            setMountError(null);
          },
        },
        onDismiss: () => {
          setMountError(null);
        },
      });
    },
    [showError, t],
  );

  const handleRequestPermission = useCallback(async () => {
    await requestPermission();
  }, [requestPermission]);

  const handleOpenSettings = useCallback(() => {
    void Linking.openSettings();
  }, []);

  if (!permission) {
    return (
      <View style={styles.centeredContainer}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={[styles.helperText, { color: colors.mutedForeground }]}>
          {t("scanner.checkingPermission")}
        </Text>
      </View>
    );
  }

  if (!permission.granted) {
    const canAskAgain = permission.canAskAgain;

    return (
      <View style={styles.centeredContainer}>
        <View
          style={[
            styles.permissionCard,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <View
            style={[styles.permissionIcon, { backgroundColor: colors.accent }]}
          >
            <Ionicons
              name="camera-outline"
              size={28}
              color={colors.accentForeground}
            />
          </View>

          <View style={styles.permissionCopy}>
            <Text
              style={[styles.permissionTitle, { color: colors.cardForeground }]}
            >
              {t("scanner.permissionTitle")}
            </Text>
            <Text
              style={[
                styles.permissionDescription,
                { color: colors.mutedForeground },
              ]}
            >
              {t("scanner.permissionDesc")}
            </Text>
          </View>

          <Pressable
            onPress={canAskAgain ? handleRequestPermission : handleOpenSettings}
            accessibilityRole="button"
            accessibilityLabel={
              canAskAgain
                ? t("scanner.allowCameraA11y")
                : t("scanner.openSettingsA11y")
            }
            style={({ pressed }) => [
              styles.primaryButton,
              {
                backgroundColor: colors.primary,
                opacity: pressed ? 0.85 : 1,
              },
            ]}
          >
            <Ionicons
              name={canAskAgain ? "camera" : "settings-outline"}
              size={18}
              color={colors.primaryForeground}
            />
            <Text
              style={[
                styles.primaryButtonText,
                { color: colors.primaryForeground },
              ]}
            >
              {canAskAgain
                ? t("scanner.allowCamera")
                : t("scanner.openSettings")}
            </Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View
        style={[
          styles.cameraFrame,
          { backgroundColor: "#000000", borderColor: colors.border },
        ]}
      >
        {isActive && !mountError ? (
          <CameraView
            style={StyleSheet.absoluteFill}
            facing="back"
            enableTorch={torchEnabled}
            barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
            onBarcodeScanned={handleBarcodeScanned}
            onMountError={(event) => {
              handleMountError(event.message);
            }}
          />
        ) : null}

        {!mountError ? (
          <View
            pointerEvents="box-none"
            style={[StyleSheet.absoluteFill, styles.overlay]}
          >
            <View style={styles.topControls}>
              <View style={styles.policyPill}>
                <Ionicons
                  name="shield-checkmark-outline"
                  size={14}
                  color={colors.primary}
                />
                <Text style={styles.policyPillText}>
                  {t("scanner.policyPill")}
                </Text>
              </View>

              <Pressable
                onPress={() => setTorchEnabled((prev) => !prev)}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={
                  torchEnabled
                    ? t("scanner.torchOffA11y")
                    : t("scanner.torchOnA11y")
                }
                style={({ pressed }) => [
                  styles.torchButton,
                  {
                    backgroundColor: torchEnabled
                      ? colors.primary
                      : "rgba(11, 18, 32, 0.72)",
                    opacity: pressed ? 0.8 : 1,
                  },
                ]}
              >
                <Ionicons
                  name={torchEnabled ? "flash" : "flash-outline"}
                  size={20}
                  color={torchEnabled ? colors.primaryForeground : "#ffffff"}
                />
              </Pressable>
            </View>

            <View style={styles.viewfinderWrapper}>
              <View style={styles.viewfinderBox}>
                <View
                  style={[
                    styles.corner,
                    styles.cornerTopLeft,
                    { borderColor: colors.primary },
                  ]}
                />
                <View
                  style={[
                    styles.corner,
                    styles.cornerTopRight,
                    { borderColor: colors.primary },
                  ]}
                />
                <View
                  style={[
                    styles.corner,
                    styles.cornerBottomLeft,
                    { borderColor: colors.primary },
                  ]}
                />
                <View
                  style={[
                    styles.corner,
                    styles.cornerBottomRight,
                    { borderColor: colors.primary },
                  ]}
                />
              </View>
              <Text style={styles.viewfinderHint}>
                {t("scanner.viewfinderHint")}
              </Text>
            </View>

            <View style={styles.bottomSpacer} />
          </View>
        ) : null}
      </View>

      <View
        style={[
          styles.infoBar,
          { backgroundColor: colors.card, borderColor: colors.border },
        ]}
      >
        <Ionicons
          name="qr-code-outline"
          size={18}
          color={colors.accentForeground}
        />
        <Text style={[styles.infoBarText, { color: colors.mutedForeground }]}>
          {t("scanner.infoBar")}
        </Text>
      </View>
    </View>
  );
}

const CORNER_SIZE = 28;
const CORNER_THICKNESS = 4;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 20,
    paddingBottom: 16,
    gap: 12,
  },
  centeredContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
    gap: 12,
  },
  helperText: {
    fontSize: 14,
    fontWeight: "500",
  },
  permissionCard: {
    width: "100%",
    borderRadius: radius.xl,
    borderWidth: 1,
    padding: 24,
    gap: 18,
    alignItems: "center",
  },
  permissionIcon: {
    width: 56,
    height: 56,
    borderRadius: radius.lg,
    alignItems: "center",
    justifyContent: "center",
  },
  permissionCopy: {
    gap: 8,
    alignItems: "center",
  },
  permissionTitle: {
    fontSize: 18,
    fontWeight: "700",
    textAlign: "center",
  },
  permissionDescription: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: "center",
  },
  primaryButton: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    paddingHorizontal: 18,
    borderRadius: radius.lg,
  },
  primaryButtonText: {
    fontSize: 15,
    fontWeight: "700",
  },
  cameraFrame: {
    flex: 1,
    borderRadius: radius.xl,
    borderWidth: 1,
    overflow: "hidden",
    position: "relative",
  },
  overlay: {
    justifyContent: "space-between",
    padding: 16,
  },
  topControls: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  policyPill: {
    flexShrink: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(11, 18, 32, 0.78)",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.full,
  },
  policyPillText: {
    color: "#f8fafc",
    fontSize: 12,
    fontWeight: "600",
  },
  torchButton: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  viewfinderWrapper: {
    alignItems: "center",
    gap: 14,
  },
  viewfinderBox: {
    width: 224,
    height: 224,
    position: "relative",
  },
  corner: {
    position: "absolute",
    width: CORNER_SIZE,
    height: CORNER_SIZE,
  },
  cornerTopLeft: {
    top: 0,
    left: 0,
    borderTopWidth: CORNER_THICKNESS,
    borderLeftWidth: CORNER_THICKNESS,
    borderTopLeftRadius: radius.md,
  },
  cornerTopRight: {
    top: 0,
    right: 0,
    borderTopWidth: CORNER_THICKNESS,
    borderRightWidth: CORNER_THICKNESS,
    borderTopRightRadius: radius.md,
  },
  cornerBottomLeft: {
    bottom: 0,
    left: 0,
    borderBottomWidth: CORNER_THICKNESS,
    borderLeftWidth: CORNER_THICKNESS,
    borderBottomLeftRadius: radius.md,
  },
  cornerBottomRight: {
    bottom: 0,
    right: 0,
    borderBottomWidth: CORNER_THICKNESS,
    borderRightWidth: CORNER_THICKNESS,
    borderBottomRightRadius: radius.md,
  },
  viewfinderHint: {
    color: "#ffffff",
    fontSize: 13,
    fontWeight: "600",
    backgroundColor: "rgba(11, 18, 32, 0.72)",
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: radius.full,
    overflow: "hidden",
  },
  bottomSpacer: {
    height: 16,
  },
  infoBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: radius.lg,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  infoBarText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: "500",
  },
});
