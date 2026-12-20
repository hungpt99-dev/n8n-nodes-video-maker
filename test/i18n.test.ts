import { interpolate, normalizeLocale, t } from '../lib/i18n';

describe('i18n', () => {
  it('returns English by default', () => {
    expect(t('videoMaker.displayName')).toBe('Video Maker');
    expect(t('videoMaker.parameters.imagesSource.options.urls')).toBe('URLs');
  });

  it('returns Vietnamese for vi', () => {
    expect(t('videoMaker.displayName', 'vi')).toBe('Video Maker');
    expect(t('videoMaker.parameters.imagesSource.options.urls', 'vi')).toBe('URLs');
    expect(t('videoMaker.errors.noImages', 'vi')).toBe('Không có ảnh nào được cung cấp');
  });

  it('supports locale prefixes', () => {
    expect(normalizeLocale('vi-VN')).toBe('vi');
    expect(normalizeLocale('en-US')).toBe('en');
    expect(normalizeLocale(undefined)).toBe('en');
  });

  it('interpolates variables', () => {
    expect(t('videoMaker.errors.executionFailed', 'vi', { message: 'boom' })).toContain('boom');
    expect(interpolate('{a}-{b}', { a: 1, b: 'two' })).toBe('1-two');
  });

  it('falls back to English for missing keys', () => {
    expect(t('videoMaker.errors.doesNotExist', 'vi')).toBe('videoMaker.errors.doesNotExist');
  });
});
