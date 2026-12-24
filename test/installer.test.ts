const execSyncMock = jest.fn();
const execMock = jest.fn();
const platformMock = jest.fn();
const existsSyncMock = jest.fn();

jest.mock('child_process', () => ({
  execSync: (...args: unknown[]) => execSyncMock(...args),
  exec: (...args: unknown[]) => execMock(...args),
}));

jest.mock('os', () => ({
  platform: () => platformMock(),
}));

jest.mock('fs', () => ({
  existsSync: (...args: unknown[]) => existsSyncMock(...args),
}));

jest.mock('ffmpeg-static', () => '/opt/static/ffmpeg');

import { ffmpegInstaller } from '../lib/ffmpeg/installer';

type ExecCallback = (error: Error | null) => void;

function execSucceeds(): void {
  execMock.mockImplementation((_command: string, callback: ExecCallback) => callback(null));
}

function execFails(): void {
  execMock.mockImplementation((_command: string, callback: ExecCallback) =>
    callback(new Error('command failed'))
  );
}

function execFailsFor(failing: string): void {
  execMock.mockImplementation((command: string, callback: ExecCallback) =>
    callback(command.includes(failing) ? new Error('command failed') : null)
  );
}

describe('ffmpegInstaller', () => {
  beforeEach(() => {
    ffmpegInstaller.clearCache();
    execSyncMock.mockReset();
    execMock.mockReset();
    platformMock.mockReset();
    existsSyncMock.mockReset();
  });

  describe('checkInstallation', () => {
    it('detects a system FFmpeg installation with its version and path', async () => {
      execSyncMock.mockImplementation((command: string) =>
        command.includes('version') ? 'ffmpeg version 6.1.1 Copyright' : '/usr/bin/ffmpeg\n'
      );

      const result = await ffmpegInstaller.checkInstallation();

      expect(result.success).toBe(true);
      expect(result.ffmpeg).toEqual({
        path: '/usr/bin/ffmpeg',
        version: '6.1.1',
        isSystemFFmpeg: true,
      });
    });

    it('reports an unknown version when the version banner is unparseable', async () => {
      execSyncMock.mockImplementation((command: string) =>
        command.includes('version') ? 'build info only' : '/usr/bin/ffmpeg'
      );

      const result = await ffmpegInstaller.checkInstallation();

      expect(result.ffmpeg?.version).toBe('unknown');
    });

    it('falls back to the static binary when no system FFmpeg exists', async () => {
      execSyncMock.mockImplementation(() => {
        throw new Error('not found');
      });
      existsSyncMock.mockReturnValue(true);

      const result = await ffmpegInstaller.checkInstallation();

      expect(result.success).toBe(true);
      expect(result.ffmpeg?.isSystemFFmpeg).toBe(false);
      expect(result.ffmpeg?.path).toBe('/opt/static/ffmpeg');
    });

    it('reports a missing FFmpeg error when neither source is available', async () => {
      execSyncMock.mockImplementation(() => {
        throw new Error('not found');
      });
      existsSyncMock.mockReturnValue(false);

      const result = await ffmpegInstaller.checkInstallation();

      expect(result.success).toBe(false);
      expect(result.error).toBeTruthy();
    });

    it('reuses the cached installation on later calls', async () => {
      execSyncMock.mockImplementation((command: string) =>
        command.includes('version') ? 'ffmpeg version 6.1.1' : '/usr/bin/ffmpeg'
      );

      await ffmpegInstaller.checkInstallation();
      await ffmpegInstaller.checkInstallation();

      expect(execSyncMock).toHaveBeenCalledTimes(2);
    });
  });

  describe('install', () => {
    it('rejects unsupported operating systems', async () => {
      platformMock.mockReturnValue('aix');

      const result = await ffmpegInstaller.install();

      expect(result.success).toBe(false);
      expect(result.error).toBeTruthy();
      expect(execMock).not.toHaveBeenCalled();
    });

    it('installs with Homebrew on macOS', async () => {
      platformMock.mockReturnValue('darwin');
      execSucceeds();
      execSyncMock.mockImplementation((command: string) =>
        command.includes('version') ? 'ffmpeg version 6.1.1' : '/usr/local/bin/ffmpeg'
      );

      const result = await ffmpegInstaller.install();

      expect(result.success).toBe(true);
      expect(execMock).toHaveBeenCalledWith('brew install ffmpeg', expect.any(Function));
    });

    it('fails on macOS when Homebrew is missing', async () => {
      platformMock.mockReturnValue('darwin');
      execFailsFor('brew');

      const result = await ffmpegInstaller.install();

      expect(result.success).toBe(false);
    });

    it('installs via apt on Linux', async () => {
      platformMock.mockReturnValue('linux');
      execSucceeds();
      execSyncMock.mockImplementation((command: string) =>
        command.includes('version') ? 'ffmpeg version 6.1.1' : '/usr/bin/ffmpeg'
      );

      const result = await ffmpegInstaller.install();

      expect(result.success).toBe(true);
      expect(execMock).toHaveBeenCalledTimes(1);
    });

    it('falls back to yum when apt fails on Linux', async () => {
      platformMock.mockReturnValue('linux');
      execFailsFor('apt-get');
      execSyncMock.mockImplementation((command: string) =>
        command.includes('version') ? 'ffmpeg version 6.1.1' : '/usr/bin/ffmpeg'
      );

      const result = await ffmpegInstaller.install();

      expect(result.success).toBe(true);
      expect(execMock).toHaveBeenCalledWith('yum install -y ffmpeg', expect.any(Function));
    });

    it('fails on Linux when both package managers fail', async () => {
      platformMock.mockReturnValue('linux');
      execFails();

      const result = await ffmpegInstaller.install();

      expect(result.success).toBe(false);
    });

    it('installs with Chocolatey on Windows', async () => {
      platformMock.mockReturnValue('win32');
      execSucceeds();
      execSyncMock.mockImplementation((command: string) =>
        command.includes('version') ? 'ffmpeg version 6.1.1' : 'C:\\ffmpeg\\bin\\ffmpeg.exe'
      );

      const result = await ffmpegInstaller.install();

      expect(result.success).toBe(true);
      expect(execMock).toHaveBeenCalledWith('choco install ffmpeg -y', expect.any(Function));
    });

    it('uses winget when Chocolatey is missing on Windows', async () => {
      platformMock.mockReturnValue('win32');
      execFailsFor('where choco');
      execSyncMock.mockImplementation((command: string) =>
        command.includes('version') ? 'ffmpeg version 6.1.1' : 'C:\\ffmpeg\\bin\\ffmpeg.exe'
      );

      const result = await ffmpegInstaller.install();

      expect(result.success).toBe(true);
      expect(execMock).toHaveBeenCalledWith('winget install FFmpeg', expect.any(Function));
    });

    it('fails on Windows when no package manager is available', async () => {
      platformMock.mockReturnValue('win32');
      execFails();

      const result = await ffmpegInstaller.install();

      expect(result.success).toBe(false);
    });
  });

  describe('getFFmpegPath', () => {
    it('prefers the system binary', () => {
      execSyncMock.mockImplementation((command: string) =>
        command.includes('version') ? 'ffmpeg version 6.1.1' : '/usr/bin/ffmpeg'
      );

      expect(ffmpegInstaller.getFFmpegPath()).toBe('/usr/bin/ffmpeg');
    });

    it('falls back to the bundled static binary', () => {
      execSyncMock.mockImplementation(() => {
        throw new Error('not found');
      });

      expect(ffmpegInstaller.getFFmpegPath()).toBe('/opt/static/ffmpeg');
    });
  });
});
