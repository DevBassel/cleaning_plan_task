import type { Direction, Locale, TranslationParams } from "./types";
import { ar } from "./translations/ar";
import { en, type TranslationKey } from "./translations/en";

export type { TranslationKey };

export const DEFAULT_LOCALE: Locale = "en";

export const LOCALE_DIRECTION: Record<Locale, Direction> = {
  en: "ltr",
  ar: "rtl",
};

export const INTL_LOCALES: Record<Locale, string> = {
  en: "en-US",
  ar: "ar",
};

const DICTIONARIES: Record<Locale, Record<string, string>> = {
  en: en as unknown as Record<string, string>,
  ar,
};

type ExtractPluralBase<K> = K extends `${infer Base}.other` ? Base : never;

export type PluralBase = ExtractPluralBase<TranslationKey>;

type PluralCategory = "zero" | "one" | "two" | "few" | "many" | "other";

function getPluralCategory(locale: Locale, count: number): PluralCategory {
  if (locale === "ar") {
    if (count === 0) return "zero";
    if (count === 1) return "one";
    if (count === 2) return "two";
    const mod100 = Math.abs(count) % 100;
    if (mod100 >= 3 && mod100 <= 10) return "few";
    if (mod100 >= 11 && mod100 <= 99) return "many";
    return "other";
  }

  return count === 1 ? "one" : "other";
}

export function interpolate(
  template: string,
  params?: TranslationParams,
): string {
  if (!params) {
    return template;
  }

  return template.replace(/\{(\w+)\}/g, (match, name: string) => {
    const value = params[name];
    return value === undefined ? match : String(value);
  });
}

export function isLocale(value: string | null | undefined): value is Locale {
  return value === "en" || value === "ar";
}

export function translate(
  locale: Locale,
  key: TranslationKey,
  params?: TranslationParams,
): string {
  const template =
    DICTIONARIES[locale][key] ?? DICTIONARIES[DEFAULT_LOCALE][key] ?? key;
  return interpolate(template, params);
}

export function translatePlural(
  locale: Locale,
  base: PluralBase,
  count: number,
  params?: TranslationParams,
): string {
  const dictionary = DICTIONARIES[locale];
  const category = getPluralCategory(locale, count);
  const candidates = [
    `${base}.${category}`,
    `${base}.other`,
    `${base}.one`,
  ];

  let template: string | undefined;
  for (const candidate of candidates) {
    if (dictionary[candidate] !== undefined) {
      template = dictionary[candidate];
      break;
    }
  }

  if (template === undefined) {
    const fallbackDictionary = DICTIONARIES[DEFAULT_LOCALE];
    for (const candidate of candidates) {
      if (fallbackDictionary[candidate] !== undefined) {
        template = fallbackDictionary[candidate];
        break;
      }
    }
  }

  return interpolate(template ?? `${base}.other`, { ...params, count });
}

let activeLocale: Locale = DEFAULT_LOCALE;

export function setActiveLocale(locale: Locale): void {
  activeLocale = locale;
}

export function getActiveLocale(): Locale {
  return activeLocale;
}

export function translateNow(
  key: TranslationKey,
  params?: TranslationParams,
): string {
  return translate(activeLocale, key, params);
}
