'use strict';
/* ---------- Grid & grid-cut transitions, Flash transitions, subject flash / outline / echo (all rendered for real) ---------- */
const flashL = (x, a, col = '255,255,255') => { if (a <= .003) return; x.save(); x.globalAlpha = 1; x.fillStyle = `rgba(${col},${clamp(a, 0, 1)})`; x.fillRect(0, 0, x.canvas.width, x.canvas.height); x.restore(); };
const tri = p => 1 - Math.abs(2 * p - 1);
function maskOr(o, first, W, H) { const m = first ? o.mA : o.mB, s = (first ? o.sA : o.sB) || { x: W / 2, y: H / 2 }; return { m: m || ovalMask(W, H, s), s, real: !!m }; }
/* white outline ring around a mask (dilate − mask) */
function ringL(mask, width, color = '#fff') {
  const R = layer(), x = R.getContext('2d'), W = R.width, H = R.height; x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; x.clearRect(0, 0, W, H);
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; x.drawImage(mask, Math.cos(a) * width, Math.sin(a) * width, W, H); }
  x.globalCompositeOperation = 'destination-out'; x.drawImage(mask, 0, 0, W, H); x.globalCompositeOperation = 'source-in'; x.fillStyle = color; x.fillRect(0, 0, W, H); x.globalCompositeOperation = 'source-over'; return R;
}
function drawRingL(x, mask, amt, width, color) { if (!mask || amt <= .01) return; const R = ringL(mask, width, color); x.save(); x.globalAlpha = clamp(amt, 0, 1); x.globalCompositeOperation = 'lighter'; x.drawImage(TGL.blur(R, width * 2.5, 6), 0, 0); x.globalCompositeOperation = 'source-over'; x.drawImage(R, 0, 0); x.restore(); }
function tile(x, img, sx, sy, sw, sh, dx, dy, dw, dh) { x.drawImage(img, sx, sy, sw + 1, sh + 1, dx, dy, dw + 1, dh + 1); }

const GRID_FLASH = {
  /* ---------------- GRID ---------------- */
  gridCut: { n: 'Grid Cut 3×3', cat: 'Grid', aka: 'grid cut tiles flip', d: 'The next shot flips in as a 3 × 3 grid of tiles, corner to corner.', f(x, A, B, p) {
    const W = x.canvas.width, H = x.canvas.height, n = 3, tw = W / n, th = H / n; dz(x, A);
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) { const d = (r + c) / (2 * n - 2), e = EASE.easeOut(clamp(p * 1.7 - d * .7, 0, 1)); if (e <= 0) continue; const cy = r * th + th / 2;
      x.save(); x.translate(c * tw + tw / 2, cy); x.scale(1, e); tile(x, B, c * tw, r * th, tw, th, -tw / 2, -th / 2, tw, th); x.restore(); if (e < 1) { x.fillStyle = `rgba(255,255,255,${.25 * (1 - e)})`; x.fillRect(c * tw, cy - th * e / 2, tw, th * e); } } } },
  gridCut2: { n: 'Grid Cut 2×2 (beat)', cat: 'Grid', aka: 'grid cut quad snap', d: 'Four quarters of the next shot slam in one after another — four hard hits, perfect on the beat.', f(x, A, B, p, o) {
    const W = x.canvas.width, H = x.canvas.height, ord = [0, 3, 1, 2]; dz(x, A); x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(0, 0, W, H);
    ord.forEach((q, i) => { const t0 = i * .2; if (p < t0) return; const k = clamp((p - t0) / .08, 0, 1), cx = q % 2, cy = q >> 1, s = 1 + .12 * (1 - k); x.save(); x.translate(cx * W / 2 + W / 4, cy * H / 2 + H / 4); x.scale(s, s); tile(x, B, cx * W / 2, cy * H / 2, W / 2, H / 2, -W / 4, -H / 4, W / 2, H / 2); x.restore(); if (p - t0 < .04) flashL(x, .35 * o.int); });
    x.strokeStyle = `rgba(0,0,0,${p < .85 ? .9 : (1 - p) / .15})`; x.lineWidth = Math.max(2, W * .004); x.beginPath(); x.moveTo(W / 2, 0); x.lineTo(W / 2, H); x.moveTo(0, H / 2); x.lineTo(W, H / 2); x.stroke(); } },
  gridFlash: { n: 'Grid Flash', cat: 'Grid', aka: 'photo grid flash 2x2', d: 'The frame snaps into a 2 × 2 photo grid with a white flash on the beat, then lands on the next shot.', f(x, A, B, p, o) {
    const W = x.canvas.width, H = x.canvas.height, g = W * .006;
    const quad = (img, a) => { x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); for (let i = 0; i < 4; i++) { const cx = i % 2, cy = i >> 1; x.drawImage(img, cx * W / 2 + g, cy * H / 2 + g, W / 2 - 2 * g, H / 2 - 2 * g); } flashL(x, a); };
    if (p < .25) dz(x, A); else if (p < .5) quad(A, (.5 - p) * 1.5 * o.int); else if (p < .75) quad(B, 0); else dz(x, B);
    if (p > .2 && p < .3) flashL(x, .7 * o.int); } },
  gridFlash3: { n: 'Grid Flash 3×3', cat: 'Grid', aka: 'nine grid flash mosaic', d: 'A 3 × 3 wall of the shot flashes up, then the centre tile zooms out into the next shot.', f(x, A, B, p, o) {
    const W = x.canvas.width, H = x.canvas.height, g = W * .004;
    const wall = (img, z) => { x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.save(); x.translate(W / 2, H / 2); x.scale(z, z); x.translate(-W / 2, -H / 2); for (let i = 0; i < 9; i++) { const cx = i % 3, cy = (i / 3) | 0; x.drawImage(img, cx * W / 3 + g, cy * H / 3 + g, W / 3 - 2 * g, H / 3 - 2 * g); } x.restore(); };
    if (p < .3) { dz(x, A, 1 + .1 * EASE.easeIn(p / .3)); } else if (p < .55) wall(A, 1); else wall(B, 1 + 2 * EASE.easeIn((p - .55) / .45));
    if (Math.abs(p - .3) < .05) flashL(x, .8 * o.int); if (Math.abs(p - .55) < .04) flashL(x, .5 * o.int); } },
  gridShuffle: { n: 'Grid Shuffle', cat: 'Grid', aka: 'tiles scatter shuffle', d: 'The shot breaks into tiles that shoot off in different directions, revealing the next shot.', f(x, A, B, p, o) {
    const W = x.canvas.width, H = x.canvas.height, n = 4, m = 3, tw = W / n, th = H / m, r = mulberry(9); dz(x, B);
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const ang = r() * Math.PI * 2, del = r() * .35, e = EASE.easeIn(clamp((p - del) / .55, 0, 1)), d = e * Math.hypot(W, H) * .8 * o.int; if (e >= 1) continue;
      x.save(); x.translate(i * tw + tw / 2 + Math.cos(ang) * d, j * th + th / 2 + Math.sin(ang) * d); x.rotate((r() - .5) * e * 1.2); x.globalAlpha = 1 - e * .3; tile(x, A, i * tw, j * th, tw, th, -tw / 2, -th / 2, tw, th); x.restore(); } } },
  gridDrop: { n: 'Grid Drop', cat: 'Grid', aka: 'columns fall stagger', d: 'Columns of the next shot drop in from the top one after another with a small bounce.', f(x, A, B, p) {
    const W = x.canvas.width, H = x.canvas.height, n = 6, cw = W / n; dz(x, A);
    for (let i = 0; i < n; i++) { const e = EASE.overshoot(clamp(p * 1.6 - i * .1, 0, 1)); if (e <= 0) continue; tile(x, B, i * cw, 0, cw, H, i * cw, (e - 1) * H, cw, H); } } },
  gridZoom: { n: 'Infinite Grid Zoom', cat: 'Grid', aka: 'grid zoom out wall', d: 'The camera pulls back to reveal the shot is one tile in a grid — then dives into the next tile.', f(x, A, B, p, o) {
    const W = x.canvas.width, H = x.canvas.height, g = W * .01; x.fillStyle = '#0a0a0a'; x.fillRect(0, 0, W, H);
    const z = p < .5 ? lerp(1, 1 / 3, EASE.easeInOut(p * 2)) : lerp(1 / 3, 1, EASE.easeInOut((p - .5) * 2)), focus = p < .5 ? [1, 1] : [2, 1];
    x.save(); const fx = (focus[0] + .5) * W, fy = (focus[1] + .5) * H; x.translate(W / 2, H / 2); x.scale(z, z); x.translate(-fx, -fy);
    for (let j = 0; j < 3; j++) for (let i = -1; i < 4; i++) { const img = (i + j) % 2 ? B : A; x.drawImage(i === focus[0] && j === focus[1] ? (p < .5 ? A : B) : img, i * W + g, j * H + g, W - 2 * g, H - 2 * g); } x.restore(); } },
  mosaicReveal: { n: 'Mosaic Reveal', cat: 'Grid', aka: 'mosaic tiles random pop', d: 'Dozens of small tiles pop in at random to build the next shot.', f(x, A, B, p) {
    const W = x.canvas.width, H = x.canvas.height, n = 12, tw = W / n, m = Math.ceil(H / tw), r = mulberry(21); dz(x, A);
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const d = r() * .7, e = EASE.overshoot(clamp((p - d) / .3, 0, 1)); if (e <= 0) continue; x.save(); x.translate(i * tw + tw / 2, j * tw + tw / 2); x.scale(e, e); tile(x, B, i * tw, j * tw, tw, tw, -tw / 2, -tw / 2, tw, tw); x.restore(); } } },
  quadSplit: { n: 'Quad Split', cat: 'Grid', aka: 'four corners split fly', d: 'The shot splits into four quarters that fly to the corners, revealing the next shot.', f(x, A, B, p, o) {
    const W = x.canvas.width, H = x.canvas.height, e = EASE.easeIn(p) * o.int; dz(x, B, 1 + .08 * (1 - p));
    for (let q = 0; q < 4; q++) { const cx = q % 2, cy = q >> 1, sx = cx ? 1 : -1, sy = cy ? 1 : -1; tile(x, A, cx * W / 2, cy * H / 2, W / 2, H / 2, cx * W / 2 + sx * e * W * .55, cy * H / 2 + sy * e * H * .55, W / 2, H / 2); } } },
  checkerCut: { n: 'Checker Grid Cut', cat: 'Grid', aka: 'checkerboard grid flicker', d: 'Alternating grid squares flicker between both shots before landing on the next one.', f(x, A, B, p, o) {
    const W = x.canvas.width, H = x.canvas.height, n = 4, m = 3, tw = W / n, th = H / m, ph = Math.floor(p * 6); dz(x, p < .85 ? A : B); if (p >= .85) return;
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) if ((i + j + ph) % 2 === 0) tile(x, B, i * tw, j * th, tw, th, i * tw, j * th, tw, th);
    if (p * 6 % 1 < .15) flashL(x, .25 * o.int); } },
  splitGrid3: { n: 'Triple Split', cat: 'Grid', aka: 'three panel split screen vertical', d: 'Three vertical panels show the next shot at different zooms, then merge into one frame.', f(x, A, B, p) {
    const W = x.canvas.width, H = x.canvas.height, e = EASE.easeInOut(clamp((p - .2) / .8, 0, 1)); if (p < .2) { dz(x, A); }
    for (let i = 0; i < 3 && p >= .2; i++) { const z = lerp([1.6, 1.25, 1.9][i], 1, e), cx = (i + .5) * W / 3; x.save(); x.beginPath(); x.rect(i * W / 3, 0, W / 3, H); x.clip(); x.translate(cx, H / 2); x.scale(z, z); x.translate(-cx, -H / 2); x.drawImage(B, 0, 0); x.restore(); }
    if (p >= .2 && e < 1) { x.fillStyle = `rgba(0,0,0,${1 - e})`; for (let i = 1; i < 3; i++) x.fillRect(i * W / 3 - W * .003, 0, W * .006, H); }
    if (p < .2) { const k = p / .2; for (let i = 0; i < 3; i++) { const y = (i % 2 ? -1 : 1) * (1 - EASE.easeOut(k)) * H; tile(x, B, i * W / 3, 0, W / 3, H, i * W / 3, y, W / 3, H); } } } },

  /* ---------------- FLASH ---------------- */
  flashWhite: { n: 'White Flash', cat: 'Flash', aka: 'flash white bright', d: 'A bright white flash peaks on the cut — the classic music-video hit.', f(x, A, B, p, o) { dz(x, p < .5 ? A : B); flashL(x, Math.pow(tri(p), 1.6) * o.int); } },
  doubleFlash: { n: 'Double Flash', cat: 'Flash', aka: 'flash twice two pops', d: 'Two quick white pops — one on the old shot, one on the new.', f(x, A, B, p, o) { dz(x, p < .5 ? A : B); flashL(x, (Math.exp(-Math.pow((p - .3) / .06, 2)) + Math.exp(-Math.pow((p - .62) / .06, 2))) * .9 * o.int); } },
  strobe: { n: 'Strobe', cat: 'Flash', aka: 'strobe flicker flash', d: 'Rapid strobe flicker alternating both shots, landing on the new one.', f(x, A, B, p, o) { const k = Math.floor(p * 10); dz(x, p > .8 || k % 2 ? B : A); if (p < .8 && (p * 10) % 1 < .35) flashL(x, .85 * o.int); } },
  colorFlash: { n: 'Colour Flash', cat: 'Flash', aka: 'color flash tint red neon', dir: 1, d: 'A saturated colour flash (warm, neon, red or cyan) instead of white.', f(x, A, B, p, o) { const col = { left: '255,120,40', right: '255,40,200', up: '255,30,60', down: '40,220,255' }[o.dir] || '255,120,40'; dz(x, p < .5 ? A : B); x.save(); x.globalCompositeOperation = 'screen'; flashL(x, Math.pow(tri(p), 1.3) * o.int, col); x.restore(); } },
  flashZoom: { n: 'Flash Zoom', cat: 'Flash', aka: 'flash punch zoom', d: 'Punches into the first shot, flashes white and snaps out on the next one.', f(x, A, B, p, o) { const a = tri(p); dz(x, p < .5 ? A : B, 1 + .35 * Math.pow(a, 2) * o.int); flashL(x, Math.pow(a, 3) * o.int); } },
  bloomFlash: { n: 'Bloom Flash', cat: 'Flash', aka: 'glow bloom overexposed flash', d: 'The highlights bloom and blow out into soft light, then the next shot comes down from it.', f(x, A, B, p, o) { const W = x.canvas.width, a = tri(p) * o.int; dz(x, p < .5 ? A : B); x.save(); x.globalCompositeOperation = 'screen'; x.globalAlpha = clamp(a, 0, 1); x.drawImage(TGL.blur(x.canvas, W / 40 * (.4 + a), 1), 0, 0); x.globalAlpha = clamp(a * .7, 0, 1); x.drawImage(TGL.blur(x.canvas, W / 90, 1), 0, 0); x.restore(); flashL(x, Math.pow(a, 4) * .6); } },
  cameraFlash: { n: 'Camera Flash', cat: 'Flash', aka: 'photo camera flash shutter', d: 'An instant camera flash, then the next shot settles in slightly over-exposed — great for photo dumps.', f(x, A, B, p, o) { if (p < .15) { dz(x, A); flashL(x, p / .15 * o.int); } else { dz(x, B); x.save(); x.globalCompositeOperation = 'screen'; flashL(x, (1 - EASE.easeOut((p - .15) / .85)) * o.int); x.restore(); } } },
  rgbFlash: { n: 'RGB Flash', cat: 'Flash', aka: 'rgb split flash chromatic', d: 'A white hit with the colour channels torn apart on the cut.', f(x, A, B, p, o) { const W = x.canvas.width, a = tri(p); x.drawImage(rgbSplitL(p < .5 ? A : B, W * .03 * a * o.int), 0, 0); flashL(x, Math.pow(a, 2.5) * .8 * o.int); } },
  burnFlash: { n: 'Burn Flash', cat: 'Flash', aka: 'orange film flash burn hit', d: 'A warm orange-to-white film flash, like light hitting the edge of the film.', f(x, A, B, p, o) { const W = x.canvas.width, H = x.canvas.height, a = tri(p) * o.int; dz(x, p < .5 ? A : B); x.save(); x.globalCompositeOperation = 'screen'; const g = x.createRadialGradient(W * .8, H * .2, 0, W * .8, H * .2, W * (.3 + a)); g.addColorStop(0, `rgba(255,255,230,${a})`); g.addColorStop(.4, `rgba(255,140,40,${a * .9})`); g.addColorStop(1, 'rgba(255,40,0,0)'); x.fillStyle = g; x.fillRect(0, 0, W, H); x.restore(); flashL(x, Math.pow(a, 3) * .7); } },

  /* ---------------- SUBJECT FLASH ---------------- */
  subjectFlash: { n: 'Subject Flash', cat: 'Flash', aka: 'subject flash background white cutout', d: 'The background flashes white while the subject stays — then the next subject appears out of the white. Best with a clear subject (uses the local subject AI when available).', f(x, A, B, p, o) {
    const W = x.canvas.width, H = x.canvas.height, first = p < .5, img = first ? A : B, { m, s } = maskOr(o, first, W, H), a = first ? EASE.easeOut(Math.min(1, p * 2.4)) : 1 - EASE.easeInOut((p - .5) * 2);
    dz(x, img); flashL(x, a * o.int); const co = cutoutL(img, m); x.save(); x.translate(s.x, s.y); const z = 1 + .05 * a * o.int; x.scale(z, z); x.translate(-s.x, -s.y); x.drawImage(co, 0, 0); x.restore(); drawRingL(x, m, a * .9, W * .004); } },
  outlineFlash: { n: 'Outline Flash', cat: 'Flash', aka: 'subject outline glow trace', d: 'A glowing white outline traces the subject on the cut while the background dims.', f(x, A, B, p, o) {
    const W = x.canvas.width, H = x.canvas.height, first = p < .5, img = first ? A : B, { m } = maskOr(o, first, W, H), a = tri(p);
    dz(x, img); x.fillStyle = `rgba(0,0,0,${.4 * a})`; x.fillRect(0, 0, W, H); x.drawImage(cutoutL(img, m), 0, 0); drawRingL(x, m, Math.min(1, a * 1.6) * o.int, W * (.003 + .004 * a)); } },
  subjectStrobe: { n: 'Subject Strobe', cat: 'Flash', aka: 'subject black white strobe', d: 'The background strobes black and white behind the subject, three hits, then cuts.', f(x, A, B, p, o) {
    const W = x.canvas.width, H = x.canvas.height, first = p < .5, img = first ? A : B, { m } = maskOr(o, first, W, H), k = Math.floor(p * 8);
    dz(x, img); if (p > .12 && p < .88) { x.fillStyle = k % 2 ? `rgba(255,255,255,${.95 * o.int})` : `rgba(0,0,0,${.9 * o.int})`; x.fillRect(0, 0, W, H); x.drawImage(cutoutL(img, m), 0, 0); } } },
  echoTrail: { n: 'Echo Trail', cat: 'Flash', aka: 'subject echo copies trail ghost', d: 'The subject leaves fading copies of itself as it cuts away.', f(x, A, B, p, o) {
    const W = x.canvas.width, H = x.canvas.height, first = p < .5, img = first ? A : B, { m, s } = maskOr(o, first, W, H), e = first ? EASE.easeIn(p * 2) : 1 - EASE.easeOut((p - .5) * 2), co = cutoutL(img, m);
    dz(x, img); for (let i = 4; i >= 1; i--) { x.save(); x.globalAlpha = .22 * e * o.int; x.translate(s.x + W * .025 * i * e, s.y); const z = 1 + .07 * i * e; x.scale(z, z); x.translate(-s.x, -s.y); x.drawImage(co, 0, 0); x.restore(); } x.drawImage(co, 0, 0); } },
};
Object.assign(TRANS, GRID_FLASH);
TCAT.Grid = Object.keys(GRID_FLASH).filter(k => GRID_FLASH[k].cat === 'Grid');
TCAT.Flash = ['flash', 'blackFlash', 'flashCut', ...Object.keys(GRID_FLASH).filter(k => GRID_FLASH[k].cat === 'Flash')];
for (const k of ['flash', 'blackFlash', 'flashCut']) if (TRANS[k]) TRANS[k].cat = 'Flash';
TCATS.splice(1, 0, 'Flash', 'Grid');
// each flash transition is listed once, under Flash
for (const c of TCATS) if (c !== 'Flash') TCAT[c] = TCAT[c].filter(k => !TCAT.Flash.includes(k));
