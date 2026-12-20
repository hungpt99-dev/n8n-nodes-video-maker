import { createFFmpegCommand } from '../lib/ffmpeg/commands';
import type { ProcessedImage, VideoMakerOptions } from '../lib/types';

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

describe('FFmpeg command builder', () => {
  it('builds a command with looped image durations and audio', () => {
    const images: ProcessedImage[] = [
      { path: '/tmp/one.jpg', width: 1920, height: 1080, duration: 3, order: 0 },
      { path: '/tmp/two.jpg', width: 1920, height: 1080, duration: 3, order: 1 },
    ];
    const command = createFFmpegCommand({
      images,
      audio: { path: '/tmp/audio.mp3', duration: 6 },
      options: baseOptions(),
      outputPath: '/tmp/output.mp4',
      progressCallback: () => undefined,
    });

    expect(command).toContain('-i "/tmp/one.jpg"');
    expect(command).toContain('-i "/tmp/two.jpg"');
    expect(command).toContain('-i "/tmp/audio.mp3"');
    expect(command).toContain('loop=loop=-1:size=1:start=0');
    expect(command).toContain('trim=duration=3');
    expect(command).toContain('concat=n=2:v=1:a=0');
    expect(command).toContain('-c:a aac');
  });

  it('uses libopus for WebM', () => {
    const images: ProcessedImage[] = [
      { path: '/tmp/one.jpg', width: 1080, height: 1920, duration: 2, order: 0 },
    ];
    const command = createFFmpegCommand({
      images,
      options: baseOptions({ outputFormat: 'webm' }),
      outputPath: '/tmp/output.webm',
      progressCallback: () => undefined,
    });

    expect(command).toContain('-c:v libvpx-vp9');
    expect(command).toContain('-c:a libopus');
  });

  it('rejects an empty image list with a localized message', () => {
    expect(() =>
      createFFmpegCommand({
        images: [],
        options: baseOptions(),
        outputPath: '/tmp/output.mp4',
        progressCallback: () => undefined,
      })
    ).toThrow('No images provided');
  });
});
