# Video Maker node (v1.0.4) — verified issues and minimal patch

Source checked:
`https://github.com/hungpt99-dev/n8n-nodes-video-maker` (v1.0.4),
file `nodes/VideoMaker/VideoMaker.node.ts`; the same command shape is in the npm
1.0.5 build output.

## What the node accepts

The node description includes `imageUrls`, `audioSource`/`audioUrl`,
`outputFormat`, `resolution`/`customWidth`/`customHeight`, `quality`, `fps`,
`defaultImageDuration`, `defaultTransition`, `transitionDuration`,
`kenBurnsEnabled`/`kenBurnsZoom`, watermark fields (including `watermarkMargin`),
and text-overlay fields. The workflow mapping in `n8n/README.md` uses these names.

## Verified problems

I reproduced the FFmpeg command from the node standalone (2 JPEG inputs, 1080×1920,
30 fps, medium quality, no audio):

1. **The output is never mapped.** The command ends with the filter graph producing
   `[vtemp]` but has no `-map "[vtemp]"` and no output video mapping. FFmpeg fails:

   ```
   Filter 'concat:out:v0' has output 0 (vtemp) unconnected
   Error binding filtergraph inputs/outputs: Invalid argument
   ```

   The node catches this and returns `{ success: false, error }`, so the workflow
   must check that flag; otherwise it may continue as if the render succeeded.

2. **No looping/duration.** Each image input is a single frame. Even after adding
   `-map "[vtemp]"`, the 2-image test produced a **0.0667 s** clip (two frames at
   30 fps), because `defaultImageDuration` is read but not used.

3. **Transitions and Ken Burns are not wired.** `defaultTransition`,
   `transitionDuration`, `kenBurnsEnabled`, and `kenBurnsZoom` are read into the
   options object but never used in the FFmpeg command. The UI exposes them, but
   v1.0.4 will not apply crossfades/dissolves or zoom/pan.

4. **No 1:1/16:9 preset.** The built-in `RESOLUTION_PRESETS` only has 720p, 1080p,
   and vertical-9-16 (and custom). The frontend's workflow mapping therefore sends
   `resolution: "custom"` with 1080×1080 or 1920×1080 for those ratios.

## Minimal patch for durations + output mapping

In `nodes/VideoMaker/VideoMaker.node.ts`:

```ts
// before
const inputArgs = imagePaths.map((p) => `-i "${p}"`).join(' ');

// after: loop each still image for the configured per-image duration
const inputArgs = imagePaths
  .map((p) => `-loop 1 -t ${options.defaultImageDuration} -i "${p}"`)
  .join(' ');
```

```ts
// before
const cmd = `ffmpeg ${inputArgs}${audioArg} -filter_complex "${filterParts.join(';')}" -c:v ${codec} ...`;

// after: map the concat result (keep the rest of the command unchanged)
const cmd = `ffmpeg ${inputArgs}${audioArg} -filter_complex "${filterParts.join(';')}" -map "[vtemp]" -c:v ${codec} ...`;
```

Verified standalone:

| Command | Output duration |
|---|---|
| Node command as written | FFmpeg error (no output file) |
| + `-map "[vtemp]"`, no loop | 0.0667 s (2 frames) |
| + `-loop 1 -t 3` per image + `-map "[vtemp]"` | 6.000 s (2 images × 3 s) |

Notes:

- With audio longer than `imageCount * defaultImageDuration`, the audio can outlast
  the video. The node's "match audio length" mode is not implemented; set the
  duration so the video covers the audio, or implement `-shortest`/audio trimming
  intentionally.
- This patch fixes duration and output mapping only. It does **not** add xfade
  transitions or zoompan Ken Burns. Those require a real filter-graph rewrite
  (e.g. `xfade` chains with offsets, `zoompan`/`scale` + crop per image). The
  checkboxes in the admin UI will have no visible effect until that exists.
- If your n8n already runs a fixed/newer build, do not apply this patch blindly;
  check whether `[vtemp]` is mapped and whether durations are used.

## Workflow safety checklist

- After the Video Maker node, branch on `$json.success === true`; on false, mark
  the task failed with `$json.error`.
- Upload the binary output to a public URL before calling the admin
  `/api/task/{id}/complete` or storing it as `videoUrl`.
- The status webhook must read a store and must not re-run the node.
- 1:1/16:9 must be sent as `custom` + dimensions (or patch the presets).
