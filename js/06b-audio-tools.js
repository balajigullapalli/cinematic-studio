'use strict';
/* ---------- audio tools: free synthesized SFX library, normalise, spectral noise reduction, crossfades, ducking ---------- */
/* SFX are synthesized locally with an OfflineAudioContext — no samples, no licences, no network. */
const SFXLIB = {
  whoosh: { n: 'Whoosh', d: .9, f(x, o) { const n = noiseSrc(x, o.d); const bp = x.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.2; bp.frequency.setValueAtTime(300, 0); bp.frequency.exponentialRampToValueAtTime(4200, o.d * .55); bp.frequency.exponentialRampToValueAtTime(600, o.d); const g = env(x, [[0, 0], [o.d * .5, 1], [o.d, 0]]); n.connect(bp).connect(g).connect(x.destination); n.start(); } },
  swooshRev: { n: 'Reverse swoosh', d: 1.2, f(x, o) { const n = noiseSrc(x, o.d); const bp = x.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 2; bp.frequency.setValueAtTime(400, 0); bp.frequency.exponentialRampToValueAtTime(6000, o.d * .95); const g = env(x, [[0, 0], [o.d * .92, 1], [o.d, 0]], 'exp'); n.connect(bp).connect(g).connect(x.destination); n.start(); } },
  riser: { n: 'Riser (build-up)', d: 3, f(x, o) { const os = x.createOscillator(); os.type = 'sawtooth'; os.frequency.setValueAtTime(110, 0); os.frequency.exponentialRampToValueAtTime(880, o.d); const lp = x.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(400, 0); lp.frequency.exponentialRampToValueAtTime(8000, o.d); const n = noiseSrc(x, o.d), ng = x.createGain(); ng.gain.value = .35; n.connect(ng).connect(lp); os.connect(lp); const g = env(x, [[0, 0], [o.d * .97, .7], [o.d, 0]], 'exp'); lp.connect(g).connect(x.destination); os.start(); n.start(); os.stop(o.d); } },
  impact: { n: 'Cinematic impact', d: 2.4, f(x, o) { const os = x.createOscillator(); os.frequency.setValueAtTime(90, 0); os.frequency.exponentialRampToValueAtTime(32, .6); const g = env(x, [[0, 1], [2.3, 0]], 'exp'); os.connect(g).connect(x.destination); os.start(); os.stop(o.d); const n = noiseSrc(x, .4), lp = x.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1800; const ng = env(x, [[0, .9], [.35, 0]], 'exp'); n.connect(lp).connect(ng).connect(x.destination); n.start(); } },
  boom: { n: 'Sub boom', d: 2, f(x, o) { const os = x.createOscillator(); os.frequency.setValueAtTime(60, 0); os.frequency.exponentialRampToValueAtTime(28, 1.8); const g = env(x, [[0, 0], [.02, 1], [1.9, 0]], 'exp'); os.connect(g).connect(x.destination); os.start(); os.stop(o.d); } },
  hit: { n: 'Punch hit', d: .5, f(x, o) { const os = x.createOscillator(); os.frequency.setValueAtTime(160, 0); os.frequency.exponentialRampToValueAtTime(50, .15); const g = env(x, [[0, 1], [.45, 0]], 'exp'); os.connect(g).connect(x.destination); os.start(); os.stop(.5); const n = noiseSrc(x, .08), hp = x.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2000; const ng = env(x, [[0, .6], [.08, 0]]); n.connect(hp).connect(ng).connect(x.destination); n.start(); } },
  shutter: { n: 'Camera shutter', d: .35, f(x) { for (const t0 of [0, .11]) { const n = noiseSrc(x, .05, t0), bp = x.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 3500; bp.Q.value = 3; const g = env(x, [[t0, 0], [t0 + .003, 1], [t0 + .045, 0]]); n.connect(bp).connect(g).connect(x.destination); n.start(t0); } } },
  click: { n: 'UI click', d: .12, f(x) { const os = x.createOscillator(); os.type = 'square'; os.frequency.value = 2200; const g = env(x, [[0, .5], [.03, 0]], 'exp'); os.connect(g).connect(x.destination); os.start(); os.stop(.1); } },
  pop: { n: 'Pop', d: .25, f(x) { const os = x.createOscillator(); os.frequency.setValueAtTime(400, 0); os.frequency.exponentialRampToValueAtTime(1200, .06); const g = env(x, [[0, 0], [.005, .8], [.2, 0]], 'exp'); os.connect(g).connect(x.destination); os.start(); os.stop(.25); } },
  ding: { n: 'Ding', d: 1.5, f(x) { for (const [f, a] of [[1320, .5], [2640, .18], [3960, .08]]) { const os = x.createOscillator(); os.frequency.value = f; const g = env(x, [[0, 0], [.005, a], [1.45, 0]], 'exp'); os.connect(g).connect(x.destination); os.start(); os.stop(1.5); } } },
  glitchSfx: { n: 'Glitch', d: .6, f(x, o) { const r = mulberry(4); for (let i = 0; i < 9; i++) { const t0 = r() * .5, d = .02 + r() * .05, os = x.createOscillator(); os.type = 'square'; os.frequency.value = 80 + r() * 2400; const g = env(x, [[t0, 0], [t0 + .002, .25], [t0 + d, 0]]); os.connect(g).connect(x.destination); os.start(t0); os.stop(t0 + d + .01); } } },
  tape: { n: 'Tape stop', d: 1.2, f(x) { const os = x.createOscillator(); os.type = 'triangle'; os.frequency.setValueAtTime(330, 0); os.frequency.exponentialRampToValueAtTime(30, 1.1); const g = env(x, [[0, .5], [1.15, 0]]); os.connect(g).connect(x.destination); os.start(); os.stop(1.2); } },
};
function noiseSrc(x, d, t0 = 0) { const b = x.createBuffer(1, Math.ceil(x.sampleRate * (d + .05)), x.sampleRate), ch = b.getChannelData(0); for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1; const s = x.createBufferSource(); s.buffer = b; return s; }
function env(x, pts, kind) { const g = x.createGain(), p = g.gain; p.setValueAtTime(Math.max(kind === 'exp' ? 1e-4 : 0, pts[0][1]), pts[0][0]); for (let i = 1; i < pts.length; i++) { const [t, v] = pts[i]; if (kind === 'exp') p.exponentialRampToValueAtTime(Math.max(1e-4, v), t); else p.linearRampToValueAtTime(v, t); } return g; }
async function renderSfx(k) { const D = SFXLIB[k], sr = 48000, x = new OfflineAudioContext(2, Math.ceil(sr * D.d), sr); D.f(x, { d: D.d }); const buf = await x.startRendering(); return new Blob([wavFromBuffer(buf)], { type: 'audio/wav' }); }
async function addSfx(k, at = S.time) {
  const blob = await renderSfx(k), name = `SFX ${SFXLIB[k].n}.wav`; const before = new Set(Object.keys(M));
  await importFiles([new File([blob], name, { type: 'audio/wav' })]);
  const m = Object.values(M).find(q => !before.has(q.id) && q.name === name); if (!m) return;
  snap(); const tr = freeAudioTrack(at, SFXLIB[k].d); const c = mkClip({ track: tr, kind: 'audio', media: m.id, start: Math.max(0, at), dur: SFXLIB[k].d, name: SFXLIB[k].n }); P.clips.push(c); S.sel = new Set([c.id]); changed(); toast(`${SFXLIB[k].n} added at ${fmtT(at)}.`);
}
function freeAudioTrack(t, d) { for (const tr of P.tracks.filter(q => q.kind === 'audio')) if (!tr.locked && !P.clips.some(c => c.track === tr.id && c.start < t + d && clipEnd(c) > t)) return tr.id; return addTrackSilent('audio'); }

/* ---------- normalise ---------- */
function measureClip(c) { const m = M[c.media]; if (!m || !m.buf) return null; const b = m.buf, sr = b.sampleRate, i0 = Math.floor((c.in || 0) * sr), i1 = Math.min(b.length, Math.floor(((c.in || 0) + srcSpan(c)) * sr)); let pk = 0, ss = 0, n = 0;
  for (let ch = 0; ch < b.numberOfChannels; ch++) { const d = b.getChannelData(ch); for (let i = i0; i < i1; i += 2) { const v = Math.abs(d[i]); if (v > pk) pk = v; ss += d[i] * d[i]; n++; } } return { peak: pk, rms: Math.sqrt(ss / Math.max(1, n)) }; }
function normalizeSel(target = 'voice') {
  const cs = selClips().filter(c => M[c.media] && M[c.media].buf); if (!cs.length) return toast('Select audio or video clips with sound.'); snap(); const out = [];
  for (const c of cs) { const s = measureClip(c); if (!s || s.peak < 1e-4) continue; const tr = target === 'music' ? .1 : .16; // RMS target ≈ -20 / -16 dBFS
    let g = Math.min(tr / Math.max(1e-4, s.rms), .95 / s.peak); g = clamp(g, .05, 4); c.audio.vol = +g.toFixed(3); out.push(`${(20 * Math.log10(g)).toFixed(1)} dB`); }
  changed(); toast(`Normalised ${out.length} clip${out.length === 1 ? '' : 's'} (${out.join(', ')}). Peaks stay below -0.5 dBFS.`, 4500);
}
/* ---------- spectral noise reduction (local STFT spectral gate) ---------- */
function fftIn(re, im) { const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]];[im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) { const a = -2 * Math.PI / len, wr = Math.cos(a), wi = Math.sin(a); for (let i = 0; i < n; i += len) { let cr = 1, ci = 0; for (let k = 0; k < len / 2; k++) { const ur = re[i + k], ui = im[i + k], xr = re[i + k + len / 2] * cr - im[i + k + len / 2] * ci, xi = re[i + k + len / 2] * ci + im[i + k + len / 2] * cr; re[i + k] = ur + xr; im[i + k] = ui + xi; re[i + k + len / 2] = ur - xr; im[i + k + len / 2] = ui - xi; const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } } } }
async function denoiseBuffer(b, amt = .7, onP) {
  const N = 2048, H = 512, win = new Float32Array(N); for (let i = 0; i < N; i++) win[i] = .5 - .5 * Math.cos(2 * Math.PI * i / N);
  const out = new AudioBuffer({ numberOfChannels: b.numberOfChannels, length: b.length, sampleRate: b.sampleRate });
  for (let ch = 0; ch < b.numberOfChannels; ch++) {
    const x = b.getChannelData(ch), y = out.getChannelData(ch), frames = Math.max(1, Math.floor((x.length - N) / H) + 1), half = N / 2 + 1;
    const mags = new Float32Array(frames * half), re = new Float64Array(N), im = new Float64Array(N);
    for (let f = 0; f < frames; f++) { for (let i = 0; i < N; i++) { re[i] = (x[f * H + i] || 0) * win[i]; im[i] = 0; } fftIn(re, im); for (let k = 0; k < half; k++) mags[f * half + k] = Math.hypot(re[k], im[k]); if (f % 400 === 0) { onP && onP((ch + f / frames * .4) / b.numberOfChannels); await sleep(0); } }
    const noise = new Float32Array(half), col = new Float32Array(frames); // 15th percentile of each bin = noise floor
    for (let k = 0; k < half; k++) { for (let f = 0; f < frames; f++) col[f] = mags[f * half + k]; const s = Float32Array.from(col).sort(); noise[k] = s[Math.floor(frames * .5)]; }
    const norm = new Float32Array(x.length), prevG = new Float32Array(half).fill(1);
    for (let f = 0; f < frames; f++) { for (let i = 0; i < N; i++) { re[i] = (x[f * H + i] || 0) * win[i]; im[i] = 0; } fftIn(re, im);
      for (let k = 0; k < half; k++) { const m = mags[f * half + k], gt = clamp(1 - amt * 1.6 * noise[k] / (m + 1e-9), .04 + (1 - amt) * .4, 1), g = Math.max(gt, prevG[k] * .6); prevG[k] = g; re[k] *= g; im[k] *= g; if (k && k < N / 2) { re[N - k] = re[k]; im[N - k] = -im[k]; } }
      for (let i = 0; i < N; i++) im[i] = -im[i]; fftIn(re, im); for (let i = 0; i < N; i++) { const v = re[i] / N * win[i]; const j = f * H + i; if (j < y.length) { y[j] += v; norm[j] += win[i] * win[i]; } }
      if (f % 400 === 0) { onP && onP((ch + .4 + f / frames * .6) / b.numberOfChannels); await sleep(0); } }
    for (let i = 0; i < y.length; i++) y[i] = norm[i] > 1e-3 ? y[i] / norm[i] : x[i];
  }
  return out;
}
async function denoiseSel(amt = .7) {
  const c = sel1(), m = c && M[c.media]; if (!m || !m.buf) return toast('Select a clip with sound first.');
  if (m.buf.duration > 900) return toast('Noise reduction works on files up to 15 minutes.');
  toast('Reducing noise locally… this can take a few seconds.', 2500);
  const t0 = performance.now(); const nb = await denoiseBuffer(m.buf, amt, p => { const b = $('#nrProg'); if (b) b.style.width = Math.round(p * 100) + '%'; });
  const blob = new Blob([wavFromBuffer(nb)], { type: 'audio/wav' }), name = m.name.replace(/\.[^.]+$/, '') + ' (denoised).wav', before = new Set(Object.keys(M));
  await importFiles([new File([blob], name, { type: 'audio/wav' })]); const nm = Object.values(M).find(q => !before.has(q.id) && q.name === name); if (!nm) return;
  snap(); if (c.kind === 'audio') { c.media = nm.id; c.name = name; } else { // video: detach denoised sound, mute the original
    const a = mkClip({ track: freeAudioTrack(c.start, c.dur), kind: 'audio', media: nm.id, start: c.start, dur: c.dur, in: c.in, name, speed: c.speed }); a.audio = deep(c.audio); a.audio.denoise = false; c.audio.mute = true; P.clips.push(a); }
  changed(); toast(`Noise reduced in ${((performance.now() - t0) / 1000).toFixed(1)} s. The original file is untouched — Undo switches back.`, 4500);
}
/* ---------- crossfade ---------- */
function crossfadeNext(c, d = 1) {
  if (!c) return; const nx = P.clips.filter(o => o.track === c.track && o !== c && Math.abs(o.start - clipEnd(c)) < .06).sort((a, b) => a.start - b.start)[0];
  if (!nx) return toast('Put the next clip right after this one on the same track, then crossfade.');
  d = Math.min(d, c.dur / 2, nx.dur / 2); snap(); const tr = freeAudioTrack(nx.start - d, nx.dur + d) ;
  const later = P.clips.filter(o => o.track === c.track && o.start >= nx.start - 1e-6 && o !== nx); nx.track = tr; nx.start -= d; for (const o of later) o.start -= d;
  c.audio.fadeOut = d; nx.audio.fadeIn = d; c.audio.xfade = 'eq'; nx.audio.xfade = 'eq'; changed(); toast(`${d.toFixed(1)} s crossfade — the next clip moved to ${tr} so they overlap; later clips shifted left.`, 4500);
}
/* ---------- audio inspector additions ---------- */
function audioToolsPanel(c) {
  const tr = trackById(c.track) || {}; const m = M[c.media]; const st = m && m.buf ? measureClip(c) : null;
  return `${st ? `<p class="small muted">Peak ${(20 * Math.log10(Math.max(1e-5, st.peak * (c.audio.vol || 1)))).toFixed(1)} dBFS · loudness ≈ ${(20 * Math.log10(Math.max(1e-5, st.rms * (c.audio.vol || 1)))).toFixed(1)} dB RMS</p>` : ''}
  <div class="row w"><button class="small" data-aut="norm:voice">Normalise (voice)</button><button class="small" data-aut="norm:music">Normalise (music)</button><button class="small" data-aut="xfade">Crossfade with next</button></div>
  <div class="row w" style="margin-top:6px"><button class="small" data-aut="nr:.5">Noise reduction: light</button><button class="small" data-aut="nr:.8">Strong</button><span class="bar" style="flex:1;height:4px;background:rgba(255,255,255,.08);border-radius:2px;overflow:hidden"><i id="nrProg" style="display:block;height:100%;width:0;background:#6cf"></i></span></div>
  <div class="row w" style="margin-top:8px"><label class="small"><input type="checkbox" data-aut="duck" ${tr.duck ? 'checked' : ''}> Duck track ${esc(tr.id || '')} under voice / dialogue</label></div>
  ${tr.duck ? `<div class="ctl"><label>Duck to</label><input type="range" min="0" max="1" step=".01" value="${tr.duckAmt ?? .3}" data-aut="duckAmt"><span class="small">${Math.round((tr.duckAmt ?? .3) * 100)}%</span><span></span></div>` : ''}
  <p class="small muted">Volume automation: press the ◆ next to Volume at different playhead positions to draw a volume curve.</p>`;
}
function audioToolsWire(root) {
  root.addEventListener('click', e => { const b = e.target.closest('[data-aut]'); if (!b || b.type === 'checkbox' || b.type === 'range') return; const [a, v] = b.dataset.aut.split(':'); const c = sel1();
    if (a === 'norm') normalizeSel(v); else if (a === 'nr') denoiseSel(+v); else if (a === 'xfade') crossfadeNext(c, 1); }, true);
  root.addEventListener('change', e => { const t = e.target; if (!t.dataset || !t.dataset.aut) return; const c = sel1(), tr = c && trackById(c.track); if (!tr) return; e.stopPropagation();
    if (t.dataset.aut === 'duck') { snap(); tr.duck = t.checked; tr.duckAmt = tr.duckAmt ?? .3; changed(); } if (t.dataset.aut === 'duckAmt') { snap(); tr.duckAmt = +t.value; changed(); } }, true);
}

async function previewSfx(k) { const ctx = ensureAC(); if (!ctx) return; const blob = await renderSfx(k); const buf = await ctx.decodeAudioData(await blob.arrayBuffer()); const s = ctx.createBufferSource(); s.buffer = buf; s.connect(ctx.destination); s.start(); }
