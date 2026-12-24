import {
  applyJobOverrides,
  createThumbnailCommand,
  parseFfmpegTime,
} from '../lib/ffmpeg/thumbnail';

describe('thumbnail helpers', () => {
  it('builds a thumbnail extraction command clamped to zero', () => {
    expect(createThumbnailCommand('/tmp/in.mp4', '/tmp/out.jpg', 0.5, '/usr/bin/ffmpeg')).toBe(
      '"/usr/bin/ffmpeg" -ss 0.50 -i "/tmp/in.mp4" -frames:v 1 -q:v 2 -y "/tmp/out.jpg"'
    );
    expect(createThumbnailCommand('/tmp/in.mp4', '/tmp/out.jpg', -3)).toContain('-ss 0.00');
  });

  it('parses ffmpeg progress timestamps', () => {
    expect(parseFfmpegTime('frame= 10 time=00:00:02.50 bitrate=1.2kbits/s')).toBe(2.5);
    expect(parseFfmpegTime('size= 1kB time=01:02:03.25 speed=2x')).toBe(3723.25);
    expect(parseFfmpegTime('no progress here')).toBeNull();
  });

  it('applies job overrides while keeping base values', () => {
    const base = { resolution: '1080p', fps: 30, captions: '' };
    expect(applyJobOverrides(base, { resolution: '720p', captions: undefined, fps: null })).toEqual(
      {
        resolution: '720p',
        fps: 30,
        captions: '',
      }
    );
    expect(base.resolution).toBe('1080p');
  });
});
