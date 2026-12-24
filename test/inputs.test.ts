import { parseCaptionStyle, parseImageItems, parseJobs } from '../lib/utils/inputs';
import { parseFfmpegProgress } from '../lib/utils/progressWebhook';

describe('input parsing', () => {
  it('parses and sorts image items', () => {
    const items = parseImageItems(
      JSON.stringify([
        { url: 'https://example.com/b.jpg', order: 2, duration: 4, text: 'B' },
        { url: 'https://example.com/a.jpg', order: 1, duration: 2, text: 'A' },
        { binaryProperty: 'photo', order: 0 },
        { url: 'https://example.com/skip.jpg', duration: 0 },
        { text: 'no source' },
        'not an object',
      ])
    );
    expect(items).toHaveLength(4);
    expect(items[0]).toEqual({
      binaryProperty: 'photo',
      url: undefined,
      duration: undefined,
      text: undefined,
      order: 0,
    });
    expect(items[1].url).toBe('https://example.com/skip.jpg');
    expect(items[2].url).toBe('https://example.com/a.jpg');
    expect(items[3].duration).toBe(4);
    expect(items[3].text).toBe('B');
  });

  it('returns no image items for empty input', () => {
    expect(parseImageItems('')).toEqual([]);
    expect(parseImageItems('   ')).toEqual([]);
  });

  it('rejects invalid image items JSON with a localized error', () => {
    expect(() => parseImageItems('{not json', 'en')).toThrow('Image Items must be a JSON array');
    expect(() => parseImageItems('{"url":"x"}', 'en')).toThrow('expected an array');
    expect(() => parseImageItems('{not json', 'vi')).toThrow('Danh sách ảnh phải là mảng JSON');
  });

  it('parses caption style overrides', () => {
    expect(parseCaptionStyle('')).toEqual({});
    expect(
      parseCaptionStyle(
        JSON.stringify({
          fontSize: 30,
          fontColor: '#fff',
          highlightColor: '#f00',
          position: 'top',
          margin: 10,
          fontName: 'Inter',
          ignored: true,
        })
      )
    ).toEqual({
      fontName: 'Inter',
      fontSize: 30,
      fontColor: '#fff',
      highlightColor: '#f00',
      position: 'top',
      margin: 10,
    });
    expect(parseCaptionStyle(JSON.stringify({ position: 'bottom-left', fontSize: 'big' }))).toEqual(
      {}
    );
  });

  it('rejects invalid caption style JSON', () => {
    expect(() => parseCaptionStyle('[1,2]')).toThrow('Caption Style must be a JSON object');
    expect(() => parseCaptionStyle('nope')).toThrow('invalid JSON');
  });

  it('parses batch jobs', () => {
    expect(parseJobs('')).toEqual([]);
    expect(
      parseJobs(JSON.stringify([{ resolution: '720p' }, { resolution: '1080p' }, null, [1], 'x']))
    ).toEqual([{ resolution: '720p' }, { resolution: '1080p' }]);
    expect(() => parseJobs('{"a":1}')).toThrow('Batch Jobs must be a JSON array');
  });

  it('computes progress percent safely', () => {
    expect(parseFfmpegProgress(5, 10)).toBe(50);
    expect(parseFfmpegProgress(20, 10)).toBe(100);
    expect(parseFfmpegProgress(-1, 10)).toBe(0);
    expect(parseFfmpegProgress(5, 0)).toBe(0);
  });
});
