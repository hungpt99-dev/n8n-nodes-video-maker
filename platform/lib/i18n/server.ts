import { cookies, headers } from "next/headers";
import {
  LOCALE_COOKIE,
  createTranslator,
  isLocale,
  normalizeLocale,
  type Locale,
} from "./core";
import { dictionaryFor } from "./dictionaries";

/**
 * Resolves the active locale from the cookie, then Accept-Language.
 * Server-only: `next/headers` is not available in client components.
 */
export function getLocale(): Locale {
  const cookie = cookies().get(LOCALE_COOKIE)?.value;
  if (isLocale(cookie)) return cookie;
  return normalizeLocale(headers().get("accept-language"));
}

export type Translator = (key: string, vars?: Record<string, string | number>) => string;

/** Server-side translator with English fallback. */
export function getTranslator(locale: Locale = getLocale()): Translator {
  return createTranslator(dictionaryFor(locale), dictionaryFor("en"));
}
