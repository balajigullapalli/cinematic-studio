'use strict';
/* ---------- effect stack: ordered, per-clip, non-destructive filters on top of the base grade ----------
   c.stack = [{id, type, on, mix, p:{...}}]  — applied top to bottom after the clip's colour grade and built-in effects. */
const SFX_GLSL = {
  exposure: `void main(){vec4 o=texture2D(A,uv);vec3 c=o.rgb*pow(2.,u1);c=(c-.5)*(1.+u2)+.5;float l=lum(c);c=mix(vec3(l),c,1.+u3);gl_FragColor=vec4(mix(o.rgb,clamp(c,0.,1.),mixv),o.a);}`,
  sharpen: `void main(){vec2 px=1./res;vec4 o=texture2D(A,uv);vec3 b=(texture2D(A,uv+vec2(px.x,0.)).rgb+texture2D(A,uv-vec2(px.x,0.)).rgb+texture2D(A,uv+vec2(0.,px.y)).rgb+texture2D(A,uv-vec2(0.,px.y)).rgb)*.25;
    vec3 c=o.rgb+(o.rgb-b)*u1*3.;gl_FragColor=vec4(mix(o.rgb,clamp(c,0.,1.),mixv),o.a);}`,
  rgbSplit: `void main(){vec2 d=(uv-.5)*u1*.04+vec2(u2*.01,0.);vec4 o=texture2D(A,uv);vec3 c=vec3(texture2D(A,uv+d).r,o.g,texture2D(A,uv-d).b);gl_FragColor=vec4(mix(o.rgb,c,mixv),o.a);}`,
  pixelate: `void main(){float n=max(4.,mix(320.,12.,u1));vec2 g=vec2(n,n*res.y/res.x);vec2 q=(floor(uv*g)+.5)/g;vec4 o=texture2D(A,uv);gl_FragColor=vec4(mix(o.rgb,texture2D(A,q).rgb,mixv),o.a);}`,
  posterize: `void main(){vec4 o=texture2D(A,uv);float n=floor(mix(16.,2.,u1));vec3 c=floor(o.rgb*n+.5)/n;gl_FragColor=vec4(mix(o.rgb,c,mixv),o.a);}`,
  invert: `void main(){vec4 o=texture2D(A,uv);gl_FragColor=vec4(mix(o.rgb,1.-o.rgb,mixv),o.a);}`,
  duotone: `void main(){vec4 o=texture2D(A,uv);float l=smoothstep(u1,1.-u1*.5,lum(o.rgb));gl_FragColor=vec4(mix(o.rgb,mix(c2,c1,l),mixv),o.a);}`,
  tint: `void main(){vec4 o=texture2D(A,uv);vec3 c=mix(o.rgb,o.rgb*c1*1.4,u1);gl_FragColor=vec4(mix(o.rgb,clamp(c,0.,1.),mixv),o.a);}`,
  hue: `vec3 hs(vec3 c,float h){const vec3 k=vec3(.57735);float ca=cos(h),sa=sin(h);return c*ca+cross(k,c)*sa+k*dot(k,c)*(1.-ca);}
    void main(){vec4 o=texture2D(A,uv);gl_FragColor=vec4(mix(o.rgb,clamp(hs(o.rgb,u1*6.2832),0.,1.),mixv),o.a);}`,
  vignette: `void main(){vec4 o=texture2D(A,uv);float d=length((uv-.5)*vec2(res.x/res.y,1.)*1.1);float v=1.-smoothstep(.75-u2*.5,1.35-u2*.5,d)*u1;gl_FragColor=vec4(mix(o.rgb,o.rgb*v,mixv),o.a);}`,
  grain: `void main(){vec4 o=texture2D(A,uv);vec2 q=floor(uv*res/max(1.,u2*3.+1.));float n=h(q+fract(time*24.)*91.7)-.5;float l=lum(o.rgb);vec3 c=o.rgb+n*u1*.35*(1.-abs(l-.5));gl_FragColor=vec4(mix(o.rgb,clamp(c,0.,1.),mixv),o.a);}`,
  halftone: `void main(){vec4 o=texture2D(A,uv);float s=mix(140.,30.,u1);vec2 g=uv*vec2(res.x/res.y,1.)*s;mat2 r=mat2(.707,-.707,.707,.707);vec2 q=r*g;vec2 f=fract(q)-.5;float l=lum(texture2D(A,uv).rgb);float dot2=step(length(f),(1.-l)*.62);
    vec3 c=mix(vec3(1.),vec3(0.),dot2);gl_FragColor=vec4(mix(o.rgb,mix(c,c*o.rgb*1.6,u2),mixv),o.a);}`,
  edgeGlow: `void main(){vec2 px=1./res;float tl=lum(texture2D(A,uv+px*vec2(-1,-1)).rgb),t=lum(texture2D(A,uv+px*vec2(0,-1)).rgb),tr=lum(texture2D(A,uv+px*vec2(1,-1)).rgb),l=lum(texture2D(A,uv+px*vec2(-1,0)).rgb),r=lum(texture2D(A,uv+px*vec2(1,0)).rgb),bl=lum(texture2D(A,uv+px*vec2(-1,1)).rgb),b=lum(texture2D(A,uv+px*vec2(0,1)).rgb),br=lum(texture2D(A,uv+px*vec2(1,1)).rgb);
    float gx=-tl-2.*l-bl+tr+2.*r+br,gy=-tl-2.*t-tr+bl+2.*b+br;float e=clamp(length(vec2(gx,gy))*u1*2.,0.,1.);vec4 o=texture2D(A,uv);vec3 c=mix(o.rgb*(1.-u2),c1,e);gl_FragColor=vec4(mix(o.rgb,c,mixv),o.a);}`,
  wave: `void main(){vec2 q=uv+vec2(sin(uv.y*u2*40.+time*4.)*u1*.02,cos(uv.x*u2*30.+time*3.)*u1*.012);vec4 o=texture2D(A,uv);gl_FragColor=mix(o,texture2D(A,clamp(q,0.,1.)),mixv);}`,
  scanlines: `void main(){vec4 o=texture2D(A,uv);float s=.5+.5*sin(uv.y*res.y*3.14159/max(1.,u2*4.+1.));vec3 c=o.rgb*(1.-u1*.6*s);gl_FragColor=vec4(mix(o.rgb,c,mixv),o.a);}`,
  mirror: `void main(){vec2 q=uv;if(u1<.5)q.x=q.x<.5?q.x:1.-q.x;else if(u1<1.5)q.x=q.x>.5?q.x:1.-q.x;else if(u1<2.5)q.y=q.y<.5?q.y:1.-q.y;else q=abs(q-.5)*-1.+.5;vec4 o=texture2D(A,uv);gl_FragColor=mix(o,texture2D(A,q),mixv);}`,
  lut: `vec3 l3(vec3 c){c=clamp(c,0.,1.);float N=lutN;float bz=c.b*(N-1.);float b0=floor(bz),b1=min(b0+1.,N-1.);float x=c.r*(N-1.)+.5;float y=(c.g*(N-1.)+.5)/N;
    vec3 a=texture2D(L,vec2((b0*N+x)/(N*N),y)).rgb,b=texture2D(L,vec2((b1*N+x)/(N*N),y)).rgb;return mix(a,b,bz-b0);}
    void main(){vec4 o=texture2D(A,uv);gl_FragColor=vec4(mix(o.rgb,l3(o.rgb),mixv),o.a);}`,
};
/* LUT texture layout baked as (g rows, b tiles across, r within tile) → sample x=(b*N+r)/(N*N), y=g/N  */
const COLS = { warm: [1, .62, .32], teal: [.1, .55, .62], neon: [1, .2, .85], cyan: [.2, .9, 1], white: [1, 1, 1], black: [0, 0, 0], navy: [.04, .06, .2], gold: [1, .78, .3] };
const SFX = {
  exposure: { n: 'Exposure / contrast', cat: 'Colour', ps: [['u1', 'Exposure', -2, 2, .01, 0], ['u2', 'Contrast', -1, 1, .01, .1], ['u3', 'Saturation', -1, 1, .01, 0]] },
  lut: { n: 'LUT (.cube)', cat: 'Colour', lut: 1, ps: [] },
  tint: { n: 'Colour tint', cat: 'Colour', ps: [['u1', 'Strength', 0, 1, .01, .35]], col: ['c1', 'Colour', 'warm'] },
  duotone: { n: 'Duotone', cat: 'Colour', ps: [['u1', 'Balance', 0, .5, .01, .1]], col: ['c1', 'Highlight', 'gold'], col2: ['c2', 'Shadow', 'navy'] },
  hue: { n: 'Hue shift', cat: 'Colour', ps: [['u1', 'Shift', -.5, .5, .005, .08]] },
  invert: { n: 'Invert', cat: 'Colour', ps: [] },
  posterize: { n: 'Posterize', cat: 'Stylise', ps: [['u1', 'Amount', 0, 1, .01, .6]] },
  sharpen: { n: 'Sharpen', cat: 'Detail', ps: [['u1', 'Amount', 0, 1, .01, .3]] },
  blur: { n: 'Gaussian blur', cat: 'Detail', ps: [['u1', 'Radius', 0, 60, .5, 8]] },
  glow: { n: 'Glow', cat: 'Light', ps: [['u1', 'Strength', 0, 1.5, .01, .5], ['u2', 'Radius', 2, 80, 1, 24], ['u3', 'Threshold', 0, 1, .01, .55]] },
  vignette: { n: 'Vignette', cat: 'Light', ps: [['u1', 'Amount', 0, 1, .01, .45], ['u2', 'Size', 0, 1, .01, .4]] },
  grain: { n: 'Film grain', cat: 'Texture', ps: [['u1', 'Amount', 0, 1, .01, .35], ['u2', 'Size', 0, 2, .05, .4]] },
  scanlines: { n: 'Scanlines', cat: 'Texture', ps: [['u1', 'Amount', 0, 1, .01, .4], ['u2', 'Spacing', 0, 3, .05, .5]] },
  halftone: { n: 'Halftone', cat: 'Stylise', ps: [['u1', 'Dot size', 0, 1, .01, .4], ['u2', 'Keep colour', 0, 1, .01, .6]] },
  edgeGlow: { n: 'Edge glow', cat: 'Stylise', ps: [['u1', 'Edges', 0, 2, .01, .8], ['u2', 'Darken', 0, 1, .01, .7]], col: ['c1', 'Colour', 'cyan'] },
  rgbSplit: { n: 'RGB split', cat: 'Distort', ps: [['u1', 'Radial', 0, 1, .01, .3], ['u2', 'Horizontal', -1, 1, .01, .2]] },
  pixelate: { n: 'Pixelate', cat: 'Distort', ps: [['u1', 'Amount', 0, 1, .01, .5]] },
  wave: { n: 'Wave', cat: 'Distort', ps: [['u1', 'Amount', 0, 1, .01, .3], ['u2', 'Frequency', 0, 1, .01, .3]] },
  mirror: { n: 'Mirror', cat: 'Distort', ps: [['u1', 'Mode', 0, 3, 1, 0]] },
};
const SFX_CATS = ['Colour', 'Light', 'Detail', 'Texture', 'Stylise', 'Distort'];
let _sfxReg = false;
function sfxRegister() { if (_sfxReg || typeof TGL === 'undefined' || !TGL.init()) return _sfxReg; for (const k in SFX_GLSL) TGL.register('fx_' + k, SFX_GLSL[k]); _sfxReg = true; return true; }
function newStackFx(type) { const D = SFX[type]; const p = {}; for (const [k, , , , , d] of D.ps) p[k] = d; if (D.col) p[D.col[0]] = D.col[2]; if (D.col2) p[D.col2[0]] = D.col2[2]; if (D.lut) p.lut = Object.keys(LUTS)[0] || null; return { id: uid(), type, on: true, mix: 1, p }; }
function stackActive(c) { return c.stack && c.stack.some(e => e.on && SFX[e.type]); }
/* apply the clip's stack to layer L in place; returns L */
function applyStack(L, c, t) {
  if (!stackActive(c) || !sfxRegister()) return L;
  const x = L.getContext('2d'), k = L.width / P.w;
  for (const e of c.stack) {
    if (!e.on || !SFX[e.type]) continue; const p = e.p || {};
    if (e.type === 'blur') { const r = (p.u1 || 0) * k; if (r < .5) continue; const b = TGL.blur(L, r, 7); x.save(); x.globalCompositeOperation = 'copy'; x.globalAlpha = 1; x.drawImage(L, 0, 0); x.globalCompositeOperation = 'source-over'; x.globalAlpha = e.mix; x.drawImage(b, 0, 0); x.restore(); continue; }
    if (e.type === 'glow') { const th = TGL.filter('fx_exposure', L, { u1: 0, u2: (p.u3 || .5) * 3, u3: 0, mix: 1 }, 8); if (!th) continue; const b = TGL.blur(th, (p.u2 || 20) * k, 7); x.save(); x.globalCompositeOperation = 'screen'; x.globalAlpha = clamp((p.u1 || 0) * e.mix, 0, 1); x.drawImage(b, 0, 0); if ((p.u1 || 0) > 1) { x.globalAlpha = (p.u1 - 1) * e.mix; x.drawImage(b, 0, 0); } x.restore(); continue; }
    if (e.type === 'lut' && !(p.lut && LUTS[p.lut])) continue;
    const u = { u1: p.u1, u2: p.u2, u3: p.u3, u4: p.u4, mix: e.mix, time: t, c1: COLS[p.c1] || p.c1, c2: COLS[p.c2] || p.c2, lut: e.type === 'lut' ? p.lut : null };
    const out = TGL.filter('fx_' + e.type, L, u, 9); if (!out) continue;
    x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'copy'; x.globalAlpha = 1; x.drawImage(out, 0, 0); x.restore();
  }
  return L;
}
/* stack editing */
function stackOp(c, op, i, arg) {
  if (!c) return; snap(); c.stack = c.stack || []; const s = c.stack;
  if (op === 'add') { s.push(newStackFx(arg)); S.stackOpen = s[s.length - 1].id; }
  else if (op === 'remove') s.splice(i, 1);
  else if (op === 'dup') { const d = deep(s[i]); d.id = uid(); s.splice(i + 1, 0, d); }
  else if (op === 'toggle') s[i].on = !s[i].on;
  else if (op === 'up' && i > 0) [s[i - 1], s[i]] = [s[i], s[i - 1]];
  else if (op === 'down' && i < s.length - 1) [s[i + 1], s[i]] = [s[i], s[i + 1]];
  else if (op === 'move') { const [e] = s.splice(i, 1); s.splice(clamp(arg, 0, s.length), 0, e); }
  else if (op === 'clear') c.stack = [];
  else if (op === 'copy') { S.stackClip = deep(s); toast(`Copied ${s.length} effect${s.length === 1 ? '' : 's'}.`); return; }
  else if (op === 'paste') { if (!S.stackClip) return toast('Copy an effect stack first.'); for (const t of selClips()) if (t.kind === 'video' || t.kind === 'image') t.stack = (t.stack || []).concat(deep(S.stackClip).map(e => (e.id = uid(), e))); }
  else if (op === 'all') { let n = 0; for (const t of P.clips) if (t !== c && (t.kind === 'video' || t.kind === 'image')) { t.stack = deep(s).map(e => (e.id = uid(), e)); n++; } toast(`Stack copied to ${n} clip${n === 1 ? '' : 's'}.`); }
  emit('fx'); changed();
}
function stackPanel(c) {
  const s = c.stack || []; const colSel = (i, key, label, v) => `<div class="ctl" style="grid-template-columns:92px minmax(0,1fr)"><label>${label}</label><select data-bind="stack.${i}.p.${key}" data-type="str">${Object.keys(COLS).map(k => `<option ${v === k ? 'selected' : ''}>${k}</option>`).join('')}</select></div>`;
  let h = `<div class="stk">${s.length ? '' : '<p class="small muted">No stacked effects yet. Effects run top to bottom, after the clip’s colour grade — drag to reorder.</p>'}`;
  s.forEach((e, i) => { const D = SFX[e.type]; if (!D) return; const open = S.stackOpen === e.id;
    h += `<div class="stkI ${e.on ? '' : 'off'}" draggable="true" data-stk="${i}"><div class="stkH"><span class="grip" title="Drag to reorder">⋮⋮</span><button class="mini ${e.on ? 'on' : ''}" data-stkop="toggle" data-i="${i}" title="${e.on ? 'Disable' : 'Enable'}">${e.on ? '●' : '○'}</button><b class="grow" data-stkop="open" data-i="${i}">${esc(D.n)}</b>
      <button class="mini" data-stkop="up" data-i="${i}" title="Move up">↑</button><button class="mini" data-stkop="down" data-i="${i}" title="Move down">↓</button><button class="mini" data-stkop="dup" data-i="${i}" title="Duplicate">⧉</button><button class="mini" data-stkop="remove" data-i="${i}" title="Remove">✕</button></div>
      ${open ? `<div class="stkB">${ctl('Mix', `stack.${i}.mix`, 0, 1, .01)}${D.ps.map(([k, l, a, b, st]) => ctl(l, `stack.${i}.p.${k}`, a, b, st)).join('')}${D.col ? colSel(i, D.col[0], D.col[1], e.p[D.col[0]]) : ''}${D.col2 ? colSel(i, D.col2[0], D.col2[1], e.p[D.col2[0]]) : ''}
        ${D.lut ? `<div class="ctl" style="grid-template-columns:92px minmax(0,1fr)"><label>LUT</label><select data-bind="stack.${i}.p.lut" data-type="strnull"><option value="">None</option>${Object.entries(LUTS).map(([k, l]) => `<option value="${k}" ${e.p.lut === k ? 'selected' : ''}>${esc(l.name)}</option>`).join('')}</select></div><button class="small" data-act="lutimp">Import .cube</button>` : ''}</div>` : ''}</div>`; });
  h += `</div><div class="row w" style="margin-top:8px"><select data-stkadd style="flex:1"><option value="">+ Add effect…</option>${SFX_CATS.map(cat => `<optgroup label="${cat}">${Object.entries(SFX).filter(([, d]) => d.cat === cat).map(([k, d]) => `<option value="${k}">${esc(d.n)}</option>`).join('')}</optgroup>`).join('')}</select></div>
   <div class="row w" style="margin-top:6px"><button class="small" data-stkop="copy">Copy stack</button><button class="small" data-stkop="paste" ${S.stackClip ? '' : 'disabled'}>Paste</button><button class="small" data-stkop="all">Apply to all clips</button>${s.length ? '<button class="small" data-stkop="clear">Clear</button>' : ''}<button class="small ${S.fxBypass ? 'on' : ''}" data-stkop="bypass" title="Compare with effects off">${S.fxBypass ? 'Effects hidden' : 'Before / after'}</button></div>`;
  return h;
}
function stackClick(e) {
  const b = e.target.closest('[data-stkop]'); if (!b) return false; const c = sel1(); if (!c) return true; const op = b.dataset.stkop, i = +b.dataset.i;
  if (op === 'open') { const id = c.stack[i].id; S.stackOpen = S.stackOpen === id ? null : id; renderInsp(); return true; }
  if (op === 'bypass') { S.fxBypass = !S.fxBypass; S.dirty = true; renderInsp(); return true; }
  stackOp(c, op, i); return true;
}
function stackWire(root) {
  root.addEventListener('click', e => { if (stackClick(e)) e.stopPropagation(); }, true);
  root.addEventListener('change', e => { const t = e.target; if (t.dataset.stkadd === undefined || !t.value) return; e.stopPropagation(); stackOp(sel1(), 'add', 0, t.value); }, true);
  let from = null;
  root.addEventListener('dragstart', e => { const it = e.target.closest && e.target.closest('[data-stk]'); if (!it) return; from = +it.dataset.stk; e.dataTransfer.setData('text/x-stk', String(from)); e.stopPropagation(); });
  root.addEventListener('dragover', e => { if (from != null && e.target.closest('[data-stk]')) e.preventDefault(); });
  root.addEventListener('drop', e => { const it = e.target.closest('[data-stk]'); if (from == null || !it) return; e.preventDefault(); e.stopPropagation(); const to = +it.dataset.stk; if (to !== from) stackOp(sel1(), 'move', from, to); from = null; });
}
