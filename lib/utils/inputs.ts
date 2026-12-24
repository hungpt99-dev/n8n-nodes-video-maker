import { t, normalizeLocale } from '../i18n';
import type { CaptionStyle, ImageItem } from '../types';

function parseJson(value: string): unknown {
  try {
    return JSON.parse(value);
  } catch {
    return undefined;
  }
}

export function parseImageItems(value: string, locale: string = 'en'): ImageItem[] {
  const normalized = normalizeLocale(locale);
  if (!value || !value.trim()) return [];
  const parsed = parseJson(value);
  if (!Array.isArray(parsed)) {
    throw new Error(
      t('videoMaker.errors.invalidImageItems', normalized, {
        message: parsed === undefined ? 'invalid JSON' : 'expected an array',
      })
    );
  }
  const items: ImageItem[] = [];
  for (const entry of parsed) {
    if (!entry || typeof entry !== 'object') continue;
    const record = entry as Record<string, unknown>;
    const url = typeof record.url === 'string' ? record.url : undefined;
    const binaryProperty =
      typeof record.binaryProperty === 'string' ? record.binaryProperty : undefined;
    if (!url && !binaryProperty) continue;
    items.push({
      url,
      binaryProperty,
      duration:
        typeof record.duration === 'number' && record.duration > 0 ? record.duration : undefined,
      text: typeof record.text === 'string' ? record.text : undefined,
      order: typeof record.order === 'number' ? record.order : undefined,
    });
  }
  return items.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
}

export function parseCaptionStyle(value: string, locale: string = 'en'): Partial<CaptionStyle> {
  const normalized = normalizeLocale(locale);
  if (!value || !value.trim()) return {};
  const parsed = parseJson(value);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(
      t('videoMaker.errors.invalidCaptionStyle', normalized, {
        message: parsed === undefined ? 'invalid JSON' : 'expected an object',
      })
    );
  }
  const record = parsed as Record<string, unknown>;
  const style: Partial<CaptionStyle> = {};
  if (typeof record.fontName === 'string') style.fontName = record.fontName;
  if (typeof record.fontSize === 'number') style.fontSize = record.fontSize;
  if (typeof record.fontColor === 'string') style.fontColor = record.fontColor;
  if (typeof record.highlightColor === 'string') style.highlightColor = record.highlightColor;
  if (record.position === 'top' || record.position === 'center' || record.position === 'bottom') {
    style.position = record.position;
  }
  if (typeof record.margin === 'number') style.margin = record.margin;
  return style;
}

export function parseJobs(value: string, locale: string = 'en'): Array<Record<string, unknown>> {
  const normalized = normalizeLocale(locale);
  if (!value || !value.trim()) return [];
  const parsed = parseJson(value);
  if (!Array.isArray(parsed)) {
    throw new Error(
      t('videoMaker.errors.invalidJobs', normalized, {
        message: parsed === undefined ? 'invalid JSON' : 'expected an array',
      })
    );
  }
  return parsed.filter(
    (job): job is Record<string, unknown> =>
      Boolean(job) && typeof job === 'object' && !Array.isArray(job)
  );
}

export function joinUrlList(urls: string[]): string {
  return urls.join('\n');
}
