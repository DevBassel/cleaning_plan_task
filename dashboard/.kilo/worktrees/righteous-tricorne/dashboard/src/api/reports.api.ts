import axios from "axios";

import { apiClient, type ApiError, toApiError } from "./client";
import type { CleaningFrequency } from "./rooms.api";
import type { ScanRoomSummary, ScanStaffSummary } from "./scans.api";

export type OverdueStatus = "overdue" | "missed";

export type OverdueReportItem = {
  schedule_id: string;
  scheduled_date: string;
  window_start: string;
  window_end: string;
  frequency: CleaningFrequency;
  status: OverdueStatus;
  room: ScanRoomSummary;
  assigned_staff: ScanStaffSummary;
};

export type OverdueReportSummary = {
  total: number;
  overdue: number;
  missed: number;
};

export type OverdueReportFilters = {
  room_id: string | null;
  staff_id: string | null;
  from: string;
  to: string;
  time_zone: string;
};

export type OverdueReportResponse = {
  data: OverdueReportItem[];
  summary: OverdueReportSummary;
  filters: OverdueReportFilters;
};

export type OverdueReportParams = {
  room_id?: string;
  staff_id?: string;
  from?: string;
  to?: string;
};

export type ProofExportFormat = "csv" | "pdf";

export type ProofExportParams = {
  format: ProofExportFormat;
  room_id?: string;
  from?: string;
  to?: string;
};

export type ProofExportDownload = {
  blob: Blob;
  filename: string | null;
  contentType: string;
};

function parseFilenameFromContentDisposition(
  header: unknown,
): string | null {
  if (typeof header !== "string" || !header.trim()) {
    return null;
  }

  const utf8Match = /filename\*=UTF-8''([^;]+)/i.exec(header);
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(utf8Match[1].trim());
    } catch {
      return utf8Match[1].trim();
    }
  }

  const quotedMatch = /filename="([^"]+)"/i.exec(header);
  if (quotedMatch?.[1]) {
    return quotedMatch[1].trim();
  }

  const plainMatch = /filename=([^;]+)/i.exec(header);
  if (plainMatch?.[1]) {
    return plainMatch[1].trim();
  }

  return null;
}

export async function parseBlobApiError(error: unknown): Promise<ApiError> {
  if (
    axios.isAxiosError(error) &&
    error.response?.data instanceof Blob
  ) {
    try {
      const text = await error.response.data.text();
      const parsed: unknown = JSON.parse(text);
      if (
        parsed &&
        typeof parsed === "object" &&
        "message" in parsed
      ) {
        const rawMessage = (parsed as { message?: unknown }).message;
        const message = Array.isArray(rawMessage)
          ? rawMessage.filter((item): item is string => typeof item === "string").join(", ")
          : typeof rawMessage === "string"
            ? rawMessage
            : null;
        if (message) {
          return {
            message,
            statusCode: error.response.status,
          };
        }
      }
    } catch {
      // Fall through to default toApiError handling.
    }
  }

  return toApiError(error);
}

export const reportsApi = {
  getOverdueReport: async (
    params: OverdueReportParams = {},
    signal?: AbortSignal,
  ): Promise<OverdueReportResponse> => {
    const response = await apiClient.get<OverdueReportResponse>(
      "reports/overdue",
      { params, signal },
    );
    return response.data;
  },

  exportProofReport: async (
    params: ProofExportParams,
    signal?: AbortSignal,
  ): Promise<ProofExportDownload> => {
    const response = await apiClient.get<Blob>("reports/proof", {
      params,
      responseType: "blob",
      signal,
    });

    const contentDisposition = response.headers["content-disposition"];
    const contentType =
      typeof response.headers["content-type"] === "string"
        ? response.headers["content-type"]
        : params.format === "pdf"
          ? "application/pdf"
          : "text/csv; charset=utf-8";

    return {
      blob: response.data,
      filename: parseFilenameFromContentDisposition(contentDisposition),
      contentType,
    };
  },
};
