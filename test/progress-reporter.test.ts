import { createProgressReporter, ProgressReporter } from '../lib/ffmpeg/progress';
import type { FFmpegProgress } from '../lib/types';

function progress(percent: number): FFmpegProgress {
  return {
    percent,
    currentTime: '00:00:05',
    totalTime: '00:00:10',
    fps: 30,
    speed: '1.2x',
    bitrate: '1200kbits/s',
  };
}

describe('ProgressReporter', () => {
  it('logs every update at detailed level', () => {
    const logs: string[] = [];
    const reporter = new ProgressReporter({
      logLevel: 'detailed',
      logCallback: (_level, message) => logs.push(message),
    });
    reporter.reportProgress(progress(20));
    reporter.reportProgress(progress(30));
    expect(logs).toHaveLength(2);
    expect(logs[0]).toContain('20.0%');
    expect(logs[0]).toContain('[▌'.slice(0, 1));
  });

  it('logs in 5% steps at basic level', () => {
    const logs: string[] = [];
    const reporter = new ProgressReporter({
      logLevel: 'basic',
      logCallback: (_level, message) => logs.push(message),
    });
    reporter.reportProgress(progress(2));
    reporter.reportProgress(progress(4));
    reporter.reportProgress(progress(6));
    expect(logs).toHaveLength(1);
    expect(logs[0]).toContain('6.0%');
  });

  it('stays silent at none level but still records history', () => {
    const logs: string[] = [];
    const reporter = new ProgressReporter({
      logLevel: 'none',
      logCallback: (_level, message) => logs.push(message),
    });
    reporter.reportProgress(progress(50));
    reporter.reportProgress(progress(100));
    // Only the finalize() message is emitted.
    expect(logs).toHaveLength(1);
    expect(reporter.getProgressHistory()).toHaveLength(2);
  });

  it('reports operations and exposes elapsed time', () => {
    const logs: string[] = [];
    const reporter = new ProgressReporter({
      logLevel: 'basic',
      logCallback: (level, message) => logs.push(`${level}:${message}`),
    });
    reporter.reportStart('render');
    reporter.reportWarning('slow disk');
    reporter.reportInfo('hello');
    reporter.reportError('render', 'boom');
    reporter.reportSuccess('render', '/tmp/out.mp4');

    expect(logs.some((line) => line.includes('render'))).toBe(true);
    expect(logs.join('\n')).toContain('slow disk');
    expect(logs.join('\n')).toContain('boom');
    expect(logs.join('\n')).toContain('/tmp/out.mp4');
    expect(reporter.getElapsedTime()).toBeGreaterThanOrEqual(0);
  });

  it('creates reporters through the factory', () => {
    expect(createProgressReporter({ logLevel: 'none' })).toBeInstanceOf(ProgressReporter);
  });
});
