# Video Maker Platform

A production-minded, multi-project admin platform for orchestrating the
[`n8n-nodes-video-maker`](https://github.com/hungpt99-dev/n8n-nodes-video-maker) community
node. This repository folder (`platform/`) is a **frontend + orchestration layer only**:
all FFmpeg slideshow rendering, Ken Burns, transitions, watermarks, TTS audio generation,
and publishing actions happen inside n8n. The app creates tasks, tracks status, handles
human approval, and calls n8n webhooks.

- Next.js 14 (App Router) + TypeScript + Tailwind + shadcn/ui-style components
- Supabase (Postgres + Auth + Storage) for projects, tasks, approvals, audit logs, settings
- Vietnamese UI throughout, responsive, dark mode, keyboard review shortcuts
- Per-project schedules/timezones, n8n workflow IDs/URLs, API keys, publish targets
- Manual review vs auto-publish, edit-and-rerender, retry, thumbnails, batch CSV/JSON
- Vietnamese TTS helper (Vbee or Edge TTS) used by n8n before the Video Maker node

> The n8n community node has a known FFmpeg filter-mapping bug in some builds (the
> `[vtemp]` label is not mapped to the output, and duration/transition/Ken Burns may be
> ignored). Verify the node version in your n8n instance, apply the documented patch, and
> test a short render before relying on scheduled production runs.

## Repository layout

```
platform/
  app/                 Next.js App Router pages and API routes
  components/          UI (shadcn-style primitives + app components)
  lib/                 typed domain logic: schedule, products, TTS, n8n, task lifecycle
  supabase/
    migrations/001_init.sql   schema, RLS, storage buckets, profile trigger
    seed.sql                  idempotent demo project (requires an existing auth user)
  n8n/                 importable workflow templates
  tests/               Vitest unit tests (schedule, products, API keys)
  .env.local.example   required environment variables
  package.json
```

The parent repo root is the `n8n-nodes-video-maker` node package (`files: ["dist"]`),
so this app lives in `platform/` and does not touch the node package build.

## Quick start

```bash
cd platform
npm install
cp .env.local.example .env.local
# fill in Supabase, n8n, TTS, and optional Resend/Telegram values
npm run dev
```

Open `http://localhost:3000`, enter your email on `/login`, and open the magic link.
The first Supabase user becomes `admin` automatically (see the profile trigger in the
migration). Use `/settings` to change global n8n/TTS defaults, and `/projects` to create
a project.

### Supabase

1. Create a Supabase project.
2. Run `supabase/migrations/001_init.sql` in the SQL editor (or `supabase db push`).
   This creates `profiles`, `projects`, `project_members`, `project_api_keys`, `tasks`,
   `approvals`, `audit_logs`, `settings`, RLS policies, updated_at triggers, and public
   `videos`/`thumbnails` storage buckets.
3. Create a Supabase Auth user (Authentication → Users, or Admin API). The first user to
   sign up becomes `admin`; later users are `members`.
4. Optionally run `supabase/seed.sql` after replacing `demo_user_id` with an existing auth
   user UUID. The seed creates a demo project and membership and is idempotent.
5. Copy the project URL and anon key into `.env.local`; use the service role key only
   server-side (`SUPABASE_SERVICE_ROLE_KEY`). The app accepts `SUPABASE_*` or
   `NEXT_PUBLIC_SUPABASE_*` names.
6. Configure Supabase Auth → Email (magic link). Set the Site URL and redirect URLs to
   your app origin plus `/auth/callback`.
7. If you use private buckets instead of the public buckets created by the migration,
   replace `uploadFile`/`makeThumbnail` with signed URLs; the current app assumes public
   read URLs for generated media.

### Environment

See `.env.local.example`. Key variables:

| Variable | Purpose |
| --- | --- |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | Supabase connection (service role is server-only) |
| `N8N_BASE_URL` | Fallback n8n base URL; `/settings` can override it |
| `N8N_WEBHOOK_SECRET` | Optional shared secret for n8n-side checks |
| `TTS_PROVIDER` | `vbee`, `edge`, or `none` |
| `VBEE_API_KEY`, `VBEE_API_URL`, `VBEE_VOICE_ID` | Vbee TTS |
| `EDGE_TTS_SCRIPT` | Edge TTS helper script (VPS fallback) |
| `RESEND_API_KEY`, `NOTIFICATION_EMAIL_FROM` | Email notifications |
| `TELEGRAM_BOT_TOKEN` | Optional Telegram notifications |
| `SUPABASE_VIDEO_BUCKET`, `SUPABASE_THUMBNAIL_BUCKET` | Storage buckets |
| `RATE_LIMIT_WRITES_PER_MINUTE` | In-memory write rate limit per instance |

The app reads n8n/TTS overrides from the `settings` table after the first `/settings` save;
otherwise it falls back to environment variables. `N8N_BASE_URL` in the environment remains
the fallback and the value shown when no override exists.

## Data model

- `profiles(id, email, role, notifications)` — mirrored from `auth.users`; first user admin.
- `projects(...)` — name, description, n8n workflow ID/URL, cron, timezone, `content_config`
  jsonb, `publish_targets` jsonb, approval policy, status, owner, last/next run.
- `project_members(project_id, user_id, role)` — owner/editor/reviewer/viewer.
- `project_api_keys(project_id, name, key_hash, key_prefix, last_used_at, revoked_at)` —
  raw keys are shown once; only SHA-256 hashes are stored.
- `tasks(...)` — status, payload/config, video/thumbnail URLs, error, attempts, n8n task id,
  publish results/timestamps.
- `approvals(...)` — reviewer, decision, notes, edited config.
- `audit_logs(...)` — actor, action, metadata; project/task are nullable on delete so an
  audit trail can survive a hard project deletion.
- `settings(key, value)` — global n8n/TTS/default timezone/notification settings.

The app uses the service role server-side; RLS policies also protect direct authenticated
access to projects/members/tasks/approvals/audit. Settings and API keys are server-only.

## Core API

All routes validate with Zod, require auth (session or a project API key), and apply an
in-memory per-IP write rate limit.

- `POST /api/projects`, `GET /api/projects` — create/list projects (admin sees all; members
  see only memberships).
- `GET/PATCH/DELETE /api/projects/[id]` — read/update/archive/delete; owner/editor can
  update; owner/admin can delete.
- `POST /api/projects/[id]/duplicate` — clone settings, create a paused copy.
- `POST /api/projects/[id]/generate` — create a task and start n8n rendering immediately.
- `GET /api/projects/[id]/config` — n8n config endpoint authenticated by
  `x-project-api-key`; returns cron/timezone/content/publish/workflow fields.
- `POST /api/projects/[id]/tasks` — n8n or API-key task creation (queued).
- `POST /api/projects/[id]/tasks/batch` — create and start up to 100 tasks.
- `POST /api/projects/[id]/publish` — publish a task to explicit targets.
- `GET/POST /api/projects/[id]/keys`, `DELETE /api/projects/[id]/keys/[keyId]` — API keys.
- `POST /api/tasks/[id]/decision` — approve/reject/edit; edit merges the new config and
  re-renders; approve/publish or reject writes approvals/audit.
- `POST /api/tasks/[id]/retry`, `/thumbnail` — retry render/publish or regenerate a cover.
- `POST /api/tts` — Vietnamese TTS text → audio URL (user session or project API key).
- `GET/PATCH /api/settings` — admin global settings and notification preferences.
- `POST /api/webhooks/task-update`, `/api/webhooks/task-ready-for-review` — n8n callbacks
  authenticated with the project API key.
- `GET /api/health` — configuration health (no secrets).

Webhook callback payloads use `taskId`, `status`, `videoUrl`, `thumbnailUrl`, `error`, and
optionally `projectId`. The app maps `ready` to `awaiting_review`; `approved` with a manual
project policy also maps to `awaiting_review`, while `approved` with an auto policy is
published immediately.

## n8n integration

### Frontend → n8n

- `POST {N8N_BASE_URL}/webhook/video-create`
  body: `{ taskId, projectId, products:[{name,imageUrl,productLink?,order?}], topic, aspectRatio, kenBurns, voiceStyle, watermark, audioUrl, textOverlay, defaultImageDuration, transition, transitionDuration }`
  → `{ taskId }` (the n8n workflow id/reference). The app stores it in `tasks.n8n_task_id`.
- `GET {N8N_BASE_URL}/webhook/video-status?taskId=...` → status/video/thumbnail/error (the
  app's callback endpoint is the primary path; this GET is for workflows that poll).
- `POST {N8N_BASE_URL}/webhook/publish`
  body: `{ taskId, projectId, targets:['tiktok','youtube'], videoUrl?, thumbnailUrl? }`
  → `{ ok: true, results }` or `{ ok: false, error }`.

The app calls `/webhook/video-create` when the user clicks “Tạo video ngay” and when a task
is edited/re-rendered. It calls `/webhook/publish` after approval (or on an auto-publish
callback). The n8n workflow must use the `n8n-nodes-video-maker` node with the documented
payload: images from `products[].imageUrl`, audio from `audioUrl`, Ken Burns/transition/
resolution/watermark/text overlay options, and MP4/WebM output.

### n8n → frontend callbacks

- `POST /api/webhooks/task-update`
  body: `{ taskId, status: 'queued|rendering|awaiting_review|approved|rejected|published|failed|ready', videoUrl?, thumbnailUrl?, error?, projectId? }`
  with header `x-project-api-key: <project key>`.
  `ready` and manual-policy `approved` become `awaiting_review`; auto-policy `approved` is
  published; `failed` stores the error.
- `POST /api/webhooks/task-ready-for-review`
  body: `{ taskId, projectId? }` with the project API key. Moves a queued/rendering task to
  `awaiting_review` and notifies reviewers.

Create a project API key in `/projects/[id]/n8n flow` and put it in the n8n workflow's HTTP
Request header. The app never exposes the raw key after creation.

### Per-project n8n workflow

Each project stores its own `n8n_workflow_id` and `n8n_workflow_url`; “Open in n8n” opens
`{N8N_BASE_URL}/workflow/{id}` (or the stored URL). The n8n schedule should match
`projects.schedule_cron`/`timezone`; the app is the source of truth for schedule content.
A practical setup:

1. Create one n8n workflow per project (or one dispatcher that loops projects).
2. In the workflow, fetch the project config from `GET /api/projects/[id]/config` with the
   project API key.
3. Generate Vietnamese audio with an HTTP Request to `POST /api/tts` (project API key) or
   Vbee directly, then pass the audio URL to the Video Maker node.
4. Create the app task with `POST /api/projects/[id]/tasks` (queued) so history/audit exist.
5. Render with the Video Maker node, then call `POST /api/webhooks/task-update` with
   `{ taskId, status: "approved", videoUrl, thumbnailUrl }`. For manual projects the app
   moves it to review; for auto projects it publishes.
6. Handle failures by calling the same callback with `status: "failed"` and an error message.

`n8n/scheduled-generate.json` is a starting template. It includes a schedule trigger, a
config fetch, a payload-building Code node, a task-creation call, a Video Maker node
placeholder, and a callback. Adjust node parameter names/expressions to your installed
node version. `n8n/publish.json` is the publish webhook template and
`n8n/status-callback.json` is a relaying template for status callbacks.

### Required n8n webhooks (user-created)

| n8n webhook | Purpose | Called by |
| --- | --- | --- |
| `video-create` | Start rendering for a task/app-initiated generate or edit | App (`/generate`, edit/re-render) |
| `video-status` | Optional status polling | App/workflows |
| `publish` | Publish an approved task to TikTok/YouTube | App after approval/auto |
| `schedule` (per project) | Trigger scheduled generation | n8n Schedule Trigger |

The app exposes the receiving side (`/api/webhooks/task-update`,
`/api/webhooks/task-ready-for-review`); you do not create those in n8n. Create the n8n
webhooks/workflows above and map each project to its workflow ID.

## Workflow templates

- `n8n/scheduled-generate.json` — schedule → fetch config → TTS/payload → create task →
  Video Maker → callback (`approved`; app applies manual/auto policy).
- `n8n/publish.json` — publish webhook → post to targets → respond `{ok, results}` /
  `{ok:false, error}`.
- `n8n/status-callback.json` — webhook → relay to `/api/webhooks/task-update` → respond.

Import them in n8n, set credentials/URLs/project IDs, and replace placeholder expressions.
The templates are starting points, not a claim that every node parameter name is identical
across n8n/node versions.

## Vietnamese TTS

The Video Maker node only accepts an audio URL, so the app provides `POST /api/tts`:

```bash
curl -X POST http://localhost:3000/api/tts \
  -H 'content-type: application/json' \
  -d '{"text":"Xin chào, đây là giọng đọc tiếng Việt.","projectId":"<project-id>"}'
```

Response: `{ audioUrl, provider, storagePath }`. Use the URL as `audioUrl` in the n8n
payload or in the HTTP Request step before the Video Maker node. `TTS_PROVIDER=vbee` uses
Vbee; `edge` uses the Edge TTS helper (`scripts/tts_edge.py` or `edge-tts` in the
environment); `none` disables TTS. The Vbee API key/URL/voice can come from env or
`/settings`; the app uploads returned audio to Supabase when available. In n8n, an HTTP
Request to `/api/tts` with the project API key is the cleanest bridge.

## Affiliate links, top-N, overlays, thumbnails, batch

- Product links: `products[].productLink` is carried in the payload and can be appended to
  publish descriptions/text overlays by the n8n workflow.
- Top-N: `content_config.topN` caps the ordered product list; `includeOrderInOverlay` adds
  numbered order when enabled. `buildTextOverlay` implements this.
- Thumbnails: the app extracts a cover with FFmpeg (`makeThumbnail`) and stores it in the
  `thumbnails` bucket; “Ảnh bìa” in project history regenerates it. n8n can also produce a
  cover as part of rendering.
- Batch: `/projects/[id]` → “Nhập hàng loạt” accepts JSON (array of task objects, each with
  `products`) or CSV (columns `batch`/`group` to group products into one task; without a
  group column each row is one task). The API caps at 100 items and starts rendering.
- Retry: failed tasks can be retried from history; approved tasks with a failed publish are
  re-published.

## Auth, RBAC, audit, notifications

- Supabase Auth email magic link; the first user is admin, later users members.
- Project roles: owner/editor (settings and generation), reviewer (approval), viewer
  (read-only). Reviewers can approve/reject/edit; owners/editors can also decide.
- Audit log records project create/update/duplicate/delete, task create/render/publish/
  reject/edit/retry/thumbnail, and webhook updates; view it on the project history tab.
- Notifications: review requests and publish success/failure via Resend email and/or
  Telegram, using recipient preferences in `profiles.notifications` and global settings.
  Configure `RESEND_API_KEY`/Telegram token to enable; failures are logged, not fatal to
  the task lifecycle.

## Observability and operations

- `GET /api/health` reports config presence and service time.
- Structured JSON logs via `lib/logger.ts`; task errors are stored on the task and shown in
  the UI/history.
- Stats on the project overview: total, queued, rendering, awaiting review, approved,
  rejected, published, failed, last/next run, success rate.
- Rate limiting is in-memory per instance. On Vercel/serverless, use Upstash Redis or a
  database-backed counter for global limits. Keep secrets server-side.
- The app is deployable on Vercel (Next.js) with Supabase cloud. If n8n is on a private
  homelab/VPS, Vercel cannot reach it directly; either expose n8n through a public/TLS
  endpoint or self-host the platform on the same private network/VPS. The existing homelab
  setup (Gately/CoreDNS/step-ca/Tailscale) can host it behind an internal domain; public
  Vercel deployment needs a reachable n8n URL.

## Tests and build

```bash
npm test        # Vitest: schedule, products/top-N, API keys
npm run typecheck
npm run build
```

The test suite covers cron/timezone next-run calculation and Vietnamese day labels, product
parsing/overlay/top-N, and API-key hashing/prefix generation. Add integration tests against
a Supabase project and a mock n8n webhook before production.

## Security notes

- Never commit `.env.local` or real service role keys/API keys.
- Raw project API keys are returned once; the database stores only SHA-256 hashes.
- Webhook callbacks require a valid, non-revoked project API key.
- The service role key is used only in server route handlers; do not expose it to clients.
- Supabase RLS is enabled; the app mostly uses the service role for trusted operations.
- Public storage buckets make generated media readable by URL. Use private buckets + signed
  URLs if that is not acceptable.
- Validate all inputs with Zod; cap list sizes and text lengths; rate-limit writes.

## Known limitations

- TikTok/YouTube posting, OAuth token refresh, and actual publish results are implemented by
  the n8n workflow/credentials, not by a native app integration. The app passes the video
  URL and targets and stores n8n's result.
- Scheduling is orchestrated by n8n Schedule Triggers; the app stores/display schedule
  config but does not run a cron itself. Keep n8n schedules in sync with project cron/timezone.
- Rate limits are per-instance (in-memory) unless replaced with a shared store.
- Edge TTS depends on the `edge-tts`/Python helper environment; Vbee requires credentials.
- The app does not create n8n workflows or credentials automatically; users create/map them.
- The community node's FFmpeg mapping bug (see the top note) must be patched/verified in n8n.
