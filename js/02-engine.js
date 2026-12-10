'use strict';
/* ================= ENGINE: easing, keyframes, WebGL grading, looks, LUTs ================= */
function cubicBezier(x1,y1,x2,y2){const cx=3*x1,bx=3*(x2-x1)-cx,ax=1-cx-bx,cy=3*y1,by=3*(y2-y1)-cy,ay=1-cy-by;
 const sx=t=>((ax*t+bx)*t+cx)*t,sy=t=>((ay*t+by)*t+cy)*t,dx=t=>(3*ax*t+2*bx)*t+cx;
 return x=>{let t=x;for(let i=0;i<6;i++){const e=sx(t)-x,d=dx(t);if(Math.abs(e)<1e-5||!d)break;t-=e/d}return sy(clamp(t,0,1))}}
const EASE={linear:t=>t,easeIn:t=>t*t*t,easeOut:t=>1-(1-t)**3,easeInOut:t=>t<.5?4*t*t*t:1-((-2*t+2)**3)/2,smooth:cubicBezier(.45,0,.2,1),
 overshoot:t=>{const c1=1.70158,c3=c1+1;return 1+c3*((t-1)**3)+c1*((t-1)**2)},hold:t=>0};
const EASE_NAMES={linear:'Linear',easeIn:'Ease in',easeOut:'Ease out',easeInOut:'Ease in-out',smooth:'Smooth (Bezier)',overshoot:'Overshoot',hold:'Hold',bezier:'Custom Bezier'};
const ez=t=>EASE.easeInOut(clamp(t,0,1));
function monoFn(pts){pts=[...pts].sort((a,b)=>a[0]-b[0]);const n=pts.length;if(n<2)return x=>pts[0]?pts[0][1]:x;const xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]),d=[],m=new Array(n);
 for(let i=0;i<n-1;i++)d[i]=(ys[i+1]-ys[i])/((xs[i+1]-xs[i])||1e-6);m[0]=d[0];m[n-1]=d[n-2];for(let i=1;i<n-1;i++)m[i]=d[i-1]*d[i]<=0?0:(d[i-1]+d[i])/2;
 for(let i=0;i<n-1;i++){if(d[i]===0){m[i]=m[i+1]=0;continue}const a=m[i]/d[i],b=m[i+1]/d[i],s=a*a+b*b;if(s>9){const t=3/Math.sqrt(s);m[i]=t*a*d[i];m[i+1]=t*b*d[i]}}
 return x=>{if(x<=xs[0])return ys[0];if(x>=xs[n-1])return ys[n-1];let i=0;while(x>xs[i+1])i++;const h=xs[i+1]-xs[i],t=(x-xs[i])/h,t2=t*t,t3=t2*t;
  return (2*t3-3*t2+1)*ys[i]+(t3-2*t2+t)*h*m[i]+(-2*t3+3*t2)*ys[i+1]+(t3-t2)*h*m[i+1]}}
function mulberry(a){return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}

/* ---------- keyframes ---------- */
const PROPS={
 x:{label:'Position X',get:c=>c.tf.x,set:(c,v)=>c.tf.x=v,min:-2000,max:2000,step:1},
 y:{label:'Position Y',get:c=>c.tf.y,set:(c,v)=>c.tf.y=v,min:-2000,max:2000,step:1},
 scale:{label:'Scale',get:c=>c.tf.scale,set:(c,v)=>c.tf.scale=v,min:.05,max:5,step:.01},
 rot:{label:'Rotation',get:c=>c.tf.rot,set:(c,v)=>c.tf.rot=v,min:-360,max:360,step:.5},
 opacity:{label:'Opacity',get:c=>c.tf.opacity,set:(c,v)=>c.tf.opacity=v,min:0,max:1,step:.01},
 vol:{label:'Volume',get:c=>c.audio.vol,set:(c,v)=>c.audio.vol=v,min:0,max:2,step:.01},
 exposure:{label:'Exposure',get:c=>c.grade.exposure,set:(c,v)=>c.grade.exposure=v,min:-3,max:3,step:.01},
 contrast:{label:'Contrast',get:c=>c.grade.contrast,set:(c,v)=>c.grade.contrast=v,min:-1,max:1,step:.01},
 sat:{label:'Saturation',get:c=>c.grade.sat,set:(c,v)=>c.grade.sat=v,min:-1,max:1,step:.01},
 temp:{label:'Temperature',get:c=>c.grade.temp,set:(c,v)=>c.grade.temp=v,min:-1,max:1,step:.01},
 blur:{label:'Blur',get:c=>c.fx.blur,set:(c,v)=>c.fx.blur=v,min:0,max:40,step:.1}};
function kfVal(c,prop,local){const k=c.kf&&c.kf[prop];const base=PROPS[prop].get(c);if(!k||!k.length)return base;if(local<=k[0].t)return k[0].v;const L=k[k.length-1];if(local>=L.t)return L.v;
 let i=0;while(local>k[i+1].t)i++;const a=k[i],b=k[i+1];const u=(local-a.t)/((b.t-a.t)||1e-6);const f=a.e==='bezier'&&a.bz?cubicBezier(...a.bz):(EASE[a.e]||EASE.linear);return lerp(a.v,b.v,f(u))}
function evalTf(c,local){const v=(k,d)=>{const r=kfVal(c,k,local);return Number.isFinite(r)?r:d};return {x:v('x',0),y:v('y',0),scale:v('scale',1),rot:v('rot',0),opacity:v('opacity',1)}}
function setKf(c,prop,local,v){c.kf[prop]=c.kf[prop]||[];const k=c.kf[prop];const f=k.find(q=>Math.abs(q.t-local)<1/60);if(f)f.v=v;else{k.push({t:local,v,e:'easeInOut'});k.sort((a,b)=>a.t-b.t)}}

/* ---------- speed & source time ---------- */
const _rampCache=new Map();
function speedAt(c,local){if(!c.ramp||c.ramp.length<2)return c.speed;const key=JSON.stringify(c.ramp);let f=_rampCache.get('f'+key);if(!f){f=monoFn(c.ramp.map(p=>[p[0],Math.log(p[1])]));_rampCache.set('f'+key,f)}return Math.exp(f(clamp(local/c.dur,0,1)))}
function rampTable(c){const key=JSON.stringify(c.ramp)+'|'+c.dur;let t=_rampCache.get(key);if(t)return t;const N=300;t=new Float32Array(N+1);let acc=0;const dt=c.dur/N;
 for(let i=1;i<=N;i++){acc+=speedAt(c,(i-.5)*dt)*dt;t[i]=acc}_rampCache.set(key,t);if(_rampCache.size>400)_rampCache.clear();return t}
function srcAdv(c,local){if(!c.ramp||c.ramp.length<2)return local*c.speed;const t=rampTable(c),N=t.length-1;if(local>=c.dur)return t[N]+(local-c.dur)*speedAt(c,c.dur);if(local<=0)return local*speedAt(c,0);
 const x=local/c.dur*N,i=Math.floor(x);return lerp(t[i],t[Math.min(N,i+1)],x-i)}
const srcSpan=c=>srcAdv(c,c.dur);
function srcTime(c,local){const m=M[c.media];if(!m||m.type==='image')return 0;let s=c.reverse?c.in+srcSpan(c)-srcAdv(c,local):c.in+srcAdv(c,local);return clamp(s,0,Math.max(0,(m.dur||0)-.04))}
function prevAdj(c){const fps=P.fps;let best=null;for(const o of P.clips)if(o.track===c.track&&o!==c&&Math.abs(clipEnd(o)-c.start)<1/fps+.02&&o.start<c.start)best=o;return best}
function nextAdj(c){for(const o of P.clips)if(o.track===c.track&&o!==c&&Math.abs(o.start-clipEnd(c))<1/P.fps+.02)return o;return null}

/* ---------- looks (non-destructive starting points) ---------- */
const LOOKS={
 kodak2383:{name:'Kodak 2383-inspired print',contrast:.22,sat:-.06,fade:.025,splitS:[-.02,.01,.045],splitH:[.05,.025,-.03],gamma:[.02,0,-.03],halation:.25,vignette:.15},
 filmicWarm:{name:'Filmic warm',temp:.32,contrast:.12,fade:.04,splitH:[.05,.02,-.02],sat:-.05,vignette:.12},
 tealOrange:{name:'Teal & orange',splitS:[-.06,.02,.075],splitH:[.085,.03,-.06],contrast:.18,sat:.08,vignette:.12},
 muted:{name:'Muted cinematic',sat:-.35,contrast:.08,fade:.06,splitS:[0,.01,.02],vignette:.1},
 vintage:{name:'Vintage film',fade:.1,sat:-.25,temp:.25,splitH:[.05,.04,-.03],grain:.35,vignette:.3,contrast:-.05,halation:.15},
 moody:{name:'Moody dark',exposure:-.35,contrast:.28,sat:-.22,splitS:[-.02,0,.05],vignette:.4},
 landscape:{name:'Natural landscape',vib:.32,contrast:.1,sat:.04,temp:.04,highlights:-.15,shadows:.1},
 golden:{name:'Golden hour',temp:.55,tint:.1,splitH:[.08,.04,-.04],bloom:.22,contrast:.1,vib:.1},
 coolShadows:{name:'Cool blue shadows',splitS:[-.04,0,.085],temp:-.18,contrast:.12},
 analog:{name:'Analog film',fade:.07,grain:.3,halation:.3,sat:-.1,splitS:[0,.02,.03],contrast:.15,vignette:.18},
 pastel:{name:'Soft pastel',fade:.12,contrast:-.18,sat:-.15,exposure:.15,splitH:[.03,0,.03],shadows:.15},
 hcDoc:{name:'High-contrast documentary',contrast:.4,sat:-.15,sharpen:.3,blacks:.1,vignette:.1},
 vivid:{name:'Vivid natural',vib:.4,sat:.08,contrast:.12,highlights:-.1},
 summer:{name:'Bright summer',exposure:.15,temp:.3,vib:.3,contrast:.05,splitH:[.03,.02,-.02]},
 bleach:{name:'Bleach bypass',sat:-.5,contrast:.38,fade:.02,sharpen:.2},
 cyber:{name:'Neon night',splitS:[.03,-.02,.09],splitH:[.09,-.02,.07],tint:.3,contrast:.22,sat:.15,bloom:.2},
 sepia:{name:'Sepia memory',sat:-.85,splitS:[.05,.02,-.03],splitH:[.09,.05,-.04],fade:.06,grain:.2,vignette:.3},
 bw:{name:'Black & white',sat:-1,contrast:.15},
 noir:{name:'Film noir',sat:-1,contrast:.48,vignette:.45,grain:.22,exposure:-.1}};
function wheelRGB(w,k,kl){if(!w)return[0,0,0];const r=Math.hypot(w.x,w.y),a=Math.atan2(w.y,w.x);return[Math.cos(a)*r*k+w.l*kl,Math.cos(a-2.0944)*r*k+w.l*kl,Math.cos(a+2.0944)*r*k+w.l*kl]}
function gradeU(c,local,bypass){const g=c.grade,f=c.fx;const z={bypass:1,ca:0,glitch:0,vhs:0,distort:0,dirBlur:0,key:f.key,sharpen:0,pix:0,mirror:0};if(bypass)return z;
 const L=g.look&&LOOKS[g.look]||{},a=g.look?g.lookAmt:0;const lv=k=>(L[k]||0)*a;const lv3=k=>(L[k]||[0,0,0]).map(v=>v*a);
 const lift=wheelRGB(g.lift,.15,.15),gam=wheelRGB(g.gamma,.25,.3),gain=wheelRGB(g.gain,.3,.4),lg=lv3('gamma');
 return {bypass:0,prof:g.profile==='flog'?1:g.profile==='flog2'?2:0,exp:kfVal(c,'exposure',local)+lv('exposure'),con:kfVal(c,'contrast',local)+lv('contrast'),hi:g.highlights+lv('highlights'),sh:g.shadows+lv('shadows'),
  wh:g.whites,bl:g.blacks+lv('blacks'),temp:kfVal(c,'temp',local)+lv('temp'),tint:g.tint+lv('tint'),sat:kfVal(c,'sat',local)+lv('sat'),vib:g.vib+lv('vib'),hue:g.hue,off:g.offset,fade:lv('fade'),
  vig:g.vignette+lv('vignette'),grain:g.grain+lv('grain'),sharpen:g.sharpen+lv('sharpen'),lift,gamma:[gam[0]+lg[0],gam[1]+lg[1],gam[2]+lg[2]],gain,splitS:lv3('splitS'),splitH:lv3('splitH'),
  bloom:g.bloom+lv('bloom'),halation:g.halation+lv('halation'),lut:g.lut&&LUTS[g.lut]?g.lut:null,lutAmt:g.lutAmt,curves:g.curves,
  ca:f.ca,glitch:f.glitch,vhs:f.vhs,distort:f.distort,dirBlur:f.dirBlur,dirAngle:f.dirAngle,key:f.key,pix:f.pix||0,mirror:f.mirror||0}}
function parseCube(txt,name){let N=0;const vals=[];let dmin=[0,0,0],dmax=[1,1,1];for(const raw of txt.split(/\r?\n/)){const l=raw.trim();if(!l||l[0]==='#')continue;
 if(/^LUT_3D_SIZE/i.test(l)){N=parseInt(l.split(/\s+/)[1]);continue}if(/^LUT_1D_SIZE/i.test(l))throw new Error('1D LUTs aren’t supported — please use a 3D .cube LUT');
 if(/^DOMAIN_MIN/i.test(l)){dmin=l.split(/\s+/).slice(1).map(Number);continue}if(/^DOMAIN_MAX/i.test(l)){dmax=l.split(/\s+/).slice(1).map(Number);continue}
 if(/^[A-Za-z]/.test(l))continue;const p=l.split(/\s+/).map(Number);if(p.length>=3&&p.every(v=>!isNaN(v)))vals.push(p[0],p[1],p[2])}
 if(!N||vals.length<N*N*N*3)throw new Error('Not a valid 3D .cube file');const data=new Float32Array(vals.slice(0,N*N*N*3));return{name,size:N,data}}

const GLR={ok:false,init(){try{const c=document.createElement('canvas');c.width=c.height=2;const gl=c.getContext('webgl',{premultipliedAlpha:true,preserveDrawingBuffer:true,alpha:true});if(!gl)return;
 this.c=c;this.gl=gl;const vs=`attribute vec2 p;varying vec2 vUv;void main(){vUv=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}`;
 const fs=`precision highp float;varying vec2 vUv;uniform sampler2D uTex,uCurve,uLut;uniform vec2 uRes;uniform float uTime;
uniform float uExp,uCon,uHi,uSh,uWh,uBl,uTemp,uTint,uSat,uVib,uHue,uOff,uFade,uVig,uGrain,uSharp,uProf,uBypass;
uniform vec3 uLift,uGamma,uGain,uSplitS,uSplitH;uniform float uLutOn,uLutAmt,uLutN,uCurveOn,uHueOn;
uniform float uCA,uGlitch,uVHS,uDistort,uDirBlur;uniform vec2 uDir;uniform float uKeyOn,uKeyThr,uKeySoft;uniform vec3 uKey;uniform float uPix,uMirror;
float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
vec3 rgb2hsv(vec3 c){vec4 K=vec4(0.,-1./3.,2./3.,-1.);vec4 p=mix(vec4(c.bg,K.wz),vec4(c.gb,K.xy),step(c.b,c.g));vec4 q=mix(vec4(p.xyw,c.r),vec4(c.r,p.yzx),step(p.x,c.r));float d=q.x-min(q.w,q.y);float e=1.e-10;return vec3(abs(q.z+(q.w-q.y)/(6.*d+e)),d/(q.x+e),q.x);}
vec3 hsv2rgb(vec3 c){vec3 p=abs(fract(c.xxx+vec3(1.,2./3.,1./3.))*6.-3.);return c.z*mix(vec3(1.),clamp(p-1.,0.,1.),c.y);}
vec3 logDec(vec3 x){float a=.555556,b=.009468,c=.344676,d=.790453,e=8.735631,f=.092864,cut=.100537;if(uProf>1.5){a=5.555556;b=.064829;c=.245281;d=.384316;e=8.799461;cut=.100686;}
 vec3 lin=mix((x-f)/e,(pow(vec3(10.),(x-d)/c)-b)/a,step(vec3(cut),x));lin=max(lin,0.)*1.3;vec3 t=lin*(1.+lin/16.)/(1.+lin);return pow(t,vec3(1./2.2));}
vec3 lut3(vec3 c){c=clamp(c,0.,1.);float N=uLutN;float bz=c.b*(N-1.);float b0=floor(bz);float b1=min(b0+1.,N-1.);float x=c.r*(N-1.)+.5;float y=(c.g*(N-1.)+.5)/N;
 vec3 s0=texture2D(uLut,vec2((b0*N+x)/(N*N),y)).rgb;vec3 s1=texture2D(uLut,vec2((b1*N+x)/(N*N),y)).rgb;return mix(s0,s1,bz-b0);}
vec2 ycc(vec3 c){return vec2(-.1687*c.r-.3313*c.g+.5*c.b,.5*c.r-.4187*c.g-.0813*c.b);}
vec4 S(vec2 u){return texture2D(uTex,clamp(u,0.,1.));}
void main(){vec2 uv=vUv;
 if(uMirror>.5){if(uMirror<1.5)uv.x=uv.x>.5?1.-uv.x:uv.x;else if(uMirror<2.5)uv.y=uv.y>.5?1.-uv.y:uv.y;else uv=.5-abs(uv-.5);}
 if(uPix>1.){vec2 bk=uPix/uRes;uv=(floor(uv/bk)+.5)*bk;}
 if(uDistort!=0.){vec2 d=uv-.5;uv=.5+d*(1.+uDistort*dot(d,d)*1.6);}
 if(uGlitch>0.){float band=floor(uv.y*22.);float n=hash(vec2(band,floor(uTime*12.)));if(n>1.-uGlitch*.6)uv.x+=(hash(vec2(band,floor(uTime*12.)+.5))-.5)*.14*uGlitch;}
 if(uVHS>0.)uv.x+=sin(uv.y*160.+uTime*5.)*.0015*uVHS+(hash(vec2(floor(uv.y*240.),floor(uTime*30.)))-.5)*.004*uVHS;
 vec4 s=S(uv);float a=s.a;vec3 c=s.rgb;
 if(uCA>0.){vec2 o=(uv-.5)*uCA*.025+vec2(uCA*.003,0.);c.r=S(uv+o).r;c.b=S(uv-o).b;}
 if(uGlitch>.3){float g=step(.92,hash(vec2(floor(uv.y*40.),floor(uTime*15.))));c.r=mix(c.r,S(uv+vec2(.012*uGlitch,0.)).r,g);c.b=mix(c.b,S(uv-vec2(.012*uGlitch,0.)).b,g);}
 if(uDirBlur>0.){vec3 acc=vec3(0.);for(int i=0;i<11;i++){float k=float(i)/10.-.5;acc+=S(uv+uDir*k*uDirBlur*.05).rgb;}c=acc/11.;}
 if(uSharp>0.){vec2 px=1./uRes;vec3 n=S(uv+vec2(px.x,0.)).rgb+S(uv-vec2(px.x,0.)).rgb+S(uv+vec2(0.,px.y)).rgb+S(uv-vec2(0.,px.y)).rgb;c=c+uSharp*(c*4.-n)*.5;}
 if(uKeyOn>.5){float dd=distance(ycc(c),ycc(uKey));a*=smoothstep(uKeyThr*.3,(uKeyThr+uKeySoft)*.3+.001,dd);if(uKey.g>uKey.r&&uKey.g>uKey.b)c.g=min(c.g,max(c.r,c.b)*1.05);else if(uKey.b>uKey.r)c.b=min(c.b,max(c.r,c.g)*1.05);}
 if(uBypass<.5){
  if(uProf>.5)c=logDec(c);
  c*=pow(2.,uExp);
  c*=vec3(1.+.12*uTemp+.04*uTint,1.-.08*uTint,1.-.12*uTemp+.04*uTint);
  float L=dot(c,vec3(.2126,.7152,.0722));
  c+=uSh*.25*(1.-smoothstep(0.,.55,L))+uHi*.25*smoothstep(.45,1.,L);
  c=c*(1.+uWh*.2+uBl*.12)-uBl*.12;
  c=(c-.45)*(1.+uCon)+.45;
  c=c*(1.+uGain)+uLift*(1.-c);
  c=pow(max(c,0.),1./max(vec3(.2),1.+uGamma));
  c+=uOff;
  L=dot(c,vec3(.2126,.7152,.0722));
  c+=uSplitS*(1.-smoothstep(0.,.6,L))+uSplitH*smoothstep(.4,1.,L);
  c=uFade+c*(1.-uFade);
  L=dot(c,vec3(.2126,.7152,.0722));float mx=max(c.r,max(c.g,c.b)),mn=min(c.r,min(c.g,c.b));
  float amt=(1.+uSat)*(1.+uVib*(1.-clamp((mx-mn)*2.,0.,1.)));c=mix(vec3(L),c,amt);
  if(uHue!=0.||uHueOn>.5){vec3 h=rgb2hsv(clamp(c,0.,1.));if(uHueOn>.5){vec4 hc=texture2D(uCurve,vec2(h.x,.75));h.x=fract(h.x+(hc.r-.5)*.5);h.y=clamp(h.y*hc.g*2.,0.,1.);h.z=clamp(h.z+(hc.b-.5)*.6*h.y,0.,1.);}h.x=fract(h.x+uHue/360.);c=hsv2rgb(h);}
  if(uCurveOn>.5){c=clamp(c,0.,1.);c=vec3(texture2D(uCurve,vec2(c.r,.25)).r,texture2D(uCurve,vec2(c.g,.25)).g,texture2D(uCurve,vec2(c.b,.25)).b);}
  if(uLutOn>.5)c=mix(c,lut3(c),uLutAmt);
  vec2 d=vUv-.5;d.x*=uRes.x/uRes.y;float vd=length(d)/length(vec2(uRes.x/uRes.y*.5,.5));c*=1.-uVig*smoothstep(.35,1.05,vd);
  if(uGrain>0.){float n=hash(vUv*uRes+fract(uTime*7.13)*97.)-.5;float Lg=dot(c,vec3(.2126,.7152,.0722));c+=n*uGrain*.22*(1.-abs(Lg-.5));}
 }
 if(uVHS>0.){c*=1.-.12*uVHS*step(.5,fract(vUv.y*uRes.y*.5));c=mix(c,c*vec3(1.05,.97,1.08),uVHS*.5);}
 c=clamp(c,0.,1.);gl_FragColor=vec4(c*a,a);}`;
 const sh=(t,s)=>{const o=gl.createShader(t);gl.shaderSource(o,s);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(o));return o};
 const pr=gl.createProgram();gl.attachShader(pr,sh(gl.VERTEX_SHADER,vs));gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,fs));gl.linkProgram(pr);if(!gl.getProgramParameter(pr,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(pr));
 gl.useProgram(pr);this.pr=pr;const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
 const lp=gl.getAttribLocation(pr,'p');gl.enableVertexAttribArray(lp);gl.vertexAttribPointer(lp,2,gl.FLOAT,false,0,0);
 this.u={};const n=gl.getProgramParameter(pr,gl.ACTIVE_UNIFORMS);for(let i=0;i<n;i++){const inf=gl.getActiveUniform(pr,i);this.u[inf.name]=gl.getUniformLocation(pr,inf.name)}
 const mk=unit=>{const t=gl.createTexture();gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,t);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([0,0,0,255]));return t};
 this.tex=mk(0);this.ctex=mk(1);this.ltex=mk(2);gl.uniform1i(this.u.uTex,0);gl.uniform1i(this.u.uCurve,1);gl.uniform1i(this.u.uLut,2);this.ok=true}catch(e){console.warn('WebGL unavailable',e);this.ok=false}},
 curveKey:null,lutKey:null,
 bakeCurves(cv){const key=JSON.stringify(cv);if(key===this.curveKey)return;this.curveKey=key;const d=new Uint8Array(256*2*4);const fm=monoFn(cv.m),fr=monoFn(cv.r),fg=monoFn(cv.g),fb=monoFn(cv.b),hh=monoFn(cv.hh),hs=monoFn(cv.hs),hl=monoFn(cv.hl);
  for(let i=0;i<256;i++){const x=i/255,m=clamp(fm(x),0,1);d[i*4]=clamp(fr(m),0,1)*255;d[i*4+1]=clamp(fg(m),0,1)*255;d[i*4+2]=clamp(fb(m),0,1)*255;d[i*4+3]=255;
   const j=(256+i)*4;d[j]=clamp(hh(x),0,1)*255;d[j+1]=clamp(hs(x),0,1)*255;d[j+2]=clamp(hl(x),0,1)*255;d[j+3]=255}
  const gl=this.gl;gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,this.ctex);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,256,2,0,gl.RGBA,gl.UNSIGNED_BYTE,d)},
 bakeLut(id){if(id===this.lutKey)return;this.lutKey=id;const L=LUTS[id];const N=L.size,d=new Uint8Array(N*N*N*4);
  for(let b=0;b<N;b++)for(let g=0;g<N;g++)for(let r=0;r<N;r++){const si=(r+g*N+b*N*N)*3,di=((g*N*N)+(b*N+r))*4;d[di]=clamp(L.data[si],0,1)*255;d[di+1]=clamp(L.data[si+1],0,1)*255;d[di+2]=clamp(L.data[si+2],0,1)*255;d[di+3]=255}
  const gl=this.gl;gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,this.ltex);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,N*N,N,0,gl.RGBA,gl.UNSIGNED_BYTE,d)},
 render(src,w,h,U,time){const gl=this.gl,u=this.u;if(this.c.width!==w||this.c.height!==h){this.c.width=w;this.c.height=h}gl.viewport(0,0,w,h);
  gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,this.tex);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
  try{gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,src)}catch(e){return null}
  const f1=(n,v)=>u[n]&&gl.uniform1f(u[n],v||0),f3=(n,v)=>u[n]&&gl.uniform3f(u[n],v[0],v[1],v[2]);
  f1('uBypass',U.bypass);f1('uTime',time);u.uRes&&gl.uniform2f(u.uRes,w,h);
  if(!U.bypass){f1('uProf',U.prof);f1('uExp',U.exp);f1('uCon',U.con);f1('uHi',U.hi);f1('uSh',U.sh);f1('uWh',U.wh);f1('uBl',U.bl);f1('uTemp',U.temp);f1('uTint',U.tint);f1('uSat',U.sat);f1('uVib',U.vib);f1('uHue',U.hue);f1('uOff',U.off);f1('uFade',U.fade);
   f1('uVig',U.vig);f1('uGrain',U.grain);f3('uLift',U.lift);f3('uGamma',U.gamma);f3('uGain',U.gain);f3('uSplitS',U.splitS);f3('uSplitH',U.splitH);
   const cv=U.curves,curveOn=['m','r','g','b'].some(k=>cv[k].length!==2||cv[k][0][0]!==0||cv[k][0][1]!==0||cv[k][1][0]!==1||cv[k][1][1]!==1),hueOn=['hh','hs','hl'].some(k=>cv[k].some(p=>Math.abs(p[1]-.5)>.001));
   f1('uCurveOn',curveOn?1:0);f1('uHueOn',hueOn?1:0);if(curveOn||hueOn)this.bakeCurves(cv);
   if(U.lut){this.bakeLut(U.lut);f1('uLutOn',1);f1('uLutAmt',U.lutAmt);f1('uLutN',LUTS[U.lut].size)}else f1('uLutOn',0)}
  f1('uSharp',U.sharpen);f1('uPix',U.pix>0?2+U.pix*40*w/1280:0);f1('uMirror',U.mirror||0);f1('uCA',U.ca);f1('uGlitch',U.glitch);f1('uVHS',U.vhs);f1('uDistort',U.distort);f1('uDirBlur',U.dirBlur);const an=(U.dirAngle||0)*Math.PI/180;u.uDir&&gl.uniform2f(u.uDir,Math.cos(an)*w/Math.max(w,h),Math.sin(an)*h/Math.max(w,h));
  if(U.key){f1('uKeyOn',1);f1('uKeyThr',U.key.thr);f1('uKeySoft',U.key.soft);f3('uKey',U.key.color)}else f1('uKeyOn',0);
  gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);return this.c}};
