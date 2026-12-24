import { DEFAULT_LOCALE, type Locale } from "./core";

const INTL_LOCALES: Record<Locale, string> = {
  en: "en-US",
  vi: "vi-VN",
};

export function intlLocale(locale: Locale = DEFAULT_LOCALE): string {
  return INTL_LOCALES[locale] ?? INTL_LOCALES[DEFAULT_LOCALE];
}

export function formatDateTime(
  value: string | Date | null | undefined,
  locale: Locale = DEFAULT_LOCALE,
  empty = "—"
): string {
  if (!value) return empty;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return empty;
  return new Intl.DateTimeFormat(intlLocale(locale), {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function formatNumber(value: number, locale: Locale = DEFAULT_LOCALE): string {
  return new Intl.NumberFormat(intlLocale(locale)).format(value);
}
