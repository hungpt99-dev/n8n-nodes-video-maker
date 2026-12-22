import { EventEmitter } from 'events';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

jest.mock('ffmpeg-static', () => 'ffmpeg');

const spawnMock = jest.fn();

jest.mock('child_process', () => {
  const actual = jest.requireActual('child_process');
  return {
    ...actual,
    spawn: (...args: unknown[]) => spawnMock(...args),
  };
});

import { VideoMaker } from '../nodes/VideoMaker/VideoMaker.node';

type Params = Record<string, unknown>;

function createContext(params: Params, inputItems: unknown[]) {
  return {
    getInputData: () => inputItems,
    getNodeParameter: (name: string) => params[name],
    getNode: () => ({ name: 'Video Maker', type: 'n8n-nodes-video-maker.videoMaker' }),
  };
}

const baseParams: Params = {
  imagesSource: 'binary',
  imagesBinaryProperty: 'data',
  audioSource: 'none',
  outputFormat: 'mp4-h264',
  resolution: '720p',
  quality: 'medium',
  fps: 30,
  durationMode: 'custom',
  customDuration: 2,
  defaultImageDuration: 2,
  defaultTransition: 'none',
  transitionDuration: 0.2,
  kenBurnsEnabled: false,
  watermarkEnabled: false,
  textOverlayEnabled: false,
  captionStyle: '',
  captions: '',
  cropMode: 'none',
  voiceoverUrl: '',
  bgmUrl: '',
  normalizeAudio: false,
  thumbnailEnabled: false,
  previewMode: false,
  minDuration: 0.1,
  maxDuration: 60,
  retryCount: 0,
  retryDelay: 0,
  logLevel: 'none',
  cleanupTempFiles: true,
  jobs: '',
};

function imageItem() {
  return {
    json: {},
    binary: {
      data: {
        data: Buffer.from('fake-jpeg').toString('base64'),
        mimeType: 'image/jpeg',
      },
    },
  };
}

function mockSuccessfulSpawn(): string[] {
  const commands: string[] = [];
  spawnMock.mockImplementation((command: string) => {
    commands.push(command);
    const emitter = Object.assign(new EventEmitter(), { stderr: new EventEmitter() });
    const outputMatch = /-y "([^"]+\.(?:mp4|webm))"/.exec(command);
    const thumbnailMatch = /-y "([^"]+thumbnail\.jpg)"/.exec(command);
    process.nextTick(() => {
      if (thumbnailMatch) {
        fs.writeFileSync(thumbnailMatch[1], 'thumb');
      } else if (outputMatch) {
        fs.writeFileSync(outputMatch[1], 'video');
      }
      emitter.emit('close', 0);
    });
    return emitter;
  });
  return commands;
}

describe('VideoMaker.execute', () => {
  const previousTmp = process.env.TMPDIR;
  let tmp: string;

  beforeEach(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'video-maker-exec-'));
    process.env.TMPDIR = tmp;
    spawnMock.mockReset();
  });

  afterEach(() => {
    fs.rmSync(tmp, { recursive: true, force: true });
    if (previousTmp === undefined) delete process.env.TMPDIR;
    else process.env.TMPDIR = previousTmp;
  });

  it('renders a video from binary images and returns the binary output', async () => {
    const commands = mockSuccessfulSpawn();
    const node = new VideoMaker();
    const result = await node.execute.call(createContext(baseParams, [imageItem()]) as never);

    expect(result).toHaveLength(1);
    expect(result[0]).toHaveLength(1);
    const output = result[0][0];
    expect(output.json.success).toBe(true);
    expect(output.json.resolution).toBe('1280x720');
    expect(output.json.duration).toBe(2);
    expect(output.binary?.data.mimeType).toBe('video/mp4');
    expect(output.binary?.data.fileName).toMatch(/\.mp4$/);
    expect(Buffer.from(output.binary!.data.data as string, 'base64').toString()).toBe('video');

    expect(commands).toHaveLength(1);
    expect(commands[0]).toContain('-filter_complex');
    expect(commands[0]).toContain('scale=1280:720');
  });

  it('renders one video per batch job with per-job overrides', async () => {
    mockSuccessfulSpawn();
    const node = new VideoMaker();
    const result = await node.execute.call(
      createContext(
        {
          ...baseParams,
          jobs: JSON.stringify([{ resolution: '480p' }, { resolution: 'vertical-9-16' }]),
        },
        [imageItem()]
      ) as never
    );

    expect(result[0]).toHaveLength(2);
    expect(result[0][0].json.resolution).toBe('854x480');
    expect(result[0][1].json.resolution).toBe('1080x1920');
  });

  it('outputs a thumbnail binary when enabled', async () => {
    mockSuccessfulSpawn();
    const node = new VideoMaker();
    const result = await node.execute.call(
      createContext({ ...baseParams, thumbnailEnabled: true, thumbnailTime: 0.2 }, [
        imageItem(),
      ]) as never
    );

    const output = result[0][0];
    expect(output.binary?.thumbnail).toBeDefined();
    expect(output.binary?.thumbnail.mimeType).toBe('image/jpeg');
  });

  it('wraps failures in a NodeOperationError with the item index', async () => {
    spawnMock.mockImplementation(() => {
      const emitter = Object.assign(new EventEmitter(), { stderr: new EventEmitter() });
      process.nextTick(() => {
        emitter.stderr.emit('data', Buffer.from('Conversion failed: invalid data\n'));
        emitter.emit('close', 1);
      });
      return emitter;
    });
    const node = new VideoMaker();
    await expect(
      node.execute.call(createContext(baseParams, [imageItem()]) as never)
    ).rejects.toMatchObject({
      message: expect.stringContaining('FFmpeg failed'),
      context: { itemIndex: 0 },
    });
  });

  it('rejects a missing binary image property with a localized error', async () => {
    const node = new VideoMaker();
    await expect(
      node.execute.call(createContext(baseParams, [{ json: {}, binary: {} }]) as never)
    ).rejects.toThrow('Binary property "data" not found');
  });

  it('rejects durations outside the configured limits', async () => {
    mockSuccessfulSpawn();
    const node = new VideoMaker();
    await expect(
      node.execute.call(
        createContext({ ...baseParams, minDuration: 3, maxDuration: 60 }, [imageItem()]) as never
      )
    ).rejects.toThrow('below the minimum');
  });
});

function audioItem(mimeType = 'audio/mpeg') {
  return {
    json: {},
    binary: {
      data: {
        data: Buffer.from('fake-audio').toString('base64'),
        mimeType,
      },
    },
  };
}

describe('VideoMaker.execute edge cases', () => {
  const previousTmp = process.env.TMPDIR;
  let tmp: string;

  beforeEach(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'video-maker-edge-'));
    process.env.TMPDIR = tmp;
    spawnMock.mockReset();
  });

  afterEach(() => {
    fs.rmSync(tmp, { recursive: true, force: true });
    if (previousTmp === undefined) delete process.env.TMPDIR;
    else process.env.TMPDIR = previousTmp;
  });

  it('renders with binary audio input', async () => {
    mockSuccessfulSpawn();
    const combinedItem = {
      json: {},
      binary: {
        data: { data: Buffer.from('fake-jpeg').toString('base64'), mimeType: 'image/jpeg' },
        voice: { data: Buffer.from('fake-audio').toString('base64'), mimeType: 'audio/mpeg' },
      },
    };
    const node = new VideoMaker();
    const result = await node.execute.call(
      createContext({ ...baseParams, audioSource: 'binary', audioBinaryProperty: 'voice' }, [
        combinedItem,
      ]) as never
    );
    expect(result[0][0].json.success).toBe(true);
  });

  it('rejects a missing audio binary property', async () => {
    const node = new VideoMaker();
    await expect(
      node.execute.call(
        createContext({ ...baseParams, audioSource: 'binary', audioBinaryProperty: 'missing' }, [
          imageItem(),
        ]) as never
      )
    ).rejects.toThrow('Binary property "missing" not found');
  });

  it('rejects an audio binary with a non-audio MIME type', async () => {
    const node = new VideoMaker();
    await expect(
      node.execute.call(
        createContext({ ...baseParams, audioSource: 'binary', audioBinaryProperty: 'data' }, [
          imageItem(),
          audioItem('image/png'),
        ]) as never
      )
    ).rejects.toThrow();
  });

  it('applies preview mode with a lower resolution', async () => {
    mockSuccessfulSpawn();
    const node = new VideoMaker();
    const result = await node.execute.call(
      createContext({ ...baseParams, previewMode: true }, [imageItem()]) as never
    );
    expect(result[0][0].json.resolution).toBe('854x480');
  });

  it('rejects invalid captions before rendering', async () => {
    const node = new VideoMaker();
    await expect(
      node.execute.call(
        createContext({ ...baseParams, captions: 'not a subtitle file' }, [imageItem()]) as never
      )
    ).rejects.toThrow();
  });

  it('processes multiple input items into separate outputs', async () => {
    mockSuccessfulSpawn();
    const node = new VideoMaker();
    const result = await node.execute.call(
      createContext(baseParams, [imageItem(), imageItem()]) as never
    );
    expect(result[0]).toHaveLength(2);
  });

  it('reports a failed FFmpeg run with a NodeOperationError', async () => {
    spawnMock.mockImplementation(() => {
      const emitter = Object.assign(new EventEmitter(), { stderr: new EventEmitter() });
      process.nextTick(() => {
        emitter.stderr.emit('data', Buffer.from('boom\n'));
        emitter.emit('close', 2);
      });
      return emitter;
    });
    const node = new VideoMaker();
    await expect(
      node.execute.call(createContext(baseParams, [imageItem()]) as never)
    ).rejects.toMatchObject({ context: { itemIndex: 0 } });
  });
});
