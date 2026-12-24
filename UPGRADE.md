# Upgrade guide

## 1.0.4 → Unreleased

**No breaking changes.** Every new parameter is optional and defaults to the
old behavior. Existing workflows keep working without edits.

### New capabilities (opt-in)

| Area            | Parameter(s)                                     | Default          |
| --------------- | ------------------------------------------------ | ---------------- |
| Captions        | `captions` (SRT/VTT text), `captionStyle` (JSON) | empty (off)      |
| Crop            | `cropMode`                                       | `none`           |
| Voiceover + BGM | `voiceoverUrl`, `bgmUrl`                         | empty (off)      |
| Ducking         | `duckingEnabled`, `duckingLevel` (dB)             | `true` / `-12`   |
| BGM loop/fade   | `bgmFadeOutSeconds`                              | `1`              |
| Loudness        | `normalizeAudio` (-14 LUFS)                       | `true`           |
| Thumbnail       | `thumbnailEnabled`, `thumbnailTime`              | `true` / `0.5`   |
| Length limits   | `minDuration`, `maxDuration`                     | `3` / `60`       |
| Progress        | `progressWebhookUrl`                             | empty (off)      |
| Preview         | `previewMode`                                    | `false`          |
| Batch           | `jobs` (JSON array)                              | empty (off)      |
| Retry           | `retryCount`, `retryDelay`                       | `0` / `1000`     |
| Per-image data  | `imageItems` (JSON array)                        | empty (off)      |

### Behavior changes to be aware of

- **Thumbnail output is on by default.** The node now returns a second binary
  property, `thumbnail` (JPEG), in addition to `data`. Downstream nodes that
  consume *all* binary properties may see one extra file. Set
  `thumbnailEnabled: false` to restore the old single-output behavior.
- **Audio normalization is on by default** (`normalizeAudio: true`). Output
  loudness is normalized to -14 LUFS, which changes the audio of existing
  renders slightly (usually for the better on social platforms). Disable it to
  keep the raw audio levels.
- **Duration limits are enforced**: renders shorter than 3s or longer than 60s
  are rejected with a localized error. Adjust `minDuration` / `maxDuration` if
  you intentionally produce other lengths.
- **Errors are now `NodeOperationError`** with the item index and localized
  messages. Workflows that matched on the raw error text may need small
  updates.
- Locale files moved to `locales/{en,vi}.json`; the n8n translation files are
  generated at build time from them.

### Migration checklist

1. Upgrade the package (`npm install n8n-nodes-video-maker@latest`).
2. Run one existing workflow and confirm the extra `thumbnail` binary is fine
   for your downstream nodes (or set `thumbnailEnabled` to `false`).
3. If you depend on exact audio levels, set `normalizeAudio` to `false`.
4. If you render clips outside 3-60s, widen `minDuration` / `maxDuration`.
5. Optional: set `N8N_DEFAULT_LOCALE=vi` for a Vietnamese editor UI.

## Admin / platform apps

- Both Next.js apps (`admin/`, `platform/`) gained root error boundaries and
  branded 404 pages; no routes or APIs were removed or renamed.
- All UI strings moved into dictionaries (`admin/lib/i18n/`,
  `platform/lib/i18n/`). Adding a locale still means adding one dictionary
  entry; no component changes.
- No breaking changes to existing admin routes.
