# n8n setup for Video Maker Admin

The admin app is a frontend. It speaks a small webhook contract; n8n does the
rendering with the **Video Maker** community node
(`n8n-nodes-video-maker`). This page describes the workflows/webhooks you need.

Install the community node first (n8n → Settings → Community nodes, or npm install
`n8n-nodes-video-maker` in your n8n deployment). Verify the node version: the linked
repo is 1.0.4 and has the bugs described in [NODE-PATCHES.md](./NODE-PATCHES.md).

---

## Contract

| Admin call | n8n webhook | Expected response |
|---|---|---|
| `POST {N8N_WEBHOOK_URL}/webhook/video-create` | `video-create` (POST) | `{ "taskId": "..." }` (JSON, responded promptly) |
| `GET {N8N_WEBHOOK_URL}/webhook/video-status?taskId=...` | `video-status` (GET) | `{ taskId, status, videoUrl?, error? }` where status is one of `queued`, `rendering`, `done`, `failed` |
| `POST {N8N_WEBHOOK_URL}/webhook/publish` | `publish` (POST) | any JSON result (the app stores it) |

`N8N_WEBHOOK_URL` in the admin app is the n8n origin (e.g.
`http://127.0.0.1:5678`); the app appends the paths. Do not include `/webhook` in it.

The admin app sends its own UUID as `requestId` and uses whatever `taskId` n8n
returns as its handle. The simplest setup is for the workflow to echo `requestId`
as `taskId`, so both IDs are the same and the Data Table can be keyed by it.

---

## Webhook 1 — `video-create` (rendering)

Recommended structure (node names vary by n8n version):

1. **Webhook** — Method `POST`, Path `video-create`, Response mode
   "Using 'Respond to Webhook' node" (so the app gets JSON promptly).
2. **Code** (Run Once for All Items) — map the payload and build the Video Maker
   parameters. Snippet below.
3. **Respond to Webhook** — JSON body `{ "taskId": {{ $json.taskId }} }` placed
   immediately after the Code node, so the browser gets `{taskId}` while rendering
   continues.
4. **Optional TTS** — an HTTP Request/n8n TTS node that returns an MP3 URL, or pass
   `audioUrl` from the admin (the app can generate one via `/api/tts`).
5. **Video Maker** — configure its fields with expressions from `$json` (see the
   snippet). Images Source = `url`, Audio Source = `url` when `audioUrl` is present
   (otherwise `none`).
6. **Status/store update** — write/update your task store (Data Table, Postgres,
   etc.) with `taskId`, `status: "rendering"`, and later `done`/`failed` plus
   `videoUrl`/`error`. The `video-status` webhook reads this.
7. **Optional complete callback** — if the rendered video is uploaded to a public
   URL, POST it to the admin:
   `POST {NEXT_PUBLIC_APP_URL}/api/task/{adminTaskId}/complete`
   Header `x-api-key: {ADMIN_API_KEY}`, body
   `{"status":"done","videoUrl":"https://.../video.mp4"}`.
   The admin store then has the final result even if the status store is briefly
   unavailable. (The status webhook still needs its own store for live polling.)

### Code node mapping snippet

Use a Code node with "Run Once for All Items" immediately after the webhook.
`$json` is the webhook body (if your n8n version wraps it, use `$json.body`).

```js
// Code node: Run Once for All Items
const body = $json.body ?? $json;
const aspect = body.aspectRatio || '9:16';

// This fork has no 1:1/16:9 preset, so use custom dimensions.
const dims =
  aspect === '9:16' ? { width: 1080, height: 1920 }
  : aspect === '1:1' ? { width: 1080, height: 1080 }
  : { width: 1920, height: 1080 };

const products = Array.isArray(body.products) ? body.products : [];
const adminTaskId = body.requestId || $execution.id;

return [{
  json: {
    taskId: adminTaskId,
    adminTaskId,
    imagesSource: 'url',
    // The node's URL mode accepts newline-separated URLs (or a JSON array).
    imageUrls: products.map((p) => p.imageUrl).join('\n'),
    audioSource: body.audioUrl ? 'url' : 'none',
    audioUrl: body.audioUrl || '',
    outputFormat: body.outputFormat || 'mp4-h264',
    resolution: aspect === '9:16' ? 'vertical-9-16' : 'custom',
    customWidth: dims.width,
    customHeight: dims.height,
    quality: body.quality || 'medium',
    fps: Number(body.fps || 30),
    defaultImageDuration: Number(body.defaultImageDuration || 3),
    defaultTransition: 'fade',
    transitionDuration: Number(body.transitionDuration || 0.5),
    kenBurnsEnabled: Boolean(body.kenBurns),
    kenBurnsZoom: 1.2,
    watermarkEnabled: Boolean(body.watermark?.enabled),
    watermarkUrl: body.watermark?.url || '',
    watermarkPosition: body.watermark?.position || 'bottom-right',
    watermarkOpacity: Number(body.watermark?.opacity ?? 0.8),
    watermarkScale: Number(body.watermark?.scale ?? 20),
    watermarkMargin: 10, // required by this node version
    textOverlayEnabled: Boolean(body.textOverlay?.enabled),
    textContent: body.textOverlay?.text || '',
    fontSize: Number(body.textOverlay?.fontSize || 48),
    fontColor: body.textOverlay?.fontColor || '#FFFFFF',
    textPosition: body.textOverlay?.position || 'bottom-center',
    logLevel: 'basic',
    cleanupTempFiles: true,
  },
}];
```

Then set the Video Maker node's dynamic fields to expressions, e.g.:

- Image URLs: `={{ $json.imageUrls }}`
- Audio Source: `={{ $json.audioSource }}`
- Audio URL: `={{ $json.audioUrl }}`
- Output Format: `={{ $json.outputFormat }}`
- Resolution: `={{ $json.resolution }}`
- Custom Width/Height: `={{ $json.customWidth }}` / `={{ $json.customHeight }}`
- Quality/FPS/duration/transition/Ken Burns/watermark/text fields: `={{ $json.* }}`

Because the node catches errors per item and returns `{ success: false, error }`
instead of throwing, add an **IF** node after it that checks
`{{ $json.success }}` is true. On false, update the store to `failed` with
`{{ $json.error }}`; otherwise proceed to the done/upload step.

### Data Table / status store schema (minimum)

```
taskId     (string, primary key)   -- same id returned to the admin
status     string                  -- queued | rendering | done | failed
videoUrl   string (nullable)
error      string (nullable)
requestId  string (nullable)       -- admin task id (usually == taskId)
updatedAt  string
```

Create/update a row at the start (`queued`/`rendering`) and at the end
(`done` + `videoUrl` or `failed` + `error`). If your n8n version has Data Tables,
use the Data Table node; otherwise Postgres/Supabase or any KV store works. The
`video-status` webhook must only read this store — never re-run the Video Maker.

### Where does `videoUrl` come from?

The node returns binary data, not a URL. Upload the binary to a public location
(S3/GCS/Azure/Google Drive/n8n static file/shared volume with a public URL), then
store that URL in the status row and call the optional complete callback. If you
cannot host the output, the video will not be playable/downloadable by the admin,
even though the render succeeded.

---

## Webhook 2 — `video-status` (read-only)

1. **Webhook** — Method `GET`, Path `video-status`.
2. **Data Table/Postgres lookup** — filter by `taskId = {{ $queryString.taskId }}`
   (or the equivalent parameter name in your n8n version).
3. **Respond to Webhook** — JSON:
   `{ "taskId": "...", "status": "...", "videoUrl": "...", "error": "..." }`.
   Return HTTP 404 or a `failed` body if the id is unknown; the admin falls back to
   its own store and keeps polling.

Do not put the Video Maker node in this workflow. A status endpoint that re-renders
will time out and confuse polling.

---

## Webhook 3 — `publish` (TikTok/Buffer)

1. **Webhook** — Method `POST`, Path `publish`.
2. Parse the body: `platform`, `taskId`, `videoUrl`, `description`, `privacy`,
   `scheduleTime`.
3. Use the TikTok Creator API/Buffer/other node appropriate for `platform`.
4. Respond with JSON result (id, status, error). The admin stores it on the task
   (`publish` field) and shows it in the preview.

The admin sends `platform: "tiktok"` by default and a description containing the
topic plus numbered product names and affiliate links (you can edit the description
in the publish panel). TikTok's own API limits/permissions still apply; schedule
times may need a business account/API approval.

---

## No Data Table? Alternatives

- **Status webhook proxies the admin store:** use a distinct internal admin endpoint
  that returns the stored task without polling n8n (e.g. `?storeOnly=1`), and have
  the workflow call it with `x-api-key`. The current build's `/api/task/[id]` polls
  n8n for non-terminal tasks, so a naive proxy can recurse; add the `storeOnly`
  behavior or use Data Tables/Postgres instead.
- **Complete-only:** the workflow calls `/api/task/{id}/complete` at the end. This
  updates the admin store but does not provide a live status endpoint by itself;
  pair it with a store read by the status webhook.
- Recommended: Data Table/Postgres keyed by task id, plus the optional complete
  callback for redundancy.

---

## Testing with the bundled mock

```bash
node scripts/mock-n8n.mjs
# .env.local: N8N_WEBHOOK_URL=http://127.0.0.1:11080
npm run dev
```

The mock implements the same three webhook paths and returns a sample MP4. Products
whose names contain `FAIL` fail after 3 seconds. This lets you test the UI, store,
thumbnail, proxy, and publish paths without a real n8n/FFmpeg render.

When wiring the real workflow, watch for:

- `video-create` must respond with JSON `{taskId}` promptly; a long synchronous
  render before responding will hit webhook timeouts.
- The status webhook must not re-render.
- The node's `success` flag must be checked (it returns per-item errors instead of
  throwing).
- The returned video must be a public URL (or uploaded to one) for preview/download.
