export interface CaptionCue {
  index: number;
  start: number;
  end: number;
  text: string;
}

export interface CaptionStyle {
  fontName: string;
  fontSize: number;
  fontColor: string;
  highlightColor: string;
  position: 'top' | 'center' | 'bottom';
  margin: number;
}

export const DEFAULT_CAPTION_STYLE: CaptionStyle = {
  fontName: 'Arial',
  fontSize: 42,
  fontColor: '#FFFFFF',
  highlightColor: '#FFD400',
  position: 'bottom',
  margin: 48,
};

const TIMESTAMP = /^(?:(\d+):)?(\d{1,2}):(\d{1,2})(?:[.,](\d{1,3}))?$/;

export function parseTimestamp(value: string): number | null {
  const match = TIMESTAMP.exec(value.trim());
  if (!match) return null;
  const [, hours, minutes, seconds, fraction] = match;
  const total =
    Number(hours ?? 0) * 3600 +
    Number(minutes) * 60 +
    Number(seconds) +
    Number(`0.${fraction ?? 0}`);
  return Number.isFinite(total) ? total : null;
}

function stripMarkupOnce(value: string): string {
  let output = '';
  let index = 0;
  while (index < value.length) {
    const start = value.indexOf('<', index);
    if (start === -1) {
      output += value.slice(index);
      break;
    }
    const end = value.indexOf('>', start + 1);
    if (end === -1) {
      output += value.slice(index);
      break;
    }
    output += value.slice(index, start);
    index = end + 1;
  }
  return output;
}

function stripMarkup(value: string): string {
  let current = value;
  for (;;) {
    const next = stripMarkupOnce(current);
    if (next === current) return next;
    current = next;
  }
}

function escapeDrawText(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function cleanText(lines: string[]): string {
  return stripMarkup(lines.join(' ')).replace(/\s+/g, ' ').trim();
}

export function parseSrt(content: string): CaptionCue[] {
  const cues: CaptionCue[] = [];
  const blocks = content
    .replace(/\r\n/g, '\n')
    .trim()
    .split(/\n{2,}/);
  for (const block of blocks) {
    const lines = block.split('\n');
    const timeLineIndex = lines.findIndex((line) => line.includes('-->'));
    if (timeLineIndex === -1) continue;
    const [startRaw, endRaw] = lines[timeLineIndex].split('-->');
    const start = parseTimestamp(startRaw ?? '');
    const end = parseTimestamp((endRaw ?? '').trim().split(/\s+/)[0] ?? '');
    if (start === null || end === null) continue;
    const text = cleanText(lines.slice(timeLineIndex + 1));
    if (!text) continue;
    cues.push({ index: cues.length, start, end, text });
  }
  return cues;
}

export function parseVtt(content: string): CaptionCue[] {
  const body = content
    .replace(/\r\n/g, '\n')
    .replace(/^WEBVTT[^\n]*\n?/, '')
    .trim();
  const cues: CaptionCue[] = [];
  const blocks = body.split(/\n{2,}/);
  for (const block of blocks) {
    const lines = block.split('\n').filter((line) => !line.startsWith('NOTE'));
    const timeLineIndex = lines.findIndex((line) => line.includes('-->'));
    if (timeLineIndex === -1) continue;
    const [startRaw, endRaw] = lines[timeLineIndex].split('-->');
    const start = parseTimestamp(startRaw ?? '');
    const end = parseTimestamp((endRaw ?? '').trim().split(/\s+/)[0] ?? '');
    if (start === null || end === null) continue;
    const text = cleanText(lines.slice(timeLineIndex + 1));
    if (!text) continue;
    cues.push({ index: cues.length, start, end, text });
  }
  return cues;
}

export function parseCaptions(content: string, format?: 'srt' | 'vtt'): CaptionCue[] {
  const trimmed = content.trim();
  const resolved = format ?? (trimmed.startsWith('WEBVTT') ? 'vtt' : 'srt');
  return resolved === 'vtt' ? parseVtt(content) : parseSrt(content);
}

export function splitCueWords(cue: CaptionCue, wordDuration?: number): CaptionCue[] {
  const words = cue.text.split(/\s+/).filter(Boolean);
  if (words.length <= 1) return [cue];
  const span = Math.max(0.001, cue.end - cue.start);
  const perWord = wordDuration && wordDuration > 0 ? wordDuration : span / words.length;
  return words.map((word, i) => ({
    index: cue.index * 1000 + i,
    start: cue.start + i * perWord,
    end: Math.min(cue.end, cue.start + (i + 1) * perWord),
    text: word,
  }));
}

export function cuesToDrawText(cues: CaptionCue[], style: CaptionStyle): string[] {
  const y =
    style.position === 'top'
      ? `${style.margin}`
      : style.position === 'center'
        ? `(h-text_h)/2`
        : `h-text_h-${style.margin}`;
  return cues.map((cue) => {
    const enable = `enable='between(t,${cue.start.toFixed(3)},${cue.end.toFixed(3)})'`;
    return (
      `drawtext=fontfile='${style.fontName}':text='${escapeDrawText(cue.text)}':` +
      `fontsize=${style.fontSize}:fontcolor=${style.fontColor}:` +
      `x=(w-text_w)/2:y=${y}:${enable}:` +
      `box=1:boxcolor=black@0.45:boxborderw=12`
    );
  });
}
