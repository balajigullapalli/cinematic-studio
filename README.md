# Cinematic Studio

An AI-assisted cinematic video editor that runs entirely in your browser. There is no build step, no server, no account, no paid API and no cloud upload. Your media never leaves your machine.

## Highlights

- **140 transitions**, placed per clip boundary. Every one draws real frames in preview and export: GPU shaders for the distortion, blur and lens types, Canvas 2D for the rest. The library is searchable and has categories, live thumbnails, favourites, presets, easing, direction and intensity, and duration set with a slider or a number. You can preview, replace, duplicate to the next cut, copy and paste, apply to selected cuts or to all cuts, and drag a transition onto a clip.
- **Ripple / Overwrite modes.** When a transition needs more footage than a clip has, Overwrite holds the last frame and nothing moves. Ripple trims the clip and closes the gap, and shows you the timeline changes before applying them. No media is ever deleted.
- **Auto Cinematic** has three modes: Auto, Smart Recommendations and Manual. It also has three intensities: Subtle, Balanced and Dramatic.
  - It analyses each clip's exposure, contrast, colour palette, warmth, composition, main subject, scene type (landscape, portrait, architecture, people, nature, urban, night), motion and in-video scene cuts. It also analyses the beats and drops in your music.
  - From that it sets the grade and look, grain, vignette and sharpening, photo motion, transitions and beat-length shots.
  - It is restrained by design: only some cuts get a transition.
- **Subject AI, local and free.** U²-Net via ONNX Runtime Web powers "push to subject", "3D depth" photo motion (the subject pops out of the background) and subject-aware transitions.
- **Effect stack.** 19 GPU effects, including LUT (.cube), glow, sharpen, grain, halftone, edge glow and RGB split. Each one can be reordered, switched on or off, duplicated, removed, mixed and compared before and after. They sit on top of the built-in grade, looks, VHS, glitch, light leaks, flares and motion blur.
- **Export at source quality.**
  - Offline, frame-accurate rendering from your original files with WebCodecs.
  - Codecs: H.264, H.265 and VP9 MP4, plus a lossless PNG-sequence + WAV master.
  - Resolutions: 1080p, 1440p, 4K or the source's own size. Frame rates: 24, 25, 30, 50 or 60 fps. Bitrate and quality controls.
  - Presets: YouTube 1080p and 4K, Shorts, Reels, Instagram post, Cinematic HQ and Custom. The export dialog shows the estimated file size.
- **Audio.**
  - Multiple tracks, waveforms, fades and crossfades, volume keyframes, ducking under voice, normalise and local spectral noise reduction.
  - Beat detection with beat, drop and build markers on the timeline.
  - 12 sound effects synthesized in the browser, so there are no licences to worry about.
- **Motion graphics.** Animated titles (17 animations), gradient, glow and 3D text, lower thirds, kinetic typography, captions with SRT/VTT import and export (or typed from a script), intro and outro packs, and animated shapes and icons.
- **Projects.**
  - Autosave, recovery snapshots, edit history and undo/redo.
  - Save as `.cinematic.json`, or as a self-contained `.cinematic.zip` package that includes the original media.
  - Export the timeline as OpenTimelineIO (`.otio`, which can be imported) or as a CMX3600 EDL.
  - Change the film's length, and compare preview quality with export quality.

## Run it

Serve the folder locally. Subject AI and some codecs need http://, not file://.

```bash
python3 -m http.server 8000      # then open http://localhost:8000
```

Use Chrome or Edge for full WebCodecs export (H.264/H.265). Other browsers fall back to real-time recording.

## Keyboard

| Key | Action |
|---|---|
| Space | Play / pause |
| ← / → | Previous / next frame |
| S | Split |
| M | Add marker |
| T | Transition picker |
| Shift+A | Auto Cinematic |
| Ctrl+Z / Ctrl+Shift+Z | Undo / redo |
| Ctrl+Shift+C / Ctrl+Shift+V | Copy / paste a transition |
| Ctrl+O | Open a project |
| Ctrl+Shift+S | Save the project file |
| Ctrl+Shift+H | Edit history |
| ? | Show every shortcut |

## Docs

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): how the editor is built
- [docs/TESTING.md](docs/TESTING.md) — the 17-scenario test and its results
- [docs/LIBRARIES.md](docs/LIBRARIES.md): which open-source technologies were evaluated, which were chosen and why
- [docs/TESTING.md](docs/TESTING.md): the 17-scenario end-to-end test and its results

## Licence notes

Everything bundled is free and open source and allows commercial use:

- ONNX Runtime Web: MIT
- U²-Net-p: Apache-2.0
- Fonts: Google Fonts, OFL
