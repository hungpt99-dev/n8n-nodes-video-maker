import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

jest.mock('axios', () => ({
  __esModule: true,
  default: jest.fn(),
}));

import axios from 'axios';
import {
  downloadFile,
  downloadImage,
  extractUrlsFromText,
  isValidUrl,
  parseImageUrls,
} from '../lib/utils/download';

const request = axios as unknown as jest.Mock;

describe('download utils', () => {
  let tmp: string;

  beforeEach(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'video-maker-download-'));
    request.mockReset();
  });

  afterEach(() => {
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  it('downloads a file and validates the content type and extension', async () => {
    request.mockResolvedValue({
      headers: { 'content-type': 'image/png', 'content-length': '4' },
      data: Buffer.from('png!'),
    });
    const result = await downloadImage('https://example.com/cat.png', tmp);
    expect(result.success).toBe(true);
    expect(result.filePath).toBeDefined();
    expect(fs.readFileSync(result.filePath!, 'utf8')).toBe('png!');
    expect(result.contentType).toBe('image/png');
  });

  it('rejects a mismatched content type', async () => {
    request.mockResolvedValue({
      headers: { 'content-type': 'text/html' },
      data: Buffer.from('<html>'),
    });
    const result = await downloadImage('https://example.com/cat.png', tmp);
    expect(result.success).toBe(false);
    expect(result.error).toContain('text/html');
  });

  it('rejects a disallowed extension', async () => {
    request.mockResolvedValue({
      headers: { 'content-type': 'image/png' },
      data: Buffer.from('x'),
    });
    const result = await downloadImage('https://example.com/page', tmp);
    expect(result.success).toBe(false);
  });

  it('reports network failures without throwing', async () => {
    request.mockRejectedValue(new Error('ENOTFOUND'));
    const result = await downloadFile('https://example.com/x.png', { locale: 'vi' });
    expect(result.success).toBe(false);
    expect(result.error).toContain('Tải xuống');
    expect(result.error).toContain('ENOTFOUND');
  });

  it('validates URLs and extracts them from text', () => {
    expect(isValidUrl('https://example.com/a.png')).toBe(true);
    expect(isValidUrl('ftp://example.com/a.png')).toBe(false);
    expect(isValidUrl('not a url')).toBe(false);
    expect(extractUrlsFromText('see https://a.com/1.jpg and http://b.com/2.png')).toEqual([
      'https://a.com/1.jpg',
      'http://b.com/2.png',
    ]);
    expect(extractUrlsFromText('nothing here')).toEqual([]);
  });

  it('parses image URLs from JSON arrays and plain text', () => {
    expect(parseImageUrls('["https://a.com/1.jpg","https://b.com/2.png"]')).toHaveLength(2);
    expect(parseImageUrls('[{"url":"https://a.com/1.jpg"},{"nope":true}]')).toEqual([
      'https://a.com/1.jpg',
    ]);
    expect(parseImageUrls('https://a.com/1.jpg\nhttps://b.com/2.png')).toHaveLength(2);
    expect(parseImageUrls('no urls')).toEqual([]);
  });
});
