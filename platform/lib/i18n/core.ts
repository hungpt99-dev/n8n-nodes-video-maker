/**
 * Framework-agnostic i18n core.
 *
 * Dictionaries are flat JSON files keyed with dot notation
 * (`projects.title`). The lookup falls back to English when a key is missing
 * from the active locale, and returns the key itself as a last resort so a
 * missing translation is visible instead of crashing the UI.
 */

export const LOCALES = ["en", "vi"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "en";
export const LOCALE_COOKIE = "vm_locale";

export type Dictionary = Record<string, string>;

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (LOCALES as readonly string[]).includes(value);
}

/** Accepts `vi`, `vi-VN`, `en_US`, ... and returns a supported locale. */
export function normalizeLocale(value: string | undefined | null): Locale {
  if (!value) return DEFAULT_LOCALE;
  const base = value.toLowerCase().split(/[-_]/)[0];
  return isLocale(base) ? base : DEFAULT_LOCALE;
}

export type TranslateVars = Record<string, string | number>;

/**
 * Looks up `key` in `dictionary`, falling back to `fallback`.
 * Interpolates `{name}` placeholders from `vars`.
 */
export function translate(
  dictionary: Dictionary,
  key: string,
  vars?: TranslateVars,
  fallback?: Dictionary
): string {
  const template = dictionary[key] ?? fallback?.[key] ?? key;
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in vars ? String(vars[name]) : match
  );
}

/** Keys present in `reference` but missing from `dictionary`. */
export function missingKeys(dictionary: Dictionary, reference: Dictionary): string[] {
  return Object.keys(reference).filter((key) => !(key in dictionary));
}

export function createTranslator(
  dictionary: Dictionary,
  fallback: Dictionary = {}
): (key: string, vars?: TranslateVars) => string {
  return (key, vars) => translate(dictionary, key, vars, fallback);
}
