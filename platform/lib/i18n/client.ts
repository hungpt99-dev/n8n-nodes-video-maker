export * from "./core";
export * from "./format";
export { dictionaries, dictionaryFor } from "./dictionaries";
import { createTranslator, type Locale } from "./core";
import { dictionaryFor } from "./dictionaries";

export type Translator = (key: string, vars?: Record<string, string | number>) => string;

/** Client-safe translator (no server-only imports) with English fallback. */
export function getClientTranslator(locale: Locale): Translator {
  return createTranslator(dictionaryFor(locale), dictionaryFor("en"));
}
