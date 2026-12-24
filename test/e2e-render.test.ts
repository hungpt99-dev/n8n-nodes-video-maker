import { execFileSync, spawnSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import ffmpegStatic from 'ffmpeg-static';
import { createFFmpegCommand } from '../lib/ffmpeg/commands';
import type { ProcessedImage, VideoMakerOptions } from '../lib/types';

function resolveFfmpeg(): string | null {
  const candidates = [ffmpegStatic as unknown as string | null, 'ffmpeg'];
  for (const candidate of candidates) {
    if (!candidate) continue;
    const probe = spawnSync(candidate, ['-version'], { timeout: 15000 });
    if (probe.status === 0) return candidate;
  }
  return null;
}

const ffmpeg = resolveFfmpeg();
const describeE2E = ffmpeg ? describe : describe.skip;

function baseOptions(overrides: Partial<VideoMakerOptions> = {}): VideoMakerOptions {
  return {
    imagesSource: 'url',
    imagesBinaryProperty: 'data',
    imageUrls: [],
    audioSource: 'url',
    audioBinaryProperty: 'data',
    audioUrl: '',
    outputFormat: 'mp4-h264',
    resolution: '480p',
    customWidth: 854,
    customHeight: 480,
    quality: 'low',
    fps: 24,
    durationMode: 'custom',
    customDuration: 3,
    defaultImageDuration: 1,
    defaultTransition: 'none',
    transitionDuration: 0.2,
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
    logLevel: 'none',
    cleanupTempFiles: true,
    ...overrides,
  };
}

describeE2E('E2E: real FFmpeg render', () => {
  let tmpDir: string;
  let images: ProcessedImage[];
  let audio: { path: string; duration: number };
  let outputPath: string;

  beforeAll(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'video-maker-e2e-'));
    images = [0, 1, 2].map((index) => {
      const file = path.join(tmpDir, `img_${index}.jpg`);
      execFileSync(
        ffmpeg as string,
        ['-f', 'lavfi', '-i', `color=c=red:size=640x480:d=1`, '-frames:v', '1', '-y', file],
        { stdio: 'ignore' }
      );
      return { path: file, width: 640, height: 480, duration: 1, order: index };
    });
    audio = { path: path.join(tmpDir, 'audio.wav'), duration: 3 };
    execFileSync(
      ffmpeg as string,
      ['-f', 'lavfi', '-i', 'sine=frequency=440:duration=1', '-y', audio.path],
      { stdio: 'ignore' }
    );
    outputPath = path.join(tmpDir, 'output.mp4');
  });

  afterAll(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('renders a 3-image + audio video with the expected resolution and duration', () => {
    const command = createFFmpegCommand({
      images,
      audio,
      options: baseOptions(),
      outputPath,
      progressCallback: () => undefined,
    });
    const executed = spawnSync(command.replace(/^ffmpeg /, `"${ffmpeg}" `), {
      shell: true,
      timeout: 60000,
    });
    expect(executed.status).toBe(0);
    expect(fs.existsSync(outputPath)).toBe(true);
    expect(fs.statSync(outputPath).size).toBeGreaterThan(0);

    const probe = spawnSync(ffmpeg as string, ['-i', outputPath], { encoding: 'utf8' });
    const probeOutput = `${probe.stdout ?? ''}${probe.stderr ?? ''}`;
    expect(probeOutput).toContain('854x480');
    expect(probeOutput).toMatch(/Duration: 00:00:0[23]/);
  });
});
