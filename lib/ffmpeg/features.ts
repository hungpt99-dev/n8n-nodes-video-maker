export type CropMode = 'none' | 'pad' | 'crop-center' | 'crop-smart';

export interface CropTarget {
  width: number;
  height: number;
}

export interface SubjectRegion {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function buildCropFilter(
  mode: CropMode,
  target: CropTarget,
  options: { background?: string; subject?: SubjectRegion } = {}
): string {
  const { width, height } = target;
  switch (mode) {
    case 'pad':
      return (
        `scale=${width}:${height}:force_original_aspect_ratio=decrease,` +
        `pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:color=${options.background ?? 'black'}`
      );
    case 'crop-center':
      return `scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height}`;
    case 'crop-smart':
      return buildSmartCropFilter(target, options.subject);
    case 'none':
    default:
      return '';
  }
}

export function buildSmartCropFilter(target: CropTarget, subject?: SubjectRegion): string {
  const { width, height } = target;
  if (!subject) {
    return `scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height}`;
  }
  const centerX = Math.round(subject.x + subject.width / 2);
  const centerY = Math.round(subject.y + subject.height / 2);
  return (
    `scale=${width}:${height}:force_original_aspect_ratio=increase,` +
    `crop=${width}:${height}:'min(max(${centerX}-ow/2\\,0)\\,iw-ow)':'min(max(${centerY}-oh/2\\,0)\\,ih-oh)'`
  );
}

export function buildAudioMixFilter(options: {
  voiceoverIndex?: number;
  bgmIndex?: number;
  bgmVolume: number;
  duckingEnabled: boolean;
  duckingLevelDb: number;
  normalize: boolean;
  duration?: number;
}): string {
  const { voiceoverIndex, bgmIndex, bgmVolume, duckingEnabled, duckingLevelDb, normalize } =
    options;
  const parts: string[] = [];
  if (voiceoverIndex !== undefined && bgmIndex !== undefined) {
    const volume = Math.max(0, Math.min(1, bgmVolume));
    if (duckingEnabled) {
      const threshold = 0.05;
      const ratio = 8;
      const makeupGain = 1 - Math.pow(10, duckingLevelDb / 20);
      parts.push(`[${bgmIndex}:a]volume=${volume}[bgm]`);
      parts.push(`[${voiceoverIndex}:a]asplit=2[voice_main][voice_sidechain]`);
      parts.push(
        `[bgm][voice_sidechain]sidechaingate=level_in=${makeupGain.toFixed(2)}:threshold=${threshold}:ratio=${ratio}[bgm_ducked]`
      );
      parts.push(
        `[voice_main][bgm_ducked]amix=inputs=2:duration=first:dropout_transition=2[mixed]`
      );
    } else {
      parts.push(`[${bgmIndex}:a]volume=${volume}[bgm]`);
      parts.push(
        `[${voiceoverIndex}:a][bgm]amix=inputs=2:duration=first:dropout_transition=2[mixed]`
      );
    }
  } else if (bgmIndex !== undefined) {
    parts.push(`[${bgmIndex}:a]volume=${Math.max(0, Math.min(1, bgmVolume))}[mixed]`);
  } else if (voiceoverIndex !== undefined) {
    parts.push(`[${voiceoverIndex}:a]anull[mixed]`);
  } else {
    return '';
  }
  if (normalize) {
    parts.push(`[mixed]loudnorm=I=-14:TP=-1.0:LRA=11[anorm]`);
  } else {
    parts.push(`[mixed]anull[anorm]`);
  }
  return parts.join(';');
}

export function buildBgmTrimFilter(options: {
  bgmIndex: number;
  videoDuration: number;
  bgmDuration?: number;
  fadeOutSeconds: number;
}): string {
  const { bgmIndex, videoDuration, bgmDuration, fadeOutSeconds } = options;
  const fadeDuration = Math.max(0, Math.min(fadeOutSeconds, videoDuration / 2));
  const fadeStart = Math.max(0, videoDuration - fadeDuration);
  const shorter = bgmDuration !== undefined && bgmDuration < videoDuration;
  if (shorter) {
    return (
      `[${bgmIndex}:a]aloop=loop=-1:size=2e9:start=0,atrim=duration=${videoDuration},` +
      `asetpts=PTS-STARTPTS,afade=t=out:st=${fadeStart}:d=${fadeDuration}[bgm_trimmed]`
    );
  }
  return (
    `[${bgmIndex}:a]atrim=duration=${videoDuration},asetpts=PTS-STARTPTS,` +
    `afade=t=out:st=${fadeStart}:d=${fadeDuration}[bgm_trimmed]`
  );
}

export function validateVideoLength(
  duration: number,
  limits: { min: number; max: number }
): { valid: boolean; warning?: 'too-short' | 'too-long' } {
  if (duration < limits.min) return { valid: false, warning: 'too-short' };
  if (duration > limits.max) return { valid: false, warning: 'too-long' };
  return { valid: true };
}

export function scalePreviewResolution(resolution: CropTarget, maxHeight = 480): CropTarget {
  if (resolution.height <= maxHeight) return resolution;
  const factor = maxHeight / resolution.height;
  return {
    width: Math.round((resolution.width * factor) / 2) * 2,
    height: Math.round((resolution.height * factor) / 2) * 2,
  };
}
