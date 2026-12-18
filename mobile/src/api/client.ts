import { Platform } from "react-native";

import { translateNow } from "@/i18n";

import { API_URL, REQUEST_TIMEOUT_MS } from "./constants";
import { tokenStorage } from "./storage";

export type ApiError = {
  message: string;
  statusCode: number;
  code?: string;
};

export class HttpApiError extends Error implements ApiError {
  readonly statusCode: number;
  readonly code?: string;

  constructor({ message, statusCode, code }: ApiError) {
    super(message);
    this.name = "HttpApiError";
    this.statusCode = statusCode;
    this.code = code;
  }
}

export type UnauthorizedHandler = () => void;

let unauthorizedHandler: UnauthorizedHandler | null = null;

export function setUnauthorizedHandler(
  handler: UnauthorizedHandler | null,
): void {
  unauthorizedHandler = handler;
}

// Auth endpoints must not trigger the global unauthorized handler on 401
// (for example, invalid credentials on login should stay on the sign-in screen).
const AUTH_ENDPOINTS = ["auth/login", "auth/register", "auth/forgot-password"];

const isAuthRequest = (path: string): boolean =>
  AUTH_ENDPOINTS.some((endpoint) => path.includes(endpoint));

const buildUrl = (path: string): string => {
  const normalizedPath = path.replace(/^\/+/, "");
  return `${API_URL}/${normalizedPath}`;
};

const extractErrorPayload = (
  body: unknown,
  statusCode: number,
): ApiError => {
  if (typeof body === "object" && body !== null) {
    const data = body as { message?: unknown; code?: unknown };
    const code = typeof data.code === "string" ? data.code : undefined;

    if (typeof data.message === "string" && data.message.trim().length > 0) {
      return { message: data.message, statusCode, ...(code ? { code } : {}) };
    }

    if (Array.isArray(data.message) && data.message.length > 0) {
      return {
        message: data.message.map(String).join(", "),
        statusCode,
        ...(code ? { code } : {}),
      };
    }

    return {
      message: translateNow("api.requestFailed", { status: statusCode }),
      statusCode,
      ...(code ? { code } : {}),
    };
  }

  return {
    message: translateNow("api.requestFailed", { status: statusCode }),
    statusCode,
  };
};

type RequestOptions = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  headers?: Record<string, string>;
  timeoutMs?: number;
};

type RawHttpResponse = {
  status: number;
  ok: boolean;
  contentType: string;
  bodyText: string;
};

// Expo SDK 58 replaces globalThis.fetch with expo/fetch, whose convertFormDataAsync
// does not support React Native's { uri, name, type } file parts and throws
// "Unsupported FormDataPart implementation". Native XMLHttpRequest uses
// RCTNetworking/FormData.getParts() and streams file:// and content:// URIs directly.
function sendFormDataWithXhr(
  url: string,
  method: string,
  headers: Record<string, string>,
  formData: FormData,
  timeoutMs: number,
): Promise<RawHttpResponse> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, url);
    xhr.timeout = timeoutMs;

    for (const [key, value] of Object.entries(headers)) {
      if (key.toLowerCase() !== "content-type") {
        xhr.setRequestHeader(key, value);
      }
    }

    xhr.onload = () => {
      resolve({
        status: xhr.status,
        ok: xhr.status >= 200 && xhr.status < 300,
        contentType: xhr.getResponseHeader("content-type") ?? "",
        bodyText: typeof xhr.responseText === "string" ? xhr.responseText : "",
      });
    };

    xhr.ontimeout = () => {
      reject(
        new HttpApiError({
          message: translateNow("api.timeout"),
          statusCode: 0,
        }),
      );
    };

    xhr.onerror = () => {
      const nativeError =
        typeof xhr.responseText === "string" ? xhr.responseText.trim() : "";
      reject(
        new HttpApiError({
          message:
            nativeError.length > 0
              ? nativeError
              : translateNow("api.unreachable"),
          statusCode: 0,
        }),
      );
    };

    xhr.send(formData);
  });
}

async function apiRequest<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const {
    method = "GET",
    body,
    headers = {},
    timeoutMs = REQUEST_TIMEOUT_MS,
  } = options;

  const token = await tokenStorage.getAccessToken();
  const isFormData =
    typeof FormData !== "undefined" && body instanceof FormData;

  const requestHeaders: Record<string, string> = {
    Accept: "application/json",
    ...(body !== undefined && !isFormData
      ? { "Content-Type": "application/json" }
      : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...headers,
  };

  let status: number;
  let ok: boolean;
  let contentType: string;
  let parsedBody: unknown = undefined;

  if (isFormData && Platform.OS !== "web") {
    const raw = await sendFormDataWithXhr(
      buildUrl(path),
      method,
      requestHeaders,
      body,
      timeoutMs,
    );
    status = raw.status;
    ok = raw.ok;
    contentType = raw.contentType;

    if (
      status !== 204 &&
      contentType.includes("application/json") &&
      raw.bodyText.length > 0
    ) {
      try {
        parsedBody = JSON.parse(raw.bodyText);
      } catch {
        parsedBody = undefined;
      }
    }
  } else {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    let response: Response;
    try {
      response = await fetch(buildUrl(path), {
        method,
        headers: requestHeaders,
        body:
          body === undefined
            ? undefined
            : isFormData
              ? body
              : JSON.stringify(body),
        signal: controller.signal,
      });
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        throw new HttpApiError({
          message: translateNow("api.timeout"),
          statusCode: 0,
        });
      }
      throw new HttpApiError({
        message: translateNow("api.unreachable"),
        statusCode: 0,
      });
    } finally {
      clearTimeout(timeoutId);
    }

    status = response.status;
    ok = response.ok;
    contentType = response.headers.get("content-type") ?? "";

    if (status !== 204 && contentType.includes("application/json")) {
      try {
        parsedBody = await response.json();
      } catch {
        parsedBody = undefined;
      }
    }
  }

  if (!ok) {
    if (status === 401 && !isAuthRequest(path)) {
      await tokenStorage.clear();
      unauthorizedHandler?.();
    }
    throw new HttpApiError(extractErrorPayload(parsedBody, status));
  }

  return parsedBody as T;
}

export const apiClient = {
  get: <T>(path: string, options?: Omit<RequestOptions, "method" | "body">) =>
    apiRequest<T>(path, { ...options, method: "GET" }),

  post: <T>(
    path: string,
    body?: unknown,
    options?: Omit<RequestOptions, "method" | "body">,
  ) => apiRequest<T>(path, { ...options, method: "POST", body }),

  put: <T>(
    path: string,
    body?: unknown,
    options?: Omit<RequestOptions, "method" | "body">,
  ) => apiRequest<T>(path, { ...options, method: "PUT", body }),

  patch: <T>(
    path: string,
    body?: unknown,
    options?: Omit<RequestOptions, "method" | "body">,
  ) => apiRequest<T>(path, { ...options, method: "PATCH", body }),

  delete: <T>(path: string, options?: Omit<RequestOptions, "method" | "body">) =>
    apiRequest<T>(path, { ...options, method: "DELETE" }),
};

export const toApiError = (error: unknown): ApiError => {
  if (error instanceof HttpApiError) {
    return {
      message: error.message,
      statusCode: error.statusCode,
      ...(error.code ? { code: error.code } : {}),
    };
  }

  return {
    message: error instanceof Error ? error.message : translateNow("api.unknown"),
    statusCode: 0,
  };
};
