# Workflow templates

Ready-to-import n8n workflow templates for the Video Maker node. Import them
from the n8n canvas with **Import from File**, then replace the example URLs.

| Template                      | Trigger  | Main nodes                                            | Credentials             | Use case                                                        |
| ----------------------------- | -------- | ----------------------------------------------------- | ----------------------- | --------------------------------------------------------------- |
| `01-basic-url-slideshow.json` | Manual   | Manual Trigger → Video Maker → Write Binary File      | None                    | Smallest working example: URL images + URL audio at 1080p        |
| `02-binary-images-audio.json` | Manual   | Manual Trigger → Video Maker → Write Binary File      | None                    | Binary images/audio from a previous node, 9:16 vertical, H.265   |
| `03-ken-burns-watermark.json`  | Manual   | Manual Trigger → Video Maker → Write Binary File      | None                    | Ken Burns motion, dissolve, watermark and per-image text         |
| `04-social-reel-9x16.json`     | Manual   | Manual Trigger → Video Maker → Write Binary File      | None                    | Vertical social reel with typewriter text animation              |
| `05-captions-thumbnail-progress.json` | Manual | Manual Trigger → Video Maker → Write Binary File | None              | Burned-in captions, JPEG thumbnail and progress webhook          |
| `06-voiceover-bgm-ducking.json` | Manual  | Manual Trigger → Video Maker → Write Binary File      | None                    | Voiceover mixed over background music with automatic ducking     |
| `07-batch-jobs.json`           | Manual   | Manual Trigger → Video Maker → Write Binary File      | None                    | Batch mode: several videos in one execution via `jobs`           |

## Notes

- The templates contain **placeholder URLs only** (`https://example.com/...`).
  Never commit real API keys or tokens; configure credentials in n8n's
  credential store.
- Every template uses the node type `n8n-nodes-video-maker.videoMaker` and
  `typeVersion: 1`.
- `test/workflows.test.ts` validates that each template is importable, wired,
  and only uses parameters that exist on the node.

## Suggested next steps

Swap the Manual Trigger for a Schedule Trigger, replace the static URLs with
an HTTP Request or Google Sheets node, and send the output to Google Drive, S3
or Supabase Storage instead of writing a local file.
