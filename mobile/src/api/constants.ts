import { Platform } from "react-native";

const DEFAULT_API_URL =
  Platform.OS === "android"
    ? "http://10.0.2.2:4000/api/v1"
    : "http://localhost:4000/api/v1";

export const API_URL = (
  process.env.EXPO_PUBLIC_API_URL?.trim() || DEFAULT_API_URL
).replace(/\/+$/, "");

export const REQUEST_TIMEOUT_MS = 15_000;

export const TOKEN_KEY = "cleaning-staff-access-token";
export const USER_KEY = "cleaning-staff-user";
