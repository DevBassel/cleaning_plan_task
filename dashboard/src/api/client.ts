import axios, { AxiosError, type AxiosInstance } from "axios";

import { API_URL, TOKEN_KEY, USER_KEY } from "./constants";
import { isAuthUser, type AuthUser } from "@/types/auth";

export type ApiError = {
  message: string;
  statusCode: number;
  code?: string;
};

export type UnauthorizedHandler = () => void;

let unauthorizedHandler: UnauthorizedHandler | null = null;

export function setUnauthorizedHandler(
  handler: UnauthorizedHandler | null,
): void {
  unauthorizedHandler = handler;
}

const getStorage = (): Storage | null => {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

export const tokenStorage = {
  getAccessToken: (): string | null => getStorage()?.getItem(TOKEN_KEY) ?? null,

  getUser: (): AuthUser | null => {
    const storage = getStorage();
    const raw = storage?.getItem(USER_KEY);
    if (!raw) return null;

    try {
      const parsed: unknown = JSON.parse(raw);
      return isAuthUser(parsed) ? parsed : null;
    } catch {
      return null;
    }
  },

  setSession: (accessToken: string, user: AuthUser): void => {
    const storage = getStorage();
    if (!storage) return;
    storage.setItem(TOKEN_KEY, accessToken);
    storage.setItem(USER_KEY, JSON.stringify(user));
  },

  setUser: (user: AuthUser): void => {
    getStorage()?.setItem(USER_KEY, JSON.stringify(user));
  },

  clear: (): void => {
    const storage = getStorage();
    if (!storage) return;
    storage.removeItem(TOKEN_KEY);
    storage.removeItem(USER_KEY);
  },
};

// Auth endpoints must not trigger the global unauthorized handler on 401
// (for example, invalid credentials on login should stay on the login form).
const AUTH_ENDPOINTS = ["auth/login", "auth/register", "auth/forgot-password"];

const isAuthRequest = (url?: string): boolean =>
  !!url && AUTH_ENDPOINTS.some((endpoint) => url.includes(endpoint));

export const apiClient: AxiosInstance = axios.create({
  baseURL: API_URL,
  headers: {
    "Content-Type": "application/json",
  },
});

apiClient.interceptors.request.use((config) => {
  const token = tokenStorage.getAccessToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    if (
      error.response?.status === 401 &&
      error.config &&
      !isAuthRequest(error.config.url)
    ) {
      // Access tokens are stateless; no refresh endpoint exists.
      // Clear the local session and let the auth provider redirect to /login.
      tokenStorage.clear();
      unauthorizedHandler?.();
    }

    return Promise.reject(error);
  },
);

const extractMessage = (error: AxiosError): string => {
  const data = error.response?.data as
    | { message?: string | string[] }
    | undefined;

  if (!data?.message) {
    if (!error.response) {
      return "Unable to reach the server. Check your connection and try again.";
    }
    return `Request failed (${error.response.status})`;
  }
  if (Array.isArray(data.message)) {
    return data.message.join(", ");
  }
  return data.message;
};

const extractCode = (error: AxiosError): string | undefined => {
  const data = error.response?.data as { code?: string } | undefined;
  return typeof data?.code === "string" ? data.code : undefined;
};

export const toApiError = (error: unknown): ApiError => {
  if (axios.isAxiosError(error)) {
    const code = extractCode(error);
    return {
      message: extractMessage(error),
      statusCode: error.response?.status ?? 0,
      ...(code ? { code } : {}),
    };
  }

  return {
    message: error instanceof Error ? error.message : "Unknown error",
    statusCode: 0,
  };
};
