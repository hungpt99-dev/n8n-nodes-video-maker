# n8n-nodes-video-maker

An n8n community node that renders image slideshow videos with FFmpeg: Ken Burns
motion, transitions, captions, watermark, text overlays, voiceover + BGM mixing
with ducking, thumbnails and more.

[![CI](https://github.com/hungpt99-dev/n8n-nodes-video-maker/actions/workflows/ci.yml/badge.svg)](https://github.com/hungpt99-dev/n8n-nodes-video-maker/actions/workflows/ci.yml)
[![CodeQL](https://github.com/hungpt99-dev/n8n-nodes-video-maker/actions/workflows/codeql.yml/badge.svg)](https://github.com/hungpt99-dev/n8n-nodes-video-maker/actions/workflows/codeql.yml)
[![npm version](https://img.shields.io/npm/v/n8n-nodes-video-maker.svg)](https://www.npmjs.com/package/n8n-nodes-video-maker)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![n8n](https://img.shields.io/badge/n8n-community%20node-EA4870)](https://n8n.io/)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)

## Contents

- [Features](#features)
- [Architecture](#architecture)
- [Installation](#installation)
- [Quick start](#quick-start)
- [Node settings](#node-settings)
- [Internationalization](#internationalization)
- [Workflow templates](#workflow-templates)
- [Transition effects](#transition-effects)
- [Supported formats](#supported-formats)
- [Troubleshooting](#troubleshooting)
- [Development](#development)
- [Contributing](#contributing)
- [License](#license)

## Features

**Rendering**

- Video slideshows from multiple images (binary or URL) with optional audio
- 15 transition types (fade, slides, dissolve, zooms, wipes, rotations) with
  configurable duration
- Ken Burns effect (zoom in/out, pan in 4 directions) per image
- Per-image entries (`imageItems`) with individual duration and caption text
- Resolution presets (480p, 720p, 1080p, vertical 9:16, square 1:1) or custom
- Output as MP4 (H.264 / H.265) or WebM, with quality presets

**Audio**

- Voiceover + background music in the same render (`voiceoverUrl`, `bgmUrl`)
- Automatic BGM ducking while the voiceover plays (`duckingLevel` in dB)
- BGM looping when shorter than the video, fade-out when longer
- Loudness normalization to -14 LUFS (`normalizeAudio`, on by default)

**Polish**

- Burned-in captions from SRT/VTT with a configurable caption style
- Crop modes for vertical video: letterbox, center crop, subject-aware smart crop
- JPEG thumbnail output on the `thumbnail` binary property
- Duration validation for TikTok Shop limits (3s - 60s, configurable)
- Progress webhook for live progress bars in a control-plane UI
- Preview mode (fast 480p, 5s render) for quick QA
- Batch mode: render several videos from one execution
- Per-image download retries and FFmpeg retry on transient errors
- Full i18n (English + Vietnamese), no hardcoded UI strings

## Architecture

```
                 ┌──────────────────────────────┐
                 │  n8n (data plane)            │
  webhook /      │                              │
  schedule ─────▶│  Trigger → HTTP/Sheets/...   │
                 │            │                 │
                 │            ▼                 │
                 │   ┌──────────────────────┐   │
                 │   │ Video Maker node     │   │  FFmpeg
                 │   │  images + audio      │──▶│────────▶ MP4 / WebM
                 │   │  → slideshow video   │   │          + thumbnail
                 │   └──────────────────────┘   │
                 │            │                 │
                 │            ▼                 │
                 │   Storage (Drive, S3, ...)   │
                 └──────────────────────────────┘
                              ▲
                              │ progress webhook / status
                 ┌────────────┴─────────────────┐
                 │ Admin control plane          │
                 │ (Next.js apps in admin/,     │
                 │  platform/)                  │
                 └──────────────────────────────┘
```

The node is the renderer; n8n orchestrates; the admin apps (in `admin/` and
`platform/`) are the control plane for projects, review and publishing.

## Installation

### From npm (recommended)

In your n8n instance (or its custom extensions folder):

```bash
npm install n8n-nodes-video-maker
```

Then restart n8n. The node appears as **Video Maker**.

### From source

```bash
git clone https://github.com/hungpt99-dev/n8n-nodes-video-maker.git
cd n8n-nodes-video-maker
npm install
npm run build
npm link          # then `npm link n8n-nodes-video-maker` in your n8n install
```

### Manual

```bash
npm install && npm run build
cp -r dist/* ~/.n8n/custom/
```

## Requirements

- Node.js 18+ (20 recommended)
- n8n 1.0+
- FFmpeg (bundled through `ffmpeg-static`; a system FFmpeg also works)

## Quick start

1. Add a trigger (Manual, Schedule, Webhook) and an HTTP Request node that fetches
   your images and audio.
2. Add the **Video Maker** node, pick the binary properties (or switch the image
   source to URL and paste one URL per line).
3. Configure resolution, transitions and optional features.
4. Connect the output to a storage node (Google Drive, S3, Supabase Storage...).

Or import one of the ready-made templates from [`workflows/`](workflows) with
**Import from File** in the n8n canvas.

## Node settings

### Input images

| Parameter             | Description                                              |
| --------------------- | -------------------------------------------------------- |
| `imagesSource`        | `binary` or `url`                                        |
| `imagesBinaryProperty`| Binary property that holds the images                    |
| `imageUrls`           | One URL per line or a JSON array                         |
| `imageItems`          | JSON: `[{ "url", "duration", "text", "order" }]`         |

`imageItems` overrides `imageUrls` when provided and enables per-image durations
and captions ("Top 5" style videos). Existing `imageUrls` workflows are treated
as image items with the default duration.

### Input audio

| Parameter             | Description                                              |
| --------------------- | -------------------------------------------------------- |
| `audioSource`         | `binary`, `url` or `none` (silent video)                 |
| `audioUrl`            | Main audio track URL                                     |
| `voiceoverUrl`        | Optional voiceover track                                 |
| `bgmUrl`              | Optional background music track                          |
| `bgmVolume`           | BGM volume, 0.0 - 1.0 (default 0.3)                       |
| `duckingEnabled`      | Duck the BGM while the voiceover plays (default true)     |
| `duckingLevel`        | Ducking reduction in dB (default -12)                     |
| `bgmFadeOutSeconds`   | BGM fade-out at the end (default 1s)                      |
| `normalizeAudio`      | Normalize to -14 LUFS (default true)                      |

### Output

| Parameter      | Description                                                     |
| -------------- | --------------------------------------------------------------- |
| `outputFormat` | `mp4-h264`, `mp4-h265` or `webm`                                 |
| `resolution`   | `480p`, `720p`, `1080p`, `vertical-9-16`, `square-1-1`, `custom` |
| `quality`      | `low`, `medium`, `high`, `ultra`                                 |
| `fps`          | 1 - 120                                                         |
| `cropMode`     | `none`, `pad`, `crop-center`, `crop-smart`                       |
| `thumbnailEnabled` / `thumbnailTime` | Emit a JPEG thumbnail at a timestamp     |
| `previewMode`  | Fast 480p, low quality, 5 second preview                         |

The node returns the video on the `data` binary property and, when enabled, the
cover image on `thumbnail`, plus a JSON summary (`success`, `format`,
`resolution`, `duration`, `createdAt`).

### Slideshow

| Parameter                | Description                                          |
| ------------------------ | ---------------------------------------------------- |
| `durationMode`           | `match-audio`, `per-image-total` or `custom`          |
| `customDuration`         | Total duration when `durationMode` is `custom`        |
| `defaultImageDuration`   | Seconds per image by default                         |
| `defaultTransition`      | Transition between images                           |
| `transitionDuration`     | Transition length in seconds                        |
| `kenBurnsEnabled`        | Subtle pan/zoom motion                              |
| `kenBurnsZoom`           | Zoom factor 1.0 - 3.0                                |
| `kenBurnsDirection`      | `zoom-in`, `zoom-out`, `pan-left/right/up/down`       |
| `minDuration`/`maxDuration` | Reject clips outside these limits (3s / 60s)       |

### Captions

| Parameter      | Description                                                   |
| -------------- | ------------------------------------------------------------- |
| `captions`     | SRT or VTT content, burned into the video                      |
| `captionStyle` | JSON: `{ "fontName", "fontSize", "fontColor", "highlightColor", "position", "margin" }` |

### Watermark and text overlay

- Watermark: binary or URL source, 9 positions, opacity, scale (%), margin.
- Text overlay: global text or per-image text, font name/size/color/path,
  9 positions or custom X/Y, animation (`fade-in`, `fade-out`, `slide-in`,
  `typewriter`) with duration.

### Advanced

| Parameter          | Description                                        |
| ------------------ | -------------------------------------------------- |
| `jobs`             | JSON array of job objects for batch rendering      |
| `progressWebhookUrl` | Receives JSON progress updates while rendering   |
| `retryCount`       | Retries for downloads and FFmpeg (0 - 10)           |
| `retryDelay`       | Delay between retries in ms                         |
| `logLevel`         | `none`, `basic` or `detailed`                       |
| `cleanupTempFiles` | Remove temporary files after rendering             |

## Internationalization

All user-facing text is externalized:

- `locales/en.json` - English (default and fallback)
- `locales/vi.json` - Vietnamese

The node source uses keys (`t('videoMaker.parameters.imagesSource.displayName')`)
resolved at runtime; errors and logs resolve in the n8n locale. `npm run build`
regenerates `nodes/VideoMaker/translations/{en,vi}/videoMaker.json` and copies
them to `dist/translations/<locale>/nodes/videoMaker.json`, where n8n loads them.

Set `N8N_DEFAULT_LOCALE=vi` (self-hosted) or pick Vietnamese in the UI to see
translated parameters, option names and errors.

Adding a locale: copy `locales/en.json` to `locales/<code>.json`, translate,
register it in `lib/i18n.ts` - see [CONTRIBUTING.md](CONTRIBUTING.md).

`npm run check:i18n` fails CI when locales drift; `npm run check:strings` fails
when a hardcoded user-facing string appears in `nodes/`.

The Next.js control-plane apps are i18n-ready too: `platform/lib/i18n/` and
`admin/lib/i18n/` hold flat `en`/`vi` dictionaries resolved from the
`vm_locale` cookie or `Accept-Language`. `npm run check:admin-i18n` keeps them
in sync.

## Workflow templates

Importable templates live in [`workflows/`](workflows):

| Template | Use case |
| -------- | -------- |
| `01-basic-url-slideshow.json` | URL images + URL audio, 1080p, fade transitions |
| `02-binary-images-audio.json` | Binary images/audio, vertical 9:16, H.265 |
| `03-ken-burns-watermark.json` | Ken Burns, dissolve, watermark, per-image text |
| `04-social-reel-9x16.json` | 9:16 social reel with typewriter text |
| `05-captions-thumbnail-progress.json` | Burned-in captions, thumbnail and progress webhook |
| `06-voiceover-bgm-ducking.json` | Voiceover over ducked background music |
| `07-batch-jobs.json` | Batch rendering with per-job overrides |

Import a template from the n8n canvas (**Import from File**), replace the example
image/audio/logo URLs, and run it. Templates use the same parameter names as the
node and never contain real keys.

## Transition effects

| Effect      | Description                       |
| ----------- | --------------------------------- |
| `none`      | Hard cut                          |
| `fade`      | Crossfade                         |
| `slide-left`/`slide-right`/`slide-up`/`slide-down` | Directional slide |
| `dissolve`  | Smooth dissolve                   |
| `zoom-in`/`zoom-out` | Zoom into/out of the next image |
| `wipe-left`/`wipe-right`/`wipe-up`/`wipe-down` | Directional wipe |
| `rotate-clockwise`/`rotate-counterclockwise` | Rotation |

## Supported formats

- Images in: JPEG, PNG, WebP, GIF, BMP, TIFF
- Audio in: MP3, WAV, AAC, OGG, M4A
- Video out: MP4 (H.264/H.265), WebM

## Troubleshooting

**FFmpeg not found.** The node installs it automatically. Otherwise:
`brew install ffmpeg` (macOS), `apt-get install ffmpeg` (Debian/Ubuntu),
`choco install ffmpeg` (Windows).

**Render fails.** Set `logLevel` to `detailed`. Common causes: invalid URLs,
corrupted input files, missing audio, insufficient disk space. Errors include the
FFmpeg stderr tail.

**Duration rejected.** Renders shorter than 3s or longer than 60s fail by
default; adjust `minDuration` / `maxDuration`.

**Memory issues on long videos.** Lower the resolution or quality, or use
`previewMode` while tuning.

## Development

```bash
npm install
npm test              # Jest suite (unit + integration + E2E when FFmpeg exists)
npm run test:coverage
npm run lint
npm run check:strings
npm run check:i18n
npm run build         # generate translations, compile, package
```

Tests cover caption parsing, crop filters, audio mixing/ducking, retry logic,
input parsing, validation, progress reporting, command assembly and the node's
`execute()` flow, plus a real FFmpeg render test on generated fixtures (skipped
when FFmpeg is unavailable).

## Contributing

Contributions are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md) and
[CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) first. For security issues, follow
[SECURITY.md](SECURITY.md) instead of opening a public issue.

## Changelog

See [CHANGELOG.md](CHANGELOG.md) and [UPGRADE.md](UPGRADE.md) for migration notes.

## License

MIT - see [LICENSE](LICENSE).

## Support

- GitHub Issues: https://github.com/hungpt99-dev/n8n-nodes-video-maker/issues
- n8n Community Forum: https://community.n8n.io/
