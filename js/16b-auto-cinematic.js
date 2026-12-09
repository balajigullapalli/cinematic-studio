'use strict';
/* ================= AUTO CINEMATIC =================
   Analyses every clip (exposure, contrast, colour, composition, subject, scene type, motion, scene cuts, music beats),
   then recommends — or applies — grade, finishing effects, image motion, transitions and beat-timed cuts.
   Modes: auto (apply everything), recommend (review each suggestion), manual (analysis only).
   Intensity: subtle / balanced / dramatic.  Everything goes through snap() so one Undo reverts it. */
const ACN = { mode: 'auto', level: 'balanced', opts: { grade: true, fx: true, motion: true, trans: true, beat: true, ai: true }, recs: null, busy: false };
const LEVEL = { subtle: { k: .55, transShare: .3, grain: .06, vig: .14, sharp: .12, kb: .07 }, balanced: { k: 1, transShare: .5, grain: .12, vig: .22, sharp: .2, kb: .12 }, dramatic: { k: 1.45, transShare: .75, grain: .2, vig: .34, sharp: .28, kb: .2 } };

/* ---------- media-level analysis ---------- */
function frameOf(m, t) { if (m.type === 'image') return Promise.resolve(m.el); return probeVideo(m.url).then(async v => { await seekEl(v, clamp(t, 0, Math.max(0, m.dur - .05))); return v; }); }
function hex3(r, g, b) { return '#' + [r, g, b].map(v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join(''); }
function colourStats(src, mask) {
  const W = 64, H = 36, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d', { willReadFrequently: true }); x.drawImage(src, 0, 0, W, H);
  const d = x.getImageData(0, 0, W, H).data, bins = new Map(); let md = null; if (mask) { const mc = document.createElement('canvas'); mc.width = W; mc.height = H; const mx2 = mc.getContext('2d', { willReadFrequently: true }); mx2.drawImage(mask, 0, 0, W, H); md = mx2.getImageData(0, 0, W, H).data; } let skinIn = 0, skinOut = 0, nIn = 0; let warm = 0, sat = 0, green = 0, skin = 0, blueTop = 0, gray = 0, n = W * H;
  const lum = new Float32Array(n);
  for (let i = 0; i < n; i++) { const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b), s = mx ? (mx - mn) / mx : 0; lum[i] = (r * .2126 + g * .7152 + b * .0722) / 255;
    warm += (r - b) / 255; sat += s; if (g > r * 1.05 && g > b * 1.05 && s > .18) green++; const isSkin = r > 95 && g > 40 && b > 20 && r > g && r > b && r - g > 15 && s > .15 && s < .7; if (isSkin) skin++; if (md) { const inS = md[i * 4 + 3] > 128; if (inS) { nIn++; if (isSkin) skinIn++; } else if (isSkin) skinOut++; } if (s < .12) gray++;
    if (i < n / 3 && b > r && b >= g * .9 && lum[i] > .35) blueTop++;
    const key = (r >> 5) << 6 | (g >> 5) << 3 | (b >> 5); const e = bins.get(key) || [0, 0, 0, 0]; e[0]++; e[1] += r; e[2] += g; e[3] += b; bins.set(key, e); }
  const pal = [...bins.values()].sort((a, b) => b[0] - a[0]).slice(0, 5).map(e => ({ hex: hex3(e[1] / e[0], e[2] / e[0], e[3] / e[0]), w: +(e[0] / n).toFixed(3) }));
  // edges: horizontal vs vertical structure, horizon row
  let ex = 0, ey = 0, strong = 0; const rowE = new Float32Array(H);
  for (let y = 1; y < H - 1; y++) for (let x2 = 1; x2 < W - 1; x2++) { const i = y * W + x2, gx = lum[i + 1] - lum[i - 1], gy = lum[i + W] - lum[i - W]; ex += Math.abs(gx); ey += Math.abs(gy); rowE[y] += Math.abs(gy); if (Math.abs(gx) > .12 || Math.abs(gy) > .12) strong++; }
  let hz = 0; for (let y = 3; y < H - 3; y++) if (rowE[y] > rowE[hz]) hz = y;
  const horizonStrength = rowE[hz] / (ey / H + 1e-6);
  return { pal, skinIn: nIn ? skinIn / nIn : 0, skinOut: skinOut / Math.max(1, n - nIn), maskArea: nIn / n, warm: warm / n, sat: sat / n, green: green / n, skin: skin / n, sky: blueTop / (n / 3), gray: gray / n, edge: strong / n, ortho: (ex + ey) ? Math.abs(ex - ey) / (ex + ey) : 0, horizon: horizonStrength > 2.2 ? hz / H : null };
}
function classify(m, st, sc) {
  const portraitFrame = (m.h || 1) > (m.w || 1) * 1.1, s = {};
  const personish = st.maskArea > .03 && st.maskArea < .6 ? Math.max(0, st.skinIn - st.skinOut * 1.3) : Math.max(0, st.skin - .25) * .5;
  s.people = personish * 5 + (portraitFrame ? .15 : 0);
  s.portrait = (portraitFrame ? .45 : 0) + personish * 3;
  s.landscape = (st.horizon != null ? .45 : 0) + st.sky * .6 + (portraitFrame ? -.3 : .15) + (st.edge < .12 ? .15 : 0);
  s.nature = st.green * 2.2 + (st.sat > .3 ? .1 : 0);
  s.architecture = st.edge * 2.5 + st.gray * .5 + (st.horizon == null ? .1 : 0) - st.green;
  s.urban = st.gray * .9 + st.edge * 1.6 + (sc.lum < .25 ? .3 : 0) - st.green * 2;
  const type = Object.entries(s).sort((a, b) => b[1] - a[1])[0][0];
  return { type, scores: Object.fromEntries(Object.entries(s).map(([k, v]) => [k, +v.toFixed(2)])), night: sc.lum < .22 };
}
async function sceneCuts(m) { // histogram difference at 4 fps → hard cuts inside a video
  if (m.type !== 'video' || !m.dur) return []; const v = await probeVideo(m.url), W = 32, H = 18, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d', { willReadFrequently: true });
  const step = Math.max(.25, m.dur / 240), cuts = []; let prev = null, diffs = [];
  for (let t = 0; t < m.dur - .05; t += step) { await seekEl(v, t); x.drawImage(v, 0, 0, W, H); const d = x.getImageData(0, 0, W, H).data, h = new Float32Array(48);
    for (let i = 0; i < d.length; i += 4) { h[d[i] >> 4]++; h[16 + (d[i + 1] >> 4)]++; h[32 + (d[i + 2] >> 4)]++; }
    if (prev) { let s = 0; for (let k = 0; k < 48; k++) s += Math.abs(h[k] - prev[k]); diffs.push([t, s / (W * H * 3)]); } prev = h; }
  const med = diffs.map(q => q[1]).sort((a, b) => a - b)[diffs.length >> 1] || 0;
  for (const [t, s] of diffs) if (s > Math.max(.35, med * 5)) cuts.push(+t.toFixed(2));
  v.removeAttribute('src'); v.load(); return cuts;
}
async function analyzeDeep(m, onP) {
  if (!m || (m.type !== 'image' && m.type !== 'video')) return null;
  if (!m.scene) await analyzeScenes([m]);
  const sc = m.scene, src = await frameOf(m, sc.bestT || 0);
  if (ACN.opts.ai && m.type === 'image' && !m.subjDone && typeof Seg !== 'undefined') { onP && onP('Finding the subject…'); try { await Seg.forImage(m); } catch (e) { } }
  const st = colourStats(src, m.type === 'image' ? m.subjMask : null);
  let sub = m.subject && m.subject.src === 'ai' ? { x: m.subject.x, y: m.subject.y, ai: true } : null;
  if (!sub) { const p = subjectPoint(src); sub = { x: p.nx, y: p.ny, ai: false }; }
  const cls = classify(m, st, sc), thirds = Math.min(...[[1 / 3, 1 / 3], [2 / 3, 1 / 3], [1 / 3, 2 / 3], [2 / 3, 2 / 3]].map(([a, b]) => Math.hypot(sub.x - a, sub.y - b)));
  m.deep = { ...st, ...cls, sub, thirds: +thirds.toFixed(3), comp: thirds < .12 ? 'rule of thirds' : Math.hypot(sub.x - .5, sub.y - .5) < .1 ? 'centred' : 'off-centre', cuts: m.deep && m.deep.cuts };
  if (m.type === 'video' && !m.deep.cuts) { onP && onP('Detecting scene cuts…'); m.deep.cuts = await sceneCuts(m); }
  return m.deep;
}
function subjMaskFor(c, t) { const m = M[c.media]; if (!m) return null; if (m.type === 'image') return m.subjMask || null; if (typeof Seg !== 'undefined' && m.masks) return Seg.videoMaskNear(m, srcTime(c, t - c.start)); return null; }
/* subject mask of a rendered clip layer, in layer space (for subject-aware transitions) */
function subjLayerOf(L) {
  const c = L && L._clip, r = L && L._rect; if (!c || !r) return null; const sm = subjMaskFor(c, L._t); if (!sm) return null;
  const T = layer(), x = T.getContext('2d'), k = T.width / P.w, [cl, ct, fw, fh] = r.crop; x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, T.width, T.height);
  x.setTransform(k, 0, 0, k, 0, 0); x.translate(r.cx, r.cy); if (r.rot) x.rotate(r.rot * Math.PI / 180); x.scale(r.s * r.sx, r.s); x.drawImage(sm, cl * sm.width, ct * sm.height, fw * sm.width, fh * sm.height, -r.w / 2, -r.h / 2, r.w, r.h); x.setTransform(1, 0, 0, 1, 0, 0); return T;
}

/* ---------- recommendations ---------- */
function musicInfo() { const bt = typeof beatTimes === 'function' ? beatTimes() : null; if (!bt || bt.beats.length < 8) return null; const iv = []; for (let i = 1; i < bt.beats.length; i++) iv.push(bt.beats[i] - bt.beats[i - 1]); iv.sort((a, b) => a - b); return { ...bt, beat: iv[iv.length >> 1] }; }
function recommendClip(c, i, list, ctx) {
  const m = M[c.media], d = m && m.deep, sc = m && m.scene; if (!d || !sc) return null; const L = LEVEL[ACN.level], r = { id: c.id, name: c.name || m.name, type: d.type, night: d.night, why: [], set: {} };
  if (ACN.opts.grade) {
    const g = {}; const exp = clamp(Math.log2(.46 / Math.max(.04, sc.lum)) * .55, -.6, .6) * Math.min(1, L.k); if (Math.abs(exp) > .06 && !d.night) { g.exposure = +exp.toFixed(2); r.why.push(exp > 0 ? 'lift exposure' : 'pull exposure down'); }
    if (sc.con < .18) { g.contrast = +(.1 + (.18 - sc.con) * L.k).toFixed(2); r.why.push('add contrast'); }
    if (d.sat < .2 && d.type !== 'urban') { g.vib = +(.18 * L.k).toFixed(2); r.why.push('boost vibrance'); } else if (d.sat > .55) { g.sat = -.1; r.why.push('tame saturation'); }
    const dw = ctx.warm - d.warm; if (Math.abs(dw) > .06) { g.temp = +clamp(dw * 1.6, -.35, .35).toFixed(2); r.why.push('match white balance to the rest'); }
    if (sc.lum > .7) { g.highlights = -.2; } if (sc.lum < .3 && !d.night) g.shadows = .15;
    const look = { landscape: d.warm > .05 ? 'golden' : 'landscape', nature: 'landscape', people: 'filmicWarm', portrait: 'filmicWarm', architecture: 'muted', urban: d.night ? 'coolShadows' : 'tealOrange' }[d.type] || 'kodak2383';
    g.look = ctx.look || look; g.lookAmt = +(.35 + .3 * L.k).toFixed(2); r.why.push(`${LOOKS[g.look] ? LOOKS[g.look].name : g.look} look`);
    r.set.grade = g;
  }
  if (ACN.opts.fx) { const fx = { grain: L.grain, vignette: L.vig + (d.type === 'portrait' || d.type === 'people' ? .06 : 0) }; if (sc.sharp < 1.2) { fx.sharpen = L.sharp; r.why.push('sharpen soft image'); } else fx.sharpen = L.sharp * .5; if (c.kind === 'video' && sc.motion > .08 && ACN.level !== 'subtle') { fx.motionBlur = .6; } r.set.fx = fx; }
  if (ACN.opts.motion && c.kind === 'image') {
    const s = d.sub, off = Math.hypot(s.x - .5, s.y - .5), a = L.kb; let kb;
    const goodMask = m.subjMask && d.maskArea > .04 && d.maskArea < .5; ctx.depthN = ctx.depthN || 0;
    if (goodMask && ACN.level !== 'subtle' && (d.type === 'people' || d.type === 'portrait') && ctx.depthN < Math.ceil(list.length * (ACN.level === 'dramatic' ? .5 : .3)) && (ctx.depthN++, true)) kb = { preset: 'depth', amt: a * 1.2, fx: s.x, fy: s.y, ease: 'smooth' };
    else if (d.type === 'landscape' && d.horizon != null) kb = { preset: i % 2 ? 'left' : 'right', amt: a, ease: 'easeInOut' };
    else if (d.type === 'architecture') kb = { preset: (m.h > m.w) ? 'up' : 'pushin', amt: a, ease: 'smooth' };
    else if ((m.h || 1) > (m.w || 1) && P.w > P.h) kb = { preset: 'up', amt: a * 1.4, ease: 'easeInOut' };
    else if (off > .08) kb = { preset: 'subject', amt: a, fx: s.x, fy: s.y, ease: 'smooth', rev: i % 3 === 2 };
    else kb = { preset: i % 2 ? 'pushin' : 'pullout', amt: a, ease: 'smooth' };
    r.set.kb = kb; r.why.push(KB[kb.preset].toLowerCase());
  }
  if (ACN.opts.beat && ctx.music && c.track === 'V1') { const beats = ACN.level === 'dramatic' ? 2 : ACN.level === 'balanced' ? 4 : 8; let dur = Math.max(beats, Math.round(c.dur / ctx.music.beat / beats) * beats) * ctx.music.beat; if (c.kind === 'video') dur = Math.min(dur, (M[c.media].dur - (c.in || 0)) / (c.speed || 1)); if (Math.abs(dur - c.dur) > .04) { r.set.dur = +dur.toFixed(3); r.why.push(`${Math.round(dur / ctx.music.beat)} beats long`); } }
  if (ACN.opts.trans && i > 0) {
    const pv = list[i - 1], pd = M[pv.media] && M[pv.media].deep, lvl = ACN.level, rnd = mulberry(i * 97 + 3)();
    const change = pd && pd.type !== d.type, bigLum = pd && Math.abs((M[pv.media].scene.lum) - sc.lum) > .25, moving = sc.motion > .1 || (M[pv.media].scene && M[pv.media].scene.motion > .1);
    const onDrop = ctx.music && ctx.music.drops.some(t => Math.abs(t - c.start) < ctx.music.beat * 1.5), onDown = ctx.music && ctx.music.down.some(t => Math.abs(t - c.start) < ctx.music.beat * .5);
    let type = null;
    if (onDrop) type = lvl === 'subtle' ? 'flash' : lvl === 'balanced' ? 'zoomBlur' : 'velocity';
    else if (bigLum) type = lvl === 'dramatic' ? 'flashCut' : 'fadeBlack';
    else if (change && rnd < .5 + L.transShare * .5) type = { subtle: 'cineDissolve', balanced: d.type === 'urban' ? 'lightLeak' : 'lensBlur', dramatic: d.night ? 'glitch' : 'whip' }[lvl];
    else if (moving && rnd < L.transShare) type = lvl === 'subtle' ? 'motionBlur' : 'whip';
    else if (pd && pd.sub && d.sub && Math.hypot(pd.sub.x - d.sub.x, pd.sub.y - d.sub.y) < .1 && rnd < L.transShare) type = 'matchCut';
    else if (onDown && rnd < L.transShare) type = { subtle: 'focusPull', balanced: 'pushIn', dramatic: 'snapZoom' }[lvl];
    else if (rnd < L.transShare * .5) type = { subtle: 'filmDissolve', balanced: 'cineDissolve', dramatic: 'camRoll' }[lvl];
    if (type) { const b = ctx.music ? ctx.music.beat : .6; const dur = clamp(['flash', 'flashCut', 'whip', 'velocity', 'snapZoom', 'matchCut'].includes(type) ? b * .5 : b * (lvl === 'subtle' ? 2 : 1), .2, 1.6); r.set.trans = { type, dur: +dur.toFixed(2), int: +(.7 + .3 * L.k).toFixed(2), dir: i % 2 ? 'left' : 'right', ease: 'smooth' }; r.why.push(TRANS[type].n.toLowerCase() + ' in'); }
    else { r.set.trans = null; r.why.push('straight cut'); }
  }
  if (i === 0 && ACN.opts.trans) { r.set.trans = { type: 'fadeFromBlack', dur: 1, int: 1, ease: 'smooth' }; r.why.push('fade in from black'); }
  return r;
}
function buildRecs() {
  const list = P.clips.filter(c => (c.kind === 'video' || c.kind === 'image') && c.track === 'V1').sort((a, b) => a.start - b.start);
  const ds = list.map(c => M[c.media] && M[c.media].deep).filter(Boolean);
  const types = {}; for (const d of ds) types[d.type] = (types[d.type] || 0) + 1;
  const ctx = { warm: ds.reduce((s, d) => s + d.warm, 0) / Math.max(1, ds.length), music: ACN.opts.beat ? musicInfo() : null, look: null };
  const main = Object.entries(types).sort((a, b) => b[1] - a[1])[0]; if (main && main[1] / ds.length > .6) ctx.look = { landscape: 'landscape', nature: 'landscape', people: 'filmicWarm', portrait: 'filmicWarm', architecture: 'muted', urban: 'tealOrange' }[main[0]];
  ACN.recs = list.map((c, i) => recommendClip(c, i, list, ctx)).filter(Boolean).map(r => (r.on = true, r)); ACN.ctx = ctx; return ACN.recs;
}
function applyRecs(recs) {
  snap(); const byId = new Map(P.clips.map(c => [c.id, c])); let n = 0;
  // durations first (beat timing), rippling V1 so nothing overlaps or gaps
  const v1 = P.clips.filter(c => c.track === 'V1').sort((a, b) => a.start - b.start);
  for (const r of recs) if (r.on && r.set.dur) { const c = byId.get(r.id); if (c) c.dur = r.set.dur; }
  if (recs.some(r => r.on && r.set.dur)) { let t = v1.length ? v1[0].start : 0; for (const c of v1) { c.start = t; t += c.dur; } }
  for (const r of recs) { if (!r.on) continue; const c = byId.get(r.id); if (!c) continue; n++;
    if (r.set.grade) { for (const [k, v] of Object.entries(r.set.grade)) c.grade[k] = v; }
    if (r.set.fx) { if (r.set.fx.grain != null) c.grade.grain = r.set.fx.grain; if (r.set.fx.vignette != null) c.grade.vignette = r.set.fx.vignette; if (r.set.fx.sharpen != null) c.grade.sharpen = r.set.fx.sharpen; if (r.set.fx.motionBlur) c.fx.motionBlur = r.set.fx.motionBlur; }
    if (r.set.kb) c.kb = deep(r.set.kb);
    if ('trans' in r.set) c.trans = r.set.trans ? deep(r.set.trans) : null; }
  emit('auto'); changed(); toast(`Auto Cinematic applied to ${n} clip${n === 1 ? '' : 's'} — Undo reverts everything.`, 4500);
}
async function runAnalysis(onP) {
  const ms = [...new Set(P.clips.filter(c => c.kind === 'video' || c.kind === 'image').map(c => M[c.media]).filter(Boolean))];
  let k = 0; for (const m of ms) { onP && onP(k / ms.length, m.name); await analyzeDeep(m, s => onP && onP(k / ms.length, s)); k++; }
  for (const m of mediaList().filter(m => m.type === 'audio' && !m.analysis)) { onP && onP(1, 'Finding beats in ' + m.name); try { await analyzeMedia(m, true); } catch (e) { } }
  onP && onP(1, 'Done'); return ms;
}

/* ---------- UI ---------- */
function openAuto() {
  openModal('Auto Cinematic', '<div id="acBody"></div>', `<button data-ac="close">Close</button><span class="sp" style="flex:1"></span><button class="pri" data-ac="go">${ACN.recs ? 'Apply' : 'Analyse'}</button>`);
  const body = $('#mBody'), foot = $('#mFoot');
  body.onclick = acClick; foot.onclick = acClick; body.onchange = e => { const t = e.target; if (t.dataset.acopt) { ACN.opts[t.dataset.acopt] = t.checked; if (ACN.recs) buildRecs(); renderAuto(); } if (t.dataset.acrec) { const r = ACN.recs.find(q => q.id === t.dataset.acrec); if (r) r.on = t.checked; } };
  renderAuto();
}
function renderAuto() {
  const b = $('#acBody'); if (!b) return; const seg = (key, arr) => `<span class="seg">${arr.map(([k, n, d]) => `<button class="small ${ACN[key] === k ? 'on' : ''}" data-ac="${key}:${k}" data-tip="${esc(n)}|${esc(d)}">${n}</button>`).join('')}</span>`;
  let h = `<div class="acTop"><div><label class="small muted">Mode</label>${seg('mode', [['auto', 'Auto Cinematic', 'Analyse and apply everything in one click (undo reverts it).'], ['recommend', 'Smart Recommendations', 'Review each suggestion and pick what to apply.'], ['manual', 'Manual', 'Only show the analysis — change nothing.']])}</div>
   <div><label class="small muted">Intensity</label>${seg('level', [['subtle', 'Subtle', 'Gentle grade, few transitions, slow motion.'], ['balanced', 'Balanced', 'A polished cinematic edit.'], ['dramatic', 'Dramatic', 'Bolder looks, more energetic transitions, beat-heavy.']])}</div></div>
   <div class="row w acOpts">${[['grade', 'Colour & exposure'], ['fx', 'Grain, vignette, sharpen'], ['motion', 'Photo motion (Ken Burns / depth)'], ['trans', 'Transitions'], ['beat', 'Beat-timed cuts'], ['ai', 'Subject AI (local, free)']].map(([k, n]) => `<label class="small"><input type="checkbox" data-acopt="${k}" ${ACN.opts[k] ? 'checked' : ''}> ${n}</label>`).join('')}</div>`;
  if (ACN.busy) h += `<div class="acProg"><div class="bar"><i style="width:${Math.round(ACN.prog * 100)}%"></i></div><span class="small muted">${esc(ACN.msg || '')}</span></div>`;
  if (ACN.recs) {
    const mi = ACN.ctx && ACN.ctx.music; h += `<p class="small muted">${ACN.recs.length} clips analysed${mi ? ` · music ${Math.round(60 / mi.beat)} BPM, ${mi.drops.length} drop${mi.drops.length === 1 ? '' : 's'}` : ACN.opts.beat ? ' · no analysed music on the timeline (add a song to beat-time cuts)' : ''}.</p><div class="acList">`;
    for (const r of ACN.recs) { const m = M[(clipById(r.id) || {}).media] || {}, d = m.deep || {};
      h += `<div class="acRow">${ACN.mode === 'recommend' ? `<input type="checkbox" data-acrec="${r.id}" ${r.on ? 'checked' : ''}>` : ''}<div class="acName"><b>${esc(r.name || '')}</b><span class="small muted">${esc(d.type || '')}${d.night ? ' · night' : ''} · ${esc(d.comp || '')}${d.sub ? ` · subject ${Math.round(d.sub.x * 100)}%,${Math.round(d.sub.y * 100)}%${d.sub.ai ? ' (AI)' : ''}` : ''}${d.cuts && d.cuts.length ? ` · ${d.cuts.length} scene cut${d.cuts.length === 1 ? '' : 's'}` : ''}</span></div>
        <div class="acPal">${(d.pal || []).map(p => `<i style="background:${p.hex}" title="${p.hex}"></i>`).join('')}</div><div class="small acWhy">${ACN.mode === 'manual' ? '' : esc(r.why.join(' · '))}</div></div>`; }
    h += '</div>';
  } else if (!ACN.busy) h += `<p class="small muted">Analyses brightness, contrast, colour palette, composition, the main subject, scene type (landscape, portrait, architecture, people, nature, urban), motion and scene cuts in each clip, plus the beats of your music. Everything runs in your browser.</p>`;
  b.innerHTML = h;
  const go = $('#mFoot [data-ac="go"]'); if (go) { go.textContent = ACN.busy ? 'Analysing…' : !ACN.recs ? 'Analyse' : ACN.mode === 'manual' ? 'Re-analyse' : ACN.mode === 'recommend' ? 'Apply selected' : 'Apply Auto Cinematic'; go.disabled = ACN.busy; }
}
async function acClick(e) {
  const b = e.target.closest('[data-ac]'); if (!b) return; const a = b.dataset.ac;
  if (a === 'close') return closeModal();
  if (a.includes(':')) { const [k, v] = a.split(':'); ACN[k] = v; if (ACN.recs) buildRecs(); renderAuto(); return; }
  if (a === 'go') {
    if (!ACN.recs || ACN.mode === 'manual') { if (!P.clips.some(c => c.kind === 'video' || c.kind === 'image')) return toast('Add some photos or videos first.'); ACN.busy = true; ACN.prog = 0; renderAuto();
      try { await runAnalysis((p, msg) => { ACN.prog = p; ACN.msg = msg; renderAuto(); }); buildRecs(); } catch (err) { toast('Analysis failed: ' + err.message); } ACN.busy = false; renderAuto();
      if (ACN.mode === 'auto' && ACN.recs) { applyRecs(ACN.recs); closeModal(); } return; }
    applyRecs(ACN.recs); closeModal();
  }
}

/* fill a clip's Ken Burns focus point from the subject (AI when available) */
async function kbSubject(c) {
  const m = M[c.media]; if (!m || !c.kb) return;
  const setPt = () => { const s = m.subject && m.subject.src === 'ai' ? m.subject : null; if (s) { c.kb.fx = s.x; c.kb.fy = s.y; } else if (m.el || m.type === 'image') { const p = subjectPoint(m.el); c.kb.fx = p.nx; c.kb.fy = p.ny; } S.dirty = true; };
  setPt();
  if (m.type === 'image' && !m.subjDone && typeof Seg !== 'undefined') { toast('Finding the subject with the local AI…', 2500); try { await Seg.forImage(m); setPt(); if (c.kb.preset === 'depth' && !m.subjMask) toast('No clear subject found — using a push-in toward the brightest area instead.', 4000); } catch (e) { } renderInsp(); }
}
