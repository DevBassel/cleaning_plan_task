import { useCallback, useEffect, useRef, useState } from "react";
import { StyleSheet } from "react-native";
import * as Crypto from "expo-crypto";
import { useFocusEffect, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";

import { toApiError } from "@/api/client";
import { scansApi } from "@/api/scans.api";
import { useToast } from "@/components/feedback/toast-provider";
import { PendingSyncBanner } from "@/components/pending-sync-banner";
import { QrCameraScanner } from "@/components/scan/qr-camera-scanner";
import { ScanChecklistReview } from "@/components/scan/scan-checklist-review";
import { ScanConfirmationView } from "@/components/scan/scan-confirmation-view";
import { ScanQueuedView } from "@/components/scan/scan-queued-view";
import { ScreenHeader } from "@/components/screen-header";
import { useOfflineSync } from "@/hooks/use-offline-sync";
import { useI18n, type TranslateFn } from "@/i18n";
import { isRetryableSyncStatusCode } from "@/lib/offline-scan-queue";
import { useTheme } from "@/theme";
import type {
  CapturedQrEntry,
  QueuedOfflineScan,
  ScanChecklist,
  ScanWithRoom,
  SelectedProofPhoto,
} from "@/types/scans";

type ScanFlowState =
  | { step: "scanner" }
  | {
      step: "review";
      entry: CapturedQrEntry;
      isSubmitting: boolean;
    }
  | {
      step: "queued";
      queuedScan: QueuedOfflineScan;
    }
  | {
      step: "confirmed";
      scan: ScanWithRoom;
      duplicate: boolean;
      localPhoto: SelectedProofPhoto | null;
      photoUploaded: boolean;
    };

type PhotoUploadRetryParams = {
  scan: ScanWithRoom;
  localPhoto: SelectedProofPhoto;
};

function getHeaderSubtitle(
  step: ScanFlowState["step"],
  t: TranslateFn,
): string {
  switch (step) {
    case "scanner":
      return t("scan.subtitle.scanner");
    case "review":
      return t("scan.subtitle.review");
    case "queued":
      return t("scan.subtitle.queued");
    case "confirmed":
      return t("scan.subtitle.confirmed");
  }
}

export default function ScanScreen() {
  const { colors } = useTheme();
  const { t } = useI18n();
  const router = useRouter();
  const { showError, dismiss: dismissToast } = useToast();
  const {
    queuedScans,
    isSyncing,
    enqueueScan,
    syncNow,
  } = useOfflineSync();
  const [isScreenFocused, setIsScreenFocused] = useState(false);
  const [flow, setFlow] = useState<ScanFlowState>({ step: "scanner" });
  const retryPhotoRef = useRef<(params: PhotoUploadRetryParams) => void>(
    () => {},
  );

  useFocusEffect(
    useCallback(() => {
      setIsScreenFocused(true);
      return () => {
        setIsScreenFocused(false);
      };
    }, []),
  );

  // Derive live queue status for the queued view without calling setState in an effect.
  const activeQueuedScan =
    flow.step === "queued"
      ? queuedScans.find((item) => item.scan_id === flow.queuedScan.scan_id) ??
        null
      : null;
  const isQueuedScanAlreadySynced =
    flow.step === "queued" && activeQueuedScan === null;

  const retryPhotoUpload = useCallback(
    async ({ scan, localPhoto }: PhotoUploadRetryParams) => {
      try {
        const uploadResult = await scansApi.uploadScanPhoto(scan.id, localPhoto);
        dismissToast();
        setFlow((previous) =>
          previous.step === "confirmed" && previous.scan.id === scan.id
            ? {
                ...previous,
                scan: {
                  ...previous.scan,
                  photo_url: uploadResult.scan.photo_url,
                },
                photoUploaded: true,
              }
            : previous,
        );
      } catch (error) {
        const apiError = toApiError(error);
        setFlow((previous) =>
          previous.step === "confirmed" && previous.scan.id === scan.id
            ? { ...previous, photoUploaded: false }
            : previous,
        );
        showError(
          t("confirm.photoUploadFailedDesc", { error: apiError.message }),
          {
            title: t("confirm.photoUploadFailed"),
            duration: null,
            action: {
              label: t("confirm.retryPhotoUpload"),
              onPress: () =>
                retryPhotoRef.current({ scan, localPhoto }),
            },
          },
        );
      }
    },
    [dismissToast, showError, t],
  );

  useEffect(() => {
    retryPhotoRef.current = (params) => {
      void retryPhotoUpload(params);
    };
  }, [retryPhotoUpload]);

  const handleQrCaptured = useCallback((qrToken: string) => {
    setFlow({
      step: "review",
      entry: {
        scanId: Crypto.randomUUID(),
        qrToken,
        scannedAt: new Date().toISOString(),
      },
      isSubmitting: false,
    });
  }, []);

  const handleResetToScanner = useCallback(() => {
    dismissToast();
    setFlow({ step: "scanner" });
  }, [dismissToast]);

  const handleOpenHistory = useCallback(() => {
    dismissToast();
    setFlow({ step: "scanner" });
    router.navigate("/history");
  }, [dismissToast, router]);

  const handleSubmitReview = useCallback(
    async ({
      checklist,
      photo,
    }: {
      checklist: ScanChecklist;
      photo: SelectedProofPhoto | null;
    }) => {
      if (flow.step !== "review") {
        return;
      }

      const { entry } = flow;

      setFlow({
        step: "review",
        entry,
        isSubmitting: true,
      });

      let confirmedScan: ScanWithRoom;
      let duplicate: boolean;

      try {
        const response = await scansApi.confirmScan({
          scan_id: entry.scanId,
          qr_token: entry.qrToken,
          scanned_at: entry.scannedAt,
          checklist,
        });
        confirmedScan = response.scan;
        duplicate = response.duplicate;
      } catch (error) {
        const apiError = toApiError(error);

        // No network / timeout / transient server error → queue locally with
        // client scan_id (UUID) + scanned_at timestamp for safe idempotent auto-sync.
        if (isRetryableSyncStatusCode(apiError.statusCode)) {
          const queued = await enqueueScan({
            scan_id: entry.scanId,
            qr_token: entry.qrToken,
            scanned_at: entry.scannedAt,
            checklist,
            photo,
            scan_synced: false,
            last_error: apiError.message,
            last_error_status_code: apiError.statusCode,
          });

          if (queued) {
            setFlow({ step: "queued", queuedScan: queued });
            return;
          }
        }

        setFlow({
          step: "review",
          entry,
          isSubmitting: false,
        });
        showError(apiError.message, { title: t("review.errorTitle") });
        return;
      }

      if (!photo) {
        setFlow({
          step: "confirmed",
          scan: confirmedScan,
          duplicate,
          localPhoto: null,
          photoUploaded: false,
        });
        return;
      }

      try {
        const uploadResult = await scansApi.uploadScanPhoto(
          confirmedScan.id,
          photo,
        );
        setFlow({
          step: "confirmed",
          scan: {
            ...confirmedScan,
            photo_url: uploadResult.scan.photo_url,
          },
          duplicate,
          localPhoto: photo,
          photoUploaded: true,
        });
      } catch (error) {
        const apiError = toApiError(error);

        // Scan already recorded on the server; if photo failed due to network,
        // queue the photo upload locally so it auto-syncs once back online.
        if (isRetryableSyncStatusCode(apiError.statusCode)) {
          const queued = await enqueueScan({
            scan_id: confirmedScan.id,
            qr_token: entry.qrToken,
            scanned_at: confirmedScan.scanned_at,
            checklist,
            photo,
            scan_synced: true,
            synced_room: confirmedScan.room,
            last_error: apiError.message,
            last_error_status_code: apiError.statusCode,
          });

          if (queued) {
            setFlow({ step: "queued", queuedScan: queued });
            return;
          }
        }

        setFlow({
          step: "confirmed",
          scan: confirmedScan,
          duplicate,
          localPhoto: photo,
          photoUploaded: false,
        });
        showError(
          t("confirm.photoUploadFailedDesc", { error: apiError.message }),
          {
            title: t("confirm.photoUploadFailed"),
            duration: null,
            action: {
              label: t("confirm.retryPhotoUpload"),
              onPress: () =>
                retryPhotoRef.current({
                  scan: confirmedScan,
                  localPhoto: photo,
                }),
            },
          },
        );
      }
    },
    [enqueueScan, flow, showError, t],
  );

  const handleBackToRooms = useCallback(() => {
    dismissToast();
    setFlow({ step: "scanner" });
    router.navigate("/");
  }, [dismissToast, router]);

  return (
    <SafeAreaView
      edges={["top", "left", "right"]}
      style={[styles.safeArea, { backgroundColor: colors.background }]}
    >
      <ScreenHeader
        title={t("scan.title")}
        subtitle={
          isQueuedScanAlreadySynced
            ? t("scan.subtitle.synced")
            : getHeaderSubtitle(flow.step, t)
        }
      />

      {flow.step !== "queued" ? (
        <PendingSyncBanner onOpenQueue={handleOpenHistory} />
      ) : null}

      {flow.step === "scanner" ? (
        <QrCameraScanner
          isActive={isScreenFocused}
          onQrCaptured={handleQrCaptured}
        />
      ) : flow.step === "review" ? (
        <ScanChecklistReview
          capturedEntry={flow.entry}
          isSubmitting={flow.isSubmitting}
          onRescan={handleResetToScanner}
          onSubmit={(params) => void handleSubmitReview(params)}
        />
      ) : flow.step === "queued" ? (
        <ScanQueuedView
          queuedScan={activeQueuedScan ?? flow.queuedScan}
          isSyncing={isSyncing}
          isSyncedNow={isQueuedScanAlreadySynced}
          onSyncNow={() => void syncNow()}
          onScanNext={handleResetToScanner}
          onViewHistory={handleOpenHistory}
        />
      ) : (
        <ScanConfirmationView
          scan={flow.scan}
          duplicate={flow.duplicate}
          localPhoto={flow.localPhoto}
          photoUploaded={flow.photoUploaded}
          onScanNext={handleResetToScanner}
          onBackToRooms={handleBackToRooms}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
});
