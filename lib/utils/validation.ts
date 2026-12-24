import {
  VideoMakerOptions,
  ResolutionPreset,
  TransitionType,
  KenBurnsDirection,
  QualityPreset,
} from '../types';
import { t, normalizeLocale } from '../i18n';

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

export interface FieldValidation {
  field: string;
  value: unknown;
  valid: boolean;
  message?: string;
}

const ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/bmp',
  'image/tiff',
];

const ALLOWED_AUDIO_MIME_TYPES = [
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/aac',
  'audio/ogg',
  'audio/m4a',
];

const VALID_TRANSITIONS: TransitionType[] = [
  'none',
  'fade',
  'slide-left',
  'slide-right',
  'slide-up',
  'slide-down',
  'dissolve',
  'zoom-in',
  'zoom-out',
  'wipe-left',
  'wipe-right',
  'wipe-up',
  'wipe-down',
  'rotate-clockwise',
  'rotate-counterclockwise',
];

const VALID_RESOLUTIONS: ResolutionPreset[] = [
  '480p',
  '720p',
  '1080p',
  'vertical-9-16',
  'square-1-1',
];

const VALID_QUALITIES: QualityPreset[] = ['low', 'medium', 'high', 'ultra'];

const VALID_KEN_BURNS_DIRECTIONS: KenBurnsDirection[] = [
  'zoom-in',
  'zoom-out',
  'pan-left',
  'pan-right',
  'pan-up',
  'pan-down',
];

export function validateOptions(
  options: Partial<VideoMakerOptions>,
  inputLocale: string = 'en'
): ValidationResult {
  const locale = normalizeLocale(inputLocale);
  const l = (key: string, variables?: Record<string, string | number>) =>
    t(`videoMaker.errors.${key}`, locale, variables);
  const errors: string[] = [];

  if (!options.imagesSource) {
    errors.push(l('imagesSourceRequired'));
  }

  if (
    options.imagesSource === 'url' &&
    (!options.imageUrls || options.imageUrls.length === 0) &&
    (!options.imageItems || options.imageItems.length === 0)
  ) {
    errors.push(l('imageUrlsRequired'));
  }

  if (!options.audioSource) {
    errors.push(l('audioSourceRequired'));
  }

  if (options.audioSource === 'url' && !options.audioUrl) {
    errors.push(l('audioUrlRequired'));
  }

  if (!options.outputFormat) {
    errors.push(l('outputFormatRequired'));
  }

  if (!options.resolution) {
    errors.push(l('resolutionRequired'));
  } else if (options.resolution !== 'custom' && !VALID_RESOLUTIONS.includes(options.resolution)) {
    errors.push(l('invalidResolution', { resolution: String(options.resolution) }));
  }

  if (options.resolution === 'custom') {
    if (!options.customWidth || options.customWidth < 1) {
      errors.push(l('customWidthRequired'));
    }
    if (!options.customHeight || options.customHeight < 1) {
      errors.push(l('customHeightRequired'));
    }
  }

  if (!options.quality) {
    errors.push(l('qualityRequired'));
  } else if (!VALID_QUALITIES.includes(options.quality)) {
    errors.push(l('invalidQuality', { quality: String(options.quality) }));
  }

  if (!options.fps || options.fps < 1 || options.fps > 120) {
    errors.push(l('invalidFps'));
  }

  if (!options.durationMode) {
    errors.push(l('durationModeRequired'));
  }

  if (
    options.durationMode === 'custom' &&
    (!options.customDuration || options.customDuration < 0.1)
  ) {
    errors.push(l('invalidDuration'));
  }

  if (!options.defaultImageDuration || options.defaultImageDuration < 0.1) {
    errors.push(l('defaultImageDurationMinimum'));
  }

  if (options.defaultTransition && !VALID_TRANSITIONS.includes(options.defaultTransition)) {
    errors.push(l('invalidTransition', { transition: String(options.defaultTransition) }));
  }

  if (options.transitionDuration !== undefined && options.transitionDuration < 0) {
    errors.push(l('transitionNonNegative'));
  }

  if (
    options.transitionDuration !== undefined &&
    options.transitionDuration > options.defaultImageDuration
  ) {
    errors.push(l('transitionTooLong'));
  }

  if (options.kenBurnsEnabled) {
    if (!options.kenBurnsZoom || options.kenBurnsZoom < 1 || options.kenBurnsZoom > 3) {
      errors.push(l('kenBurnsRange'));
    }

    if (
      options.kenBurnsDirection &&
      !VALID_KEN_BURNS_DIRECTIONS.includes(options.kenBurnsDirection)
    ) {
      errors.push(l('kenBurnsDirectionInvalid', { direction: String(options.kenBurnsDirection) }));
    }
  }

  if (options.watermarkEnabled) {
    if (!options.watermarkSource) {
      errors.push(l('watermarkSourceRequired'));
    }

    if (options.watermarkOpacity < 0.1 || options.watermarkOpacity > 1) {
      errors.push(l('watermarkOpacityRange'));
    }

    if (options.watermarkScale < 1 || options.watermarkScale > 100) {
      errors.push(l('watermarkScaleRange'));
    }
  }

  if (options.textOverlayEnabled) {
    if (!options.textContent && (!options.textPerImage || options.textPerImage.length === 0)) {
      errors.push(l('invalidText'));
    }

    if (options.fontSize < 8 || options.fontSize > 200) {
      errors.push(l('fontSizeRange'));
    }
  }

  if (options.retryCount !== undefined && (options.retryCount < 0 || options.retryCount > 10)) {
    errors.push(l('retryCountRange'));
  }

  if (options.retryDelay !== undefined && options.retryDelay < 0) {
    errors.push(l('retryDelayNonNegative'));
  }

  if (options.bgmVolume !== undefined && (options.bgmVolume < 0 || options.bgmVolume > 1)) {
    errors.push(l('bgmVolumeRange'));
  }

  if (
    options.duckingLevel !== undefined &&
    (options.duckingLevel < -40 || options.duckingLevel > 0)
  ) {
    errors.push(l('duckingLevelRange'));
  }

  if (options.bgmFadeOutSeconds !== undefined && options.bgmFadeOutSeconds < 0) {
    errors.push(l('bgmFadeOutNonNegative'));
  }

  if (options.thumbnailTime !== undefined && options.thumbnailTime < 0) {
    errors.push(l('thumbnailTimeNonNegative'));
  }

  if (
    options.minDuration !== undefined &&
    options.maxDuration !== undefined &&
    options.minDuration > options.maxDuration
  ) {
    errors.push(l('durationLimitsInvalid'));
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

export function validateImageUrl(url: string, inputLocale: string = 'en'): ValidationResult {
  const locale = normalizeLocale(inputLocale);
  const l = (key: string, variables?: Record<string, string | number>) =>
    t(`videoMaker.errors.${key}`, locale, variables);
  const errors: string[] = [];

  if (!url || typeof url !== 'string') {
    errors.push(l('urlRequired'));
    return { valid: false, errors };
  }

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    errors.push(l('urlInvalidFormat'));
    return { valid: false, errors };
  }

  if (!['http:', 'https:'].includes(parsed.protocol)) {
    errors.push(l('urlProtocol'));
  }

  const allowedExtensions = ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.bmp'];
  // URLs without an extension are accepted; the downloaded Content-Type is
  // checked at download time so extensionless CDN URLs keep working.
  const basename = parsed.pathname.split('/').pop() ?? '';
  const extension = basename.includes('.') ? `.${basename.split('.').pop()}` : '';
  if (extension && !allowedExtensions.includes(extension)) {
    errors.push(l('imageExtension', { extensions: allowedExtensions.join(', ') }));
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

export function validateAudioUrl(url: string, inputLocale: string = 'en'): ValidationResult {
  const locale = normalizeLocale(inputLocale);
  const l = (key: string, variables?: Record<string, string | number>) =>
    t(`videoMaker.errors.${key}`, locale, variables);
  const errors: string[] = [];

  if (!url || typeof url !== 'string') {
    errors.push(l('urlRequired'));
    return { valid: false, errors };
  }

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    errors.push(l('urlInvalidFormat'));
    return { valid: false, errors };
  }

  if (!['http:', 'https:'].includes(parsed.protocol)) {
    errors.push(l('urlProtocol'));
  }

  const allowedExtensions = ['.mp3', '.wav', '.aac', '.ogg', '.m4a'];
  // URLs without an extension are accepted; the downloaded Content-Type is
  // checked at download time so extensionless CDN URLs keep working.
  const basename = parsed.pathname.split('/').pop() ?? '';
  const extension = basename.includes('.') ? `.${basename.split('.').pop()}` : '';
  if (extension && !allowedExtensions.includes(extension)) {
    errors.push(l('audioExtension', { extensions: allowedExtensions.join(', ') }));
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

export function validateBinaryData(
  binaryData: { mimeType?: string; data?: Buffer },
  allowedMimeTypes: string[],
  inputLocale: string = 'en'
): ValidationResult {
  const locale = normalizeLocale(inputLocale);
  const l = (key: string, variables?: Record<string, string | number>) =>
    t(`videoMaker.errors.${key}`, locale, variables);
  const errors: string[] = [];

  if (!binaryData) {
    errors.push(l('binaryRequired'));
    return { valid: false, errors };
  }

  if (!binaryData.mimeType) {
    errors.push(l('mimeRequired'));
  } else if (!allowedMimeTypes.includes(binaryData.mimeType)) {
    errors.push(
      l('mimeAllowed', { mimeType: binaryData.mimeType, allowed: allowedMimeTypes.join(', ') })
    );
  }

  if (!binaryData.data || binaryData.data.length === 0) {
    errors.push(l('binaryEmpty'));
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

export function validateImageBinary(
  binaryData: { mimeType?: string; data?: Buffer },
  inputLocale: string = 'en'
): ValidationResult {
  return validateBinaryData(binaryData, ALLOWED_IMAGE_MIME_TYPES, inputLocale);
}

export function validateAudioBinary(
  binaryData: { mimeType?: string; data?: Buffer },
  inputLocale: string = 'en'
): ValidationResult {
  return validateBinaryData(binaryData, ALLOWED_AUDIO_MIME_TYPES, inputLocale);
}

export function validateResolution(
  width: number,
  height: number,
  inputLocale: string = 'en'
): ValidationResult {
  const locale = normalizeLocale(inputLocale);
  const l = (key: string, variables?: Record<string, string | number>) =>
    t(`videoMaker.errors.${key}`, locale, variables);
  const errors: string[] = [];

  if (width < 1 || width > 7680) {
    errors.push(l('widthRange'));
  }

  if (height < 1 || height > 4320) {
    errors.push(l('heightRange'));
  }

  const aspectRatio = width / height;
  if (aspectRatio < 0.1 || aspectRatio > 10) {
    errors.push(l('aspectRatio'));
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

export function validateFilePath(filePath: string, inputLocale: string = 'en'): ValidationResult {
  const locale = normalizeLocale(inputLocale);
  const l = (key: string, variables?: Record<string, string | number>) =>
    t(`videoMaker.errors.${key}`, locale, variables);
  const errors: string[] = [];

  if (!filePath || typeof filePath !== 'string') {
    errors.push(l('filePathRequired'));
    return { valid: false, errors };
  }

  if (filePath.includes('..') || filePath.includes('~')) {
    errors.push(l('filePathInvalid'));
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

export function sanitizeText(text: string): string {
  return text
    .replace(/'/g, "\\'")
    .replace(/"/g, '\\"')
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
    .replace(/\t/g, '\\t');
}

export function parseJsonSafe<T>(json: string, fallback: T): T {
  try {
    return JSON.parse(json);
  } catch {
    return fallback;
  }
}
