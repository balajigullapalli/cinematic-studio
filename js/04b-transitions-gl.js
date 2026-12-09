'use strict';
/* ---------- GPU transitions & blur: one small WebGL context renders shader transitions between two layers ---------- */
const TGL = (() => {
  let cv = null, gl = null, ok = null, vb = null; const progs = {}, tex = {};
  const VS = 'attribute vec2 q;varying vec2 uv;void main(){uv=vec2(q.x*.5+.5,.5-q.y*.5);gl_Position=vec4(q,0.,1.);}';
  const HEAD = `precision highp float;varying vec2 uv;uniform sampler2D A,B,M;uniform float p,amt,seed,hasM;uniform vec2 sub,res,dir;
float sp(){return sin(3.14159265*p);}
vec4 ga(vec2 q){return texture2D(A,clamp(q,0.,1.));}vec4 gb(vec2 q){return texture2D(B,clamp(q,0.,1.));}
float h(vec2 q){return fract(sin(dot(q,vec2(12.9898,78.233)))*43758.5453);}
float n2(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.,1.)),f.x),f.y);}
float fbm(vec2 q){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*n2(q);q*=2.03;a*=.5;}return s;}
float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
vec2 asp(){return vec2(res.x/res.y,1.);}
vec4 disc(sampler2D T,vec2 q,float r){vec4 s=vec4(0.);float w=0.;for(int i=0;i<40;i++){float fi=float(i);float a=fi*2.39996;float rr=sqrt((fi+.5)/40.)*r;vec2 o=vec2(cos(a),sin(a))*rr/asp();vec4 c=texture2D(T,clamp(q+o,0.,1.));float k=1.+pow(lum(c.rgb),4.)*6.;s+=c*k;w+=k;}return s/w;}
`;
  const FS = {
    warp: `void main(){vec2 d=(uv-sub)*asp();float r=length(d);float a=amt*5.*sp()*(1.-smoothstep(0.,.8,r));float cs=cos(a),sn=sin(a);vec2 q=sub+vec2(d.x*cs-d.y*sn,d.x*sn+d.y*cs)/asp();
      float z=1.+.25*sp()*amt;q=sub+(q-sub)/z;gl_FragColor=mix(ga(q),gb(q),smoothstep(.35,.65,p));}`,
    liquid: `void main(){vec2 d=vec2(fbm(uv*3.+seed+p*1.7)-.5,fbm(uv*3.+7.3+p*1.7)-.5)*amt*.22*sp();float n=fbm(uv*2.2+seed*.3);float m=smoothstep(p*1.25-.25,p*1.25-.05,n);
      gl_FragColor=mix(gb(uv-d),ga(uv+d),m);}`,
    smoke: `void main(){vec2 q=uv*vec2(res.x/res.y,1.)*2.5;float n=fbm(q+vec2(0.,-p*1.6)+seed);float th=p*1.35-.2;float m=smoothstep(th,th+.12,n);
      vec4 c=mix(gb(uv),ga(uv+vec2(0.,-.03*p)),m);float band=exp(-pow((n-th-.06)*14.,2.));c.rgb=mix(c.rgb,vec3(.86,.86,.88),band*.65*amt);gl_FragColor=c;}`,
    glitchDistort: `void main(){float t=floor(p*14.);float by=floor(uv.y*24.+h(vec2(t,seed))*4.);float r=h(vec2(by,t));float k=sp()*amt;
      vec2 q=uv+vec2((r-.5)*.22*k*step(.45,r),0.);bool useB=h(vec2(by*1.7,t))<p;float o=.012*k;
      vec4 c=useB?vec4(gb(q+vec2(o,0.)).r,gb(q).g,gb(q-vec2(o,0.)).b,1.):vec4(ga(q+vec2(o,0.)).r,ga(q).g,ga(q-vec2(o,0.)).b,1.);
      c.rgb*=1.-.18*k*step(.5,fract(uv.y*res.y/3.));gl_FragColor=c;}`,
    pixelDisplace: `void main(){float s=mix(1./160.,1./26.,sp());vec2 cell=(floor(uv/s)+.5)*s;float la=lum(ga(cell).rgb),lb=lum(gb(cell).rgb);float k=sp()*amt;
      vec2 qa=uv+dir*(la-.5)*.35*k,qb=uv-dir*(lb-.5)*.35*k;float pick=step(h(floor(uv/s)+seed),p);gl_FragColor=mix(ga(mix(uv,qa,step(.02,k))),gb(qb),pick);}`,
    digitalDistort: `void main(){float t=floor(p*10.);float band=floor(uv.y*14.);float r=h(vec2(band,t+seed));float k=sp()*amt;vec2 q=uv;q.x+=(r-.5)*.3*k*step(.6,r);
      q.y+=(h(vec2(t,band))-.5)*.02*k;vec4 c=(h(vec2(band*3.1,t))<p)?gb(q):ga(q);float lv=mix(256.,6.,k*k);c.rgb=floor(c.rgb*lv)/lv;
      vec4 m2=(h(vec2(band,t*2.))<.15*k)?vec4(c.g,c.b,c.r,1.):c;gl_FragColor=m2;}`,
    ripple: `void main(){vec2 d=(uv-sub)*asp();float r=length(d);float w=sin(r*70.-p*36.)*.018*amt*sp()*exp(-r*1.6);vec2 q=uv+normalize(d+1e-5)/asp()*w;
      float m=smoothstep(r-.1,r+.1,p*1.6-.2);gl_FragColor=mix(ga(q),gb(q),m);}`,
    kaleidoscope: `void main(){vec2 d=(uv-.5)*asp();float r=length(d),a=atan(d.y,d.x)+p*2.*amt;float seg=6.2831853/6.;a=mod(a,seg);a=abs(a-seg*.5);
      vec2 k=vec2(cos(a),sin(a))*r/asp()+.5;float m=sp()*clamp(amt,0.,1.5);vec2 q=mix(uv,k,clamp(m*1.3,0.,1.));gl_FragColor=mix(ga(q),gb(q),smoothstep(.4,.6,p));}`,
    lensZoom: `void main(){bool first=p<.5;float e=first?pow(p*2.,2.):pow(1.-(p-.5)*2.,2.);float z=1.+1.6*e*amt;vec2 d=(uv-sub)*asp();float r2=dot(d,d);
      float k=.35*e*amt;vec2 q=sub+(d*(1.+k*r2))/asp()/z;float o=.006*e*amt;vec4 c=first?vec4(ga(q*(1.+o)-sub*o).r,ga(q).g,ga(q*(1.-o)+sub*o).b,1.):vec4(gb(q*(1.+o)-sub*o).r,gb(q).g,gb(q*(1.-o)+sub*o).b,1.);gl_FragColor=c;}`,
    lensBlur: `void main(){float r=sp()*.035*amt;vec4 a=disc(A,uv,r),b=disc(B,uv,r);gl_FragColor=mix(a,b,smoothstep(.3,.7,p));}`,
    cineBlur: `void main(){float r=sp()*.018*amt;float z=1.+.04*sp();vec2 q=.5+(uv-.5)/z;vec4 a=disc(A,q,r),b=disc(B,q,r);vec4 c=mix(a,b,smoothstep(.25,.75,p));c.rgb+=pow(c.rgb,vec3(3.))*.35*sp()*amt;gl_FragColor=c;}`,
    focusPull: `void main(){bool first=p<.5;float e=first?p*2.:1.-(p-.5)*2.;float r=pow(e,1.5)*.03*amt;float z=1.+.02*e;vec2 q=.5+(uv-.5)/z;gl_FragColor=first?disc(A,q,r):disc(B,q,r);}`,
    depthBlur: `void main(){bool first=p<.5;float e=first?smoothstep(0.,1.,p*2.):1.-smoothstep(0.,1.,(p-.5)*2.);float m=hasM>.5?texture2D(M,uv).a:1.-smoothstep(.12,.45,length((uv-sub)*asp()));
      vec4 s=first?ga(uv):gb(uv);vec4 b=first?disc(A,uv,.03*e*amt):disc(B,uv,.03*e*amt);vec4 c=mix(b,s,m);float x=1.-abs(2.*p-1.);gl_FragColor=mix(c,vec4(1.),pow(x,8.)*.0);}`,
    orbit: `vec4 face(sampler2D T,vec2 s,float th,float D){float x=s.x,y=s.y;float den=D*cos(th)-x*sin(th);if(den<=0.)return vec4(0.);float xp=x*D/den;float yp=y*(D+xp*sin(th))/D;
      vec2 q=vec2(xp,yp)*.5+.5;if(q.x<0.||q.x>1.||q.y<0.||q.y>1.)return vec4(0.);vec4 c=texture2D(T,vec2(q.x,q.y));c.rgb*=1.-.55*abs(sin(th));return c;}
      void main(){vec2 s=vec2(uv.x*2.-1.,uv.y*2.-1.);float D=2.4;float e=p*p*(3.-2.*p);float th=e*1.5707963*amt;float sgn=dir.x>=0.?1.:-1.;
      vec4 a=face(A,s+vec2(sgn*e*.0,0.),th*sgn,D);vec4 b=face(B,s,(th-1.5707963*amt)*sgn,D);gl_FragColor=(p<.5)?(a.a>0.?a:b):(b.a>0.?b:a);if(gl_FragColor.a==0.)gl_FragColor=vec4(0.,0.,0.,1.);}`,
    blur: `uniform vec2 step2;void main(){vec4 s=vec4(0.);float w=0.;for(int i=-12;i<=12;i++){float fi=float(i);float k=exp(-fi*fi/72.);s+=texture2D(A,clamp(uv+step2*fi,0.,1.))*k;w+=k;}gl_FragColor=s/w;}`
  };
  function init() {
    if (ok !== null) return ok;
    try {
      cv = document.createElement('canvas'); gl = cv.getContext('webgl', { premultipliedAlpha: false, preserveDrawingBuffer: true, antialias: false });
      if (!gl) return (ok = false);
      vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      for (const n of ['A', 'B', 'M', 'L']) { const t = tex[n] = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); }
      ok = true;
    } catch (e) { ok = false; }
    return ok;
  }
  function prog(name) {
    if (progs[name]) return progs[name];
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(name + ': ' + gl.getShaderInfoLog(o)); return o; };
    const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, HEAD + FS[name])); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(name + ' link');
    const U = {}; for (const u of ['A', 'B', 'M', 'p', 'amt', 'seed', 'hasM', 'sub', 'res', 'dir', 'step2', 'u1', 'u2', 'u3', 'u4', 'mixv', 'time', 'c1', 'c2', 'L', 'lutN']) U[u] = gl.getUniformLocation(pr, u);
    return (progs[name] = { pr, U, loc: gl.getAttribLocation(pr, 'q') });
  }
  function up(name, img) { gl.activeTexture(gl.TEXTURE0 + ({ A: 0, B: 1, M: 2, L: 3 })[name]); gl.bindTexture(gl.TEXTURE_2D, tex[name]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); }
  function draw(pg, W, H, set) {
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    gl.viewport(0, 0, W, H); gl.useProgram(pg.pr); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.enableVertexAttribArray(pg.loc); gl.vertexAttribPointer(pg.loc, 2, gl.FLOAT, false, 0, 0);
    gl.uniform1i(pg.U.A, 0); gl.uniform1i(pg.U.B, 1); gl.uniform1i(pg.U.M, 2); if (pg.U.L) gl.uniform1i(pg.U.L, 3); set(pg.U); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  /* run a shader transition; returns the GL canvas (draw it immediately) or null */
  function run(name, A, B, p, o) {
    if (!init()) return null;
    const W = A.width, H = A.height, pg = prog(name);
    up('A', A); up('B', B);
    const m = o.mask; up('M', m || A);
    const d = DIRS[o.dir] || DIRS.left;
    draw(pg, W, H, U => { gl.uniform1f(U.p, p); gl.uniform1f(U.amt, o.int ?? 1); gl.uniform1f(U.seed, o.seed || 1.7); gl.uniform1f(U.hasM, m ? 1 : 0); gl.uniform2f(U.sub, o.sub ? o.sub.x : .5, o.sub ? o.sub.y : .5); gl.uniform2f(U.res, W, H); gl.uniform2f(U.dir, d[0], d[1]); });
    return cv;
  }
  /* gaussian blur of any drawable, radius in px; returns a canvas */
  const bufs = [];
  function blur(img, r, key = 0) {
    const W = img.width, H = img.height, out = bufs[key] || (bufs[key] = document.createElement('canvas'));
    if (out.width !== W || out.height !== H) { out.width = W; out.height = H; }
    const ox = out.getContext('2d');
    if (r < .5 || !init()) { ox.clearRect(0, 0, W, H); ox.drawImage(img, 0, 0); return out; }
    const pg = prog('blur'), s = r / 6;
    up('A', img); draw(pg, W, H, U => gl.uniform2f(U.step2, s / W, 0));
    up('A', cv); draw(pg, W, H, U => gl.uniform2f(U.step2, 0, s / H));
    ox.clearRect(0, 0, W, H); ox.drawImage(cv, 0, 0); return out;
  }
  /* single-image filter shaders for the effect stack */
  const FHEAD = 'uniform float u1,u2,u3,u4,mixv,time,lutN;uniform vec3 c1,c2;uniform sampler2D L;\n';
  function register(name, src) { FS[name] = FHEAD + src; delete progs[name]; }
  let lutKey = null;
  function bakeLut(id) { if (id === lutKey) return true; const Lt = LUTS[id]; if (!Lt) return false; const N = Lt.size, d = new Uint8Array(N * N * N * 4);
    for (let b = 0; b < N; b++) for (let g = 0; g < N; g++) for (let r = 0; r < N; r++) { const i = (b * N * N + g * N + r) * 3, o = (g * N * N + b * N + r) * 4; d[o] = clamp(Lt.data[i] * 255, 0, 255); d[o + 1] = clamp(Lt.data[i + 1] * 255, 0, 255); d[o + 2] = clamp(Lt.data[i + 2] * 255, 0, 255); d[o + 3] = 255; }
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, tex.L); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, N * N, N, 0, gl.RGBA, gl.UNSIGNED_BYTE, d); lutKey = id; return true; }
  const fbuf = [];
  function filter(name, img, u, key = 0) {
    if (!init() || !FS[name]) return null; const W = img.width, H = img.height, pg = prog(name);
    up('A', img); if (u.lut && !bakeLut(u.lut)) return null;
    draw(pg, W, H, U => { gl.uniform2f(U.res, W, H); gl.uniform1f(U.u1, u.u1 || 0); gl.uniform1f(U.u2, u.u2 || 0); gl.uniform1f(U.u3, u.u3 || 0); gl.uniform1f(U.u4, u.u4 || 0); gl.uniform1f(U.mixv, u.mix ?? 1); gl.uniform1f(U.time, u.time || 0);
      const a = u.c1 || [1, 1, 1], b = u.c2 || [0, 0, 0]; gl.uniform3f(U.c1, a[0], a[1], a[2]); gl.uniform3f(U.c2, b[0], b[1], b[2]); if (u.lut) gl.uniform1f(U.lutN, LUTS[u.lut].size); });
    const out = fbuf[key] || (fbuf[key] = document.createElement('canvas')); if (out.width !== W || out.height !== H) { out.width = W; out.height = H; }
    const ox = out.getContext('2d'); ox.clearRect(0, 0, W, H); ox.drawImage(cv, 0, 0); return out;
  }
  return { run, blur, init, register, filter, names: Object.keys(FS).filter(n => n !== 'blur') };
})();
