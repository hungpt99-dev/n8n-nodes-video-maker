# Video Maker Platform

**Multi-project video automation, orchestrated by n8n.**

Build image slideshows with Vietnamese TTS, review them, and publish them to TikTok and YouTube Shorts. The app is the frontend and orchestration layer; n8n and the `n8n-nodes-video-maker` node handle FFmpeg rendering.

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](#license)
[![Next.js](https://img.shields.io/badge/Next.js-14-black?logo=next.js&logoColor=white)](https://nextjs.org/)
[![Supabase](https://img.shields.io/badge/Supabase-1F1F39?logo=supabase&logoColor=3ECF8E)](https://supabase.com/)
[![n8n](https://img.shields.io/badge/n8n-orchestration-EA4870?logo=n8n&logoColor=white)](https://n8n.io/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178c6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](#contributing)

This is for content teams, marketers, and creators who need recurring video without building a video pipeline themselves. Use it when you want many projects, schedules, approvals, and publish targets in one place, while keeping heavy rendering in n8n.

## Contents

<details>
<summary>Expand table of contents</summary>

- [Features](#features)
- [Architecture](#architecture)
- [Quick Start](#quick-start)
- [Configuration](#configuration)
- [Data Model](#data-model)
- [n8n API Contract](#n8n-api-contract)
- [Per-Project n8n Workflow Mapping](#per-project-n8n-workflow-mapping)
- [Scheduling](#scheduling)
- [Human-in-the-Loop Review Flow](#human-in-the-loop-review-flow)
- [Vietnamese TTS Setup](#vietnamese-tts-setup)
- [Publishing](#publishing)
- [Deployment](#deployment)
- [Troubleshooting](#troubleshooting)
- [Roadmap](#roadmap)
- [Contributing](#contributing)
- [License](#license)
- [Acknowledgments](#acknowledgments)

</details>

## Features

### Multi-project
- Create many projects, each with its own content, schedule, publish targets, approval policy, and n8n workflow.
- Edit, pause/resume, archive, duplicate, and delete projects.
- Per-project members with owner, editor, reviewer, and viewer roles.

### Scheduling
- Five-field cron plus an IANA timezone.
- Human-readable preview and next-run calculation.
- Per-project n8n Schedule Trigger or a dispatcher workflow that reads project config.

### Human-in-the-loop
- Review queue across projects.
- Approve, reject with notes, or edit content and re-render.
- Edit merges the reviewer's changes with the existing config.
- Auto-publish projects skip review; manual projects wait for a decision.

### n8n integration
- Each project stores its own n8n workflow ID and URL.
- "Open in n8n" jumps to the workflow editor.
- Per-project API keys authenticate n8n callbacks and config reads.
- App creates tasks, tracks status, and calls n8n render/publish webhooks.

### Vietnamese TTS
- Vbee API or Edge TTS fallback.
- Server-side `POST /api/tts` turns text into an audio URL.
- The audio URL is passed to the Video Maker node; the node itself does not synthesize speech.

### Publishing
- TikTok and YouTube Shorts targets per project.
- App calls n8n `/webhook/publish`; n8n performs the actual platform post.
- Affiliate product links and top-N ordering can be included in overlays/captions.
- Publish results and failures are stored on the task.

### Observability
- Task history, error messages, retry, and thumbnail regeneration.
- Audit log for project, task, approval, publish, and webhook actions.
- Project stats: totals, awaiting review, published, failed, success rate.
- `/api/health` for deployment checks.

## Architecture

```text
┌──────────────┐   magic link / session   ┌───────────────────────────────┐
│   Browser    │─────────────────────────▶│  Next.js 14 App Router        │
│ UI + review  │◀──────────────────────────│  UI + route handlers / API    │
└──────────────┘                          └───────┬───────────────┬───────┘
                                                  │               │
                                     Supabase     │               │  n8n webhooks
                              Postgres + Auth + Storage           ▼
                                                  │        ┌──────────────┐
                                                  │        │  n8n         │
                                                  │        │  workflows   │
                                                  │        └──────┬───────┘
                                                  │               │
                                                  │      Video Maker node
                                                  │      (images + audio)
                                                  │               │
                                                  │      FFmpeg + TTS
                                                  │               │
                                                  │      Supabase Storage
                                                  │      videos / thumbnails
                                                  │               │
                                                  │      review queue / publish
                                                  ▼
                                           [Review + Publish]
```

Flow:

1. A schedule fires in n8n, or a user clicks "Create video."
2. The app creates a task and calls n8n `/webhook/video-create` with the render payload.
3. n8n fetches project config/TTS, renders with the Video Maker node and FFmpeg, and stores outputs in Supabase Storage.
4. n8n calls `POST /api/webhooks/task-update` with the result. The app moves the task to `awaiting_review` (manual) or publishes (auto).
5. A reviewer approves, rejects, or edits. Approval calls n8n `/webhook/publish`; n8n posts to TikTok/YouTube.
6. The app stores status, video/thumbnail URLs, errors, and audit events.

> **Note:** the community node has known FFmpeg filter-mapping issues in some builds. Verify the node version with a short render before production; apply a patch or use a fixed build. The app does not patch the node.

## Quick Start

### Prerequisites

- Node.js 18.17+ (Node 20 recommended) and npm
- A Supabase project (Postgres, Auth, Storage)
- An n8n instance with the `n8n-nodes-video-maker` community node installed
- Optional: Vbee account, Resend account, Telegram bot

### Clone and install

```bash
git clone https://github.com/hungpt99-dev/n8n-nodes-video-maker.git
cd n8n-nodes-video-maker/platform
npm install
cp .env.local.example .env.local
```

The repository root is the node package (`files: ["dist"]`). The app lives in `platform/` so the node package is untouched.

### Configure Supabase

1. Create a Supabase project.
2. Run `supabase/migrations/001_init.sql` in the SQL editor, or with the Supabase CLI:

```bash
supabase link --project-ref <project-ref>
supabase db push
```

3. Create an Auth user. The first user to sign up becomes `admin`; later users become `members`.
4. Optionally run the demo seed after replacing `demo_user_id` with an existing auth user UUID:

```bash
psql "$SUPABASE_DB_URL" -f supabase/seed.sql
```

The seed is idempotent and skips if the demo user does not exist.

5. Put the project URL, anon key, and service role key in `.env.local`. Use the service role key only in server-side code.
6. In Supabase Auth, enable email magic links and set the Site URL/redirect to your app plus `/auth/callback`.

### Run the app

```bash
npm run dev
```

Open `http://localhost:3000`, enter your email, and open the magic link. Create a project, add products, set a schedule, and create a project API key for n8n.

### Set up n8n

1. Install the `n8n-nodes-video-maker` community node in your n8n instance. For a self-hosted install, follow the node repository/build instructions; confirm the node type and version.
2. Create n8n webhooks/workflows for `video-create`, `video-status`, and `publish`, or import the templates in `n8n/`.
3. Create a project in the app, open its **n8n flow** tab, and create a project API key. Put the raw key in the n8n HTTP Request header `x-project-api-key`.
4. Point the project at its workflow ID/URL. Keep the n8n schedule aligned with the project cron/timezone.
5. Test with a single render and one review decision before enabling schedules.

The app exposes the receiving callbacks:

- `POST /api/webhooks/task-update`
- `POST /api/webhooks/task-ready-for-review`

You do not create those in n8n; n8n calls them.

## Configuration

Copy `.env.local.example` to `.env.local` and fill in values. Never commit real secrets.

| Variable | Required | Description | Example |
| --- | --- | --- | --- |
| `SUPABASE_URL` | Yes | Supabase project URL | `https://abcdefgh.supabase.co` |
| `SUPABASE_ANON_KEY` | Yes | Supabase anon/publishable key | `eyJ...` |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes (server) | Service role key for server routes; also accepted as `SUPABASE_SERVICE_KEY` | `eyJ...` |
| `NEXT_PUBLIC_SUPABASE_URL` | No | Alternative to `SUPABASE_URL` | same URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | No | Alternative to `SUPABASE_ANON_KEY` | same key |
| `NEXT_PUBLIC_APP_URL` | No | Public app URL used in emails/links | `https://video-maker.home.arpa` |
| `N8N_BASE_URL` | Yes for render/publish | n8n base URL; `/settings` can override | `https://n8n.home.arpa` |
| `N8N_WEBHOOK_SECRET` | No | Optional shared secret for n8n-side checks | `...` |
| `TTS_PROVIDER` | Yes for TTS | `vbee`, `edge`, or `none` | `vbee` |
| `VBEE_API_KEY` | For Vbee | Vbee API key | `...` |
| `VBEE_API_URL` | For Vbee | Vbee TTS endpoint | `https://api.vbee.ai/...` |
| `VBEE_VOICE_ID` | For Vbee | Default Vbee voice | `vi-nam-...` |
| `EDGE_TTS_VOICE` | For Edge | Default Edge voice | `vi-VN-NamMinhNeural` |
| `EDGE_TTS_SCRIPT` | For Edge | Edge helper script path | `scripts/tts_edge.py` |
| `RESEND_API_KEY` | For email | Resend API key | `re_...` |
| `NOTIFICATION_EMAIL_FROM` | For email | Sender address/name | `Video Maker <no-reply@example.com>` |
| `TELEGRAM_BOT_TOKEN` | For Telegram | Optional bot token | `...` |
| `SUPABASE_VIDEO_BUCKET` | No | Video bucket name | `videos` |
| `SUPABASE_THUMBNAIL_BUCKET` | No | Thumbnail bucket name | `thumbnails` |
| `RATE_LIMIT_WRITES_PER_MINUTE` | No | In-memory write limit per instance | `30` |

`/settings` can override the n8n base URL, TTS provider/voice, default timezone, notification email, and integration tokens. The app uses those overrides when present and falls back to environment variables otherwise. Rate limiting is per process; use a shared store (for example Upstash Redis) for multi-instance/serverless deployments.

## Data Model

| Table | Key columns | Notes |
| --- | --- | --- |
| `profiles` | `id` (auth user), `email`, `role`, `notifications`, timestamps | First user is `admin`; others `member`. Mirrored from `auth.users`. |
| `projects` | `id`, `name`, `description`, `n8n_workflow_id`, `n8n_workflow_url`, `schedule_cron`, `timezone`, `content_config` (jsonb), `publish_targets` (jsonb), `approval_policy`, `status`, `owner_id`, `last_run_at`, `next_run_at`, timestamps | One row per content pipeline. |
| `project_members` | `project_id`, `user_id`, `role`, `created_at` | Roles: `owner`, `editor`, `reviewer`, `viewer`. |
| `project_api_keys` | `id`, `project_id`, `name`, `key_hash`, `key_prefix`, `created_by`, `last_used_at`, `revoked_at`, `created_at` | Raw keys are shown once; only SHA-256 hashes are stored. |
| `tasks` | `id`, `project_id`, `status`, `payload` (jsonb), `publish_targets` (jsonb), `video_url`, `thumbnail_url`, `error`, `n8n_task_id`, `attempts`, `started_at`, `published_at`, `publish_results`, timestamps | Job state and render/publish outputs. |
| `approvals` | `id`, `task_id`, `reviewer_id`, `decision`, `notes`, `edited_config`, `created_at` | Decisions: `approve`, `reject`, `edit`. |
| `audit_logs` | `id`, `project_id`, `task_id`, `actor`, `action`, `meta`, `created_at` | Project/task are set null on delete to preserve the trail. |
| `settings` | `key`, `value` (jsonb), `updated_at` | Global n8n/TTS/timezone/notification settings. |

RLS is enabled. Server routes use the service role; direct client access is restricted by policies for profiles, projects, members, tasks, approvals, and audit. Settings and API keys are server-only.

## n8n API Contract

### Frontend → n8n

| Endpoint | Method | Auth | Purpose | Response |
| --- | --- | --- | --- | --- |
| `/webhook/video-create` | POST | n8n webhook/auth | Start rendering for an app-initiated generate or edit/re-render | `{ "taskId": "..." }` |
| `/webhook/video-status` | GET | n8n webhook/auth | Optional status polling by task ID | Status, video URL, thumbnail URL, error |
| `/webhook/publish` | POST | n8n webhook/auth | Publish an approved task to configured targets | `{ "ok": true, "results": ... }` or `{ "ok": false, "error": "..." }` |

The app sends this render payload to `video-create`:

```json
{
  "taskId": "app-task-id",
  "projectId": "project-id",
  "products": [
    {"name": "Product A", "imageUrl": "https://...", "productLink": "https://...", "order": 1}
  ],
  "topic": "Video topic or script",
  "aspectRatio": "9:16",
  "kenBurns": true,
  "voiceStyle": "nam-kind",
  "watermark": "https://.../logo.png",
  "audioUrl": "https://.../voice.mp3",
  "textOverlay": "Top 3 products",
  "defaultImageDuration": 3,
  "transition": "fade",
  "transitionDuration": 0.5
}
```

The app sends this publish payload to `/webhook/publish`:

```json
{
  "taskId": "app-task-id",
  "projectId": "project-id",
  "targets": ["tiktok", "youtube"],
  "videoUrl": "https://.../final.mp4",
  "thumbnailUrl": "https://.../cover.jpg"
}
```

The n8n workflow must use the Video Maker node with these values: images from `products[].imageUrl`, audio from `audioUrl`, aspect ratio, Ken Burns, watermark, text overlay, duration, transition, and MP4/WebM output. Affiliate links and top-N ordering are part of the content config and can be used in overlays/captions.

### n8n → app callbacks

| Endpoint | Method | Auth | Body | Effect |
| --- | --- | --- | --- | --- |
| `/api/webhooks/task-update` | POST | `x-project-api-key` | `taskId`, `status`, optional `videoUrl`, `thumbnailUrl`, `error`, `projectId` | Updates the task; `ready` and manual-policy `approved` become `awaiting_review`; auto-policy `approved` is published; `failed` stores the error |
| `/api/webhooks/task-ready-for-review` | POST | `x-project-api-key` | `taskId`, optional `projectId` | Moves a queued/rendering task to `awaiting_review` and notifies reviewers |

Callback status values: `queued`, `rendering`, `awaiting_review`, `approved`, `rejected`, `published`, `failed`, `ready`.

Example `task-update` body:

```json
{
  "taskId": "app-task-id",
  "status": "ready",
  "videoUrl": "https://.../final.mp4",
  "thumbnailUrl": "https://.../cover.jpg"
}
```

The app also supports these n8n→app helpers:

| Endpoint | Method | Auth | Purpose |
| --- | --- | --- | --- |
| `/api/projects/[id]/config` | GET | `x-project-api-key` | Return project config for n8n workflows |
| `/api/projects/[id]/tasks` | POST | `x-project-api-key` or member session | Create a queued task for a scheduled workflow |
| `/api/tts` | POST | session or `x-project-api-key` | Generate Vietnamese audio and return `audioUrl` |

### Request/response notes

- `video-create` must return an n8n task/reference id; the app stores it in `tasks.n8n_task_id`.
- `publish` must return `ok: false` with an error when a target fails; the app marks the task failed/approved with the error.
- Webhook callbacks are idempotent in practice: repeated status updates update the same task. Always send the app `taskId`.
- Use HTTPS for public webhook URLs and keep n8n authentication/proxy settings consistent.

## Per-Project n8n Workflow Mapping

Each project stores:

- `n8n_workflow_id`
- `n8n_workflow_url`

"Open in n8n" uses the stored URL when present, otherwise:

```text
{N8N_BASE_URL}/workflow/{n8n_workflow_id}
```

Setup:

1. Create an n8n workflow for the project (or a shared dispatcher workflow).
2. Put the workflow ID/URL in the project's **n8n flow** tab.
3. Create a project API key and store it in the n8n workflow's HTTP Request header.
4. Call `GET /api/projects/[id]/config` with the key to fetch cron, timezone, content, publish targets, approval policy, and workflow fields.
5. Configure the n8n schedule to match the project cron/timezone. The app is the source of truth for schedule content; keep n8n aligned.
6. Use the project API key for `/api/projects/[id]/tasks`, `/api/tts`, and callbacks.

A duplicate creates a paused copy with the same settings. Update its workflow/schedule before enabling it to avoid two workflows rendering the same content.

## Scheduling

Projects store a five-field cron and an IANA timezone:

```text
schedule_cron = "0 9 * * 1,3,5"
timezone      = "Asia/Ho_Chi_Minh"
```

This means Monday, Wednesday, and Friday at 09:00 in that timezone. The app calculates the next run and renders a human-readable description such as "Every Mon/Wed/Fri at 09:00 Asia/Ho_Chi_Minh."

n8n options:

- **Per-project Schedule Trigger:** each workflow has its own schedule. Set the n8n schedule timezone to the project timezone and keep the expression aligned with `schedule_cron`.
- **Dispatcher workflow:** one workflow loops projects, reads `/api/projects/[id]/config`, and starts the appropriate render workflow. This avoids many schedules but needs careful concurrency/error handling.

The app does not run a cron itself. Keep the n8n schedule in sync with the app; if they drift, the app's next-run preview will not match actual runs. DST/regional timezone behavior depends on the scheduler; test transitions around daylight saving if your audience crosses zones.

## Human-in-the-Loop Review Flow

```text
scheduled/generate
        │
        ▼
    queued ──(start)──▶ rendering ──(ready/approved)──▶ awaiting_review
        │                    │                                │
        │                    ├──(error)──▶ failed              ├── approve ──▶ approved ──▶ publish ──▶ published
        │                    │                                 ├── reject ──▶ rejected (notes required)
        │                    │                                 └── edit ──▶ queued (new config, re-render)
        └──(start error)──▶ failed
```

Manual projects: rendering ends in `awaiting_review`; a reviewer decides.

- **Approve:** the app calls n8n `/webhook/publish` with the enabled project targets. If no targets are enabled, the task is marked published with a skip result.
- **Reject:** the task becomes `rejected`; notes are required. The reason is stored on the task and approval.
- **Edit:** the app merges the edited config with the existing config/products, sets the task to `queued`, and starts a new render attempt. The approval record stores the edited config; audit records the decision.

Auto-publish projects: approved/generated content can move to publish without `awaiting_review`. The app still records the task, publish result, and audit events.

Reviewers and project owners/editors can decide. Viewers cannot. Edit requires a valid product list and config; the app validates before re-rendering.

## Vietnamese TTS Setup

The Video Maker node accepts an audio URL, not text. Use the app's TTS helper or an n8n HTTP Request step to produce Vietnamese audio, then pass the URL as `audioUrl`.

| Provider | Use | Key variables | Notes |
| --- | --- | --- | --- |
| Vbee | Production Vietnamese voice | `TTS_PROVIDER=vbee`, `VBEE_API_KEY`, `VBEE_API_URL`, `VBEE_VOICE_ID` | Use your Vbee endpoint/voice IDs. |
| Edge TTS | Local/fallback voice | `TTS_PROVIDER=edge`, `EDGE_TTS_VOICE`, `EDGE_TTS_SCRIPT` | Requires the `edge-tts` Python package and a working Python environment. |
| None | Disable TTS | `TTS_PROVIDER=none` | You must supply `audioUrl` yourself. |

Flow:

```text
project content/config
        │
        ▼
POST /api/tts  (session or project API key)
        │
        ▼
audioUrl (Supabase Storage URL or provider URL)
        │
        ▼
n8n /webhook/video-create → Video Maker node → FFmpeg
```

Example:

```bash
curl -X POST http://localhost:3000/api/tts \
  -H "content-type: application/json" \
  -H "x-project-api-key: $PROJECT_API_KEY" \
  -d '{"text":"Xin chào, đây là giọng đọc tiếng Việt.","projectId":"<project-id>"}'
```

Response:

```json
{
  "audioUrl": "https://.../voice.mp3",
  "provider": "vbee",
  "storagePath": "..."
}
```

In n8n, add an HTTP Request step before the Video Maker node:

- Method: `POST`
- URL: `{APP_URL}/api/tts`
- Header: `x-project-api-key: <project key>`
- Body: `{ "text": "<script>", "projectId": "<project-id>" }`
- Use the returned `audioUrl` as the Video Maker node's audio input.

The app uploads audio to Supabase when storage is configured; otherwise it uses the provider URL. Keep the voice style/script in the project content config and pass them through the render payload.

## Publishing

Manual flow:

1. Reviewer approves the task.
2. The app calls n8n `/webhook/publish` with the task, project, targets, video URL, and thumbnail URL.
3. n8n posts to TikTok/YouTube Shorts using its credentials/OAuth.
4. n8n returns `{ ok: true, results }` or `{ ok: false, error }`.
5. The app stores `publish_results`, sets `published`, and notifies. Failures stay recoverable via retry.

Auto-publish projects skip the review step and follow the same publish call after generation.

Publishing checklist in n8n:

- TikTok/YouTube credentials and OAuth scopes are configured.
- The workflow receives the final video URL (and thumbnail if needed).
- Caption/description includes the offer and affiliate links.
- Top-N/order and affiliate links are handled before posting.
- The workflow returns a clear success/failure response.

The app does not post directly to TikTok or YouTube; those platform integrations live in n8n. Platform-side requirements (account status, rights, length, formatting) are outside this app.

Affiliate links come from `products[].productLink`. The app carries them in the render payload and can include order in the text overlay when configured. The n8n publish step should append them to the caption/description or overlay as appropriate.

## Deployment

| Layer | Recommended option | Notes |
| --- | --- | --- |
| App | Vercel (Next.js) or a Node host | Set the Vercel root directory to `platform` in a monorepo. Build: `npm install`, `npm run build`. |
| Database/storage | Supabase | Run the migration, configure Auth, create buckets/keys. Free tier is suitable for small setups; watch storage/row limits. |
| Orchestration/rendering | n8n self-hosted or cloud | Must be reachable from the app and from the user's browser for "Open in n8n." |
| TTS | Vbee or Edge | Configure keys/voice; Edge needs a Python runtime. |
| Notifications | Resend and/or Telegram | Optional; configure keys/bot token. |

Deploy steps:

1. Push the app/build to Vercel (or your Node host) with the `platform` directory as the app root.
2. Add environment variables in the host's dashboard; use the service role key only in server-side runtime.
3. Configure Supabase Auth redirect URLs and the app domain.
4. Deploy n8n with HTTPS/reverse proxy if the app needs public access. Install the community node and create the workflows/webhooks.
5. Create projects, API keys, and a test render; enable schedules only after the manual path works.

If n8n is on a private homelab/VPS, Vercel cannot reach it directly. Expose n8n through a public TLS endpoint/reverse proxy, or self-host the platform on the same private network. A VPN/Tailscale network alone does not make a private n8n reachable from Vercel.

The migration creates public `videos`/`thumbnails` storage buckets so generated media URLs work directly. For private media, switch to signed URLs and update the app/storage code. Rate limiting is in-memory per instance; use a shared store for serverless/multi-instance deployments.

## Troubleshooting

| Symptom | Check | Fix |
| --- | --- | --- |
| FFmpeg not found / render fails | n8n node runtime, `ffmpeg -version`, `FFMPEG_PATH`, container image | Install FFmpeg or use a build that includes it; set `FFMPEG_PATH` if needed; test a short render. The app's thumbnail generator uses `ffmpeg-static`; verify it is installed/available. |
| n8n webhook returns 404 | Workflow active? Correct webhook path? Base URL/trailing slash? n8n proxy/auth? | Open the workflow in n8n, activate it, verify the public webhook URL, test with curl, check execution logs. |
| n8n callback returns 401/403 | Project API key missing/wrong/revoked? Header name? | Create a new key in **n8n flow**, use `x-project-api-key`, and confirm the key belongs to the project. Revoked keys stop working. |
| TTS returns 502/no audio | `TTS_PROVIDER`, Vbee/Edge credentials, voice ID, network, `edge-tts` install, script path | Test `/api/tts` with a short string; check provider/voice; install `edge-tts` for Edge; verify the script is accessible; inspect server logs. |
| Supabase 500/RLS error | Service role key, env names, profiles trigger, RLS policies, user/profile existence | Use `SUPABASE_URL` + service role server-side; run the migration; confirm the auth user has a profile; check policies and the seed. Do not ship the service role key to the client. |
| CORS error in browser | Direct browser→n8n/Supabase request | Use the app's `/api` route as a proxy; avoid calling private n8n directly from the browser. Configure CORS only when a public client truly needs direct access. |
| Schedule does not fire | n8n workflow inactive? Cron/timezone mismatch? n8n schedule timezone? | Activate the workflow, compare `schedule_cron`/timezone with the n8n schedule, run manually, check n8n execution history and the app's next run. |
| Review queue is empty | Task status, project membership/role, filter | Check the task history and audit log; confirm the user is a member/reviewer and the task is `awaiting_review`; verify the callback updated the task. |
| Build fails after config changes | Node version, PostCSS/Tailwind config, stale `.next`, env missing | Use Node 18.17+/20, run `npm install`, remove `.next`, recheck `postcss.config.js`/Tailwind, and run `npm run typecheck`/`npm run build`. |

## Roadmap

- [ ] Native TikTok/YouTube OAuth and publishing inside the app (currently n8n-driven)
- [ ] Project/n8n workflow provisioning and auto-sync
- [ ] Private storage with signed URLs
- [ ] Shared rate limiting and production metrics (Upstash/Postgres)
- [ ] More publish targets (Instagram Reels, Facebook, regular YouTube)
- [ ] End-to-end tests with mocked n8n/Supabase and render fixtures
- [ ] n8n workflow status/last-error visibility in the project UI

## Contributing

1. Fork the repository and create a feature branch.
2. Install dependencies and run the checks:

```bash
npm install
npm run typecheck
npm test
npm run build
```

3. Make focused changes. Add tests for schedule/product/API-key logic when behavior changes.
4. Do not commit secrets, service role keys, or raw project API keys.
5. Update the README/API docs if the contract or environment changes.
6. Open a PR with a clear description, test evidence, and any migration/rollout notes.

By contributing you agree that your changes are licensed under the MIT License.

## License

MIT License

Copyright (c) 2026 Video Maker Platform contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## Acknowledgments

- [n8n-nodes-video-maker](https://github.com/hungpt99-dev/n8n-nodes-video-maker) — the community node that renders slideshow videos.
- [n8n](https://n8n.io/) — workflow orchestration, scheduling, and publish/webhook execution.
- [Supabase](https://supabase.com/) — Postgres, Auth, and Storage.
- [Vbee](https://vbee.ai/) — Vietnamese TTS API.
- [Edge TTS / edge-tts](https://github.com/rany2/edge-tts) — fallback Vietnamese TTS.
- [Resend](https://resend.com/) — email notifications.
- [Tailwind CSS](https://tailwindcss.com/) and [shadcn/ui](https://ui.shadcn.com/) — UI styling and components.
- [ffmpeg-static](https://www.npmjs.com/package/ffmpeg-static) — bundled FFmpeg binary for thumbnail extraction.
