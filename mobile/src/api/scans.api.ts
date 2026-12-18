import { Platform } from "react-native";

import type {
  BatchSyncResponse,
  BatchSyncScanItem,
  ConfirmScanPayload,
  ConfirmScanResponse,
  GetMyScansParams,
  ListMyScansResponse,
  SelectedProofPhoto,
  UploadScanPhotoResponse,
} from "@/types/scans";
import { apiClient } from "./client";

const PHOTO_UPLOAD_TIMEOUT_MS = 45_000;
const BATCH_SYNC_TIMEOUT_MS = 30_000;
const HEALTH_PING_TIMEOUT_MS = 4_000;

function buildMyScansPath(params: GetMyScansParams = {}): string {
  const queryParts: string[] = [];

  if (params.page !== undefined) {
    queryParts.push(`page=${encodeURIComponent(String(params.page))}`);
  }
  if (params.limit !== undefined) {
    queryParts.push(`limit=${encodeURIComponent(String(params.limit))}`);
  }
  if (params.room_id !== undefined) {
    queryParts.push(`room_id=${encodeURIComponent(params.room_id)}`);
  }
  if (params.from !== undefined) {
    queryParts.push(`from=${encodeURIComponent(params.from)}`);
  }
  if (params.to !== undefined) {
    queryParts.push(`to=${encodeURIComponent(params.to)}`);
  }
  if (params.has_photo !== undefined) {
    queryParts.push(`has_photo=${params.has_photo ? "true" : "false"}`);
  }

  return queryParts.length > 0 ? `scans/my?${queryParts.join("&")}` : "scans/my";
}

export const scansApi = {
  getMyScans: (params: GetMyScansParams = {}): Promise<ListMyScansResponse> =>
    apiClient.get<ListMyScansResponse>(buildMyScansPath(params)),

  confirmScan: (payload: ConfirmScanPayload): Promise<ConfirmScanResponse> =>
    apiClient.post<ConfirmScanResponse>("scans", payload),

  syncOfflineScans: (scans: BatchSyncScanItem[]): Promise<BatchSyncResponse> =>
    apiClient.post<BatchSyncResponse>(
      "scans/sync",
      { scans },
      { timeoutMs: BATCH_SYNC_TIMEOUT_MS },
    ),

  pingHealth: (): Promise<{ status: string }> =>
    apiClient.get<{ status: string }>("health", {
      timeoutMs: HEALTH_PING_TIMEOUT_MS,
    }),

  uploadScanPhoto: async (
    scanId: string,
    photo: SelectedProofPhoto,
  ): Promise<UploadScanPhotoResponse> => {
    const formData = new FormData();

    if (Platform.OS === "web") {
      const fileResponse = await fetch(photo.uri);
      const blob = await fileResponse.blob();
      formData.append("photo", blob, photo.fileName);
    } else {
      formData.append("photo", {
        uri: photo.uri,
        name: photo.fileName,
        type: photo.mimeType,
      } as unknown as Blob);
    }

    return apiClient.post<UploadScanPhotoResponse>(
      `scans/${encodeURIComponent(scanId)}/photo`,
      formData,
      { timeoutMs: PHOTO_UPLOAD_TIMEOUT_MS },
    );
  },
};
