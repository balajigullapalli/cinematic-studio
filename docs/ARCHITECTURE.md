# Architecture

Cinematic Studio is plain HTML, CSS and JavaScript, made of classic scripts that share one global scope. It has no framework and no bundler. The files load in numbered order, and the number shows the layer each file belongs to.

| File | Role |
|---|---|
| `01-core.js` | Project model `P`, media registry `M`, UI state `S`, `mkClip`, undo (`snap`/`undo`/`redo`), events, IndexedDB autosave |
| `02-engine.js` | WebGL colour engine: grade, looks, LUT and built-in effects in one shader |
| `03-render.js` | `renderFrame(t)` composites tracks bottom-up; `drawClipLayer` handles fit, crop, transform, Ken Burns (incl. subject push and 3D depth), masks and the effect stack |
| `04-transitions.js` | Transition registry `TRANS`, categories, `runTrans` (easing, subject points, masks) |
| `04b-transitions-gl.js` | `TGL`: WebGL shader transitions, GPU gaussian blur, single-image filter shaders, LUT textures |
| `04c-transitions-more.js` | Further transitions covering the full brief |
| `04d-effects-stack.js` | Per-clip ordered effect stack (`c.stack`) and its inspector UI |
| `05-render-text.js` | Titles, captions, decorations and stickers/shapes |
| `06-playback.js`, `06b-audio-tools.js` | Web Audio playback graph (shared with export), ducking, SFX synthesis, normalise, noise reduction, crossfade |
| `07-timeline.js` | Canvas timeline: tracks, trims, snapping, markers, beat markers |
| `09`–`12b` | Library panels, help, inspector, interaction, transition picker and tools |
| `13`, `14`, `14b` | Music analysis (beats, drops), scene analysis, local subject segmentation |
| `15`–`17b` | Suggestions, assistant, Auto Cinematic, wizard, academy, captions and packs |
| `19-export.js` + `lib/mp4.js`, `lib/zip.js` | Offline WebCodecs export, MP4 muxer, ZIP writer |
| `20`, `20b` | Proxies; projects (packages, OTIO/EDL, recovery, history) |
| `21`, `22` | Events and keyboard; init |

## Non-destructive model

- Source files are kept as the original `Blob` in IndexedDB and are never re-encoded.
- Each clip stores only instructions: in-point, duration, speed, transform, grade, effect stack, Ken Burns, transition and audio settings.
- Preview and export both run the same `renderFrame` path. Export seeks every video to the exact frame time and renders at full resolution from the originals, so there is no quality loss from proxies or from the preview size.

## Transitions

A transition belongs to the *incoming* clip as `c.trans = {type, dur, int, dir, ease}`. It plays over `[c.start, c.start + dur]` using the previous clip's tail footage. When the tail runs out:

- In Overwrite mode, the last frame holds and nothing moves.
- In Ripple mode, `fitPlan()` trims the outgoing clip and shifts later clips, after showing a preview of the changes.

## Export

- `startExport()` renders frame by frame on an offline canvas.
- Frames go to WebCodecs `VideoEncoder` (H.264, H.265 or VP9, with the level chosen from resolution and frame rate).
- Audio is mixed in an `OfflineAudioContext` built from the same chains as playback, then encoded with `AudioEncoder` (AAC, or Opus if AAC is unavailable).
- The custom muxer in `lib/mp4.js` writes the MP4.
- The lossless master is a PNG sequence + WAV in a store-only ZIP.
- If WebCodecs is unavailable, the browser falls back to `MediaRecorder`.
