'use strict';
/* ---------- captions (SRT / VTT import & export, script → timed captions) and intro / outro packs ---------- */
const CAP_STYLES = {
  clean: { n: 'Clean', t: { font: 'Inter', size: 50, weight: 600, y: .88, bg: 0, shadow: .6, anim: 'fade', animOut: 'fade', animDur: .15 } },
  box: { n: 'Boxed', t: { font: 'Inter', size: 48, weight: 600, y: .88, bg: .65, shadow: 0, anim: 'fade', animOut: 'fade', animDur: .15 } },
  viral: { n: 'Bold viral', t: { font: 'Montserrat', size: 78, weight: 800, y: .72, color: '#ffe14d', stroke: .9, strokeColor: '#000000', shadow: .3, upper: true, anim: 'pop', animOut: 'none', animDur: .25 } },
  karaoke: { n: 'Word by word', t: { font: 'Inter', size: 60, weight: 700, y: .8, shadow: .6, anim: 'word', animOut: 'none', animDur: .5 } },
};
const fmtSrt = (t, sep = ',') => { const ms = Math.round(t * 1000), h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, s = Math.floor(ms / 1000) % 60; return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}${sep}${String(ms % 1000).padStart(3, '0')}`; };
const parseTc = s => { const m = s.trim().match(/(?:(\d+):)?(\d+):(\d+)[,.](\d+)/); return m ? (+(m[1] || 0)) * 3600 + (+m[2]) * 60 + (+m[3]) + (+m[4].padEnd(3, '0').slice(0, 3)) / 1000 : NaN; };
function parseSubs(txt) {
  const out = []; txt = txt.replace(/\r/g, '').replace(/^WEBVTT[^\n]*\n/, '');
  for (const block of txt.split(/\n\s*\n/)) { const ls = block.split('\n').filter(l => l.trim()); const i = ls.findIndex(l => l.includes('-->')); if (i < 0) continue;
    const [a, b] = ls[i].split('-->'); const t0 = parseTc(a), t1 = parseTc(b.split(' ').filter(Boolean)[0] || b); const text = ls.slice(i + 1).join('\n').replace(/<[^>]+>/g, '').trim(); if (!isNaN(t0) && !isNaN(t1) && t1 > t0 && text) out.push({ t0, t1, text }); }
  return out;
}
function captionTrack() { let tr = P.tracks.find(t => t.kind === 'text' && t.name === 'Captions'); if (!tr) { const id = addTrackSilent('text'); tr = trackById(id); tr.name = 'Captions'; renderHeads(); } return tr.id; }
function addCaptions(list, style = S.capStyle || 'box', offset = 0) {
  if (!list.length) return toast('No captions found.'); snap(); const tr = captionTrack(), st = CAP_STYLES[style] || CAP_STYLES.box;
  for (const q of list) P.clips.push(mkClip({ track: tr, kind: 'text', start: q.t0 + offset, dur: Math.max(.3, q.t1 - q.t0), name: q.text.slice(0, 30), text: defText(Object.assign({}, st.t, { content: q.text })) }));
  changed(); toast(`${list.length} captions added on the Captions track (${st.n} style).`);
}
function importSubsFile() { const i = document.createElement('input'); i.type = 'file'; i.accept = '.srt,.vtt,text/vtt'; i.onchange = async () => { const f = i.files[0]; if (f) addCaptions(parseSubs(await f.text())); }; i.click(); }
function exportSubs(fmt = 'srt') {
  const tr = P.tracks.find(t => t.kind === 'text' && t.name === 'Captions'); const cs = P.clips.filter(c => c.kind === 'text' && (tr ? c.track === tr.id : true)).sort((a, b) => a.start - b.start);
  if (!cs.length) return toast('No captions or titles to export.');
  const sep = fmt === 'vtt' ? '.' : ','; let s = fmt === 'vtt' ? 'WEBVTT\n\n' : '';
  cs.forEach((c, i) => { s += `${fmt === 'srt' ? (i + 1) + '\n' : ''}${fmtSrt(c.start, sep)} --> ${fmtSrt(clipEnd(c), sep)}\n${c.text.content}\n\n`; });
  saveBlob(new Blob([s], { type: 'text/plain' }), (P.name || 'captions').replace(/[^\w\- ]+/g, '') + '.' + fmt);
}
/* split a typed script into captions timed over [t0, t1] by syllable-ish weight */
function scriptToCaptions(text, t0, t1, maxChars = 42) {
  const words = text.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean); if (!words.length) return [];
  const lines = []; let cur = '';
  for (const w of words) { if ((cur + ' ' + w).trim().length > maxChars || /[.!?]$/.test(cur)) { if (cur) lines.push(cur); cur = w; } else cur = (cur + ' ' + w).trim(); } if (cur) lines.push(cur);
  const wt = lines.map(l => l.length + 6), tot = wt.reduce((a, b) => a + b, 0); let t = t0; return lines.map((l, i) => { const d = (t1 - t0) * wt[i] / tot; const q = { t0: t, t1: t + d - .04, text: l }; t += d; return q; });
}
function openCaptions() {
  const voice = P.clips.filter(c => c.kind === 'audio' || (c.kind === 'video' && M[c.media] && M[c.media].hasAudio)).sort((a, b) => a.start - b.start)[0];
  const t0 = voice ? voice.start : 0, t1 = voice ? clipEnd(voice) : Math.max(5, projDur());
  openModal('Captions & subtitles', `<p class="small muted">Import an SRT/VTT file, or paste your script and it’s split into readable caption lines timed across the range below. Captions are normal text clips on a <b>Captions</b> track — edit, restyle or move them like any title.</p>
   <div class="row w" style="margin:8px 0"><label class="small">Style</label><select id="capSt">${Object.entries(CAP_STYLES).map(([k, s]) => `<option value="${k}" ${S.capStyle === k ? 'selected' : ''}>${s.n}</option>`).join('')}</select><button class="small" data-cap="import">Import .srt / .vtt</button><button class="small" data-cap="srt">Export .srt</button><button class="small" data-cap="vtt">Export .vtt</button><button class="small" data-cap="restyle">Restyle existing</button></div>
   <textarea id="capTxt" rows="7" style="width:100%" placeholder="Paste or type the script / voice-over here…"></textarea>
   <div class="row w" style="margin-top:6px"><label class="small">From</label><input id="capA" type="number" step=".1" value="${t0.toFixed(1)}" style="width:80px"><label class="small">to</label><input id="capB" type="number" step=".1" value="${t1.toFixed(1)}" style="width:80px"><span class="small muted">s ${voice ? '(matched to “' + esc(voice.name || 'voice') + '”)' : ''}</span><label class="small">Max chars/line</label><input id="capN" type="number" value="42" style="width:60px"></div>`,
    `<button data-cap="close">Close</button><span style="flex:1"></span><button class="pri" data-cap="make">Create captions</button>`);
  const h = e => { const b = e.target.closest('[data-cap]'); if (!b) return; const a = b.dataset.cap; S.capStyle = $('#capSt') ? $('#capSt').value : S.capStyle;
    if (a === 'close') closeModal(); else if (a === 'import') { closeModal(); importSubsFile(); } else if (a === 'srt' || a === 'vtt') exportSubs(a);
    else if (a === 'restyle') { const tr = P.tracks.find(t => t.name === 'Captions'); if (!tr) return toast('No Captions track yet.'); snap(); const st = CAP_STYLES[S.capStyle]; for (const c of P.clips) if (c.track === tr.id && c.text) Object.assign(c.text, st.t); changed(); toast('Captions restyled.'); }
    else if (a === 'make') { const q = scriptToCaptions($('#capTxt').value, +$('#capA').value, +$('#capB').value, +$('#capN').value || 42); closeModal(); addCaptions(q, S.capStyle); } };
  $('#mBody').onclick = h; $('#mFoot').onclick = h;
}
/* ---------- intro / outro packs: several animated layers placed at once ---------- */
const PACKS = {
  introCine: { n: 'Cinematic intro', d: 4.5, layers: [
    { k: 'text', at: .2, dur: 4.2, t: { content: 'THE JOURNEY', font: 'Cormorant Garamond', size: 130, weight: 600, spacing: 40, upper: true, anim: 'tracking', animDur: 2.4, y: .47 } },
    { k: 'text', at: 1.4, dur: 3, t: { content: 'A FILM BY YOUR NAME', font: 'Montserrat', size: 30, weight: 400, spacing: 60, anim: 'fade', animDur: 1.2, y: .6, shadow: .2 } },
    { k: 'sticker', at: .9, dur: 3.6, s: { shape: 'line', color: '#ffffff', size: .6, x: .5, y: .555 } }] },
  introBold: { n: 'Bold kinetic intro', d: 3, layers: [
    { k: 'text', at: 0, dur: 1.5, t: { content: 'READY', font: 'Bebas Neue', size: 260, weight: 400, anim: 'pop', animDur: .4, glow: .4, glowColor: '#ff3b5c' } },
    { k: 'text', at: 1.5, dur: 1.5, t: { content: 'SET. GO.', font: 'Bebas Neue', size: 260, weight: 400, anim: 'kinetic', animDur: .5, color: '#ffe14d' } }] },
  introNeon: { n: 'Neon channel intro', d: 3.5, layers: [
    { k: 'text', at: .1, dur: 3.3, t: { content: 'FRAMES I CAPTURE', font: 'Bebas Neue', size: 170, weight: 400, spacing: 6, color: '#7df9ff', glow: 1.1, glowColor: '#00e5ff', loop: 'flicker', anim: 'reveal', animDur: .9, shadow: 0 } },
    { k: 'sticker', at: .6, dur: 2.8, s: { shape: 'corners', color: '#ff4fd8', size: 1.1, x: .5, y: .5 } }] },
  outroSub: { n: 'Subscribe outro', d: 6, layers: [
    { k: 'text', at: 0, dur: 6, t: { content: 'Thanks for watching', font: 'Playfair Display', size: 100, weight: 600, anim: 'bounce', animDur: 1.2, y: .3 } },
    { k: 'sticker', at: .8, dur: 5.2, s: { shape: 'play', color: '#ff0033', size: .8, x: .42, y: .62 } },
    { k: 'sticker', at: 1.1, dur: 4.9, s: { shape: 'bell', color: '#ffffff', size: .7, x: .58, y: .62 } },
    { k: 'text', at: 1.6, dur: 4.4, t: { content: 'Subscribe for more', font: 'Inter', size: 40, weight: 600, anim: 'fade', animDur: .8, y: .82, deco: 'pill', accent: '#111827', shadow: 0 } }] },
  outroCredits: { n: 'Credits outro', d: 10, layers: [
    { k: 'text', at: 0, dur: 10, t: { content: 'Directed & edited by\nYOUR NAME\n\nMusic\nTRACK TITLE\n\nShot on\nFUJIFILM X-M5', font: 'Montserrat', size: 52, weight: 500, lh: 1.5, anim: 'roll', animOut: 'none' } }] },
};
function addPack(k, t = S.time) {
  const p = PACKS[k]; if (!p) return; snap();
  for (const L of p.layers) { const st = t + L.at, tr = freeTextTrack(st, L.dur);
    if (L.k === 'text') P.clips.push(mkClip({ track: tr, kind: 'text', start: st, dur: L.dur, name: L.t.content.split('\n')[0].slice(0, 24), text: defText(L.t) }));
    else { const c = mkClip({ track: tr, kind: 'sticker', start: st, dur: L.dur, name: STICKERS[L.s.shape] || L.s.shape }); c.sticker = Object.assign({ shape: 'ring', color: '#fff', size: 1, x: .5, y: .5, anim: 'pop' }, L.s); P.clips.push(c); } }
  changed(); toast(`${p.n} added at ${fmtT(t)} — every layer is editable.`);
}
