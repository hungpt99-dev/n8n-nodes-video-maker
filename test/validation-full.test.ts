import {
  parseJsonSafe,
  sanitizeText,
  validateAudioBinary,
  validateAudioUrl,
  validateBinaryData,
  validateFilePath,
  validateImageBinary,
  validateImageUrl,
  validateOptions,
  validateResolution,
} from '../lib/utils/validation';
import { VideoMakerOptions } from '../lib/types';

const validBase: Partial<VideoMakerOptions> = {
  imagesSource: 'binary',
  audioSource: 'none',
  outputFormat: 'mp4-h264',
  resolution: '1080p',
  quality: 'medium',
  fps: 30,
  durationMode: 'match-audio',
  defaultImageDuration: 3,
  defaultTransition: 'fade',
  transitionDuration: 0.5,
  kenBurnsEnabled: false,
  kenBurnsZoom: 1.2,
  kenBurnsDirection: 'zoom-in',
  watermarkEnabled: false,
  watermarkSource: 'url',
  watermarkBinaryProperty: 'data',
  watermarkUrl: '',
  watermarkPosition: 'bottom-right',
  watermarkOpacity: 0.8,
  watermarkScale: 20,
  watermarkMargin: 10,
  textOverlayEnabled: false,
  textContent: '',
  fontName: 'Arial',
  fontSize: 48,
  fontColor: '#FFFFFF',
  textPosition: 'bottom-center',
  textAnimation: 'none',
  animationDuration: 0.5,
  retryCount: 0,
  retryDelay: 1000,
};

describe('validateOptions', () => {
  it('accepts a complete, valid configuration', () => {
    expect(validateOptions(validBase).valid).toBe(true);
  });

  it('requires an audio URL when the audio source is url', () => {
    const result = validateOptions({ ...validBase, audioSource: 'url', audioUrl: '' });
    expect(result.errors).toContain('Audio URL is required when source is url');
  });

  it('rejects an unknown resolution preset', () => {
    const result = validateOptions({
      ...validBase,
      resolution: '4k-cinema' as VideoMakerOptions['resolution'],
    });
    expect(result.valid).toBe(false);
    expect(result.errors.join(' ')).toContain('4k-cinema');
  });

  it('requires width and height for a custom resolution', () => {
    const result = validateOptions({ ...validBase, resolution: 'custom' });
    expect(result.errors).toEqual(
      expect.arrayContaining([
        'Custom width must be a positive number',
        'Custom height must be a positive number',
      ])
    );
  });

  it('accepts a custom resolution with positive dimensions', () => {
    const result = validateOptions({
      ...validBase,
      resolution: 'custom',
      customWidth: 1280,
      customHeight: 720,
    });
    expect(result.valid).toBe(true);
  });

  it('rejects an unknown quality preset', () => {
    const result = validateOptions({
      ...validBase,
      quality: 'ultra-max' as VideoMakerOptions['quality'],
    });
    expect(result.errors.join(' ')).toContain('ultra-max');
  });

  it('rejects out-of-range frame rates', () => {
    expect(validateOptions({ ...validBase, fps: 0 }).errors).toContain(
      'FPS must be between 1 and 120'
    );
    expect(validateOptions({ ...validBase, fps: 240 }).errors).toContain(
      'FPS must be between 1 and 120'
    );
  });

  it('requires a positive duration in custom duration mode', () => {
    const result = validateOptions({ ...validBase, durationMode: 'custom', customDuration: 0 });
    expect(result.errors).toContain('Duration must be at least 0.1 seconds');
  });

  it('rejects a default image duration below the minimum', () => {
    const result = validateOptions({ ...validBase, defaultImageDuration: 0.05 });
    expect(result.errors.length).toBeGreaterThan(0);
  });

  it('rejects an unknown transition', () => {
    const result = validateOptions({
      ...validBase,
      defaultTransition: 'spin' as VideoMakerOptions['defaultTransition'],
    });
    expect(result.errors.join(' ')).toContain('spin');
  });

  it('rejects negative and oversized transition durations', () => {
    expect(validateOptions({ ...validBase, transitionDuration: -1 }).valid).toBe(false);
    expect(validateOptions({ ...validBase, transitionDuration: 10 }).valid).toBe(false);
  });

  it('validates Ken Burns zoom range and direction', () => {
    const zoomOutOfRange = validateOptions({
      ...validBase,
      kenBurnsEnabled: true,
      kenBurnsZoom: 5,
    });
    expect(zoomOutOfRange.valid).toBe(false);

    const badDirection = validateOptions({
      ...validBase,
      kenBurnsEnabled: true,
      kenBurnsDirection: 'spin' as VideoMakerOptions['kenBurnsDirection'],
    });
    expect(badDirection.errors.join(' ')).toContain('spin');
  });

  it('validates watermark source, opacity and scale', () => {
    const result = validateOptions({
      ...validBase,
      watermarkEnabled: true,
      watermarkSource: '' as VideoMakerOptions['watermarkSource'],
      watermarkOpacity: 2,
      watermarkScale: 500,
    });
    expect(result.valid).toBe(false);
    expect(result.errors.length).toBeGreaterThanOrEqual(3);
  });

  it('requires text content when the text overlay is enabled', () => {
    const result = validateOptions({
      ...validBase,
      textOverlayEnabled: true,
      textContent: '',
      fontSize: 4,
    });
    expect(result.valid).toBe(false);
    expect(result.errors.length).toBe(2);
  });

  it('accepts per-image text instead of a single text content', () => {
    const result = validateOptions({
      ...validBase,
      textOverlayEnabled: true,
      textContent: '',
      textPerImage: [
        { index: 0, text: 'first' },
        { index: 1, text: 'second' },
      ],
    });
    expect(result.valid).toBe(true);
  });

  it('rejects out-of-range retry settings', () => {
    expect(validateOptions({ ...validBase, retryCount: 20 }).valid).toBe(false);
    expect(validateOptions({ ...validBase, retryDelay: -5 }).valid).toBe(false);
  });

  it('localizes messages to Vietnamese', () => {
    const result = validateOptions({}, 'vi');
    expect(result.valid).toBe(false);
    expect(result.errors[0]).not.toMatch(/^Images source is required/);
  });
});

describe('validateImageUrl', () => {
  it('accepts http(s) image URLs with known extensions', () => {
    expect(validateImageUrl('https://cdn.example.com/a.jpg').valid).toBe(true);
    expect(validateImageUrl('http://cdn.example.com/a.webp').valid).toBe(true);
  });

  it('accepts extensionless URLs', () => {
    expect(validateImageUrl('https://cdn.example.com/render?id=42').valid).toBe(true);
  });

  it('rejects empty and non-string input', () => {
    expect(validateImageUrl('').valid).toBe(false);
    expect(validateImageUrl(undefined as unknown as string).valid).toBe(false);
  });

  it('rejects malformed URLs', () => {
    expect(validateImageUrl('not a url').errors[0]).toContain('valid URL');
  });

  it('rejects non-http protocols', () => {
    const result = validateImageUrl('ftp://example.com/a.png');
    expect(result.valid).toBe(false);
  });

  it('rejects unsupported image extensions', () => {
    expect(validateImageUrl('https://example.com/file.pdf').valid).toBe(false);
  });
});

describe('validateAudioUrl', () => {
  it('accepts http(s) audio URLs with known extensions', () => {
    expect(validateAudioUrl('https://cdn.example.com/a.mp3').valid).toBe(true);
    expect(validateAudioUrl('https://cdn.example.com/a.m4a').valid).toBe(true);
  });

  it('rejects empty, malformed and unsupported URLs', () => {
    expect(validateAudioUrl('').valid).toBe(false);
    expect(validateAudioUrl('::::').valid).toBe(false);
    expect(validateAudioUrl('https://example.com/file.png').valid).toBe(false);
  });

  it('rejects non-http protocols', () => {
    expect(validateAudioUrl('file:///etc/passwd.mp3').valid).toBe(false);
  });
});

describe('validateBinaryData', () => {
  const allowed = ['image/png'];

  it('accepts a supported MIME type with data', () => {
    expect(
      validateBinaryData({ mimeType: 'image/png', data: Buffer.from('x') }, allowed).valid
    ).toBe(true);
  });

  it('reports missing binary data', () => {
    const result = validateBinaryData(
      undefined as unknown as { mimeType?: string; data?: Buffer },
      allowed
    );
    expect(result.valid).toBe(false);
  });

  it('reports a missing MIME type', () => {
    const result = validateBinaryData({ data: Buffer.from('x') }, allowed);
    expect(result.valid).toBe(false);
    expect(result.errors.length).toBe(1);
  });

  it('rejects an unsupported MIME type', () => {
    const result = validateBinaryData(
      { mimeType: 'application/pdf', data: Buffer.from('x') },
      allowed
    );
    expect(result.errors[0]).toContain('application/pdf');
  });

  it('rejects empty binary data', () => {
    const result = validateBinaryData({ mimeType: 'image/png', data: Buffer.alloc(0) }, allowed);
    expect(result.valid).toBe(false);
  });
});

describe('validateImageBinary and validateAudioBinary', () => {
  it('accepts images with a supported image MIME type', () => {
    expect(validateImageBinary({ mimeType: 'image/jpeg', data: Buffer.from('x') }).valid).toBe(
      true
    );
  });

  it('rejects audio MIME types for image input', () => {
    expect(validateImageBinary({ mimeType: 'audio/mpeg', data: Buffer.from('x') }).valid).toBe(
      false
    );
  });

  it('accepts audio with a supported audio MIME type', () => {
    expect(validateAudioBinary({ mimeType: 'audio/wav', data: Buffer.from('x') }).valid).toBe(true);
  });

  it('rejects image MIME types for audio input', () => {
    expect(validateAudioBinary({ mimeType: 'image/png', data: Buffer.from('x') }).valid).toBe(
      false
    );
  });
});

describe('validateResolution', () => {
  it('accepts standard 16:9 and 9:16 dimensions', () => {
    expect(validateResolution(1920, 1080).valid).toBe(true);
    expect(validateResolution(1080, 1920).valid).toBe(true);
  });

  it('rejects dimensions outside supported ranges', () => {
    expect(validateResolution(0, 1080).valid).toBe(false);
    expect(validateResolution(1920, 0).valid).toBe(false);
    expect(validateResolution(9000, 1080).valid).toBe(false);
  });

  it('rejects extreme aspect ratios', () => {
    expect(validateResolution(5000, 100).valid).toBe(false);
  });
});

describe('validateFilePath', () => {
  it('accepts a normal absolute path', () => {
    expect(validateFilePath('/tmp/videos/out.mp4').valid).toBe(true);
  });

  it('rejects empty and non-string input', () => {
    expect(validateFilePath('').valid).toBe(false);
    expect(validateFilePath(undefined as unknown as string).valid).toBe(false);
  });

  it('rejects path traversal and home expansion', () => {
    expect(validateFilePath('/tmp/../../etc/passwd').valid).toBe(false);
    expect(validateFilePath('~/secrets.mp4').valid).toBe(false);
  });
});

describe('sanitizeText', () => {
  it('escapes quotes, newlines, carriage returns and tabs', () => {
    expect(sanitizeText(`it's "quoted"\nline\r\tend`)).toBe(`it\\'s \\"quoted\\"\\nline\\r\\tend`);
  });

  it('leaves plain text unchanged', () => {
    expect(sanitizeText('plain text')).toBe('plain text');
  });
});

describe('parseJsonSafe', () => {
  it('parses valid JSON', () => {
    expect(parseJsonSafe('{"a":1}', {})).toEqual({ a: 1 });
  });

  it('returns the fallback for invalid JSON', () => {
    expect(parseJsonSafe('not json', { fallback: true })).toEqual({ fallback: true });
  });
});
