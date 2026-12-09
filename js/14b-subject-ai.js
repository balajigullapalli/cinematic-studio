'use strict';
/* ---------- Subject AI: U²-Net (u2netp) salient-object cut-out, run locally with onnxruntime-web ---------- */
const Seg = (() => {
  const SZ = 320;
  let session = null, loading = null, failed = false, busy = Promise.resolve();
  const listeners = new Set();
  const state = { status: 'idle', msg: '' };
  const set = (status, msg = '') => { state.status = status; state.msg = msg; listeners.forEach(f => f(state)); };
  async function init() {
    if (session) return session; if (failed) return null; if (loading) return loading;
    loading = (async () => {
      try {
        set('loading', 'Loading subject AI…');
        if (typeof ort === 'undefined') {
          await new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'ai/ort.wasm.min.js'; s.onload = res; s.onerror = () => rej(new Error('runtime missing')); document.head.appendChild(s); });
        }
        ort.env.wasm.numThreads = 1;
        ort.env.wasm.wasmPaths = { mjs: new URL('ai/ort-wasm-simd-threaded.mjs', location.href).href, wasm: new URL('ai/ort-wasm-simd-threaded.wasm', location.href).href };
        if (!self.U2NETP_B64) await new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'ai/u2netp-model.js'; s.onload = res; s.onerror = () => rej(new Error('model missing')); document.head.appendChild(s); });
        const bin = atob(self.U2NETP_B64), buf = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i); self.U2NETP_B64 = null;
        session = await ort.InferenceSession.create(buf, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
        set('ready', 'Subject AI ready');
        return session;
      } catch (e) { failed = true; set('off', 'Subject AI unavailable — using subject position only'); console.warn(e); return null; }
    })();
    return loading;
  }
  /* raw 320×320 probability map for any drawable */
  async function infer(src, sw, sh) {
    const s = await init(); if (!s) return null;
    const c = new OffscreenCanvas(SZ, SZ), x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(src, 0, 0, SZ, SZ);
    const d = x.getImageData(0, 0, SZ, SZ).data, inp = new Float32Array(3 * SZ * SZ);
    const mean = [.485, .456, .406], std = [.229, .224, .225];
    for (let i = 0; i < SZ * SZ; i++) for (let k = 0; k < 3; k++) inp[k * SZ * SZ + i] = (d[i * 4 + k] / 255 - mean[k]) / std[k];
    const out = await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', inp, [1, 3, SZ, SZ]) });
    const m = out[s.outputNames[0]].data;
    let mn = 1e9, mx = -1e9; for (let i = 0; i < m.length; i++) { if (m[i] < mn) mn = m[i]; if (m[i] > mx) mx = m[i]; }
    const prob = new Float32Array(SZ * SZ); const k = 1 / Math.max(1e-6, mx - mn);
    for (let i = 0; i < prob.length; i++) prob[i] = (m[i] - mn) * k;
    return prob;
  }
  /* probability map -> alpha canvas at the photo's aspect, edges tightened */
  function toCanvas(prob, sw, sh, long = 1024) {
    const k = long / Math.max(sw, sh), W = Math.max(8, Math.round(sw * k)), H = Math.max(8, Math.round(sh * k));
    const small = new OffscreenCanvas(SZ, SZ), sx = small.getContext('2d'); const id = sx.createImageData(SZ, SZ);
    for (let i = 0; i < SZ * SZ; i++) { id.data[i * 4] = id.data[i * 4 + 1] = id.data[i * 4 + 2] = 255; id.data[i * 4 + 3] = prob[i] * 255; }
    sx.putImageData(id, 0, 0);
    const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d', { willReadFrequently: true });
    x.imageSmoothingQuality = 'high'; x.drawImage(small, 0, 0, W, H);
    const big = x.getImageData(0, 0, W, H), a = big.data;
    for (let i = 3; i < a.length; i += 4) { const v = a[i] / 255; a[i] = 255 / (1 + Math.exp(-14 * (v - .5))); } // crisp but soft edge
    x.putImageData(big, 0, 0);
    return c;
  }
  function boxOf(prob) { // subject box + centroid from the mask
    let sw = 0, cx = 0, cy = 0, x0 = SZ, y0 = SZ, x1 = 0, y1 = 0;
    for (let y = 0; y < SZ; y++) for (let x = 0; x < SZ; x++) { const v = prob[y * SZ + x]; if (v > .5) { sw += v; cx += v * x; cy += v * y; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
    if (sw < SZ * SZ * .004) return null;
    return { x: (cx / sw + .5) / SZ, y: (cy / sw + .5) / SZ, w: (x1 - x0 + 1) / SZ, h: (y1 - y0 + 1) / SZ, area: sw / (SZ * SZ) };
  }
  /* queue so inference never overlaps */
  function queue(fn) { const p = busy.then(fn, fn); busy = p.catch(() => { }); return p; }
  async function forImage(m) {
    return queue(async () => {
      const prob = await infer(m.el, m.w, m.h); if (!prob) return false;
      const b = boxOf(prob);
      if (!b || b.area > .85) { m.subjMask = null; m.subjDone = true; return true; } // no clear subject: leave it
      m.subjMask = toCanvas(prob, m.w, m.h); m.subjDone = true;
      if (!m.subject || m.subject.src !== 'user') {
        // the subject point sits a little above the mask's centre of mass (faces, heads)
        m.subject = { box: b, x: b.x, y: Math.max(b.y - b.h * .18, b.y - .15), w: b.w, h: b.h, src: 'ai' };
      }
      return true;
    });
  }
  /* video: masks at 4 per second, computed lazily */
  const STEP = .25;
  const key = t => Math.round(t / STEP) * STEP;
  async function forVideoTime(m, t, el) {
    m.masks = m.masks || new Map(); const k = key(t);
    if (m.masks.has(k)) return m.masks.get(k);
    return queue(async () => {
      if (m.masks.has(k)) return m.masks.get(k);
      if (Math.abs(el.currentTime - t) > .2) return null; // the frame moved on
      const prob = await infer(el, m.w, m.h); if (!prob) return null;
      const c = toCanvas(prob, m.w, m.h, 512); m.masks.set(k, c); return c;
    });
  }
  function videoMaskNear(m, t) { if (!m.masks || !m.masks.size) return null; const k = key(t); if (m.masks.has(k)) return m.masks.get(k); let best = null, bd = 1e9; for (const [kk, c] of m.masks) { const d = Math.abs(kk - t); if (d < bd) { bd = d; best = c; } } return bd < 1.2 ? best : null; }
  return { init, forImage, forVideoTime, videoMaskNear, state, on: f => listeners.add(f), key };
})();
