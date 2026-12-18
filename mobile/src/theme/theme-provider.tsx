import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from "react";
import { Platform, useColorScheme } from "react-native";
import * as SecureStore from "expo-secure-store";

import {
  colors,
  type ColorScheme,
  type ThemeColors,
  type ThemeMode,
} from "./colors";

const THEME_STORAGE_KEY = "cleaning-staff-theme";

export type ThemeContextValue = {
  mode: ThemeMode;
  colorScheme: ColorScheme;
  colors: ThemeColors;
  isDark: boolean;
  setMode: (mode: ThemeMode) => void;
  toggleTheme: () => void;
};

export const ThemeContext = createContext<ThemeContextValue | null>(null);

function isThemeMode(value: string | null): value is ThemeMode {
  return value === "light" || value === "dark" || value === "system";
}

async function readStoredTheme(): Promise<ThemeMode | null> {
  try {
    if (Platform.OS === "web") {
      if (typeof localStorage === "undefined") return null;
      const value = localStorage.getItem(THEME_STORAGE_KEY);
      return isThemeMode(value) ? value : null;
    }
    const value = await SecureStore.getItemAsync(THEME_STORAGE_KEY);
    return isThemeMode(value) ? value : null;
  } catch {
    return null;
  }
}

async function writeStoredTheme(mode: ThemeMode): Promise<void> {
  try {
    if (Platform.OS === "web") {
      if (typeof localStorage !== "undefined") {
        localStorage.setItem(THEME_STORAGE_KEY, mode);
      }
      return;
    }
    await SecureStore.setItemAsync(THEME_STORAGE_KEY, mode);
  } catch {
    // Ignore storage persistence failures; in-memory theme stays updated.
  }
}

type ThemeProviderProps = PropsWithChildren<{
  defaultMode?: ThemeMode;
}>;

export function ThemeProvider({
  children,
  defaultMode = "dark",
}: ThemeProviderProps) {
  const systemScheme = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>(defaultMode);

  useEffect(() => {
    let active = true;
    void readStoredTheme().then((stored) => {
      if (active && stored) {
        setModeState(stored);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const colorScheme: ColorScheme =
    mode === "system" ? (systemScheme === "light" ? "light" : "dark") : mode;

  const setMode = useCallback((nextMode: ThemeMode) => {
    setModeState(nextMode);
    void writeStoredTheme(nextMode);
  }, []);

  const toggleTheme = useCallback(() => {
    setMode(colorScheme === "dark" ? "light" : "dark");
  }, [colorScheme, setMode]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      mode,
      colorScheme,
      colors: colors[colorScheme],
      isDark: colorScheme === "dark",
      setMode,
      toggleTheme,
    }),
    [mode, colorScheme, setMode, toggleTheme],
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}
