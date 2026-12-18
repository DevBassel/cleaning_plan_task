import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from "react";
import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";

import {
  DEFAULT_LOCALE,
  isLocale,
  LOCALE_DIRECTION,
  setActiveLocale,
  translate,
  translatePlural,
  type PluralBase,
  type TranslationKey,
} from "./translate";
import type { Direction, Locale, TranslationParams } from "./types";

const LOCALE_STORAGE_KEY = "cleaning-staff-locale";

export type I18nContextValue = {
  locale: Locale;
  direction: Direction;
  isRTL: boolean;
  t: (key: TranslationKey, params?: TranslationParams) => string;
  tp: (
    base: PluralBase,
    count: number,
    params?: TranslationParams,
  ) => string;
  setLocale: (locale: Locale) => void;
  toggleLocale: () => void;
};

export const I18nContext = createContext<I18nContextValue | null>(null);

async function readStoredLocale(): Promise<Locale | null> {
  try {
    if (Platform.OS === "web") {
      if (typeof localStorage === "undefined") return null;
      const value = localStorage.getItem(LOCALE_STORAGE_KEY);
      return isLocale(value) ? value : null;
    }
    const value = await SecureStore.getItemAsync(LOCALE_STORAGE_KEY);
    return isLocale(value) ? value : null;
  } catch {
    return null;
  }
}

async function writeStoredLocale(locale: Locale): Promise<void> {
  try {
    if (Platform.OS === "web") {
      if (typeof localStorage !== "undefined") {
        localStorage.setItem(LOCALE_STORAGE_KEY, locale);
      }
      return;
    }
    await SecureStore.setItemAsync(LOCALE_STORAGE_KEY, locale);
  } catch {
    // Ignore storage persistence failures; in-memory locale stays updated.
  }
}

type I18nProviderProps = PropsWithChildren<{
  defaultLocale?: Locale;
}>;

export function I18nProvider({
  children,
  defaultLocale = DEFAULT_LOCALE,
}: I18nProviderProps) {
  const [locale, setLocaleState] = useState<Locale>(defaultLocale);

  useEffect(() => {
    let active = true;
    void readStoredLocale().then((stored) => {
      if (active && stored) {
        setActiveLocale(stored);
        setLocaleState(stored);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const setLocale = useCallback((nextLocale: Locale) => {
    setActiveLocale(nextLocale);
    setLocaleState(nextLocale);
    void writeStoredLocale(nextLocale);
  }, []);

  const toggleLocale = useCallback(() => {
    setLocale(locale === "ar" ? "en" : "ar");
  }, [locale, setLocale]);

  const value = useMemo<I18nContextValue>(() => {
    const direction = LOCALE_DIRECTION[locale];

    return {
      locale,
      direction,
      isRTL: direction === "rtl",
      t: (key, params) => translate(locale, key, params),
      tp: (base, count, params) => translatePlural(locale, base, count, params),
      setLocale,
      toggleLocale,
    };
  }, [locale, setLocale, toggleLocale]);

  return (
    <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
  );
}
