import {
  buildAudioMixFilter,
  buildBgmTrimFilter,
  buildCropFilter,
  buildSmartCropFilter,
  scalePreviewResolution,
  validateVideoLength,
} from '../lib/ffmpeg/features';

describe('ffmpeg features', () => {
  const target = { width: 1080, height: 1920 };

  it('builds crop filters for each mode', () => {
    expect(buildCropFilter('none', target)).toBe('');
    expect(buildCropFilter('pad', target)).toContain(
      'scale=1080:1920:force_original_aspect_ratio=decrease'
    );
    expect(buildCropFilter('pad', target)).toContain(
      'pad=1080:1920:(ow-iw)/2:(oh-ih)/2:color=black'
    );
    expect(buildCropFilter('pad', target, { background: 'white' })).toContain('color=white');
    expect(buildCropFilter('crop-center', target)).toBe(
      'scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920'
    );
    expect(buildCropFilter('crop-smart', target)).toBe(buildSmartCropFilter(target));
  });

  it('centers smart crop on the subject region and clamps to the frame', () => {
    const filter = buildSmartCropFilter(target, { x: 400, y: 100, width: 200, height: 300 });
    expect(filter).toContain('crop=1080:1920:');
    expect(filter).toContain('min(max(500-ow/2');
    expect(filter).toContain('min(max(250-oh/2');
  });

  it('mixes voiceover with ducked BGM', () => {
    const filter = buildAudioMixFilter({
      voiceoverIndex: 1,
      bgmIndex: 2,
      bgmVolume: 0.3,
      duckingEnabled: true,
      duckingLevelDb: -12,
      normalize: true,
    });
    expect(filter).toContain('[2:a]volume=0.3[bgm]');
    expect(filter).toContain('sidechaingate');
    expect(filter).toContain('loudnorm=I=-14');
  });

  it('mixes voiceover and BGM without ducking, and clamps volume', () => {
    const filter = buildAudioMixFilter({
      voiceoverIndex: 1,
      bgmIndex: 2,
      bgmVolume: 4,
      duckingEnabled: false,
      duckingLevelDb: -12,
      normalize: false,
    });
    expect(filter).toContain('[2:a]volume=1[bgm]');
    expect(filter).not.toContain('sidechaingate');
    expect(filter).toContain('amix=inputs=2');
    expect(filter).toContain('[mixed]anull[anorm]');
  });

  it('handles BGM-only and voiceover-only audio', () => {
    const bgmOnly = buildAudioMixFilter({
      bgmIndex: 1,
      bgmVolume: 0.5,
      duckingEnabled: false,
      duckingLevelDb: -12,
      normalize: true,
    });
    expect(bgmOnly).toContain('[1:a]volume=0.5[mixed]');

    const voiceOnly = buildAudioMixFilter({
      voiceoverIndex: 1,
      bgmVolume: 0.5,
      duckingEnabled: false,
      duckingLevelDb: -12,
      normalize: true,
    });
    expect(voiceOnly).toContain('[1:a]anull[mixed]');

    expect(
      buildAudioMixFilter({
        bgmVolume: 0.5,
        duckingEnabled: false,
        duckingLevelDb: -12,
        normalize: true,
      })
    ).toBe('');
  });

  it('loops short BGM and trims long BGM with a fade out', () => {
    const looped = buildBgmTrimFilter({
      bgmIndex: 2,
      videoDuration: 10,
      bgmDuration: 4,
      fadeOutSeconds: 1,
    });
    expect(looped).toContain('aloop=loop=-1');
    expect(looped).toContain('atrim=duration=10');
    expect(looped).toContain('afade=t=out:st=9:d=1');

    const trimmed = buildBgmTrimFilter({
      bgmIndex: 2,
      videoDuration: 10,
      bgmDuration: 30,
      fadeOutSeconds: 20,
    });
    expect(trimmed).not.toContain('aloop');
    expect(trimmed).toContain('afade=t=out:st=5:d=5');
  });

  it('validates video length against TikTok limits', () => {
    expect(validateVideoLength(10, { min: 3, max: 60 })).toEqual({ valid: true });
    expect(validateVideoLength(1, { min: 3, max: 60 })).toEqual({
      valid: false,
      warning: 'too-short',
    });
    expect(validateVideoLength(61, { min: 3, max: 60 })).toEqual({
      valid: false,
      warning: 'too-long',
    });
  });

  it('scales preview resolution down to 480p preserving aspect ratio', () => {
    expect(scalePreviewResolution({ width: 1920, height: 1080 })).toEqual({
      width: 854,
      height: 480,
    });
    expect(scalePreviewResolution({ width: 1080, height: 1920 })).toEqual({
      width: 270,
      height: 480,
    });
    expect(scalePreviewResolution({ width: 854, height: 480 })).toEqual({
      width: 854,
      height: 480,
    });
  });
});
