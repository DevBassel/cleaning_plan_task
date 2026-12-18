export type Locale = "en" | "ar";

export type Direction = "ltr" | "rtl";

export type TranslationParams = Record<string, string | number>;

export type TranslateFn = (
  key:
    | import("./translations/en").TranslationKey,
  params?: TranslationParams,
) => string;
