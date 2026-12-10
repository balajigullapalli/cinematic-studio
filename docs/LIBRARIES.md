# Libraries evaluated

The brief asked for free, commercially usable open source, with no paid APIs, subscriptions or mandatory cloud services, and no needless dependencies.

| Technology | Licence | Decision | Why |
|---|---|---|---|
| **WebCodecs** (browser API) | — | **Used** for export | Hardware H.264/H.265/VP9 encoding at full resolution, frame-accurate, no download. Chrome/Edge; others fall back to MediaRecorder. |
| **Web Audio API** | — | **Used** | Playback, offline mixdown, SFX synthesis, analysis. |
| **WebGL** | — | **Used** | Grade engine, 14 shader transitions, effect stack, LUTs. |
| **ONNX Runtime Web** | MIT | **Used** (lazy-loaded, local files in `ai/`) | Runs U²-Net-p subject segmentation on-device; WASM works everywhere. |
| **U²-Net-p** model | Apache-2.0 | **Used** | 4.7 MB, good salient-object masks for depth motion and subject transitions. |
| **OpenTimelineIO** (format) | Apache-2.0 | **Format supported** (export + import) | Interchange with Resolve, Kdenlive and other editors. The JSON schema is written directly, so the Python library isn't needed. |
| FFmpeg.wasm | LGPL/GPL core | Not used | Around 30 MB, single-threaded without COOP/COEP headers, several times slower than WebCodecs; GPL builds complicate commercial use. Kept as a possible future fallback for exotic codecs. |
| FFmpeg (native), GStreamer | LGPL/GPL | Not used | Need a server or desktop install, which breaks the "runs in the browser, no cloud" goal. |
| Remotion | Custom (paid for companies of 4+) | Not used | Its licence isn't free for commercial teams, and it renders through React/Node. |
| React timeline libraries | Various | Not used | The existing canvas timeline already does multi-track, trimming, snapping and markers; adding React would mean rewriting working code. |
| GSAP | Free "no-charge" licence (Webflow) | Not used | Not OSI open source; own easing functions cover the need. |
| Motion (Framer Motion) | MIT | Not used | DOM/React animation; this editor's rendering is canvas-based. |
| Three.js | MIT | Not needed | 3D transitions (orbit, flip, cube, page turn) are done with small shaders and 2D transforms, avoiding ~600 KB. |
| PixiJS | MIT | Not needed | Raw WebGL already in place; it would duplicate the engine. |
| Lottie (lottie-web) | MIT | Candidate | Good for importing After Effects animations as overlays; not needed for the built-in titles yet. |
| SVG filters | — | Not used for video | Too slow per frame at 4K; WebGL instead. |
| Tone.js | MIT | Not used | Plain Web Audio was enough for synthesis and scheduling. |
| MediaPipe | Apache-2.0 | Candidate | Face/pose would improve "people" detection; models download from Google's CDN by default (can be self-hosted). |
| OpenCV.js | Apache-2.0 | Not used | ~8 MB; the analysis needed (histograms, edges, saliency) is a few hundred lines of JS. |
| Transformers.js | Apache-2.0 | Candidate | Whisper captions would be ideal, but the models are 40–150 MB downloaded from Hugging Face; left optional for a future update. |
| OpenColorIO | BSD-3 | Not used | C++ library. `.cube` LUTs (the format OCIO bakes to) are supported directly. |
