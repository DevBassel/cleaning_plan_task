import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";

import { isAuthUser, type AuthUser } from "@/types/auth";
import { TOKEN_KEY, USER_KEY } from "./constants";

let cachedToken: string | null = null;
let tokenHydrated = false;

async function getItem(key: string): Promise<string | null> {
  try {
    if (Platform.OS === "web") {
      return typeof localStorage !== "undefined"
        ? localStorage.getItem(key)
        : null;
    }
    return await SecureStore.getItemAsync(key);
  } catch {
    return null;
  }
}

async function setItem(key: string, value: string): Promise<void> {
  if (Platform.OS === "web") {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(key, value);
    }
    return;
  }
  await SecureStore.setItemAsync(key, value);
}

async function removeItem(key: string): Promise<void> {
  try {
    if (Platform.OS === "web") {
      if (typeof localStorage !== "undefined") {
        localStorage.removeItem(key);
      }
      return;
    }
    await SecureStore.deleteItemAsync(key);
  } catch {
    // Ignore deletion errors during cleanup.
  }
}

export const tokenStorage = {
  getAccessToken: async (): Promise<string | null> => {
    if (tokenHydrated) {
      return cachedToken;
    }
    cachedToken = await getItem(TOKEN_KEY);
    tokenHydrated = true;
    return cachedToken;
  },

  getUser: async (): Promise<AuthUser | null> => {
    const raw = await getItem(USER_KEY);
    if (!raw) return null;

    try {
      const parsed: unknown = JSON.parse(raw);
      return isAuthUser(parsed) ? parsed : null;
    } catch {
      return null;
    }
  },

  setSession: async (accessToken: string, user: AuthUser): Promise<void> => {
    cachedToken = accessToken;
    tokenHydrated = true;
    await Promise.all([
      setItem(TOKEN_KEY, accessToken),
      setItem(USER_KEY, JSON.stringify(user)),
    ]);
  },

  setUser: async (user: AuthUser): Promise<void> => {
    await setItem(USER_KEY, JSON.stringify(user));
  },

  clear: async (): Promise<void> => {
    cachedToken = null;
    tokenHydrated = true;
    await Promise.all([removeItem(TOKEN_KEY), removeItem(USER_KEY)]);
  },
};
