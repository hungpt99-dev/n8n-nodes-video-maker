#!/usr/bin/env node
/**
 * Mock n8n webhook server for local development/tests.
 * Implements the frontend contract:
 *   POST /webhook/video-create -> { taskId }
 *   GET  /webhook/video-status?taskId=... -> { taskId, status, videoUrl?, error? }
 *   POST /webhook/publish -> { ok: true, ... }
 * Products containing "FAIL" fail after 3s (tests error surfacing).
 *
 * Run: node scripts/mock-n8n.mjs   (default port 11080)
 */
import http from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';

const PORT = Number(process.env.MOCK_PORT || 11080);
const DIR = path.join(process.cwd(), '.mock');
const VIDEO = path.join(DIR, 'sample.mp4');

await mkdir(DIR, { recursive: true });

try {
  await readFile(VIDEO);
} catch {
  console.log('mock: generating sample MP4 with ffmpeg...');
  const r = spawnSync(
    'ffmpeg',
    [
      '-y',
      '-f',
      'lavfi',
      '-i',
      'testsrc=size=640x360:rate=30',
      '-f',
      'lavfi',
      '-i',
      'sine=frequency=440:duration=6',
      '-t',
      '6',
      '-c:v',
      'libx264',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac',
      '-shortest',
      VIDEO,
    ],
    { stdio: 'inherit' },
  );
  if (r.status !== 0) {
    console.error('mock: ffmpeg failed; thumbnail/publish tests will still work but video playback will not.');
  }
}

const tasks = new Map();

function send(res, code, payload, headers = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, x-api-key',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    ...headers,
  });
  res.end(body);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const pathname = url.pathname;

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type, x-api-key',
      'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    });
    res.end();
    return;
  }

  if (pathname === '/health') {
    send(res, 200, { ok: true, tasks: tasks.size });
    return;
  }

  if (pathname === '/mock/video/sample.mp4' || pathname.startsWith('/mock/video/')) {
    try {
      const data = await readFile(VIDEO);
      const range = req.headers.range;
      if (range) {
        const m = /bytes=(\d*)-(\d*)/.exec(range);
        const start = m?.[1] ? Number(m[1]) : 0;
        const end = m?.[2] ? Number(m[2]) : data.length - 1;
        res.writeHead(206, {
          'Content-Type': 'video/mp4',
          'Content-Range': `bytes ${start}-${end}/${data.length}`,
          'Accept-Ranges': 'bytes',
          'Content-Length': end - start + 1,
        });
        res.end(data.slice(start, end + 1));
        return;
      }
      res.writeHead(200, {
        'Content-Type': 'video/mp4',
        'Content-Length': data.length,
        'Accept-Ranges': 'bytes',
      });
      res.end(data);
    } catch {
      send(res, 404, { error: 'sample video missing' });
    }
    return;
  }

  if (pathname === '/webhook/video-create' && req.method === 'POST') {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    let body = {};
    try {
      body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
    } catch {
      send(res, 400, { error: 'invalid json' });
      return;
    }

    const id = randomUUID();
    const products = Array.isArray(body.products) ? body.products : [];
    const shouldFail = products.some((p) =>
      String(p?.name || '').toUpperCase().includes('FAIL'),
    );

    tasks.set(id, {
      status: 'rendering',
      videoUrl: `http://127.0.0.1:${PORT}/mock/video/sample.mp4`,
      error: null,
      createdAt: new Date().toISOString(),
      products: products.length,
    });

    const delay = shouldFail ? 3000 : 6000;
    setTimeout(() => {
      const t = tasks.get(id);
      if (!t) return;
      if (shouldFail) {
        t.status = 'failed';
        t.error = 'Mock render failure (product name contained FAIL).';
      } else {
        t.status = 'done';
        t.error = null;
      }
    }, delay);

    send(res, 200, { taskId: id, status: 'queued', accepted: true });
    return;
  }

  if (pathname === '/webhook/video-status' && req.method === 'GET') {
    const taskId = url.searchParams.get('taskId');
    const task = taskId ? tasks.get(taskId) : null;
    if (!task) {
      send(res, 404, { error: 'Unknown taskId' });
      return;
    }
    send(res, 200, {
      taskId,
      status: task.status,
      videoUrl: task.status === 'done' ? task.videoUrl : undefined,
      error: task.status === 'failed' ? task.error : undefined,
    });
    return;
  }

  if (pathname === '/webhook/publish' && req.method === 'POST') {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    let body = {};
    try {
      body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
    } catch {
      send(res, 400, { error: 'invalid json' });
      return;
    }
    send(res, 200, {
      ok: true,
      id: `mock-pub-${randomUUID()}`,
      platform: body.platform || 'tiktok',
      taskId: body.taskId,
      at: new Date().toISOString(),
    });
    return;
  }

  send(res, 404, { error: 'Not found' });
});

server.listen(PORT, () => {
  console.log(`mock n8n listening on http://127.0.0.1:${PORT}`);
  console.log('  POST /webhook/video-create');
  console.log('  GET  /webhook/video-status?taskId=');
  console.log('  POST /webhook/publish');
});
