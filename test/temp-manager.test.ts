import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { tempManager } from '../lib/utils/tempManager';

describe('tempManager', () => {
  let workDir: string;

  beforeEach(() => {
    workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vm-test-'));
    process.env.TMPDIR = workDir;
  });

  afterEach(() => {
    delete process.env.TMPDIR;
    fs.rmSync(workDir, { recursive: true, force: true });
  });

  it('creates a temp directory that exists on disk', () => {
    const dir = tempManager.createTempDir('prefix_');
    expect(fs.existsSync(dir.path)).toBe(true);
    expect(path.basename(dir.path)).toMatch(/^prefix_/);
    dir.removeCallback();
  });

  it('removes nested content recursively when the directory is cleaned up', () => {
    const dir = tempManager.createTempDir();
    const nested = path.join(dir.path, 'nested');
    fs.mkdirSync(nested);
    fs.writeFileSync(path.join(dir.path, 'a.txt'), 'a');
    fs.writeFileSync(path.join(nested, 'b.txt'), 'b');

    dir.removeCallback();

    expect(fs.existsSync(dir.path)).toBe(false);
  });

  it('is idempotent when removing a directory twice', () => {
    const dir = tempManager.createTempDir();
    dir.removeCallback();
    expect(() => dir.removeCallback()).not.toThrow();
  });

  it('creates an empty temp file with prefix and suffix', () => {
    const file = tempManager.createTempFile('img_', '.jpg');
    expect(fs.existsSync(file.path)).toBe(true);
    expect(fs.statSync(file.path).size).toBe(0);
    expect(file.path.endsWith('.jpg')).toBe(true);
    expect(path.basename(file.path)).toMatch(/^img_/);
    file.removeCallback();
  });

  it('deletes temp files through cleanup()', () => {
    const file = tempManager.createTempFile('gone_', '.tmp');
    tempManager.cleanup([file.path]);
    expect(fs.existsSync(file.path)).toBe(false);
  });

  it('ignores missing paths in cleanup()', () => {
    expect(() => tempManager.cleanup([path.join(workDir, 'missing.txt')])).not.toThrow();
  });

  it('cleans the directory through cleanupTempDir()', () => {
    const dir = tempManager.createTempDir();
    fs.writeFileSync(path.join(dir.path, 'x.txt'), 'x');
    tempManager.cleanupTempDir(dir);
    expect(fs.existsSync(dir.path)).toBe(false);
  });

  it('maps known MIME types to file extensions', () => {
    expect(tempManager.getFileExtension('image/jpeg')).toBe('jpg');
    expect(tempManager.getFileExtension('image/png')).toBe('png');
    expect(tempManager.getFileExtension('image/webp')).toBe('webp');
    expect(tempManager.getFileExtension('audio/mpeg')).toBe('mp3');
    expect(tempManager.getFileExtension('audio/mp3')).toBe('mp3');
    expect(tempManager.getFileExtension('audio/wav')).toBe('wav');
  });

  it('falls back to tmp for unknown or absent MIME types', () => {
    expect(tempManager.getFileExtension('application/octet-stream')).toBe('tmp');
    expect(tempManager.getFileExtension()).toBe('tmp');
  });
});
