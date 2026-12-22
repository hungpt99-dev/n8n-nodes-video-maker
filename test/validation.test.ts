import { validateAudioUrl, validateImageUrl, validateOptions } from '../lib/utils/validation';

describe('validation', () => {
  it('requires an image source and image URLs for URL mode', () => {
    const result = validateOptions({});
    expect(result.valid).toBe(false);
    expect(result.errors).toContain('Images source is required (binary or url)');
    expect(result.errors).toContain('Audio source is required (binary or url)');

    const urlMode = validateOptions({
      imagesSource: 'url',
      imageUrls: [],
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
    });
    expect(urlMode.errors).toContain('At least one image URL is required when source is url');
  });

  it('validates image and audio URLs with localized errors', () => {
    expect(validateImageUrl('https://example.com/photo.png', 'vi').valid).toBe(true);
    expect(validateAudioUrl('https://example.com/audio.mp3', 'vi').valid).toBe(true);

    const invalidImage = validateImageUrl('https://example.com/file.pdf', 'vi');
    expect(invalidImage.valid).toBe(false);
    expect(invalidImage.errors[0]).toContain('URL phải trỏ tới file ảnh');

    const invalidAudio = validateAudioUrl('https://example.com/file.png', 'vi');
    expect(invalidAudio.valid).toBe(false);
    expect(invalidAudio.errors[0]).toContain('URL phải trỏ tới file âm thanh');
  });

  it('validates new audio, thumbnail and duration-limit options', () => {
    const base = {
      imagesSource: 'binary' as const,
      audioSource: 'none' as const,
      outputFormat: 'mp4-h264' as const,
      resolution: '1080p' as const,
      quality: 'medium' as const,
      fps: 30,
      durationMode: 'match-audio' as const,
      defaultImageDuration: 3,
      defaultTransition: 'fade' as const,
      transitionDuration: 0.5,
      kenBurnsEnabled: false,
      kenBurnsZoom: 1.2,
      kenBurnsDirection: 'zoom-in' as const,
      watermarkEnabled: false,
      watermarkSource: 'url' as const,
      watermarkBinaryProperty: 'data',
      watermarkUrl: '',
      watermarkPosition: 'bottom-right' as const,
      watermarkOpacity: 0.8,
      watermarkScale: 20,
      watermarkMargin: 10,
      textOverlayEnabled: false,
      textContent: '',
      fontName: 'Arial',
      fontSize: 48,
      fontColor: '#FFFFFF',
      textPosition: 'bottom-center' as const,
      textAnimation: 'none' as const,
      animationDuration: 0.5,
      retryCount: 0,
      retryDelay: 1000,
    };

    expect(validateOptions(base).valid).toBe(true);

    const invalid = validateOptions({
      ...base,
      bgmVolume: 2,
      duckingLevel: -60,
      bgmFadeOutSeconds: -1,
      thumbnailTime: -2,
      minDuration: 30,
      maxDuration: 10,
    });
    expect(invalid.valid).toBe(false);
    expect(invalid.errors).toEqual(
      expect.arrayContaining([
        'BGM volume must be between 0 and 1',
        'Ducking level must be between -40 and 0 dB',
        'BGM fade-out duration cannot be negative',
        'Thumbnail time cannot be negative',
        'Minimum duration cannot be greater than maximum duration',
      ])
    );
  });
});
