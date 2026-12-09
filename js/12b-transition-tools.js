'use strict';
/* ---------- transition tools: favourites, presets, easing, multi-cut apply, copy/paste, ripple / overwrite fit ---------- */
const LS = { get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } } };
const TFAV = new Set(LS.get('cs.transFav', ['cineDissolve', 'whip', 'flash', 'zoomBlur', 'lightLeak']));
const saveFav = () => LS.set('cs.transFav', [...TFAV]);
const TPRESET_DEFAULTS = [
  { name: 'Soft film dissolve', t: { type: 'cineDissolve', dur: 1.2, int: .8, ease: 'smooth' } },
  { name: 'Punchy whip', t: { type: 'whip', dur: .35, int: 1.2, ease: 'easeInOut', dir: 'left' } },
  { name: 'Beat flash', t: { type: 'flashCut', dur: .3, int: 1, ease: 'linear' } },
  { name: 'Dreamy lens blur', t: { type: 'lensBlur', dur: 1, int: 1, ease: 'smooth' } },
  { name: 'Velocity hit', t: { type: 'velocity', dur: .5, int: 1.2, ease: 'linear' } },
];
let TPRESETS = LS.get('cs.transPresets', null) || TPRESET_DEFAULTS.slice();
const savePresets = () => LS.set('cs.transPresets', TPRESETS);
const EASES = [['linear', 'Linear'], ['easeIn', 'Ease in'], ['easeOut', 'Ease out'], ['easeInOut', 'Ease in-out'], ['smooth', 'Smooth'], ['overshoot', 'Overshoot']];
const DIRN = [['left', 'Left'], ['right', 'Right'], ['up', 'Up'], ['down', 'Down']];
if (typeof S.editMode === 'undefined') S.editMode = LS.get('cs.editMode', 'overwrite');

/* how many seconds of real footage the outgoing clip has after its out-point */
function tailHandle(A) { if (!A) return 0; const m = M[A.media]; if (!m || A.kind === 'image' || m.type === 'image') return Infinity; if (A.reverse) return Math.max(0, A.in || 0) / (A.speed || 1); const end = (A.in || 0) + srcSpan(A); return Math.max(0, ((m.dur || 0) - end) / (A.speed || 1)); }
/* plan what fitting a transition of duration d at cut c means in each mode */
function fitPlan(c, d, mode = S.editMode) {
  const A = prevAdj(c), have = tailHandle(A), short = Math.max(0, d - have);
  if (!A || short < 1 / P.fps) return { ok: true, short: 0, changes: [], apply() { } };
  if (mode === 'ripple') {
    const later = P.clips.filter(o => o.track === c.track && o.start >= c.start - 1e-6);
    const cut = Math.min(short, A.dur - .2);
    return { ok: false, short, mode, changes: [`Trim the end of “${A.name || 'previous clip'}” by ${cut.toFixed(2)} s so the transition blends real frames`, `Move ${later.length} clip${later.length === 1 ? '' : 's'} on ${c.track} earlier by ${cut.toFixed(2)} s (gap closes, film gets ${cut.toFixed(2)} s shorter)`, 'Nothing is deleted — undo restores everything'],
      apply() { A.dur -= cut; for (const o of later) o.start -= cut; } };
  }
  return { ok: false, short, mode, changes: [`“${A.name || 'previous clip'}” has only ${have.toFixed(2)} s of footage after its out-point`, `The last ${short.toFixed(2)} s of the transition will hold its final frame`, 'No clips move — the timeline length stays the same'], apply() { } };
}
/* apply a transition object to several cuts at once, with a preview of timeline changes when footage is short */
function applyTransTo(targets, tr, label = 'Apply transition') {
  targets = targets.filter(c => c && prevAdj(c));
  if (!targets.length) return toast('No cuts to apply to — select clips that sit directly after another clip.');
  const plans = targets.map(c => ({ c, f: fitPlan(c, tr.dur) })).filter(q => !q.f.ok);
  const go = () => { snap(); for (const c of targets) { c.trans = deep(tr); if (tr.type === 'aiAuto') c.trans.resolved = autoTransition(c); } if (S.editMode === 'ripple') for (const q of plans.sort((a, b) => b.c.start - a.c.start)) fitPlan(q.c, tr.dur, 'ripple').apply(); emit('transition'); changed(); toast(`${TRANS[tr.type].n} applied to ${targets.length} cut${targets.length === 1 ? '' : 's'}.`); };
  if (!plans.length || S.editMode !== 'ripple') { go(); if (plans.length) toast(`${plans.length} cut${plans.length === 1 ? ' has' : 's have'} short footage — the last frames hold (Overwrite mode). Switch to Ripple to trim instead.`, 4500); return; }
  const list = plans.map(q => `<li><b>${esc(q.c.name || 'clip')}</b> at ${fmtT(q.c.start)}<ul>${q.f.changes.map(s => `<li>${esc(s)}</li>`).join('')}</ul></li>`).join('');
  openModal(label + ' — timeline changes', `<p class="small">Ripple mode will change the timeline so every transition uses real footage. Review before applying:</p><ol class="small">${list}</ol>`, `<button data-tfit="cancel">Cancel</button><button data-tfit="overwrite">Hold last frame instead</button><button class="pri" data-tfit="ok">Apply ripple changes</button>`);
  $('#mFoot').onclick = e => { const b = e.target.closest('[data-tfit]'); if (!b) return; $('#mFoot').onclick = null; const a = b.dataset.tfit; closeModal(); if (a === 'ok') go(); else if (a === 'overwrite') { const m = S.editMode; S.editMode = 'overwrite'; go(); S.editMode = m; } };
}
function setEditMode(m) { S.editMode = m; LS.set('cs.editMode', m); toast(m === 'ripple' ? 'Ripple: when footage is short, transitions trim the clip and close the gap.' : 'Overwrite: clips never move; short footage holds its last frame.', 3500); }
function selectedCuts() { const cs = selClips().filter(c => (c.kind === 'video' || c.kind === 'image') && prevAdj(c)); return cs; }
function copyTrans(c) { if (!c || !c.trans) return toast('This cut has no transition to copy.'); S.transClip = deep(c.trans); toast(`Copied ${TRANS[c.trans.type].n}.`); }
function pasteTrans(targets) { if (!S.transClip) return toast('Copy a transition first.'); applyTransTo(targets, S.transClip, 'Paste transition'); }
function randomTrans(c) { const ks = Object.keys(TRANS).filter(k => !TRANS[k].base && k !== 'aiAuto'); const k = ks[Math.floor(Math.random() * ks.length)]; setTrans(c, k); }

/* ---------- picker ---------- */
function tpMatch(k, q) { const T = TRANS[k]; return !q || (T.n + ' ' + (T.aka || '') + ' ' + k + ' ' + T.cat).toLowerCase().includes(q); }
function tpKeys() {
  const out = [];
  if (TP.cat === '★ Favourites') { for (const k of TFAV) if (TRANS[k] && tpMatch(k, TP.q)) out.push(k); return out; }
  for (const cat of TCATS) { if (TP.cat !== 'All' && TP.cat !== cat) continue; for (const k of TCAT[cat]) if (TRANS[k] && !out.includes(k) && tpMatch(k, TP.q)) out.push(k); }
  return out;
}
function renderTP() {
  const c = clipById(S.tpClip); if (!c) return closeTP(); const pv = prevAdj(c), cur = c.trans && c.trans.type, tr = c.trans, nSel = selectedCuts().length;
  const fit = tr ? fitPlan(c, tr.dur) : { ok: true };
  const opt = (arr, v) => arr.map(([k, n]) => `<option value="${k}" ${v === k ? 'selected' : ''}>${n}</option>`).join('');
  $('#tpick').innerHTML = `<div class="ph" style="border:0"><svg class="i"><use href="#i-diamond"/></svg><div class="grow" style="min-width:0"><h3>Transition</h3><span class="small muted" style="display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(pv ? (pv.name || 'clip') : 'Black (start of film)')} → ${esc(c.name || 'clip')}</span></div><input type="text" id="tpq" placeholder="Search ${Object.keys(TRANS).length} transitions…" value="${esc(TP.q)}" style="width:190px"><button class="ib ghost" data-tp="close">${I('x')}</button></div>
 <div class="cats">${['All', '★ Favourites', ...TCATS].map(k => `<span class="chip ${TP.cat === k ? 'on' : ''}" data-tpcat="${esc(k)}">${esc(k)}</span>`).join('')}</div>
 <div class="tpgrid"><div class="tile ${!cur ? 'cur' : ''}" data-tpk=""><span class="th" style="display:grid;place-items:center;background:#111"><b class="small">Cut</b></span><span class="nm">None (straight cut)</span></div><div class="tile" data-tp="random" data-tip="Surprise me|Picks a random transition for this cut."><span class="th" style="display:grid;place-items:center;background:linear-gradient(135deg,#1a1d26,#2a1e3a)"><b class="small">🎲 Random</b></span><span class="nm">Random</span></div>${tpKeys().map(k => `<div class="tile ${cur === k ? 'cur' : ''}" data-tpk="${k}" draggable="true" data-trans="${k}" data-tip="${esc(TRANS[k].n)}|${esc(TRANS[k].d)} Drag onto any clip to apply."><span class="th"><canvas data-tprev="${k}" width="160" height="90"></canvas></span><span class="fav ${TFAV.has(k) ? 'on' : ''}" data-tfav="${k}" title="Favourite">★</span><span class="nm">${esc(TRANS[k].n)}</span></div>`).join('')}</div>
 ${tr ? `<div class="tpf tpctl">
   <label class="small">Duration</label><input type="range" min=".05" max="${Math.max(.2, Math.min(4, c.dur)).toFixed(2)}" step=".01" value="${tr.dur}" data-tpdur><input type="number" class="v" min=".05" max="10" step=".01" value="${tr.dur.toFixed(2)}" data-tpdurn style="width:64px"><span class="small muted">s</span>
   <label class="small">Intensity</label><input type="range" min="0" max="2" step=".05" value="${tr.int ?? 1}" data-tpint>
   <label class="small">Easing</label><select data-tpease>${opt(EASES, tr.ease || 'linear')}</select>
   ${TRANS[tr.type] && TRANS[tr.type].dir ? `<label class="small">Direction</label><select data-tpdir>${opt(DIRN, tr.dir || 'left')}</select>` : ''}
 </div>
 ${fit.ok ? '' : `<div class="tpwarn small">⚠ ${esc(fit.changes[0])}. ${S.editMode === 'ripple' ? 'Ripple will trim it when you press Fit.' : 'Its last frame holds (Overwrite).'} <button class="small" data-tp="fit">${S.editMode === 'ripple' ? 'Fit with ripple…' : 'Shorten to fit'}</button></div>`}` : ''}
 <div class="tpf">
  <span class="seg"><button class="small ${S.editMode === 'overwrite' ? 'on' : ''}" data-tp="mode:overwrite" data-tip="Overwrite|Clips never move. If footage runs out, the last frame holds.">Overwrite</button><button class="small ${S.editMode === 'ripple' ? 'on' : ''}" data-tp="mode:ripple" data-tip="Ripple|If footage runs out, the clip is trimmed and later clips move to close the gap — you see the changes first.">Ripple</button></span>
  <select data-tppreset style="max-width:160px"><option value="">Presets…</option>${TPRESETS.map((p, i) => `<option value="${i}">${esc(p.name)}</option>`).join('')}</select>
  ${tr ? `<button class="small" data-tp="savePreset" data-tip="Save preset|Stores this transition, duration, intensity and easing for later.">Save preset</button>` : ''}
  <span class="sp"></span>
  ${tr ? `<button class="small" data-tp="preview">${I('play')} Preview</button><button class="small" data-tp="copy">Copy</button>` : ''}<button class="small" data-tp="paste" ${S.transClip ? '' : 'disabled'}>Paste</button>
  ${tr ? `<button class="small" data-tp="next" data-tip="Duplicate to next cut|Copies this transition onto the following cut.">→ Next cut</button>${nSel > 1 ? `<button class="small" data-tp="sel">Apply to ${nSel} selected</button>` : ''}<button class="small" data-tp="all">Apply to all cuts</button><button class="small" data-tp="remove">Remove</button>` : ''}
  <button class="small pri" data-tp="close">Done</button></div>`;
  drawTransThumbs();
}
function tpClick(e) {
  const fv = e.target.closest('[data-tfav]'); if (fv) { e.stopPropagation(); const k = fv.dataset.tfav; TFAV.has(k) ? TFAV.delete(k) : TFAV.add(k); saveFav(); renderTP(); return; }
  const b = e.target.closest('[data-tpk],[data-tpcat],[data-tp]'); if (!b) return; const c = clipById(S.tpClip); if (!c) return;
  if (b.dataset.tpk !== undefined) { setTrans(c, b.dataset.tpk); renderTP(); if (c.trans) previewCut(c); return; }
  if (b.dataset.tpcat) { TP.cat = b.dataset.tpcat; renderTP(); return; }
  const a = b.dataset.tp;
  if (a === 'close') closeTP();
  else if (a === 'random') { randomTrans(c); renderTP(); previewCut(c); }
  else if (a === 'preview') previewCut(c);
  else if (a.startsWith('mode:')) { setEditMode(a.slice(5)); renderTP(); }
  else if (a === 'copy') { copyTrans(c); renderTP(); }
  else if (a === 'paste') { const t = selectedCuts(); pasteTrans(t.length > 1 ? t : [c]); renderTP(); }
  else if (a === 'all') applyTransTo(cutsList().filter(o => o !== c).concat([c]), c.trans, 'Apply to all cuts');
  else if (a === 'sel') applyTransTo(selectedCuts(), c.trans, 'Apply to selected cuts');
  else if (a === 'next') { const cs = cutsList(), i = cs.indexOf(c), n = cs.find((o, j) => j > i && o.track === c.track); if (!n) return toast('No later cut on this track.'); applyTransTo([n], c.trans, 'Duplicate to next cut'); S.tpClip = n.id; S.sel = new Set([n.id]); renderTP(); }
  else if (a === 'remove') { setTrans(c, ''); renderTP(); }
  else if (a === 'fit') { if (S.editMode === 'ripple') applyTransTo([c], c.trans, 'Fit transition'); else { snap(); const h = tailHandle(prevAdj(c)); c.trans.dur = Math.max(.05, Math.floor(h * P.fps) / P.fps); changed(); toast(`Shortened to ${c.trans.dur.toFixed(2)} s so it only uses real footage.`); } renderTP(); }
  else if (a === 'savePreset') { const n = prompt('Preset name', `${TRANS[c.trans.type].n} ${c.trans.dur.toFixed(1)}s`); if (n) { TPRESETS.push({ name: n.slice(0, 40), t: deep(c.trans) }); savePresets(); renderTP(); toast('Preset saved.'); } }
}
function tpInput(e) {
  const c = clipById(S.tpClip); if (!c) return; const t = e.target;
  if (t.id === 'tpq') { TP.q = t.value.toLowerCase(); const pos = t.selectionStart; renderTP(); const q = $('#tpq'); q.focus(); q.setSelectionRange(pos, pos); return; }
  if (t.dataset.tppreset !== undefined) { if (t.value === '') return; const p = TPRESETS[+t.value]; if (p) { snap(); c.trans = Object.assign({ dir: 'left' }, deep(p.t)); emit('transition'); changed(); renderTP(); previewCut(c); } return; }
  if (!c.trans) return; if (!S._tpEdit) { snap(); S._tpEdit = true; }
  if (t.dataset.tpdur !== undefined) { c.trans.dur = +t.value; const n = $('[data-tpdurn]'); if (n) n.value = (+t.value).toFixed(2); }
  if (t.dataset.tpdurn !== undefined && +t.value > 0) { c.trans.dur = clamp(+t.value, .05, 10); const r = $('[data-tpdur]'); if (r) r.value = c.trans.dur; }
  if (t.dataset.tpint !== undefined) c.trans.int = +t.value;
  if (t.dataset.tpease !== undefined) c.trans.ease = t.value;
  if (t.dataset.tpdir !== undefined) c.trans.dir = t.value;
  S.dirty = true; drawTimeline();
}
