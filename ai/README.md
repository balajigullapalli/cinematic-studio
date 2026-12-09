# Local subject AI (free, runs in the browser)

| File | What | Licence |
|---|---|---|
| `ort.wasm.min.js`, `ort-wasm-simd-threaded.mjs`, `ort-wasm-simd-threaded.wasm` | ONNX Runtime Web 1.x (WASM backend) | MIT — Microsoft |
| `u2netp-model.js` | U²-Net-p salient-object model (4.7 MB ONNX, base64-wrapped so it can be served from any static host) | Apache-2.0 — Qin et al., xuebinqin/U-2-Net |

Nothing is uploaded: images are processed on the user's device. The model is loaded lazily the first time
subject detection is needed (Auto Cinematic, “Push to subject”, “3D depth”, subject-aware transitions).
