import { createFFmpegCommand } from '../lib/ffmpeg/commands';
import type { ProcessedAudio, ProcessedImage, VideoMakerOptions } from '../lib/types';

function baseOptions(overrides: Partial<VideoMakerOptions> = {}): VideoMakerOptions {
  return {
    imagesSource: 'url',
    imagesBinaryProperty: 'data',
    imageUrls: [],
    audioSource: 'none',
    audioBinaryProperty: 'data',
    audioUrl: '',
    outputFormat: 'mp4-h264',
    resolution: '1080p',
    customWidth: 1920,
    customHeight: 1080,
    quality: 'high',
    fps: 30,
    durationMode: 'match-audio',
    customDuration: 10,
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
    logLevel: 'basic',
    cleanupTempFiles: true,
    ...overrides,
  };
}

const images: ProcessedImage[] = [
  { path: '/tmp/one.jpg', width: 1920, height: 1080, duration: 3, order: 0 },
  { path: '/tmp/two.jpg', width: 1920, height: 1080, duration: 3, order: 1 },
];

const audio: ProcessedAudio = { path: '/tmp/voice.mp3', duration: 6 };

function build(options: VideoMakerOptions = baseOptions(), extra: Record<string, unknown> = {}) {
  return createFFmpegCommand({
    images,
    audio,
    options,
    outputPath: '/tmp/output.mp4',
    progressCallback: () => undefined,
    ...extra,
  });
}

describe('FFmpeg command builder features', () => {
  it('adds Ken Burns zoom/pan expressions per image', () => {
    const command = build(baseOptions({ kenBurnsEnabled: true, kenBurnsDirection: 'pan-left' }), {
      images: images.map((image) => ({
        ...image,
        kenBurnsEnabled: true,
        kenBurnsDirection: 'pan-left',
      })),
    });
    expect(command).toContain('zoompan');
    expect(command).toContain('x=');
  });

  it('burns captions with drawtext filters', () => {
    const command = build(
      baseOptions({
        captionSrt: '1\n00:00:00,000 --> 00:00:02,000\nXin chào\n',
        captionStyle: { fontSize: 36, position: 'top', margin: 12 },
      })
    );
    expect(command).toContain('drawtext=');
    expect(command).toContain('fontsize=36');
    expect(command).toContain('enable=');
  });

  it('keeps the video pipeline when captions are invalid', () => {
    const command = build(baseOptions({ captionSrt: 'not a subtitle file' }));
    expect(command).toContain('[vout]');
    expect(command).not.toContain('drawtext=fontfile');
  });

  it('applies a pad crop filter for vertical output', () => {
    const command = build(baseOptions({ resolution: 'vertical-9-16', cropMode: 'pad' }));
    expect(command).toContain('pad=1080:1920');
  });

  it('mixes and ducks BGM under the voiceover', () => {
    const command = build(
      baseOptions({ bgmVolume: 0.2, duckingEnabled: true, duckingLevel: -10 }),
      {
        voiceover: { path: '/tmp/voiceover.mp3', duration: 6 },
        bgm: { path: '/tmp/bgm.mp3', duration: 3 },
        bgmDuration: 3,
        videoDuration: 6,
      }
    );
    expect(command).toContain('sidechaingate');
    expect(command).toContain('aloop=loop=-1');
    expect(command).toContain('loudnorm=I=-14');
    expect(command).toContain('-map "[anorm]"');
  });

  it('normalizes a single audio track', () => {
    const command = build(baseOptions({ normalizeAudio: true }));
    expect(command).toContain('loudnorm=I=-14');
    expect(command).toContain('-map "[anorm]"');
  });

  it('skips normalization when disabled', () => {
    const command = build(baseOptions({ normalizeAudio: false }));
    expect(command).not.toContain('loudnorm');
    expect(command).toContain('-map 2:a?');
  });
});

describe('FFmpeg command builder text overlays', () => {
  it('draws per-image text overlays with a fade-in animation', () => {
    const command = build(
      baseOptions({
        textOverlayEnabled: true,
        textAnimation: 'fade-in',
        textPosition: 'bottom-left',
        textPerImage: [
          { index: 0, text: 'Product one' },
          { index: 1, text: 'Product two' },
        ],
      })
    );
    expect(command).toContain('drawtext=');
    expect(command).toContain('Product one');
    expect(command).toContain('Product two');
    expect(command).toContain("alpha='if(lt(t,");
  });

  it('supports fade-out, slide-in and typewriter animations', () => {
    const fadeOut = build(
      baseOptions({ textOverlayEnabled: true, textAnimation: 'fade-out', textContent: 'Caption' })
    );
    expect(fadeOut).toContain("alpha='if(lt(t,");

    const slideIn = build(
      baseOptions({ textOverlayEnabled: true, textAnimation: 'slide-in', textContent: 'Caption' })
    );
    expect(slideIn).toContain("x='if(lt(t,");

    const typewriter = build(
      baseOptions({ textOverlayEnabled: true, textAnimation: 'typewriter', textContent: 'Caption' })
    );
    expect(typewriter).toContain('drawtext=');
  });

  it('positions text with absolute coordinates in custom mode', () => {
    const command = build(
      baseOptions({
        textOverlayEnabled: true,
        textPosition: 'custom',
        textX: 12,
        textY: 34,
        textContent: 'Caption',
      })
    );
    expect(command).toContain(':12:34:');
  });

  it('parses textPerImage passed as a JSON string', () => {
    const command = build(
      baseOptions({
        textOverlayEnabled: true,
        textPerImage: JSON.stringify([
          { index: 0, text: 'From JSON' },
        ]) as unknown as VideoMakerOptions['textPerImage'],
      })
    );
    expect(command).toContain('From JSON');
  });

  it('drops text when textPerImage contains invalid JSON', () => {
    const command = build(
      baseOptions({
        textOverlayEnabled: true,
        textContent: '',
        textPerImage: 'not-json' as unknown as VideoMakerOptions['textPerImage'],
      })
    );
    expect(command).not.toContain('drawtext=');
  });

  it('places watermarks in every supported corner', () => {
    for (const position of [
      'top-left',
      'top-center',
      'top-right',
      'center-left',
      'center',
      'center-right',
      'bottom-left',
      'bottom-center',
      'bottom-right',
    ] as const) {
      const command = build(
        baseOptions({
          watermarkEnabled: true,
          watermarkPosition: position,
          watermarkOpacity: 0.5,
          watermarkScale: 10,
          watermarkMargin: 8,
        }),
        { watermark: { path: '/tmp/logo.png', width: 100, height: 100, duration: 0, order: 0 } }
      );
      expect(command).toContain('[wm]overlay=');
    }
  });
});
