'use strict';
/* ---------- projects: open/save (.cinematic.json and a self-contained package), recovery snapshots, history,
   OpenTimelineIO + CMX3600 EDL export, OTIO import, preview vs export check ---------- */
const H_META = []; // timestamp per undo step (parallel to H.u)
{ const _snap = snap; snap = function () { H_META.push(Date.now()); if (H_META.length > 150) H_META.shift(); return _snap.apply(this, arguments); }; }

/* ----- save / open ----- */
const projFileName = ext => (P.name || 'project').replace(/[^\w\- ]+/g, '').trim() + ext;
function saveProjectJson() { saveBlob(new Blob([JSON.stringify({ app: 'cinematic-studio', version: 3, saved: new Date().toISOString(), project: P, media: Object.values(M).map(m => ({ id: m.id, name: m.name, type: m.type, size: m.size, dur: m.dur, w: m.w, h: m.h })) }, null, 1)], { type: 'application/json' }), projFileName('.cinematic.json')); }
async function saveProjectPackage() {
  const z = new Zip.Writer(), used = new Set(P.clips.map(c => c.media).filter(Boolean)); let bytes = 0;
  const media = []; for (const id of used) { const m = M[id]; if (!m || !m.blob) continue; const fn = `media/${id}_${m.name.replace(/[^\w.\- ]+/g, '_')}`; z.add(fn, new Uint8Array(await m.blob.arrayBuffer())); bytes += m.size || 0; media.push({ ...mediaMeta(m), file: fn }); }
  z.add('project.json', new TextEncoder().encode(JSON.stringify({ app: 'cinematic-studio', version: 3, project: P, media, luts: Object.fromEntries(Object.entries(LUTS).map(([k, l]) => [k, { name: l.name, size: l.size, data: Array.from(l.data) }])) })));
  saveBlob(z.blob(), projFileName('.cinematic.zip')); toast(`Package saved with ${media.length} media file${media.length === 1 ? '' : 's'} (${(bytes / 1e6).toFixed(0)} MB) — originals, uncompressed.`, 4500);
}
function readZip(buf) { // store-only ZIP reader (matches Zip.Writer; also reads stored entries from other tools)
  const dv = new DataView(buf), out = {}; let e = buf.byteLength - 22; while (e > 0 && dv.getUint32(e, true) !== 0x06054b50) e--; if (e <= 0) throw new Error('Not a ZIP file');
  let p = dv.getUint32(e + 16, true); const n = dv.getUint16(e + 10, true);
  for (let i = 0; i < n; i++) { const meth = dv.getUint16(p + 10, true), size = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true); const name = new TextDecoder().decode(new Uint8Array(buf, p + 46, nl));
    const lnl = dv.getUint16(off + 26, true), lxl = dv.getUint16(off + 28, true); if (meth !== 0) throw new Error('Compressed ZIP entries are not supported: ' + name); out[name] = new Uint8Array(buf, off + 30 + lnl + lxl, size); p += 46 + nl + xl + cl; }
  return out;
}
async function openProjectFile(f) {
  try {
    let data, files = null; if (/\.zip$/i.test(f.name)) { files = readZip(await f.arrayBuffer()); data = JSON.parse(new TextDecoder().decode(files['project.json'])); } else data = JSON.parse(await f.text());
    if (data && data.OTIO_SCHEMA) return importOtio(data);
    const p = data.project || data; if (!p || !p.clips || !p.tracks) throw new Error('Not a Cinematic Studio project');
    snap();
    if (files && data.media) { for (const mm of data.media) { if (M[mm.id] || !files[mm.file]) continue; const blob = new Blob([files[mm.file]], { type: mm.mime || '' }); const m = Object.assign({}, mm, { blob, url: URL.createObjectURL(blob) }); if (m.wave) m.wave = Float32Array.from(m.wave); M[m.id] = m; if (m.type === 'image') loadImg(m); else decodeAudio(blob).then(b => { if (b) m.buf = b; }); persistMedia(m); }
      if (data.luts) for (const k in data.luts) LUTS[k] = { name: data.luts[k].name, size: data.luts[k].size, data: Float32Array.from(data.luts[k].data) }; }
    // relink by name when ids differ (project .json saved on another machine)
    const byName = {}; for (const m of Object.values(M)) byName[m.name] = m.id; const missing = new Set();
    for (const c of p.clips) if (c.media && !M[c.media]) { const want = (data.media || []).find(x => x.id === c.media); const nid = want && byName[want.name]; if (nid) c.media = nid; else missing.add(want ? want.name : c.name); }
    P = p; afterProjectLoad(); changed(); toast(missing.size ? `Project opened. ${missing.size} file${missing.size === 1 ? ' is' : 's are'} offline — import ${[...missing].slice(0, 3).join(', ')}${missing.size > 3 ? '…' : ''} to relink.` : 'Project opened.', 6000);
  } catch (e) { toast('Could not open: ' + e.message, 5000); }
}
function pickProject() { const i = document.createElement('input'); i.type = 'file'; i.accept = '.json,.zip,.otio'; i.onchange = () => i.files[0] && openProjectFile(i.files[0]); i.click(); }
/* relink: importing a file with the same name as an offline clip reconnects it */
listeners.push && listeners.push((ev) => { if (ev !== 'import') return; let n = 0; for (const c of P.clips) if (c.media && !M[c.media]) { const m = Object.values(M).find(q => q.name === c.name || (c.name || '').startsWith(q.name)); if (m) { c.media = m.id; n++; } } if (n) { changed(); toast(`Relinked ${n} offline clip${n === 1 ? '' : 's'}.`); } });

/* ----- recovery snapshots (IndexedDB, last 12, every 2 min when changed) ----- */
let _recLast = '';
async function recoverySnapshot(force) { try { const j = JSON.stringify(P); if (!force && j === _recLast) return; _recLast = j; const arr = (await DB.get('kv', 'recovery')) || []; arr.push({ t: Date.now(), name: P.name, clips: P.clips.length, json: j }); while (arr.length > 12) arr.shift(); await DB.put('kv', arr, 'recovery'); } catch (e) { } }
setInterval(() => recoverySnapshot(false), 120000); addEventListener('beforeunload', () => { try { recoverySnapshot(true); } catch (e) { } });
async function openRecovery() {
  const arr = ((await DB.get('kv', 'recovery')) || []).slice().reverse();
  openModal('Recovery snapshots', arr.length ? `<p class="small muted">A snapshot of your timeline is kept every 2 minutes and when you close the tab (last 12). Restoring is undoable.</p><div class="lst">${arr.map((r, i) => `<button class="li" data-rec="${i}"><span class="grow"><b>${esc(r.name || 'Untitled')}</b><br><span class="small muted">${new Date(r.t).toLocaleString()} · ${r.clips} clips</span></span><span class="small">Restore</span></button>`).join('')}</div>` : '<p class="small muted">No snapshots yet — one is taken every 2 minutes while you edit.</p>', '<button data-rec="close">Close</button>');
  const h = e => { const b = e.target.closest('[data-rec]'); if (!b) return; if (b.dataset.rec === 'close') return closeModal(); const r = arr[+b.dataset.rec]; snap(); P = JSON.parse(r.json); afterProjectLoad(); changed(); closeModal(); toast('Snapshot restored — Undo goes back.'); };
  $('#mBody').onclick = h; $('#mFoot').onclick = h;
}
/* ----- undo history ----- */
function openHistory() {
  const n = H.u.length; const rows = []; for (let i = n - 1; i >= Math.max(0, n - 60); i--) rows.push(`<button class="li" data-hist="${n - i}"><span class="grow">Step ${i + 1}</span><span class="small muted">${H_META[H_META.length - (n - i)] ? new Date(H_META[H_META.length - (n - i)]).toLocaleTimeString() : ''}</span><span class="small">Go back ${n - i}</span></button>`);
  openModal('Edit history', `<p class="small muted">${n} undo step${n === 1 ? '' : 's'} · ${H.r.length} redo step${H.r.length === 1 ? '' : 's'}. Click a step to return to the state before it (redo still works).</p><div class="lst" style="max-height:50vh;overflow:auto">${rows.join('') || '<p class="small muted">Nothing to undo yet.</p>'}</div>`, '<button data-hist="close">Close</button>');
  const h = e => { const b = e.target.closest('[data-hist]'); if (!b) return; if (b.dataset.hist === 'close') return closeModal(); const k = +b.dataset.hist; for (let i = 0; i < k; i++) { H.r.push(JSON.stringify(P)); P = JSON.parse(H.u.pop()); H_META.pop(); } afterProjectLoad(); changed(); updHistBtns(); closeModal(); toast(`Went back ${k} step${k === 1 ? '' : 's'}.`); };
  $('#mBody').onclick = h; $('#mFoot').onclick = h;
}

/* ----- OpenTimelineIO export / import, CMX3600 EDL ----- */
const RT = (v, r) => ({ OTIO_SCHEMA: 'RationalTime.1', rate: r, value: Math.round(v * r) });
const TR = (s, d, r) => ({ OTIO_SCHEMA: 'TimeRange.1', start_time: RT(s, r), duration: RT(d, r) });
function exportOtio() {
  const r = P.fps || 30, tracks = [];
  for (const tr of P.tracks.slice().reverse()) {
    const kind = tr.kind === 'audio' ? 'Audio' : 'Video'; const cs = P.clips.filter(c => c.track === tr.id).sort((a, b) => a.start - b.start); if (!cs.length) continue;
    const children = []; let t = 0;
    for (const c of cs) { if (c.start > t + 1e-3) children.push({ OTIO_SCHEMA: 'Gap.1', name: '', source_range: TR(0, c.start - t, r) }); const m = M[c.media];
      const ref = c.kind === 'text' || c.kind === 'sticker' ? { OTIO_SCHEMA: 'GeneratorReference.1', generator_kind: c.kind === 'text' ? 'Title' : 'Shape', parameters: c.kind === 'text' ? { text: c.text.content } : { shape: c.sticker.shape } } : { OTIO_SCHEMA: 'ExternalReference.1', target_url: m ? m.name : (c.name || ''), available_range: m && m.dur ? TR(0, m.dur, r) : null };
      const cl = { OTIO_SCHEMA: 'Clip.2', name: c.name || (m && m.name) || c.kind, source_range: TR(c.in || 0, c.dur * (c.speed || 1), r), media_references: { DEFAULT_MEDIA: ref }, active_media_reference_key: 'DEFAULT_MEDIA', effects: [], markers: [], metadata: { cinematic_studio: { id: c.id, kind: c.kind, speed: c.speed, kb: c.kb, grade_look: c.grade && c.grade.look, stack: (c.stack || []).map(e => e.type) } } };
      if (c.speed && c.speed !== 1) cl.effects.push({ OTIO_SCHEMA: 'LinearTimeWarp.1', name: 'speed', effect_name: 'LinearTimeWarp', time_scalar: c.speed });
      if (c.trans && c.trans.type && children.length) children.push({ OTIO_SCHEMA: 'Transition.1', name: TRANS[c.trans.type] ? TRANS[c.trans.type].n : c.trans.type, transition_type: c.trans.type === 'cross' ? 'SMPTE_Dissolve' : 'Custom_Transition', in_offset: RT(0, r), out_offset: RT(c.trans.dur, r), metadata: { cinematic_studio: c.trans } });
      children.push(cl); t = clipEnd(c); }
    tracks.push({ OTIO_SCHEMA: 'Track.1', name: tr.name + ' ' + tr.id, kind, children, metadata: { cinematic_studio: { id: tr.id, kind: tr.kind } } });
  }
  const tl = { OTIO_SCHEMA: 'Timeline.1', name: P.name || 'Timeline', global_start_time: RT(0, r), tracks: { OTIO_SCHEMA: 'Stack.1', name: 'tracks', children: tracks }, metadata: { cinematic_studio: { aspect: P.aspect, fps: r, markers: P.markers } } };
  saveBlob(new Blob([JSON.stringify(tl, null, 1)], { type: 'application/json' }), projFileName('.otio'));
}
function importOtio(tl) {
  const r0 = v => v ? v.value / v.rate : 0; snap(); const byName = {}; for (const m of Object.values(M)) byName[m.name] = m.id; let n = 0, off = 0;
  for (const tr of (tl.tracks && tl.tracks.children) || []) { const audio = tr.kind === 'Audio'; let tid = null, t = 0;
    for (const ch of tr.children || []) { if (ch.OTIO_SCHEMA.startsWith('Gap')) { t += r0(ch.source_range.duration); continue; } if (!ch.OTIO_SCHEMA.startsWith('Clip')) continue;
      const ref = ch.media_references ? ch.media_references[ch.active_media_reference_key || 'DEFAULT_MEDIA'] : ch.media_reference; const sr = ch.source_range; const d = r0(sr.duration), inn = r0(sr.start_time);
      if (!tid) tid = audio ? addTrackSilent('audio') : (ref && ref.OTIO_SCHEMA.startsWith('Generator') ? addTrackSilent('text') : addTrackSilent('video'));
      if (ref && ref.OTIO_SCHEMA.startsWith('Generator')) { if (ref.parameters && ref.parameters.text) P.clips.push(mkClip({ track: tid, kind: 'text', start: t, dur: d, text: defText({ content: ref.parameters.text }), name: ch.name })); }
      else { const url = ref && ref.target_url || ch.name, base = url.split(/[\\/]/).pop(), mid = byName[base] || byName[ch.name]; const m = mid && M[mid];
        const c = mkClip({ track: tid, kind: audio ? 'audio' : m && m.type === 'image' ? 'image' : 'video', media: mid || null, start: t, dur: d, in: inn, name: base }); if (!mid) off++; P.clips.push(c); }
      t += d; n++; } }
  afterProjectLoad(); changed(); toast(`Imported ${n} clips from OTIO${off ? ` — ${off} offline; import the media files with the same names to relink` : ''}.`, 5500);
}
function exportEdl() {
  const r = Math.round(P.fps || 30), tc = s => { const f = Math.round(s * r), h = Math.floor(f / (3600 * r)), m = Math.floor(f / (60 * r)) % 60, sec = Math.floor(f / r) % 60, fr = f % r; return [h, m, sec, fr].map(v => String(v).padStart(2, '0')).join(':'); };
  let s = `TITLE: ${(P.name || 'Timeline').toUpperCase()}\nFCM: NON-DROP FRAME\n\n`; let i = 1;
  for (const c of P.clips.filter(c => c.track === 'V1').sort((a, b) => a.start - b.start)) { const m = M[c.media], reel = (m ? m.name : 'AX').replace(/[^\w]/g, '').slice(0, 8).toUpperCase() || 'AX', src0 = c.in || 0, src1 = src0 + c.dur * (c.speed || 1);
    const tt = c.trans && c.trans.type ? 'D' : 'C', td = c.trans && c.trans.type ? String(Math.round(c.trans.dur * r)).padStart(3, '0') : '   ';
    s += `${String(i++).padStart(3, '0')}  ${reel.padEnd(8)} V     ${tt}    ${td} ${tc(src0)} ${tc(src1)} ${tc(c.start)} ${tc(clipEnd(c))}\n* FROM CLIP NAME: ${m ? m.name : c.name || ''}\n\n`; }
  saveBlob(new Blob([s], { type: 'text/plain' }), projFileName('.edl'));
}

/* ----- preview vs export check: renders the playhead frame at preview and export resolution ----- */
async function compareQuality() {
  const t = S.time, pv = document.createElement('canvas'); pv.width = R.cv.width; pv.height = R.cv.height; renderFrame(t); pv.getContext('2d').drawImage(R.cv, 0, 0);
  const { W, H, sc } = exportSize(XO || { short: 'src' }); const sv = { w: R.cv.width, h: R.cv.height };
  S.offline = true; S.exporting = true; S.exportScale = sc; resizeStage(); await prepareFrame(t); renderFrame(t); const ex = document.createElement('canvas'); ex.width = W; ex.height = H; ex.getContext('2d').drawImage(R.cv, 0, 0);
  S.offline = false; S.exporting = false; resizeStage(); S.dirty = true;
  const crop = (src, size = 420) => { const c = document.createElement('canvas'); c.width = size; c.height = size * .6; const x = c.getContext('2d'); x.imageSmoothingEnabled = false; const sw = src.width * .18, sh = sw * .6; x.drawImage(src, src.width / 2 - sw / 2, src.height / 2 - sh / 2, sw, sh, 0, 0, c.width, c.height); return c.toDataURL('image/png'); };
  openModal('Preview vs export', `<p class="small muted">The centre of the frame at the playhead, magnified. The preview is drawn at the viewer’s size for speed; export renders every frame at full resolution (${W}×${H}) from your original files.</p><div class="row w" style="gap:12px;align-items:flex-start"><figure style="margin:0"><img src="${crop(pv)}" style="width:100%;max-width:420px;border-radius:8px;image-rendering:pixelated"><figcaption class="small muted">Preview · ${sv.w}×${sv.h}</figcaption></figure><figure style="margin:0"><img src="${crop(ex)}" style="width:100%;max-width:420px;border-radius:8px;image-rendering:pixelated"><figcaption class="small muted">Export · ${W}×${H}</figcaption></figure></div>`, '<button data-cq="close" onclick="closeModal()">Close</button>');
}
/* ----- project menu ----- */
function openProjectMenu() {
  openModal('Project', `<div class="lst">
   <button class="li" data-pm="new"><span class="grow"><b>Start over (new project)</b><br><span class="small muted">Empty timeline; your imported media stays in the library. Undo brings the old timeline back.</span></span></button>
   <button class="li" data-pm="open"><span class="grow"><b>Open project…</b><br><span class="small muted">.cinematic.json, .cinematic.zip package or an OpenTimelineIO .otio timeline</span></span></button>
   <button class="li" data-pm="json"><span class="grow"><b>Save project file (.cinematic.json)</b><br><span class="small muted">Timeline and settings; media relinks by file name</span></span></button>
   <button class="li" data-pm="zip"><span class="grow"><b>Save project package (.cinematic.zip)</b><br><span class="small muted">Timeline + every original media file + LUTs, uncompressed — open it on any computer</span></span></button>
   <button class="li" data-pm="otio"><span class="grow"><b>Export timeline — OpenTimelineIO (.otio)</b><br><span class="small muted">For DaVinci Resolve, Premiere (via OTIO), Kdenlive, Nuke Studio, RV</span></span></button>
   <button class="li" data-pm="edl"><span class="grow"><b>Export main track — CMX3600 EDL</b><br><span class="small muted">Universal cut list</span></span></button>
   <button class="li" data-pm="srt"><span class="grow"><b>Export captions (.srt)</b></span></button>
   <button class="li" data-pm="len"><span class="grow"><b>Change film length…</b><br><span class="small muted">Rescale the main track to 15 s, 30 s, 60 s or any length</span></span></button>
   <button class="li" data-pm="hist"><span class="grow"><b>Edit history</b><br><span class="small muted">Jump back any number of steps</span></span></button>
   <button class="li" data-pm="rec"><span class="grow"><b>Recovery snapshots</b><br><span class="small muted">Automatic backups every 2 minutes</span></span></button>
   <button class="li" data-pm="cmp"><span class="grow"><b>Compare preview vs export quality</b></span></button></div>`, '<button data-pm="close">Close</button>');
  const h = e => { const b = e.target.closest('[data-pm]'); if (!b) return; const a = b.dataset.pm; if (a !== 'json' && a !== 'srt') closeModal();
    ({ new: startOver, open: pickProject, json: saveProjectJson, zip: saveProjectPackage, otio: exportOtio, edl: exportEdl, srt: () => exportSubs('srt'), hist: openHistory, rec: openRecovery, cmp: compareQuality, len: () => { const v = prompt('New length of the main track in seconds (e.g. 15, 30, 60):', '30'); if (v) fitDuration(parseFloat(v)); }, close: () => { } })[a](); };
  $('#mBody').onclick = h; $('#mFoot').onclick = h;
}

/* ----- change the film's length: rescales the main track, keeping order, transitions and beat feel ----- */
function fitDuration(target) {
  const v1 = P.clips.filter(c => c.track === 'V1').sort((a, b) => a.start - b.start); if (!v1.length) return toast('Nothing on the main track yet.');
  const cur = clipEnd(v1[v1.length - 1]) - v1[0].start; if (!(target > 1)) return; const k = target / cur; snap();
  let t = v1[0].start; const old = v1.map(c => [c.start, clipEnd(c)]);
  for (const c of v1) { let d = c.dur * k; if (c.kind === 'video') { const m = M[c.media]; const max = m && m.dur ? (m.dur - (c.in || 0)) / (c.speed || 1) : d; d = Math.min(d, max); } d = Math.max(.3, d); if (c.trans) c.trans.dur = Math.min(c.trans.dur, d * .5); c.start = t; c.dur = d; t += d; }
  // move linked clips (titles, overlays) proportionally with the shot they sat on
  for (const c of P.clips) { if (c.track === 'V1' || trackById(c.track).kind === 'audio') continue; const i = old.findIndex(([a, b]) => c.start >= a - 1e-3 && c.start < b); if (i < 0) continue; const rel = (c.start - old[i][0]) / (old[i][1] - old[i][0]); c.start = v1[i].start + rel * v1[i].dur; c.dur = Math.min(c.dur, Math.max(.5, c.dur * k)); }
  changed(); const got = t - v1[0].start; toast(`Main track is now ${got.toFixed(1)} s${Math.abs(got - target) > .5 ? ' (videos can’t stretch past their footage)' : ''}. Music stays as is — Undo reverts.`, 5000);
}

function playFromStart() { closeTP && closeTP(); pause(); setTime(0); play(); }
function startOver() {
  if (!P.clips.length) return toast('The timeline is already empty.');
  openModal('Start over?', `<p>This clears the timeline (${P.clips.length} clips) and starts a new, empty project. Your imported photos, videos and music stay in the library, nothing is deleted from your computer, and <b>Undo</b> brings the old timeline back.</p>`, '<button data-so="no">Cancel</button><button class="pri" data-so="yes">Start over</button>');
  $('#mFoot').onclick = e => { const b = e.target.closest('[data-so]'); if (!b) return; closeModal(); if (b.dataset.so !== 'yes') return; recoverySnapshot(true); snap(); const keep = { aspect: P.aspect, w: P.w, h: P.h, fps: P.fps }; P = Object.assign(newProject(), keep); afterProjectLoad(); S.sel = new Set(); setTime(0); changed(); toast('New project started — the old one is in Undo and in Recovery snapshots.', 5000); };
}

/* Reset: undo every edit of this session in one step (Redo replays them) */
function resetAllEdits() {
  const n = H.u.length; if (!n) return toast('Nothing to reset — no edits yet.');
  openModal('Reset all edits?', `<p>This undoes all <b>${n} edit${n === 1 ? '' : 's'}</b> and puts the project back the way it was when you opened it. Your uploaded media stays in the library.</p><p class="small muted">Changed your mind? Press <b>Redo</b> to bring the edits back.</p>`, '<button data-rs="no">Cancel</button><button class="pri" data-rs="yes">Reset</button>');
  $('#mFoot').onclick = e => { const b = e.target.closest('[data-rs]'); if (!b) return; closeModal(); if (b.dataset.rs !== 'yes') return;
    pause(); while (H.u.length) { H.r.push(JSON.stringify(P)); P = JSON.parse(H.u.pop()); H_META.pop(); }
    afterProjectLoad(); S.sel = new Set(); changed(); updHistBtns(); toast(`Reset — ${n} edit${n === 1 ? '' : 's'} undone. Redo brings them back.`, 4500); };
}

/* ---------- auto-place imports, remove media ---------- */
function autoAddOn() { return LS.get('cs.autoAdd', true) !== false; }
function autoPlace(ms) {
  const vis = ms.filter(m => m.type === 'image' || m.type === 'video'), aud = ms.filter(m => m.type === 'audio'); if (!vis.length && !aud.length) return;
  snap(); let tid = trackById('V1') ? 'V1' : P.tracks.find(x => x.kind === 'video').id, t = trackClips(tid).reduce((a, c) => Math.max(a, clipEnd(c)), 0), last = null;
  for (const m of vis) { last = addClipFromMedia(m, tid, t); t = clipEnd(last); }
  for (const m of aud) { const music = P.tracks.find(x => x.id === 'A2') || P.tracks.filter(x => x.kind === 'audio').pop(); const free = !P.clips.some(c => c.track === music.id); last = addClipFromMedia(m, free ? music.id : freeAudioTrack(0, m.dur || 1), 0); if (free) emit('music'); }
  if (last) S.sel = new Set([last.id]); changed(); emit('arrange');
  const parts = []; if (vis.length) parts.push(`${vis.length} photo${vis.length === 1 ? '' : 's'}/video${vis.length === 1 ? '' : 's'} on the main track`); if (aud.length) parts.push(`${aud.length} audio file${aud.length === 1 ? '' : 's'} on the music track`);
  toast(`Added ${parts.join(' and ')}. Undo takes them off; untick “Auto-add” in Media to stop this.`, 5000);
}
function removeMediaAsk(ids) {
  ids = ids.filter(id => M[id]); if (!ids.length) return; const clips = P.clips.filter(c => ids.includes(c.media)), one = ids.length === 1 ? M[ids[0]] : null;
  openModal(one ? `Remove “${esc(one.name)}”?` : `Remove all ${ids.length} media files?`, `<p>${one ? 'This file' : 'All uploaded files'} will be removed from the studio${clips.length ? `, along with <b>${clips.length} clip${clips.length === 1 ? '' : 's'}</b> on the timeline that use ${one ? 'it' : 'them'}` : ''}. Titles, text and settings stay.</p><p class="small muted">Your original files on your computer or phone are not touched — you can import them again any time. This can’t be undone.</p>`,
    `<button data-rmm="no">Cancel</button><button class="pri" data-rmm="yes">Remove</button>`);
  $('#mFoot').onclick = e => { const b = e.target.closest('[data-rmm]'); if (!b) return; closeModal(); if (b.dataset.rmm !== 'yes') return; removeMedia(ids); };
}
function removeMedia(ids) {
  pause(); const set = new Set(ids), n = P.clips.length; P.clips = P.clips.filter(c => !set.has(c.media));
  for (const id of ids) { if (EL[id]) { try { EL[id].el.pause(); EL[id].el.removeAttribute('src'); EL[id].el.load(); } catch (e) { } delete EL[id]; } const m = M[id]; try { m.url && URL.revokeObjectURL(m.url); } catch (e) { } delete M[id]; try { DB.del('media', id); } catch (e) { } }
  // history entries may refer to removed files, so they are cleared
  H.u.length = 0; H.r.length = 0; H_META.length = 0; updHistBtns();
  S.sel = new Set(); S.libSel = null; changed(); renderLib(); autosave(); const k = n - P.clips.length;
  toast(`Removed ${ids.length} file${ids.length === 1 ? '' : 's'}${k ? ` and ${k} clip${k === 1 ? '' : 's'}` : ''}.`, 4000);
}
