export const LOCALES = ['en', 'vi'] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'en';

export type Dictionary = Record<string, string>;

export function normalizeLocale(value: string | undefined | null): Locale {
  if (!value) return DEFAULT_LOCALE;
  const base = value.toLowerCase().split(/[-_]/)[0];
  return (LOCALES as readonly string[]).includes(base) ? (base as Locale) : DEFAULT_LOCALE;
}

export function translate(
  dictionary: Dictionary,
  key: string,
  vars?: Record<string, string | number>,
  fallback?: Dictionary,
): string {
  const template = dictionary[key] ?? fallback?.[key] ?? key;
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in vars ? String(vars[name]) : match,
  );
}

export function createTranslator(
  dictionary: Dictionary,
  fallback: Dictionary = {},
): (key: string, vars?: Record<string, string | number>) => string {
  return (key, vars) => translate(dictionary, key, vars, fallback);
}

export function missingKeys(dictionary: Dictionary, reference: Dictionary): string[] {
  return Object.keys(reference).filter((key) => !(key in dictionary));
}
