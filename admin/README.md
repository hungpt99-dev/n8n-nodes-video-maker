# Video Maker Admin

A lightweight, Vietnamese-language admin UI for creating video slideshows with the
[`n8n-nodes-video-maker`](https://github.com/hungpt99-dev/n8n-nodes-video-maker)
n8n community node. **The UI is only a frontend:** it submits tasks, polls status,
and shows/downloads the MP4/WebM. All rendering, FFmpeg, and (optionally) TTS happen
in n8n.

- Next.js 14 (App Router) + TypeScript + Tailwind CSS, React hooks only (no Redux)
- No client-side database: tasks live in a small server-side store (JSON file or Supabase)
- Mobile-responsive, no paid UI libraries
- Deployable on Vercel (with Supabase storage) or run with `npm run dev` on a VPS

> **Important compatibility note (read this before blaming the UI).**
> The linked repository is `n8n-nodes-video-maker` **1.0.4**. I read its
> `nodes/VideoMaker/VideoMaker.node.ts` and built output and verified the FFmpeg
> command standalone: as committed, it does **not** map `[vtemp]` to the output
> file, so FFmpeg fails with `Filter 'concat:out:v0' has output 0 (vtemp)
> unconnected`. Even after adding `-map "[vtemp]"`, the node ignores
> `defaultImageDuration`, `transitionDuration`, and Ken Burns, and images are
> single frames — a 2-image test produced a **0.0667 s** clip. Adding
> `-loop 1 -t <defaultImageDuration>` per image produced **6.000 s** for 2 × 3 s.
> See [n8n/NODE-PATCHES.md](./n8n/NODE-PATCHES.md) for the exact patch and the
> remaining limitations (transitions/Ken Burns still need xfade/zoompan work).
> The frontend sends the documented payload; n8n must run a patched/fixed node.

---

## Quick start

Requirements: Node.js 20+ (18+ may work), npm, and FFmpeg available to the server
for thumbnail extraction (the app also ships `ffmpeg-static`).

```bash
cd video-maker-admin
npm install
cp .env.local.example .env.local
# edit .env.local: N8N_WEBHOOK_URL and ADMIN_PASSWORD are the minimum
npm run dev
# open http://localhost:3000 (the dev server may pick 3001 if 3000 is busy)
```

`.env.local` is gitignored. Never commit real passwords/API keys.

### Minimum `.env.local`

```dotenv
N8N_WEBHOOK_URL=http://n8n.example.com:5678
ADMIN_PASSWORD=use-a-long-random-password
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

`N8N_WEBHOOK_URL` is read **server-side** and must not include the `/webhook/...`
path (the app appends `/webhook/video-create`, `/webhook/video-status`, and
`/webhook/publish`). It must be reachable from the server running Next.js, not just
from your browser.

---

## n8n webhooks you must create (short version)

Create these three webhooks in n8n (and install the community node first):

1. **`video-create`** — `POST` webhook, respond immediately with
   `{ "taskId": "..." }`. Flow: Webhook → Code node (map the admin payload to the
   Video Maker node) → optional TTS → **Video Maker** → mark the job done/failed in
   your task store and/or call `/api/task/{adminTaskId}/complete`.
2. **`video-status`** — `GET` webhook that **does not re-render**. It looks up the
   task by `taskId` in n8n Data Table (or your store) and returns
   `{ taskId, status: "queued"|"rendering"|"done"|"failed", videoUrl?, error? }`.
3. **`publish`** — `POST` webhook for TikTok/Buffer, receiving the task id, video
   URL, description, privacy, and optional schedule time.

Details, a Code node mapping snippet, the Data Table schema, and the callback are in
[n8n/README.md](./n8n/README.md).

Key contract points:

- The admin app calls `{N8N_WEBHOOK_URL}/webhook/video-create` with
  `{ products: [{name, imageUrl, productLink?}], topic?, aspectRatio, kenBurns,
  audioUrl?, defaultImageDuration, transitionDuration, order, ... }` and expects
  `{ taskId }`.
- It then calls `/webhook/video-status?taskId=...` and expects the status shape above.
- The admin app uses its own UUID as the public `taskId` and stores n8n's id as
  `n8nTaskId`; the workflow receives `requestId` (the admin id) for callbacks.

If you do not use n8n Data Tables, the admin store still survives n8n restarts for
tasks it created (terminal records are served from the store), but live status needs
n8n to keep a status store or call the complete callback. The simplest reliable
setup is Data Table keyed by the n8n task id plus the optional complete callback.

---

## Features (the 10 requested extras)

Priority order as requested; all are implemented.

| # | Feature | Where / behavior |
|---|---------|------------------|
| 1 | **Vietnamese TTS** | `/api/tts` calls Vbee or Edge TTS (Python `edge-tts` script) and returns a public MP3 URL. The form has a TTS panel that generates audio from the script and attaches it as `audioUrl`. n8n can also run its own TTS step before Video Maker; the README documents both. |
| 2 | **Task persistence** | `STORE_DRIVER=file` (default JSON file, atomic writes) or `supabase` (service-role REST). `/api/task/[id]` reads the store first, polls n8n for non-terminal jobs, and serves completed/failed records from the store when n8n is down. `/api/task/[id]/complete` lets n8n write the final result. |
| 3 | **Auth** | Shared password login (`ADMIN_PASSWORD`) sets an HttpOnly HMAC session cookie; `/api/*` is gated. Optional `ADMIN_API_KEY` (`x-api-key` or Bearer) lets n8n call complete/TTS without a cookie. 401 redirects the UI to `/login`. |
| 4 | **Affiliate links + Top-5 ordering** | Product lines support `name | imageUrl | affiliateLink`. The form has sort (input/name/link) and Top N (5/10/20/50/all); the server re-applies ordering, and `productLink` is stored, shown in the preview, copied, and included in publish descriptions. |
| 5 | **Publish to TikTok** | "Công bố TikTok" opens a publish panel (description, privacy, schedule) and calls `/api/publish` → n8n `/webhook/publish`. The n8n workflow must contain the TikTok/Buffer logic. Previous publish status is shown on the task. |
| 6 | **Thumbnail/cover** | "Tạo ảnh bìa" uses FFmpeg (`ffmpeg-static` or `FFMPEG_PATH`) to extract a frame from the finished video, caches it, and returns JPEG. Also works in the production build. |
| 7 | **Batch submission** | Collapsed "Tạo nhiều video từ CSV / JSON" panel parses CSV/pipe/JSON, previews rows, and creates up to 20 tasks with 2-way concurrency. |
| 8 | **Per-image duration** | "Thời lượng mỗi ảnh (giây)" and "Thời gian chuyển cảnh (giây)" are passed as `defaultImageDuration`/`transitionDuration`. (See the node patch: the fork ignores them.) |
| 9 | **Error surfacing** | n8n `error` is stored and shown in the table, the mobile cards, and the preview modal; failed tasks keep their error for troubleshooting. |
| 10 | **Video proxy/preview/download/copy** | `/api/task/[id]/video` streams the finished MP4 same-origin (supports Range, so seeking works). The modal embeds it, offers download/copy-link, and generates a cover. |

Also included: a mock n8n server (`scripts/mock-n8n.mjs`) for local development/tests,
an Edge TTS helper (`scripts/tts_edge.py`), and a production build smoke test path.

---

## Project structure

```
video-maker-admin/
├── app/
│   ├── layout.tsx                 # Vietnamese HTML shell, metadata
│   ├── page.tsx                   # single-page admin
│   ├── globals.css
│   ├── login/page.tsx             # password gate
│   └── api/
│       ├── auth/login/route.ts
│       ├── auth/logout/route.ts
│       ├── health/route.ts
│       ├── task/route.ts          # POST create, GET list
│       ├── task/[id]/route.ts     # GET status (store + n8n poll)
│       ├── task/[id]/complete/route.ts
│       ├── task/[id]/thumbnail/route.ts
│       ├── task/[id]/video/route.ts
│       ├── publish/route.ts
│       └── tts/route.ts
├── components/
│   ├── AdminApp.tsx               # state, 3s polling, toasts
│   ├── TaskForm.tsx               # products, ordering, options, TTS panel
│   ├── TtsPanel.tsx
│   ├── TaskList.tsx               # table (desktop) + cards (mobile)
│   ├── VideoPreview.tsx           # player, cover, publish, affiliate links
│   ├── BatchUpload.tsx
│   └── ui.tsx                     # small headless-style primitives
├── lib/
│   ├── types.ts
│   ├── store.ts                   # file/Supabase store, options, n8n payload mapping
│   ├── n8n.ts                     # webhook client with no-store fetching
│   ├── products.ts                # parse/sort/order products
│   ├── parse-file.ts              # CSV/JSON batch parser
│   ├── description.ts             # publish description builder
│   ├── auth.ts                    # Edge/Node-safe HMAC sessions + API key
│   ├── tts.ts                     # Vbee/Edge TTS server helper
│   ├── ffmpeg.ts                  # cover-frame extraction
│   └── utils.ts
├── scripts/
│   ├── mock-n8n.mjs               # dev mock implementing the webhook contract
│   └── tts_edge.py                # Edge TTS helper (pip install edge-tts)
├── n8n/
│   ├── README.md                  # webhooks, Code node, Data Table, callback
│   └── NODE-PATCHES.md            # verified node bugs + patch + limitations
├── .env.local.example
├── package.json                   # Next 14.2.35, React 18, Tailwind 3.4
└── README.md
```

---

## Environment variables

| Variable | Required | Description |
|---|---|---|
| `N8N_WEBHOOK_URL` | Yes (production) | n8n origin, no trailing slash, no `/webhook` suffix. |
| `ADMIN_PASSWORD` | Yes for the UI | Password for `/login` and `/api/*`. If unset, the app is open (dev only). |
| `ADMIN_SESSION_SECRET` | No | Overrides the password as the session-signing key. |
| `ADMIN_API_KEY` | No | Machine key for `/api/task/[id]/complete` and `/api/tts` (and any API route). n8n sends `x-api-key`. |
| `NEXT_PUBLIC_APP_URL` | Yes for TTS/absolute URLs | Public URL of this app, used to build MP3 URLs. |
| `STORE_DRIVER` | No | `file` (default) or `supabase`. Auto-detects Supabase when `SUPABASE_URL` is set. |
| `STORE_PATH` | No | File-store path (default `.data/tasks.json`). Must be writable. |
| `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` | For Supabase | Required when `STORE_DRIVER=supabase` (or on Vercel). |
| `TTS_PROVIDER` | No | `none` (default), `vbee`, or `edge`. |
| `VBEER_API_URL` / `VBEER_API_KEY` / `VBEER_VOICE_ID` / `VBEER_SPEED` | For Vbee | Endpoint/key/voice. The response may return a URL or base64 audio; both are handled. |
| `EDGE_TTS_SCRIPT` / `EDGE_TTS_VOICE` / `PYTHON_BIN` | For Edge | Defaults: `scripts/tts_edge.py`, `vi-VN-NamMinhNeural`, `python3`. Requires `pip install edge-tts`. |
| `TTS_PUBLIC_DIR` | No | Where generated MP3s are written (default `public/tts`, so `/tts/<file>.mp3` is public). On Vercel, writes fail; use a provider that returns a URL or object storage. |
| `FFMPEG_PATH` | No | Override the FFmpeg binary for thumbnails (default: `ffmpeg-static`). |

---

## Task store and persistence

### File store (default, self-hosted/VPS)

`.data/tasks.json` is replaced atomically (temp file + rename) and serialized with an
in-process write chain. It is fine for a single VPS/process. It is **not** suitable
for Vercel serverless (read-only/ephemeral filesystem) or multiple instances.

### Supabase (Vercel/multiple instances)

Create a table (SQL):

```sql
create table video_tasks (
  id text primary key,
  data jsonb not null,
  status text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
```

Set `STORE_DRIVER=supabase`, `SUPABASE_URL`, and
`SUPABASE_SERVICE_ROLE_KEY`. The store writes the full `TaskRecord` in `data` and
keeps `status`/timestamps for ordering. The service-role key stays server-side.

The `/api/task/[id]` route behavior:

1. Read the store.
2. If the task is `done`/`failed`, return it immediately (works when n8n is down).
3. Otherwise call `/webhook/video-status` with `n8nTaskId`, then persist the new
   status/videoUrl/error.
4. If n8n is unreachable, return the stored status with `n8nReachable: false`
   (the UI keeps polling and shows a "n8n chưa phản hồi" hint).

`/api/task/[id]/complete` (POST, auth via cookie or `ADMIN_API_KEY`) accepts
`{status, videoUrl?, error?, thumbnailUrl?}` and is the simplest way for an n8n
workflow to report a final result directly to the admin store.

---

## Vietnamese TTS

Two server-side options, both used by `/api/tts` and the form's TTS panel:

1. **Vbee** — set `TTS_PROVIDER=vbee`, `VBEER_API_URL`, `VBEER_API_KEY`, and
   optionally `VBEER_VOICE_ID`. The helper POSTs text and accepts either a returned
   audio URL or base64 audio, saving it to `public/tts/` and returning an absolute
   URL. Check your Vbee plan/endpoint contract; the field names are intentionally
   tolerant (`audioUrl`/`url`/`data`/base64).
2. **Edge TTS** — `pip install edge-tts`, keep `scripts/tts_edge.py`, set
   `TTS_PROVIDER=edge`. The route runs the script with a Vietnamese voice
   (`vi-VN-NamMinhNeural` by default) and serves the MP3.

Generated MP3s need to be reachable by n8n. `NEXT_PUBLIC_APP_URL` is used to build
absolute URLs. On Vercel, `public/tts` writes are not persistent; prefer a provider
that returns a hosted URL or upload to S3/R2 and return that URL.

**n8n-native alternative:** put an HTTP Request node (Vbee/Edge) or an n8n TTS node
before the Video Maker node, map the audio URL into `audioUrl`, and let the workflow
own the voice. The admin panel's TTS is for when you want the browser/form to prepare
the audio and pass it in.

---

## Batch formats

CSV (comma), pipe-delimited, or JSON. Header rows are detected.

CSV/pipe:

```csv
name,imageUrl,productLink
Áo thun,https://example.com/ao.jpg,https://shop.example.com/ao
Giày,https://example.com/shoes.jpg,
```

```text
Áo thun | https://example.com/ao.jpg | https://shop.example.com/ao
Giày | https://example.com/shoes.jpg
```

JSON:

```json
[
  {"name": "Áo thun", "imageUrl": "https://example.com/ao.jpg", "productLink": "https://shop.example.com/ao"},
  {"name": "Giày", "imageUrl": "https://example.com/shoes.jpg"}
]
```

Supported object keys: `name`/`ten`/`product`/`title`, `imageUrl`/`image_url`/
`image`/`url`/`anh`, `productLink`/`product_link`/`affiliate`/`link`.
Max 20 products per batch, 2 concurrent task creations, 50 products per single task.

---

## API routes (all `/api/*` gated unless stated)

| Route | Method | Purpose |
|---|---|---|
| `/api/auth/login` | POST | `{password}` → session cookie |
| `/api/auth/logout` | POST | Clear cookie |
| `/api/health` | GET | Public liveness/config flags (no secrets) |
| `/api/task` | POST | Create a task; returns the full `TaskRecord` |
| `/api/task` | GET | List recent tasks (`?limit=`) |
| `/api/task/[id]` | GET | Status (store + n8n poll; `?refresh=1` bypasses the terminal cache) |
| `/api/task/[id]/complete` | POST | n8n/agent callback: `{status, videoUrl?, error?, thumbnailUrl?}` |
| `/api/task/[id]/thumbnail` | GET | Extract/serve a JPEG cover (FFmpeg) |
| `/api/task/[id]/video` | GET | Same-origin proxy/stream of the finished video (Range supported) |
| `/api/publish` | POST | `{taskId, description?, privacy?, scheduleTime?, platform?}` → n8n publish webhook |
| `/api/tts` | POST | `{text, provider?, voice?}` → `{audioUrl, provider, filename, bytes}` |

`TaskRecord` includes `id`, `status`, `products`, `topic`, `options`, `n8nTaskId`,
`videoUrl`, `thumbnailUrl`, `error`, timestamps, `publish`, and `n8nReachable`.

---

## Homelab internal domain (this deployment)

Served at **https://video-maker.home.arpa** (tailnet-only) through the existing
Gately ingress, CoreDNS, and step-ca. It runs as a systemd service
(`video-admin.service`) on port 3002 with `/etc/video-admin.env` (0600) and the
store at `/var/lib/video-admin/tasks.json`; ufw allows 3002 only from the Docker
edge network `172.18.0.0/16`. The current `N8N_WEBHOOK_URL` points at the local
mock; for real n8n set it and `systemctl restart video-admin`.

The homelab deployment (`vps-harden`) documents the playbook, certificate SAN,
DNS record, and live details.

## Deploy notes

### VPS / self-hosted (recommended for this workflow)

```bash
npm ci
npm run build
npm run start   # or pm2/systemd; keep .data/ and public/tts/ writable
```

Use a reverse proxy with HTTPS. The server needs outbound access to n8n, the image
URLs, and (for thumbnails) the video URL. FFmpeg must be installed or
`ffmpeg-static` must be able to extract its binary (it is a dependency).

### Vercel

- Set `STORE_DRIVER=supabase` with the two Supabase variables (the file store will
  not persist on serverless).
- TTS-generated files cannot be written to `public/` persistently; use Vbee's
  returned URL or S3/R2.
- The thumbnail route uses `ffmpeg-static`; keep it in the Node runtime function
  (it is not edge-rendered). Large binaries may be constrained by platform limits;
  short slideshows are the intended use.
- The video proxy streams from the stored video URL; ensure the function can reach
  n8n/the object storage. For very large files, serve the object directly and store
  that URL instead.

---

## n8n community node compatibility (read before debugging)

Verified from `hungpt99-dev/n8n-nodes-video-maker` (v1.0.4), file
`nodes/VideoMaker/VideoMaker.node.ts` and the built package:

- The node's parameters include `imageUrls` (URL mode), `audioSource`/`audioUrl`,
  `outputFormat`, `resolution`/`customWidth`/`customHeight`, `quality`, `fps`,
  `defaultImageDuration`, `defaultTransition`, `transitionDuration`,
  `kenBurnsEnabled`/`kenBurnsZoom`, watermark fields, and text-overlay fields.
- **Bug 1:** the FFmpeg command does not map `[vtemp]` to the output, so FFmpeg
  errors (`Filter 'concat:out:v0' has output 0 (vtemp) unconnected`) and the node
  returns `success: false`.
- **Bug 2:** even with `-map "[vtemp]"`, each image input is a single frame
  (no `-loop 1`, no duration), so the output is ~2 frames (0.0667 s in a 2-image
  test). `defaultImageDuration`, `transitionDuration`, and Ken Burns are read but
  not wired into the command.
- The preset resolution map has no 1:1 or 16:9 preset in this fork. The frontend's
  workflow mapping must send `resolution: "custom"` with 1080×1080 or 1920×1080.

See [n8n/NODE-PATCHES.md](./n8n/NODE-PATCHES.md) for a minimal patch:

```ts
// 1) map the concat output
const cmd = `ffmpeg ${inputArgs}${audioArg} -filter_complex "${filterParts.join(';')}" -map "[vtemp]" -c:v ...`;

// 2) loop each still image for the configured duration
const inputArgs = imagePaths
  .map((p) => `-loop 1 -t ${options.defaultImageDuration} -i "${p}"`)
  .join(' ');
```

Verified with standalone FFmpeg: original command fails; with `-map` only →
0.0667 s; with `-loop 1 -t 3` per image → 6.000 s for 2 images.

Remaining gap: real crossfade/dissolve (`xfade`) and Ken Burns (`zoompan`) are not
implemented by this fork. The UI exposes the settings, but they will not take
effect until the node implements them. If you need those, use a maintained build
or extend the filter graph; do not assume the checkboxes work with v1.0.4.

The n8n workflow mapping in `n8n/README.md` sends `imageUrls` as a newline-joined
string (URL mode), `customWidth`/`customHeight` for 1:1/16:9, and `watermarkMargin: 10`
(the node requires it).

---

## Testing / mock n8n

```bash
# terminal 1
node scripts/mock-n8n.mjs          # http://127.0.0.1:11080

# terminal 2 (with .env.local pointing at the mock)
npm run dev
```

The mock implements `video-create`, `video-status`, `publish`, and serves a sample
MP4. Products containing `FAIL` fail after 3 seconds to exercise error display.

Manual checks:

```bash
curl -s -c cookies.txt -X POST localhost:3000/api/auth/login \
  -H 'content-type: application/json' -d '{"password":"..."}'

curl -s -b cookies.txt -X POST localhost:3000/api/task \
  -H 'content-type: application/json' \
  -d '{"products":[{"name":"Demo","imageUrl":"https://example.com/a.jpg"}],"aspectRatio":"9:16","kenBurns":false}'

# poll the returned taskId, then:
curl -s -b cookies.txt localhost:3000/api/task/<id>
curl -s -o cover.jpg -w '%{content_type}\n' -b cookies.txt \
  localhost:3000/api/task/<id>/thumbnail
curl -s -o video.mp4 -b cookies.txt \
  localhost:3000/api/task/<id>/video
```

What was verified for this delivery:

- `npm run build` (clean rebuild, including `/api/task/[id]/video`) and
  `tsc --noEmit` pass.
- Production build (`next start`) against the mock with an empty store: login,
  create → poll to `done` → thumbnail `image/jpeg` (1280×720, 37,340 bytes) →
  video proxy `200 video/mp4` (97,162 bytes) → publish `ok` →
  `401` without auth, `200` with `ADMIN_API_KEY` on complete, and a `502` Vietnamese
  message when TTS is disabled. The store was reset to empty afterward.
- Server-side ordering: 3 products with `order.topN=2, sortBy=name` stored exactly
  the 2 sorted products (Alpha, Mu); the create response reports `productCount: 2`.
- Batch parser unit cases: CSV with `name,imageUrl,productLink` (camel and snake
  headers, links retained), pipe-delimited with `#` comments, JSON arrays with
  snake_case keys, an invalid image URL reported per line, and the 20-product cap
  with a clear error.
- File-store persistence: a `done` task is returned from the store with n8n stopped;
  a synthetic `rendering` task returns `rendering` with `n8nReachable: false` and
  the connection error; creating a task while n8n is down returns `502` and persists
  a `failed` record with the connection error.
- Browser flow (headless): login, parse two products, submit, observe `Hoàn thành`,
  open the preview, generate a cover (blob 1280×720), and publish (publish history
  updated). The automation tab is `visibilityState: hidden`, so media did not
  decode in that harness; the proxy was separately verified with `200` full and
  `206` Range responses and correct `video/mp4` bytes.
- TTS: `/api/tts` returns the Vietnamese 502 when `TTS_PROVIDER=none`; the Edge
  script exits 2 with the `pip install edge-tts` message when the package is
  absent. Live Vbee/Edge synthesis was not run because no provider credentials or
  Edge package were available in this environment.
- Real n8n + the community node were not run in this environment; the node source
  and its FFmpeg command were tested standalone as described above.

---

## Security notes

- Keep `ADMIN_PASSWORD` long/random; set `ADMIN_SESSION_SECRET` in production if you
  want to rotate sessions independently.
- The password gate is a shared-secret gate, not multi-user auth. Put the admin
  behind HTTPS/VPN/IP allowlist if it is internet-facing.
- `ADMIN_API_KEY` grants machine access to complete/TTS; rotate it and do not commit
  it. The n8n workflow should call `/api/task/[id]/complete` with `x-api-key`.
- Image/audio URLs are fetched server-side by n8n/the thumbnail route; validate them
  at the edges (the app checks http/https) and avoid SSRF-prone internal URLs unless
  that is intended.
