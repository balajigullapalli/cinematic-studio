'use strict';
/* ================= EXPORT ================= */
/* Offline, frame-accurate export: every frame is rendered by the same renderFrame() the preview uses, then encoded
   with WebCodecs and muxed to MP4 (js/lib/mp4.js). Nothing plays in real time, so no frames are dropped at any size.
   A lossless master (PNG sequence + WAV in a ZIP) and the old real-time recorder remain as options. */
const EXPORT_PRESETS = {
  yt1080: { n: 'YouTube 1080p', aspect: '16:9', short: 1080, fps: null, codec: 'h264', q: 'high', ab: 256 },
  yt4k: { n: 'YouTube 4K', aspect: '16:9', short: 2160, fps: null, codec: 'h264', q: 'high', ab: 320 },
  shorts: { n: 'YouTube Shorts', aspect: '9:16', short: 1080, fps: 30, codec: 'h264', q: 'high', ab: 256 },
  reels: { n: 'Instagram Reels', aspect: '9:16', short: 1080, fps: 30, codec: 'h264', q: 'standard', ab: 256 },
  igpost: { n: 'Instagram post', aspect: '4:5', short: 1080, fps: 30, codec: 'h264', q: 'standard', ab: 256 },
  cine: { n: 'Cinematic high quality', aspect: null, short: 'src', fps: null, codec: 'h265', q: 'max', ab: 320 },
  master: { n: 'Lossless master (PNG frames + WAV)', aspect: null, short: 'src', fps: null, codec: 'png', q: 'max', ab: 0 },
};
const QUALITY = { standard: .1, high: .2, max: .4 };           // bits per pixel per frame (H.264 reference)
const CODECS = { h264: 'H.264 (MP4)', h265: 'H.265 / HEVC (MP4)', vp9: 'VP9 (MP4)', png: 'PNG sequence + WAV (ZIP, lossless)', realtime: 'Real-time recorder (fallback)' };
let XO = null, XR = null, ENC_CAN = null;

function sourceShort() { // the sharpest media actually on the timeline, measured on the project's short side
  let best = 0; for (const c of P.clips) { const m = M[c.media]; if (!m || !m.w || !m.h || !isVis(c)) continue; best = Math.max(best, Math.min(m.w, m.h)); }
  return best || Math.min(P.w, P.h);
}
function exportSize(o = XO) {
  let short = o.short === 'src' ? Math.min(sourceShort(), 4320) : +o.short;
  const sc = short / Math.min(P.w, P.h); return { W: Math.round(P.w * sc / 2) * 2, H: Math.round(P.h * sc / 2) * 2, sc };
}
function bitrateFor(o, W, H) {
  if (o.vbManual) return o.vb * 1e6;
  const k = { h264: 1, h265: .65, vp9: .7 }[o.codec] || 1;
  return Math.round(Math.min(240e6, Math.max(4e6, W * H * o.fps * (QUALITY[o.q] || .2) * k)));
}
function avcLevelHex(w, h, fps) {
  const mbs = Math.ceil(w / 16) * Math.ceil(h / 16), rate = mbs * fps;
  const L = [[8192, 245760, '28'], [8704, 522240, '2a'], [22080, 589824, '32'], [36864, 983040, '33'], [36864, 2073600, '34'], [139264, 4177920, '3c'], [139264, 8355840, '3d'], [139264, 16711680, '3e']];
  for (const l of L) if (mbs <= l[0] && rate <= l[1]) return l[2]; return null;
}
async function videoConfig(codec, W, H, fps, br) {
  const tries = [];
  if (codec === 'h264') { const lv = avcLevelHex(W, H, fps); if (lv) tries.push({ codec: 'avc1.6400' + lv, avc: { format: 'avc' } }); }
  if (codec === 'h265') for (const lv of [W * H > 8.9e6 ? 186 : W * H > 2.3e6 ? 153 : 123]) tries.push({ codec: `hvc1.1.6.L${lv}.B0`, hevc: { format: 'hevc' } });
  if (codec === 'vp9') tries.push({ codec: `vp09.00.${W * H > 8.9e6 ? 61 : W * H > 2.3e6 ? 51 : 41}.08` });
  for (const t of tries) for (const hw of ['no-preference', 'prefer-software', 'prefer-hardware']) {
    const cfg = Object.assign({ width: W, height: H, bitrate: br, framerate: fps, hardwareAcceleration: hw, latencyMode: 'quality', bitrateMode: 'variable' }, t);
    try { const r = await VideoEncoder.isConfigSupported(cfg); if (r.supported) return r.config || cfg; } catch (e) { }
  }
  return null;
}
async function audioConfig(kbps) {
  for (const codec of ['mp4a.40.2', 'opus']) { const cfg = { codec, sampleRate: 48000, numberOfChannels: 2, bitrate: kbps * 1000 }; try { const r = await AudioEncoder.isConfigSupported(cfg); if (r.supported) return cfg; } catch (e) { } }
  return null;
}
async function probeCodecs() { // which codecs can this browser encode at the chosen size?
  if (typeof VideoEncoder === 'undefined') return (ENC_CAN = {});
  const { W, H } = exportSize(), fps = XO.fps, out = {};
  for (const c of ['h264', 'h265', 'vp9']) out[c] = !!(await videoConfig(c, W, H, fps, bitrateFor({ ...XO, codec: c }, W, H)));
  out.aac = !!(await AudioEncoder.isConfigSupported({ codec: 'mp4a.40.2', sampleRate: 48000, numberOfChannels: 2, bitrate: 192000 }).then(r => r.supported).catch(() => false));
  return (ENC_CAN = out);
}
function applyExportPreset(k) {
  const p = EXPORT_PRESETS[k]; XO.preset = k; if (!p) return renderExport();
  Object.assign(XO, { short: p.short, codec: p.codec, q: p.q, ab: p.ab || XO.ab, vbManual: false, fps: p.fps || P.fps });
  if (p.codec === 'h265' && ENC_CAN && !ENC_CAN.h265) XO.codec = 'h264';
  renderExport(); probeCodecs().then(renderExport);
}
function openExport() {
  if (!projDur()) return toast('Your timeline is empty — add clips first.');
  XO = XO || { preset: 'yt1080', short: 1080, fps: P.fps, codec: 'h264', q: 'high', vb: 16, vbManual: false, ab: 256, range: 'all' };
  renderExport(); probeCodecs().then(renderExport);
}
function renderExport() {
  const o = XO, { W, H } = exportSize(), d = projDur(), p = EXPORT_PRESETS[o.preset];
  const can = ENC_CAN || {}, offline = typeof VideoEncoder !== 'undefined';
  const br = bitrateFor(o, W, H), mb = o.codec === 'png' ? W * H * 1.6 * o.fps * d / 1e6 : (br + o.ab * 1e3) * d / 8 / 1e6;
  const aspectNote = p && p.aspect && p.aspect !== P.aspect ? `<div class="card2" style="margin-bottom:10px">${esc(p.n)} is ${p.aspect}; your project is ${P.aspect}. Switch the project shape (clips are re-framed to fit, never stretched — you can undo) or keep ${P.aspect}. <button class="small" data-xact="aspect" data-asp="${p.aspect}">Switch project to ${p.aspect}</button></div>` : '';
  const codecOpt = k => `<option value="${k}" ${o.codec === k ? 'selected' : ''} ${k === 'png' || k === 'realtime' || can[k] ? '' : (ENC_CAN ? 'disabled' : '')}>${CODECS[k]}${k !== 'png' && k !== 'realtime' && ENC_CAN && !can[k] ? ' — not available here' : ''}</option>`;
  const src = sourceShort();
  openModal('Export', `<div class="beg">Exports render every frame at full quality — nothing plays in real time, so nothing is dropped. Photos and clips are scaled once from their originals.</div>
  <div class="row w" style="margin-bottom:12px">${Object.entries(EXPORT_PRESETS).map(([k, q]) => `<span class="chip ${o.preset === k ? 'on' : ''}" data-xp="${k}">${q.n}</span>`).join('')}<span class="chip ${o.preset === 'custom' ? 'on' : ''}" data-xp="custom">Custom</span></div>
  ${aspectNote}
  <div class="grid2"><div>
  <div class="ctl" style="grid-template-columns:110px minmax(0,1fr)"><label>Format</label><select data-xo="codec">${['h264', 'h265', 'vp9', 'png', 'realtime'].map(codecOpt).join('')}</select></div>
  <div class="ctl" style="grid-template-columns:110px minmax(0,1fr)"><label>Resolution</label><select data-xo="short">${[['src', `Source (${src}p, sharpest clip)`], [720, '720p'], [1080, '1080p Full HD'], [1440, '1440p (2K)'], [2160, '2160p (4K UHD)']].map(([v, n]) => `<option value="${v}" ${String(o.short) === String(v) ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
  <div class="ctl" style="grid-template-columns:110px minmax(0,1fr)"><label>Frame rate</label><select data-xo="fps">${[24, 25, 30, 50, 60].map(v => `<option ${Math.round(o.fps) == v ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
  <div class="ctl" style="grid-template-columns:110px minmax(0,1fr)"><label>Quality</label><select data-xo="q">${[['standard', 'Standard'], ['high', 'High'], ['max', 'Maximum']].map(([v, n]) => `<option value="${v}" ${o.q === v && !o.vbManual ? 'selected' : ''}>${n}</option>`).join('')}${o.vbManual ? '<option selected>Manual bitrate</option>' : ''}</select></div>
  <div class="ctl" style="grid-template-columns:110px minmax(0,1fr) 70px"><label>Video bitrate</label><input type="range" min="2" max="240" step="1" value="${Math.round(br / 1e6)}" data-xo="vb" ${o.codec === 'png' ? 'disabled' : ''}><span class="small">${Math.round(br / 1e6)} Mbps</span></div>
  <div class="ctl" style="grid-template-columns:110px minmax(0,1fr)"><label>Audio</label><select data-xo="ab">${[128, 192, 256, 320].map(v => `<option ${o.ab == v ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
  <div class="ctl" style="grid-template-columns:110px minmax(0,1fr)"><label>Range</label><select data-xo="range"><option value="all" ${o.range !== 'io' ? 'selected' : ''}>Whole timeline</option><option value="io" ${o.range === 'io' ? 'selected' : ''} ${P.markers.length >= 2 ? '' : 'disabled'}>Between first and last marker</option></select></div></div>
  <div class="card2"><b>Output</b><p style="font-size:20px;font-weight:700;margin:6px 0">${W} × ${H}</p><p class="small">${P.aspect} · ${o.fps} fps · ${esc(CODECS[o.codec] || '')}${o.codec !== 'png' && o.codec !== 'realtime' ? ` · ${can.aac === false ? 'Opus' : 'AAC'} ${o.ab} kbps` : ''}<br>Length ${fmtT(d)} · estimated size <b>${mb < 1024 ? mb.toFixed(1) + ' MB' : (mb / 1024).toFixed(2) + ' GB'}</b></p>
  <p class="small muted">${offline ? 'Rendering takes longer than real time on big sizes, but every frame is exact.' : 'This browser has no WebCodecs encoder, so only the real-time recorder is available.'}${o.codec === 'h265' && can.h265 === false ? ' H.265 encoding isn’t available in this browser.' : ''}${src > 2160 && o.short === 'src' && o.codec === 'h264' && can.h264 === false ? ' This size is beyond H.264 here — choose VP9 or 4K.' : ''}</p>
  <p class="small muted">The lossless master saves every frame as PNG plus a WAV soundtrack in one ZIP, for grading or re-encoding elsewhere without generational loss.</p></div></div>`,
    `<button data-xact="project">Download project file</button><span class="sp"></span><button data-xact="cancel">Cancel</button><button class="pri" data-xact="start">${I('export')} Start export</button>`, true);
}
function setExportOpt(k, v) {
  if (k === 'vb') { XO.vb = +v; XO.vbManual = true; }
  else if (k === 'short') XO.short = v === 'src' ? 'src' : +v;
  else if (k === 'fps' || k === 'ab') XO[k] = +v;
  else XO[k] = v;
  if (k === 'q') XO.vbManual = false;
  XO.preset = 'custom'; renderExport(); if (k === 'short' || k === 'fps' || k === 'codec') probeCodecs().then(renderExport);
}

/* ---------- offline audio mix (same chains as playback) ---------- */
async function renderMix(t0, t1, sr = 48000) {
  const len = Math.max(1, Math.ceil((t1 - t0) * sr));
  const ctx = new OfflineAudioContext(2, len, sr);
  const bus = {}; bus.master = ctx.createGain(); const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -1.5; lim.ratio.value = 20; lim.attack.value = .003; lim.release.value = .12;
  bus.master.connect(lim); lim.connect(ctx.destination);
  bus.rv = ctx.createConvolver(); bus.rv.buffer = makeIR(ctx); bus.rvIn = ctx.createGain(); bus.rvIn.connect(bus.rv); bus.rv.connect(bus.master);
  bus.dl = ctx.createDelay(1); bus.dl.delayTime.value = .32; const fb = ctx.createGain(); fb.gain.value = .35; bus.dlIn = ctx.createGain(); bus.dlIn.connect(bus.dl); bus.dl.connect(fb); fb.connect(bus.dl); bus.dl.connect(bus.master);
  const store = [], srcs = []; let any = false;
  for (const c of P.clips) {
    const m = M[c.media]; if (!m || !(c.kind === 'video' || c.kind === 'audio')) continue;
    const tr = trackById(c.track); if (!tr || tr.muted || c.audio.mute) continue;
    if (clipEnd(c) <= t0 || c.start >= t1) continue;
    if (!m.buf && m.blob && m.size < 1.5e9) { try { m.buf = await decodeAudio(m.blob); } catch (e) { } }
    if (!m.buf) continue;
    const l0 = Math.max(0, t0 - c.start), when = Math.max(0, c.start - t0);
    try { aeScheduleClip(c, ctx, bus, when, l0, store, srcs); any = true; } catch (e) { console.warn('export audio', e); }
  }
  return any ? await ctx.startRendering() : null;
}

/* ---------- frame preparation: seek every visible video element to its exact frame ---------- */
function waitFor(el, ev, ms) { return new Promise(r => { let done = false; const f = () => { if (done) return; done = true; el.removeEventListener(ev, f); r(); }; el.addEventListener(ev, f); setTimeout(f, ms); }); }
async function prepareFrame(t) {
  const jobs = [];
  for (const c of P.clips) {
    const m = M[c.media]; if (!m) continue;
    if (m.type === 'image') { if (m.el && !m.el.complete) jobs.push(waitFor(m.el, 'load', 8000)); continue; }
    if (!isVis(c)) continue;
    let l = t - c.start, active = l >= 0 && l < c.dur;
    if (!active) { const n = nextAdj(c); if (n && n.trans && t >= n.start && t < n.start + n.trans.dur) active = true; }
    if (!active) continue;
    const e = getEl(c); if (!e) continue; const el = e.el; if (!el.paused) el.pause();
    const want = srcTime(c, l);
    jobs.push((async () => {
      if (el.readyState < 2) await waitFor(el, 'loadeddata', 15000);
      if (Math.abs(el.currentTime - want) > 1e-3) { el.currentTime = want; await waitFor(el, 'seeked', 5000); }
    })());
  }
  await Promise.all(jobs);
}

/* ---------- the export itself ---------- */
async function startExport() {
  const o = XO; if (o.codec === 'realtime' || typeof VideoEncoder === 'undefined' && o.codec !== 'png') return startRealtimeExport();
  closeModal(); pause();
  const { W, H, sc } = exportSize(o), fps = o.fps;
  const t0 = o.range === 'io' && P.markers.length >= 2 ? Math.min(...P.markers.map(m => m.t)) : 0;
  const t1 = o.range === 'io' && P.markers.length >= 2 ? Math.max(...P.markers.map(m => m.t)) : projDur();
  const N = Math.max(1, Math.round((t1 - t0) * fps));
  const abort = { stop: false }; XR = { offline: true, abort };
  openModal('Exporting…', `<canvas id="xCv" width="480" height="270" style="width:100%;background:#000;border-radius:8px"></canvas><div class="prog" style="margin-top:10px"><i id="xP"></i></div><p class="small" id="xL" style="margin-top:8px">Preparing…</p>`, `<button data-xact="abort">Cancel export</button>`, false);
  const prog = (p, msg) => { const i = $('#xP'); if (i) i.style.width = (p * 100).toFixed(1) + '%'; const l = $('#xL'); if (l) l.textContent = msg; };
  const keepFps = P.fps;
  S.exporting = true; S.offline = true; S.exportScale = sc; resizeStage();
  try {
    if (R.cv.width !== W || R.cv.height !== H) { R.cv.width = W; R.cv.height = H; }
    prog(0, 'Mixing audio…');
    const mix = o.codec === 'realtime' ? null : await renderMix(t0, t1);
    let out, name = (P.name || 'Cinematic Studio').replace(/[^\w\- ]+/g, '').trim() || 'Cinematic Studio', info;
    const xc = $('#xCv'), xx = xc && xc.getContext('2d');
    const preview = () => { if (!xx) return; const k = Math.min(xc.width / W, xc.height / H), w = W * k, h = H * k; xx.fillStyle = '#000'; xx.fillRect(0, 0, xc.width, xc.height); xx.drawImage(R.cv, (xc.width - w) / 2, (xc.height - h) / 2, w, h); };
    const tStart = performance.now();
    const eta = f => { const el = (performance.now() - tStart) / 1000, r = el / (f + 1) * (N - f - 1); return r > 90 ? Math.round(r / 60) + ' min left' : Math.ceil(r) + ' s left'; };
    if (o.codec === 'png') {
      const zip = new Zip.Writer(), pad = String(N).length;
      for (let f = 0; f < N; f++) {
        if (abort.stop) throw new DOMException('cancel', 'AbortError');
        const t = t0 + f / fps; await prepareFrame(t); renderFrame(t);
        const blob = await new Promise(r => R.cv.toBlob(r, 'image/png'));
        zip.add(`frames/frame_${String(f + 1).padStart(pad, '0')}.png`, new Uint8Array(await blob.arrayBuffer()));
        if (f % 2 === 0) { preview(); prog((f + 1) / N, `Frame ${f + 1} of ${N} · ${eta(f)}`); await sleep(0); }
      }
      if (mix) zip.add('audio.wav', wavFromBuffer(mix));
      zip.add('README.txt', new TextEncoder().encode(`${N} PNG frames at ${fps} fps, ${W}x${H}${mix ? ', with audio.wav' : ''}.\nRe-encode, e.g.: ffmpeg -framerate ${fps} -i frames/frame_%0${pad}d.png${mix ? ' -i audio.wav -c:a aac' : ''} -c:v libx264 -crf 14 -pix_fmt yuv420p out.mp4\n`));
      out = zip.blob(); name += '.zip'; info = `${W} × ${H} · ${fps} fps · PNG sequence${mix ? ' + WAV' : ''}`;
    } else {
      const br = bitrateFor(o, W, H);
      const vcfg = await videoConfig(o.codec, W, H, fps, br) || (o.codec !== 'vp9' ? await videoConfig('vp9', W, H, fps, br) : null);
      if (!vcfg) throw new Error(`This browser can’t encode ${W}×${H}. Choose a smaller resolution or the lossless master.`);
      const acfg = mix ? await audioConfig(o.ab) : null;
      const mux = new MP4.Muxer({ video: { codec: vcfg.codec, width: W, height: H, timescale: 90000, fps }, audio: acfg ? { codec: acfg.codec, sampleRate: 48000, channels: 2, bitrate: o.ab * 1000 } : null });
      let err = null;
      const ve = new VideoEncoder({ output: (ch, m) => mux.addVideoChunk(ch, m), error: e => err = e }); ve.configure(vcfg);
      if (acfg) {
        const ae = new AudioEncoder({ output: (ch, m) => mux.addAudioChunk(ch, m), error: e => err = e }); ae.configure(acfg);
        const L = mix.getChannelData(0), Rr = mix.getChannelData(1);
        for (let i = 0; i < mix.length; i += 1024) {
          const n = Math.min(1024, mix.length - i), d = new Float32Array(n * 2); d.set(L.subarray(i, i + n), 0); d.set(Rr.subarray(i, i + n), n);
          const ad = new AudioData({ format: 'f32-planar', sampleRate: 48000, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round(i * 1e6 / 48000), data: d }); ae.encode(ad); ad.close();
        }
        await ae.flush(); ae.close();
      } else mux.a = null;
      for (let f = 0; f < N; f++) {
        if (abort.stop) { ve.close(); throw new DOMException('cancel', 'AbortError'); }
        if (err) throw err;
        const t = t0 + f / fps; await prepareFrame(t); renderFrame(t);
        const vf = new VideoFrame(R.cv, { timestamp: Math.round(f * 1e6 / fps), duration: Math.round(1e6 / fps) });
        ve.encode(vf, { keyFrame: f % (fps * 2) === 0 }); vf.close();
        while (ve.encodeQueueSize > 4) await sleep(3);
        if (f % 3 === 0 || f === N - 1) { preview(); prog((f + 1) / N, `Frame ${f + 1} of ${N} · ${eta(f)}`); await sleep(0); }
      }
      prog(1, 'Finishing…'); await ve.flush(); ve.close(); if (err) throw err;
      out = mux.finalize(); name += '.mp4';
      const lab = vcfg.codec.startsWith('avc') ? 'H.264' : vcfg.codec.startsWith('hvc') ? 'H.265' : 'VP9';
      info = `${W} × ${H} · ${fps} fps · ${lab} ${Math.round(br / 1e6)} Mbps${acfg ? ' + ' + (acfg.codec === 'opus' ? 'Opus' : 'AAC') + ' ' + o.ab + ' kbps' : ''}`;
    }
    S.lastExport = { blob: out, name, info, w: W, h: H, fps }; emit('export');
    const isVid = name.endsWith('.mp4'), url = URL.createObjectURL(out);
    openModal('Your video is ready', `${isVid ? `<video src="${url}" controls playsinline style="width:100%;max-height:52vh;background:#000;border-radius:8px"></video>` : `<div class="card2">Lossless master ready: ${N} frames${mix ? ' and a WAV soundtrack' : ''}.</div>`}<p class="small">${esc(name)} · ${fmtBytes(out.size)} · ${esc(info)}</p>`,
      `<button data-xact="again">Export again</button><button class="pri" data-xact="save">${I('save')} Save file</button>`, true);
  } catch (e) {
    if (e && e.name === 'AbortError') { closeModal(); toast('Export cancelled'); }
    else { console.error(e); openModal('Export stopped', `<p>${esc(e.message || String(e))}</p>`, `<button data-xact="again">Back to export settings</button>`, false); }
  } finally {
    XR = null; S.offline = false; S.exporting = false; P.fps = keepFps; resizeStage(); S.dirty = true;
  }
}

/* ---------- real-time recorder (kept as a fallback for browsers without WebCodecs) ---------- */
const FORMATS = [['mp4h264', 'MP4 · H.264', 'video/mp4;codecs=avc1.640028,mp4a.40.2', 'mp4'], ['mp4', 'MP4', 'video/mp4', 'mp4'], ['vp9', 'WebM · VP9', 'video/webm;codecs=vp9,opus', 'webm'], ['vp8', 'WebM · VP8', 'video/webm;codecs=vp8,opus', 'webm']];
const fmtOK = f => !!(f[2] && typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(f[2]));
async function startRealtimeExport() {
  const o = XO, fm = FORMATS.find(fmtOK); if (!fm) return toast('This browser can’t record video. Use a recent Chrome or Edge.', 6000);
  closeModal(); pause(); ensureAC(); if (AC && AC.state !== 'running') try { await AC.resume() } catch (e) { }
  const { sc } = exportSize(o); S.compare = false; updCmp(); S.exportScale = sc; S.exporting = true; resizeStage(); S.time = 0; syncMedia(0);
  const t0 = performance.now();
  while (performance.now() - t0 < 5000) { const ok = P.clips.filter(c => c.start < .05 && M[c.media] && M[c.media].type !== 'image').every(c => { const e = getEl(c); return e && e.el.readyState >= 3 }); if (ok) break; await sleep(100); syncMedia(0) } frameAll(0);
  const stream = R.cv.captureStream(+o.fps); if (AU.rec) for (const tr of AU.rec.stream.getAudioTracks()) stream.addTrack(tr); let rec;
  try { rec = new MediaRecorder(stream, { mimeType: fm[2], videoBitsPerSecond: Math.min(80e6, bitrateFor(o, R.cv.width, R.cv.height)), audioBitsPerSecond: o.ab * 1e3 }) } catch (e) { S.exporting = false; resizeStage(); return toast('This format failed to start here: ' + e.message, 6000) }
  XR = { rec, chunks: [], fm, cancel: false, stopping: false }; rec.ondataavailable = e => { if (e.data && e.data.size) XR.chunks.push(e.data) }; rec.onstop = onExportStop; rec.start(500);
  openModal('Exporting (real time)…', `<div class="prog"><i id="xP"></i></div><p class="small" id="xL" style="margin-top:8px">Starting…</p><p class="small muted">Recording in real time. Keep this tab visible.</p>`, `<button data-xact="abort">Cancel export</button>`, false);
  S.playing = true; _last = performance.now(); S.dirty = true;
}
function exportTick() { if (!XR || XR.offline) return; const p = clamp(S.time / Math.max(.01, projDur()), 0, 1); const i = $('#xP'); if (i) i.style.width = (p * 100).toFixed(1) + '%'; const l = $('#xL'); if (l) l.textContent = `${Math.round(p * 100)}% · ${fmtT(S.time)} of ${fmtT(projDur())}` }
function finishExport() { if (!XR || XR.offline || XR.stopping) return; XR.stopping = true; S.playing = false; for (const id in EL) EL[id].el.pause(); setTimeout(() => { try { XR && XR.rec.state !== 'inactive' && XR.rec.stop() } catch (e) { } }, 350) }
function abortExport() { if (!XR) return; if (XR.offline) XR.abort.stop = true; else { XR.cancel = true; finishExport(); } }
function onExportStop() {
  const x = XR; XR = null; S.exporting = false; resizeStage(); S.dirty = true; if (!x) return; if (x.cancel) { $('#modal').classList.remove('open'); S.modalOpen = false; toast('Export cancelled'); return }
  const blob = new Blob(x.chunks, { type: x.fm[2].split(';')[0] }); const url = URL.createObjectURL(blob); const name = (P.name || 'Cinematic Studio').replace(/[^\w\- ]+/g, '').trim() + '.' + x.fm[3]; S.lastExport = { blob, name }; emit('export');
  openModal('Your video is ready', `<video src="${url}" controls playsinline style="width:100%;max-height:52vh;background:#000;border-radius:8px"></video><p class="small">${esc(name)} · ${fmtBytes(blob.size)} · ${esc(x.fm[1])} (real time)</p>`, `<button data-xact="again">Export again</button><button class="pri" data-xact="save">${I('save')} Save video file</button>`, true)
}
async function saveBlob(blob, name) {
  if (DL) { try { await DL.save({ filename: name, data: blob }); toast('Saved ' + name); return true } catch (e) { if (e && (e.code === 'declined' || e.code === 'cancelled')) { toast('Save cancelled'); return false } } }
  try { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove() } catch (e) { } toast('If no download appeared, right-click the video and choose “Save video as…”.', 6000); return false
}
