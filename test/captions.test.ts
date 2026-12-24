import {
  DEFAULT_CAPTION_STYLE,
  cuesToDrawText,
  parseCaptions,
  parseSrt,
  parseTimestamp,
  parseVtt,
  splitCueWords,
} from '../lib/captions/parse';

const SRT = `1
00:00:00,500 --> 00:00:02,000
Hello world

2
00:00:02,000 --> 00:00:04,000
Second line
with wrap
`;

const VTT = `WEBVTT

NOTE this is a comment

00:00:01.000 --> 00:00:02.500
Xin chào

00:00:02.500 --> 00:00:04.000 align:middle
<v Speaker>Second cue</v>
`;

describe('captions', () => {
  it('parses timestamps with and without hours', () => {
    expect(parseTimestamp('00:01:02,500')).toBeCloseTo(62.5);
    expect(parseTimestamp('01:02,500')).toBeCloseTo(62.5);
    expect(parseTimestamp('1:02:03.250')).toBeCloseTo(3723.25);
    expect(parseTimestamp('not a timestamp')).toBeNull();
  });

  it('parses SRT cues', () => {
    const cues = parseSrt(SRT);
    expect(cues).toHaveLength(2);
    expect(cues[0]).toEqual({ index: 0, start: 0.5, end: 2, text: 'Hello world' });
    expect(cues[1].text).toBe('Second line with wrap');
  });

  it('parses VTT cues and strips comments, tags and cue settings', () => {
    const cues = parseVtt(VTT);
    expect(cues).toHaveLength(2);
    expect(cues[0]).toEqual({ index: 0, start: 1, end: 2.5, text: 'Xin chào' });
    expect(cues[1].text).toBe('Second cue');
  });

  it('auto-detects the caption format', () => {
    expect(parseCaptions(SRT)).toHaveLength(2);
    expect(parseCaptions(VTT)).toHaveLength(2);
    expect(parseCaptions(VTT, 'vtt')).toHaveLength(2);
    expect(parseCaptions('')).toHaveLength(0);
  });

  it('splits a cue into word-level cues for karaoke timing', () => {
    const cue = { index: 3, start: 10, end: 12, text: 'one two three four' };
    const words = splitCueWords(cue);
    expect(words).toHaveLength(4);
    expect(words[0].start).toBe(10);
    expect(words[0].end).toBeCloseTo(10.5);
    expect(words[3].end).toBe(12);
    expect(words[1].index).toBe(3001);
    expect(splitCueWords({ ...cue, text: 'single' })).toHaveLength(1);
  });

  it('builds drawtext filters positioned by style', () => {
    const cue = { index: 0, start: 1, end: 2, text: "it's here" };
    const top = cuesToDrawText([cue], { ...DEFAULT_CAPTION_STYLE, position: 'top', margin: 24 })[0];
    expect(top).toContain('y=24');
    expect(top).toContain("enable='between(t,1.000,2.000)'");
    expect(top).toContain("it\\'s here");

    const center = cuesToDrawText([cue], { ...DEFAULT_CAPTION_STYLE, position: 'center' })[0];
    expect(center).toContain('y=(h-text_h)/2');

    const bottom = cuesToDrawText([cue], {
      ...DEFAULT_CAPTION_STYLE,
      position: 'bottom',
      margin: 48,
    })[0];
    expect(bottom).toContain('y=h-text_h-48');
  });

  it('escapes backslashes and quotes in caption text', () => {
    const cue = { index: 0, start: 1, end: 2, text: "a\\b it's" };
    const filter = cuesToDrawText([cue], DEFAULT_CAPTION_STYLE)[0];
    expect(filter).toContain("text='a\\\\b it\\'s'");
  });

  it('strips nested markup from caption text', () => {
    const nested = `1
00:00:00,000 --> 00:00:01,000
<font color="red"><b>Bold</b></font> text
`;
    expect(parseSrt(nested)[0].text).toBe('Bold text');
  });
});
