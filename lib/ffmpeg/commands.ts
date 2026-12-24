import * as childProcess from 'child_process';
import * as fs from 'fs';
import { t } from '../i18n';
import {
  VideoMakerOptions,
  ProcessedImage,
  ProcessedAudio,
  RESOLUTION_PRESETS,
  QUALITY_PRESETS,
  Resolution,
  ProgressCallback,
} from '../types';
import { buildCropFilter, buildAudioMixFilter, buildBgmTrimFilter } from './features';
import { parseCaptions, cuesToDrawText, DEFAULT_CAPTION_STYLE } from '../captions/parse';

export interface CommandBuilderOptions {
  images: ProcessedImage[];
  audio?: ProcessedAudio;
  options: VideoMakerOptions;
  outputPath: string;
  progressCallback: ProgressCallback;
  watermark?: ProcessedImage;
  voiceover?: ProcessedAudio;
  bgm?: ProcessedAudio;
  bgmDuration?: number;
  videoDuration?: number;
}

export function createFFmpegCommand(options: CommandBuilderOptions): string {
  const { images, audio, options: opts, outputPath, watermark, voiceover, bgm } = options;

  if (images.length === 0) {
    throw new Error(t('videoMaker.errors.noImages'));
  }

  const resolution = getResolution(opts);
  const quality = QUALITY_PRESETS[opts.quality];

  const audioSources = [audio, voiceover, bgm].filter(Boolean) as ProcessedAudio[];
  const filterComplex = buildFilterComplex(
    images,
    resolution,
    opts,
    audio,
    watermark,
    voiceover,
    bgm,
    options.bgmDuration,
    options.videoDuration
  );
  const inputArgs = images.map((img) => `-i "${img.path}"`).join(' ');
  const audioArgs = audioSources.map((source) => ` -i "${source.path}"`).join('');
  const watermarkArgs = watermark ? ` -i "${watermark.path}"` : '';
  const hasMixedAudio = filterComplex.includes('[anorm]');
  const mapArgs = [`-map "[vout]"`];
  if (hasMixedAudio) {
    mapArgs.push('-map "[anorm]"');
  } else if (audio) {
    mapArgs.push(`-map ${images.length}:a?`);
  }

  const codec =
    opts.outputFormat === 'webm'
      ? 'libvpx-vp9'
      : opts.outputFormat === 'mp4-h265'
        ? 'libx265'
        : 'libx264';
  const audioCodec = opts.outputFormat === 'webm' ? 'libopus' : 'aac';

  let cmd = `ffmpeg ${inputArgs}${audioArgs}${watermarkArgs} `;
  cmd += `-filter_complex "${filterComplex}" `;
  cmd += `-c:v ${codec} `;
  cmd += `-b:v ${quality.videoBitrate} `;
  cmd += `-crf ${quality.crf} `;
  cmd += `-c:a ${audioCodec} `;
  cmd += `-b:a ${quality.audioBitrate} `;
  cmd += `-s ${resolution.width}x${resolution.height} `;
  cmd += `-r ${opts.fps} `;
  cmd += `-pix_fmt yuv420p `;
  cmd += `${mapArgs.join(' ')} `;
  cmd += `-y `;
  cmd += `"${outputPath}"`;

  return cmd;
}

function getImageText(options: VideoMakerOptions, index: number): string {
  const value = options.textPerImage;
  if (!value) return options.textContent ?? '';
  let entries: Array<{ index: number; text: string }>;
  if (Array.isArray(value)) {
    entries = value;
  } else {
    try {
      const parsed = JSON.parse(value as unknown as string);
      entries = Array.isArray(parsed) ? parsed : [];
    } catch {
      return '';
    }
  }
  const item = entries.find((entry) => entry.index === index);
  return item?.text ?? '';
}

function quoteFilterValue(value: string): string {
  return `'${value.replace(/\\/g, '\\\\').replace(/'/g, "'\\''")}'`;
}

function getTextX(position: string, resolution: Resolution, margin: number): string {
  switch (position) {
    case 'top-left':
    case 'center-left':
    case 'bottom-left':
      return `${margin}`;
    case 'top-center':
    case 'center':
    case 'bottom-center':
      return `(W-text_w)/2`;
    case 'top-right':
    case 'center-right':
    case 'bottom-right':
      return `W-text_w-${margin}`;
    default:
      return `${margin}`;
  }
}

function getTextY(
  position: string,
  resolution: Resolution,
  margin: number,
  fontSize: number
): string {
  const { height } = resolution;
  switch (position) {
    case 'top-left':
    case 'top-center':
    case 'top-right':
      return `${margin}`;
    case 'center-left':
    case 'center':
    case 'center-right':
      return `(H-text_h)/2`;
    case 'bottom-left':
    case 'bottom-center':
    case 'bottom-right':
      return `H-text_h-${margin}`;
    default:
      return `${height - fontSize * 2}`;
  }
}

function buildTextFilter(
  text: string,
  options: VideoMakerOptions,
  resolution: Resolution,
  duration: number
): string {
  const font =
    options.fontPath && fs.existsSync(options.fontPath)
      ? options.fontPath
      : fs.existsSync('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf')
        ? '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
        : '';
  const fontSize = options.fontSize || 48;
  const fontColor = options.fontColor || '#FFFFFF';
  const margin = 24;
  const isCustom = options.textPosition === 'custom';
  const xExpr = isCustom
    ? `${options.textX ?? 0}`
    : getTextX(options.textPosition, resolution, margin);
  const yExpr = isCustom
    ? `${options.textY ?? 0}`
    : getTextY(options.textPosition, resolution, margin, fontSize);
  const animationDuration = Math.max(0.1, options.animationDuration ?? 0.5);
  const end = Math.max(animationDuration, duration - animationDuration);
  let alpha = '';
  let x = xExpr;
  switch (options.textAnimation) {
    case 'fade-in':
      alpha = `alpha='if(lt(t,${animationDuration}),t/${animationDuration},1)'`;
      break;
    case 'fade-out':
      alpha = `alpha='if(lt(t,${end}),1,(${end}-t)/${animationDuration})'`;
      break;
    case 'slide-in':
      x = `x='if(lt(t,${animationDuration}),-${fontSize * 8},${xExpr})'`;
      break;
    case 'typewriter':
      // Typewriter is approximated with a quick fade-in; drawtext cannot
      // reveal characters incrementally without an external text source.
      alpha = `alpha='if(lt(t,${animationDuration}),t/${animationDuration},1)'`;
      break;
    default:
      break;
  }
  const fontOption = font
    ? `fontfile=${quoteFilterValue(font)}`
    : `font=${quoteFilterValue(options.fontName || 'Arial')}`;
  return `drawtext=${fontOption}:text=${quoteFilterValue(text)}:fontsize=${fontSize}:fontcolor=${fontColor}:${x}:${yExpr}:expansion=none:shadowcolor=black@0.5:shadowx=2:shadowy=2${alpha ? `:${alpha}` : ''}`;
}

function buildFilterComplex(
  images: ProcessedImage[],
  resolution: Resolution,
  options: VideoMakerOptions,
  audio?: ProcessedAudio,
  watermark?: ProcessedImage,
  voiceover?: ProcessedAudio,
  bgm?: ProcessedAudio,
  bgmDuration?: number,
  videoDuration?: number
): string {
  const filters: string[] = [];
  const cropFilter =
    options.cropMode && options.cropMode !== 'none'
      ? buildCropFilter(options.cropMode, resolution)
      : '';

  for (let i = 0; i < images.length; i++) {
    const img = images[i];
    let filter = `[${i}:v]`;

    if (img.kenBurnsEnabled) {
      filter += buildKenBurnsFilter(img, resolution, options);
    } else {
      if (cropFilter) {
        filter += `${cropFilter},`;
      } else {
        filter += `scale=${resolution.width}:${resolution.height}:force_original_aspect_ratio=decrease,`;
        filter += `pad=${resolution.width}:${resolution.height}:(ow-iw)/2:(oh-ih)/2,`;
      }
      filter += `loop=loop=-1:size=1:start=0,trim=duration=${img.duration},setpts=PTS-STARTPTS,fps=${options.fps}`;
    }

    const text = options.textOverlayEnabled ? getImageText(options, i) : '';
    if (text) {
      filter += `,${buildTextFilter(text, options, resolution, img.duration)}`;
    }

    filters.push(`${filter}[v${i}_out]`);
  }

  filters.push(
    `${images.map((_, i) => `[v${i}_out]`).join('')}concat=n=${images.length}:v=1:a=0[vout]`
  );

  if (options.captionSrt) {
    try {
      const cues = parseCaptions(options.captionSrt);
      if (cues.length > 0) {
        const style = { ...DEFAULT_CAPTION_STYLE, ...(options.captionStyle ?? {}) };
        const drawTextFilters = cuesToDrawText(cues, style);
        if (drawTextFilters.length > 0) {
          filters.push(`[vout]${drawTextFilters.join(',')}[vout_captions]`);
          filters.push(`[vout_captions]null[vout]`);
        }
      }
    } catch {
      // Invalid captions are reported by the node; keep the video pipeline intact.
    }
  }

  if (options.watermarkEnabled && watermark) {
    const wmIndex = images.length + (audio ? 1 : 0) + (voiceover ? 1 : 0) + (bgm ? 1 : 0);
    filters.push(
      `[${wmIndex}:v]scale=iw*${options.watermarkScale / 100}:-1,format=rgba,colorchannelmixer=aa=${options.watermarkOpacity}[wm]`
    );
    filters.push(
      `[vout][wm]overlay=${getWatermarkPosition(options.watermarkPosition, resolution, options.watermarkMargin)}[vout]`
    );
  }

  let audioIndex = images.length;
  const audioIndexes: { audio?: number; voiceover?: number; bgm?: number } = {};
  if (audio) audioIndexes.audio = audioIndex++;
  if (voiceover) audioIndexes.voiceover = audioIndex++;
  if (bgm) audioIndexes.bgm = audioIndex++;

  if (voiceover || bgm) {
    const duration = videoDuration ?? images.reduce((sum, img) => sum + img.duration, 0);
    let bgmLabel = '';
    if (bgm) {
      filters.push(
        buildBgmTrimFilter({
          bgmIndex: audioIndexes.bgm as number,
          videoDuration: duration,
          bgmDuration,
          fadeOutSeconds: options.bgmFadeOutSeconds ?? 1,
        })
      );
      bgmLabel = 'bgm_trimmed';
    }
    const mix = buildAudioMixFilter({
      voiceoverIndex: audioIndexes.voiceover,
      bgmIndex: bgm ? audioIndexes.bgm : undefined,
      bgmVolume: options.bgmVolume ?? 0.3,
      duckingEnabled: options.duckingEnabled ?? false,
      duckingLevelDb: options.duckingLevel ?? -12,
      normalize: options.normalizeAudio ?? true,
      duration,
    });
    if (mix) {
      const remapped = bgmLabel ? mix.split(`[${audioIndexes.bgm}:a]`).join(`[${bgmLabel}]`) : mix;
      filters.push(remapped);
    }
  } else if (audio && options.normalizeAudio) {
    filters.push(`[${audioIndexes.audio}:a]loudnorm=I=-14:TP=-1.0:LRA=11[anorm]`);
  }

  return filters.filter((f) => f.includes('[')).join(';');
}

function buildKenBurnsFilter(
  img: ProcessedImage,
  resolution: Resolution,
  options: VideoMakerOptions
): string {
  const zoom = img.kenBurnsZoom || options.kenBurnsZoom || 1.2;
  const duration = img.duration * options.fps;

  let zoomExpr = `'min(zoom+${(zoom - 1) / duration},${zoom})'`;
  let xExpr = `'iw/2-(iw/zoom/2)'`;
  const yExpr = `'ih/2-(ih/zoom/2)'`;

  if (img.kenBurnsDirection === 'zoom-out') {
    zoomExpr = `'max(${zoom}-(zoom-1)*on/${duration},1)'`;
  } else if (img.kenBurnsDirection === 'pan-left') {
    xExpr = `'iw/2-(iw/zoom/2)-(iw/zoom)*(on/${duration})*0.3'`;
  } else if (img.kenBurnsDirection === 'pan-right') {
    xExpr = `'iw/2-(iw/zoom/2)+(iw/zoom)*(on/${duration})*0.3'`;
  }

  return (
    `scale=${resolution.width}:${resolution.height},` +
    `zoompan=z=${zoomExpr}:d=${duration}:x=${xExpr}:y=${yExpr}:s=${resolution.width}x${resolution.height}:fps=${options.fps}`
  );
}

function getWatermarkPosition(pos: string, resolution: Resolution, margin: number): string {
  const positions: Record<string, string> = {
    'top-left': `${margin}:${margin}`,
    'top-center': `(W-w)/2:${margin}`,
    'top-right': `W-w-${margin}:${margin}`,
    'center-left': `${margin}:(H-h)/2`,
    center: `(W-w)/2:(H-h)/2`,
    'center-right': `W-w-${margin}:(H-h)/2`,
    'bottom-left': `${margin}:H-h-${margin}`,
    'bottom-center': `(W-w)/2:H-h-${margin}`,
    'bottom-right': `W-w-${margin}:H-h-${margin}`,
  };
  return positions[pos] || `${margin}:${margin}`;
}

function getResolution(options: VideoMakerOptions): Resolution {
  if (options.resolution === 'custom') {
    return { width: options.customWidth || 1920, height: options.customHeight || 1080 };
  }
  return (
    RESOLUTION_PRESETS[options.resolution as keyof typeof RESOLUTION_PRESETS] ||
    RESOLUTION_PRESETS['1080p']
  );
}

export function executeFFmpeg(command: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const proc = childProcess.exec(command, (error) => {
      if (error) reject(error);
      else resolve();
    });

    if (proc.stdout) {
      proc.stdout.on('data', (data) => {
        console.log(data.toString().trim());
      });
    }
  });
}
