import en from '../locales/en.json';
import vi from '../locales/vi.json';

export type SupportedLocale = 'en' | 'vi';

const dictionaries: Record<SupportedLocale, Record<string, string>> = {
  en: en as Record<string, string>,
  vi: vi as Record<string, string>,
};

export const supportedLocales: SupportedLocale[] = ['en', 'vi'];

export function normalizeLocale(input?: string | null): SupportedLocale {
  if (!input) return 'en';
  const primary = input.split(/[-_]/)[0]?.toLowerCase();
  return primary === 'vi' ? 'vi' : 'en';
}

export function getLocale(env: NodeJS.ProcessEnv = process.env): SupportedLocale {
  return normalizeLocale(env.N8N_DEFAULT_LOCALE ?? env.LANG ?? env.LC_ALL);
}

function lookup(dictionary: Record<string, string>, key: string): string | undefined {
  return key
    .split('.')
    .reduce<unknown>(
      (value, part) =>
        value && typeof value === 'object' ? (value as Record<string, unknown>)[part] : undefined,
      dictionary
    ) as string | undefined;
}

export function interpolate(template: string, variables?: Record<string, string | number>): string {
  if (!variables) return template;
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, name: string) =>
    variables[name] === undefined ? match : String(variables[name])
  );
}

export function t(
  key: string,
  locale: SupportedLocale | string = 'en',
  variables?: Record<string, string | number>
): string {
  const normalized = normalizeLocale(locale);
  const direct = dictionaries[normalized][key];
  const nested = lookup(dictionaries[normalized], key);
  const fallback = dictionaries.en[key] ?? lookup(dictionaries.en, key) ?? key;
  const localized = direct ?? nested ?? fallback;
  return interpolate(localized, variables);
}

export function translateError(
  key: string,
  locale: SupportedLocale | string | undefined,
  variables?: Record<string, string | number>
): string {
  return t(key, locale, variables);
}
