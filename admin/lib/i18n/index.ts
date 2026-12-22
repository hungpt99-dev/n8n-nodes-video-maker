import {
  DEFAULT_LOCALE,
  createTranslator,
  normalizeLocale,
  type Dictionary,
  type Locale,
} from './core';
import { dictionaryFor } from './dictionaries';

export * from './core';
export { dictionaries, dictionaryFor } from './dictionaries';

export function activeLocale(value?: string | null): Locale {
  return normalizeLocale(value);
}

/** Translator for the given locale with English fallback. */
export function getTranslator(locale: string | undefined | null = DEFAULT_LOCALE): (
  key: string,
  vars?: Record<string, string | number>,
) => string {
  const active = activeLocale(locale);
  return createTranslator(dictionaryFor(active), dictionaryFor(DEFAULT_LOCALE));
}

export function localeDictionary(locale: string | undefined | null): Dictionary {
  return dictionaryFor(activeLocale(locale));
}
