'use strict';
/* ================= PLAYBACK: media elements, Web Audio graph, sync loop ================= */
const EL={};let AC=null;const AU={};
function getEl(c){const m=M[c.media];if(!m||m.type==='image')return null;const url=(S.useProxy&&m.proxyUrl&&!S.exporting)?m.proxyUrl:m.url;let e=EL[c.id];
 if(e&&e.url!==url){dropEl(c.id);e=null}
 if(!e){const el=document.createElement(m.type==='audio'?'audio':'video');el.preload='auto';el.playsInline=true;el.muted=!!m.buf;el.src=url;el.addEventListener('seeked',()=>S.dirty=true);el.addEventListener('loadeddata',()=>S.dirty=true);
  e=EL[c.id]={el,url,m,ae:!!m.buf};if(AC&&!m.buf)wireEl(e)}return e}
function dropEl(id){const e=EL[id];if(!e)return;try{e.el.pause();e.el.removeAttribute('src');e.el.load();e.out&&e.out.disconnect()}catch(x){}delete EL[id]}
function makeIR(ctx,sec=2.4){const n=ctx.sampleRate*sec,b=ctx.createBuffer(2,n,ctx.sampleRate);for(let c=0;c<2;c++){const d=b.getChannelData(c);for(let i=0;i<n;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/n,3.2)}return b}
function ensureAC(){if(AC){if(AC.state==='suspended')AC.resume().catch(()=>{});return AC}try{AC=new (window.AudioContext||window.webkitAudioContext)();
 AU.master=AC.createGain();AU.lim=AC.createDynamicsCompressor();AU.lim.threshold.value=-1.5;AU.lim.ratio.value=20;AU.lim.attack.value=.003;AU.lim.release.value=.12;AU.an=AC.createAnalyser();AU.an.fftSize=1024;
 AU.master.connect(AU.lim);AU.lim.connect(AU.an);AU.an.connect(AC.destination);AU.rec=AC.createMediaStreamDestination();AU.an.connect(AU.rec);
 AU.rv=AC.createConvolver();AU.rv.buffer=makeIR(AC);AU.rvIn=AC.createGain();AU.rvIn.connect(AU.rv);AU.rv.connect(AU.master);
 AU.dl=AC.createDelay(1);AU.dl.delayTime.value=.32;AU.dlFb=AC.createGain();AU.dlFb.gain.value=.35;AU.dlIn=AC.createGain();AU.dlIn.connect(AU.dl);AU.dl.connect(AU.dlFb);AU.dlFb.connect(AU.dl);AU.dl.connect(AU.master);
 for(const id in EL)wireEl(EL[id])}catch(e){AC=null}return AC}
function wireEl(e){if(!AC||e.src)return;try{e.src=AC.createMediaElementSource(e.el);const b=(type,f,q)=>{const n=AC.createBiquadFilter();n.type=type;n.frequency.value=f;if(q)n.Q.value=q;return n};
 e.hp=b('highpass',20);e.lo=b('lowshelf',220);e.mid=b('peaking',1800,.9);e.hi=b('highshelf',6000);e.lp=b('lowpass',20000);e.cmp=AC.createDynamicsCompressor();e.cmp.threshold.value=0;e.cmp.ratio.value=1;
 e.g=AC.createGain();e.pan=AC.createStereoPanner();e.rs=AC.createGain();e.rs.gain.value=0;e.ds=AC.createGain();e.ds.gain.value=0;
 e.src.connect(e.hp);e.hp.connect(e.lo);e.lo.connect(e.mid);e.mid.connect(e.hi);e.hi.connect(e.lp);e.lp.connect(e.cmp);e.cmp.connect(e.g);e.g.connect(e.pan);e.pan.connect(AU.master);e.pan.connect(e.rs);e.rs.connect(AU.rvIn);e.pan.connect(e.ds);e.ds.connect(AU.dlIn);e.out=e.pan}catch(x){}}
function clipVol(c,l){const tr=trackById(c.track);if(!tr||tr.muted||c.audio.mute)return 0;if(c.reverse&&S.playing&&!usesAE(c))return 0;let v=kfVal(c,'vol',l);const a=c.audio;
 if(a.fadeIn>0)v*=clamp(l/a.fadeIn,0,1);if(a.fadeOut>0)v*=clamp((c.dur-l)/a.fadeOut,0,1);
 if(c.trans&&l<c.trans.dur)v*=clamp(l/c.trans.dur,0,1);const n=nextAdj(c);if(n&&n.trans&&l>=c.dur)v*=clamp(1-(l-c.dur)/n.trans.dur,0,1);return v}
function applyAudioParams(e,c,v){const a=c.audio;if(!e.g){e.el.volume=clamp(v,0,1);return}const T=AC.currentTime,set=(p,val)=>p.setTargetAtTime(val,T,.02);
 set(e.g.gain,v);set(e.pan.pan,a.pan||0);set(e.lo.gain,a.eqL||0);set(e.mid.gain,(a.eqM||0)+(a.enhance?3.5:0));set(e.hi.gain,a.eqH||0);e.mid.frequency.value=a.enhance?3000:1800;
 set(e.hp.frequency,a.enhance||a.denoise?90:20);set(e.lp.frequency,a.denoise?9000:20000);e.cmp.threshold.value=a.enhance||a.comp>0?-18-(a.comp||0)*20:0;e.cmp.ratio.value=a.enhance||a.comp>0?3+(a.comp||0)*5:1;
 set(e.rs.gain,a.reverb||0);set(e.ds.gain,a.delay||0)}
function syncMedia(t){const need=new Set();
 for(const c of P.clips){const m=M[c.media];if(!m||m.type==='image')continue;let l=t-c.start;let active=l>=0&&l<c.dur;
  if(!active){const n=nextAdj(c);if(n&&n.trans&&t>=n.start&&t<n.start+n.trans.dur)active=true}
  if(!active&&S.playing&&l<0&&l>-1.2){const e=getEl(c);if(e&&e.el.paused){const d=srcTime(c,0);if(Math.abs(e.el.currentTime-d)>.1&&!e.el.seeking)e.el.currentTime=d}continue}
  if(!active)continue;need.add(c.id);const e=getEl(c);if(!e)continue;const el=e.el;const want=srcTime(c,l);const m2=m.dur||0;
  const atEnd=!c.reverse&&want>=m2-.06;
  if(S.playing&&!c.reverse&&!atEnd){el.playbackRate=clamp(speedAt(c,l),.0625,16);if(el.paused){if(Math.abs(el.currentTime-want)>.05)el.currentTime=want;el.play().catch(()=>{})}else if(Math.abs(el.currentTime-want)>(S.exporting?.12:.28))el.currentTime=want}
  else{if(!el.paused)el.pause();if(Math.abs(el.currentTime-want)>.5/P.fps&&!el.seeking)el.currentTime=want}
  if(e.ae){el.muted=true}else{el.muted=false;if(AC&&!e.src)wireEl(e);applyAudioParams(e,c,clipVol(c,l))}}
 for(const id in EL)if(!need.has(id)){const el=EL[id].el;if(!el.paused&&!(S.playing&&EL[id].pre))el.pause();if(EL[id].g)EL[id].g.gain.value=0;else if(!EL[id].ae)el.volume=0}
 for(const id in EL)if(!clipById(id))dropEl(id)}

/* ---------- buffer-based audio engine (sample-accurate, reverse audio, autoplay-safe) ---------- */
const AE={srcs:[],nodes:[],ac0:0,t0:0};const _rev=new Map();
function usesAE(c){const m=M[c.media];return !!(m&&m.buf&&(c.kind==='video'||c.kind==='audio'))}
function revBuf(m){let r=_rev.get(m.id);if(r)return r;const b=m.buf;r=new AudioBuffer({numberOfChannels:b.numberOfChannels,length:b.length,sampleRate:b.sampleRate});for(let ch=0;ch<b.numberOfChannels;ch++){const s=b.getChannelData(ch),d=r.getChannelData(ch);for(let i=0,n=s.length;i<n;i++)d[i]=s[n-1-i]}_rev.set(m.id,r);return r}
function aeStop(){for(const s of AE.srcs){try{s.stop()}catch(e){}try{s.disconnect()}catch(e){}}for(const n of AE.nodes){try{n.disconnect()}catch(e){}}AE.srcs=[];AE.nodes=[]}
/* audio chain for one clip on any context (live AudioContext or OfflineAudioContext for export) */
function aeChain(c,ctx=AC,bus=AU,store=AE.nodes){const a=c.audio,b=(type,f,g,q)=>{const n=ctx.createBiquadFilter();n.type=type;n.frequency.value=f;if(g!=null)n.gain.value=g;if(q)n.Q.value=q;store.push(n);return n};
 const hp=b('highpass',a.enhance||a.denoise?90:20),lo=b('lowshelf',220,a.eqL||0),mid=b('peaking',a.enhance?3000:1800,(a.eqM||0)+(a.enhance?3.5:0),.9),hi=b('highshelf',6000,a.eqH||0),lp=b('lowpass',a.denoise?9000:20000);
 const cmp=ctx.createDynamicsCompressor();const on=a.enhance||a.comp>0;cmp.threshold.value=on?-18-(a.comp||0)*20:0;cmp.ratio.value=on?3+(a.comp||0)*5:1;const g=ctx.createGain(),pan=ctx.createStereoPanner();pan.pan.value=a.pan||0;
 store.push(cmp,g,pan);hp.connect(lo);lo.connect(mid);mid.connect(hi);hi.connect(lp);lp.connect(cmp);cmp.connect(g);g.connect(pan);pan.connect(bus.master);
 if(a.reverb>0){const s=ctx.createGain();s.gain.value=a.reverb;pan.connect(s);s.connect(bus.rvIn);store.push(s)}if(a.delay>0){const s=ctx.createGain();s.gain.value=a.delay;pan.connect(s);s.connect(bus.dlIn);store.push(s)}return{input:hp,gain:g}}
/* schedule one clip from local time l0 on a context; `when` is the context time for l0 */
function aeScheduleClip(c,ctx,bus,when,l0,store,srcs){const m=M[c.media];const span=c.dur-l0;if(span<=.01)return;
 const src=ctx.createBufferSource();src.buffer=c.reverse?revBuf(m):m.buf;const bd=src.buffer.duration;let off=srcTime(c,l0);if(c.reverse)off=bd-off;off=clamp(off,0,Math.max(0,bd-.001));
 const cd=Math.max(.01,Math.abs(srcAdv(c,c.dur)-srcAdv(c,l0)));
 if(c.ramp&&c.ramp.length>1){const n=Math.max(2,Math.ceil(span*20)),cur=new Float32Array(n);for(let i=0;i<n;i++)cur[i]=clamp(speedAt(c,l0+span*i/(n-1)),.0625,16);src.playbackRate.setValueCurveAtTime(cur,when,span)}else src.playbackRate.value=clamp(c.speed,.0625,16);
 const ch=aeChain(c,ctx,bus,store);src.connect(ch.input);const n=Math.max(2,Math.ceil(span*30)),vc=new Float32Array(n);for(let i=0;i<n;i++)vc[i]=Math.max(0,clipVol(c,l0+span*i/(n-1))*duckAt(c,c.start+l0+span*i/(n-1)));
 ch.gain.gain.value=vc[0];ch.gain.gain.setValueCurveAtTime(vc,when,span);src.start(when,off,cd);src.stop(when+span+.02);srcs.push(src)}
function aeSchedule(){aeStop();AE.ac0=0;if(!AC||!S.playing||AC.state!=='running')return;const now=AC.currentTime+.05;AE.ac0=now;AE.t0=S.time;
 for(const c of P.clips){if(!usesAE(c))continue;const tr=trackById(c.track);if(!tr||tr.muted||c.audio.mute)continue;if(clipEnd(c)<=S.time+.01)continue;
  const l0=Math.max(0,S.time-c.start),when=now+Math.max(0,c.start-S.time);
  try{aeScheduleClip(c,AC,AU,when,l0,AE.nodes,AE.srcs)}catch(e){console.warn('audio schedule',e)}}}
/* music ducking under voice: a clip on a track marked "music" dips while any voice/dialogue clip plays */
function duckAt(c,t){const tr=trackById(c.track);if(!tr||!tr.duck)return 1;let d=1;
 for(const o of P.clips){if(o===c||o.track===c.track)continue;const ot=trackById(o.track);if(!ot||ot.kind!=='audio'&&o.kind!=='video')continue;if(ot.duck||ot.muted||!(M[o.media]&&M[o.media].hasAudio!==false))continue;if(o.kind==='video'&&!(o.audio&&o.audio.voice))continue;
  const a=o.start-.25,b=clipEnd(o)+.35;if(t<a-.2||t>b+.2)continue;const k=t<a?(a-t)/.2:t>b?(t-b)/.2:0;d=Math.min(d,1-(1-tr.duckAmt)*(1-clamp(k,0,1)))}
 return d}
let _aeT=null;function aeResched(){if(!S.playing||!AC)return;clearTimeout(_aeT);_aeT=setTimeout(()=>{if(S.playing)aeSchedule()},80)}
function drawVU(){const cv=$('#vu');if(!cv||!AU.an)return;const x=cv.getContext('2d'),W=cv.width,H=cv.height;const d=AU._vu||(AU._vu=new Float32Array(AU.an.fftSize));AU.an.getFloatTimeDomainData(d);let pk=0;for(let i=0;i<d.length;i+=2)pk=Math.max(pk,Math.abs(d[i]));
 AU.pk=Math.max(pk,(AU.pk||0)*.92);const db=20*Math.log10(AU.pk+1e-6),f=clamp((db+48)/48,0,1);x.fillStyle='#0b0c0f';x.fillRect(0,0,W,H);const g=x.createLinearGradient(0,0,W,0);g.addColorStop(0,'#2fc2b0');g.addColorStop(.75,'#ffc04d');g.addColorStop(1,'#ff4d43');x.fillStyle=g;x.fillRect(0,0,W*f,H)}

/* ---------- transport ---------- */
let _last=performance.now(),_frameN=0;
function setTime(t,keep){S.time=clamp(t,0,Math.max(projDur(),0));S.dirty=true;if(S.playing){AE.t0=S.time;AE.ac0=0;aeResched()}if(!keep)drawTimeline()}
function play(){if(S.playing)return pause();if(!projDur()){toast('Add something to the timeline first — import media and press + on a thumbnail.');return}ensureAC();if(S.time>=projDur()-.02)S.time=0;S.playing=true;_last=performance.now();updPlayBtn();S.dirty=true;
 if(AC&&AC.state!=='running')AC.resume().then(()=>{if(S.playing)aeSchedule()}).catch(()=>{});else aeSchedule();emit('play')}
function pause(){S.playing=false;S.stopAt=null;aeStop();AE.ac0=0;for(const id in EL)EL[id].el.pause();updPlayBtn();S.dirty=true;drawTimeline();renderInspLive&&renderInspLive()}
function updPlayBtn(){$('#bigPlay').innerHTML=`<svg><use href="#i-${S.playing?'pause':'play'}"/></svg>`}
function step(n){pause();setTime(Math.round(S.time*P.fps+n)/P.fps)}
function loop(now){if(S.offline){requestAnimationFrame(loop);return}const dt=Math.min(.1,(now-_last)/1000);_last=now;_frameN++;
 if(S.playing){if(AE.ac0&&AC&&AC.state==='running')S.time=AE.t0+Math.max(0,AC.currentTime-AE.ac0);else S.time+=dt;const d=projDur();if(S.stopAt!=null&&S.time>=S.stopAt){S.stopAt=null;pause()}else if(S.time>=d){if(S.exporting){S.time=d;finishExport()}else if(S.loop){S.time=0;AE.t0=0;aeSchedule()}else{S.time=d;pause()}}S.dirty=true;if(_frameN%2===0)drawVU()}
 if(S.dirty){S.dirty=false;try{syncMedia(S.time);frameAll(S.time)}catch(e){console.error(e)}updTC();drawOverlay();if(S.playing||_frameN%2===0)drawTimelinePlayhead();if(S.scopesOn&&_frameN%4===0)drawScopes();if(S.exporting)exportTick()}
 if(S.playing)S.dirty=true;requestAnimationFrame(loop)}
function updTC(){$('#tc').innerHTML=`${fmtTC(S.time,P.fps)} <span>/ ${fmtTC(projDur(),P.fps)}</span>`}

/* ---------- stage ---------- */
function resizeStage(){const a=ASPECTS[P.aspect]||[1920,1080];P.w=a[0];P.h=a[1];const sc=S.exporting?S.exportScale:S.res;const w=Math.round(P.w*sc/2)*2,h=Math.round(P.h*sc/2)*2;
 if(R.cv.width!==w||R.cv.height!==h){R.cv.width=w;R.cv.height=h}const V=$('#viewer'),vw=V.clientWidth-28,vh=V.clientHeight-28;const s=Math.max(.05,Math.min(vw/P.w,vh/P.h));
 const st=$('#stage');st.style.width=Math.round(P.w*s)+'px';st.style.height=Math.round(P.h*s)+'px';const ov=$('#ov'),dpr=devicePixelRatio||1;ov.width=Math.round(P.w*s*dpr);ov.height=Math.round(P.h*s*dpr);S.dirty=true;updCmp()}
function updCmp(){const on=S.compare;$('#cmpBar').style.display=on?'block':'none';$('#cmpL').style.display=$('#cmpR').style.display=on?'block':'none';if(on){$('#cmpBar').style.left=(S.cmpX*100)+'%';$('#cmpL').style.left='8px';$('#cmpR').style.right='8px'}$('#bCmp').classList.toggle('on',on)}
function drawOverlay(){const ov=$('#ov'),x=ov.getContext('2d'),W=ov.width,H=ov.height;x.clearRect(0,0,W,H);
 if(S.guides){x.strokeStyle='rgba(255,255,255,.35)';x.lineWidth=1;x.setLineDash([6,6]);x.strokeRect(W*.05,H*.05,W*.9,H*.9);x.strokeStyle='rgba(255,200,80,.35)';x.strokeRect(W*.1,H*.1,W*.8,H*.8);x.setLineDash([]);x.strokeStyle='rgba(255,255,255,.18)';
  for(const f of[1/3,2/3]){x.beginPath();x.moveTo(W*f,0);x.lineTo(W*f,H);x.moveTo(0,H*f);x.lineTo(W,H*f);x.stroke()}}
 const c=sel1();if(c&&S.maskEdit&&c.mask){const l=S.time-c.start;const[ox,oy]=maskOffset(c,l);const m=c.mask;x.save();x.strokeStyle='#ffc04d';x.lineWidth=2;x.fillStyle='rgba(255,192,77,.18)';
  if(m.type==='poly'&&m.pts){x.beginPath();m.pts.forEach((p,i)=>i?x.lineTo((p[0]+ox)*W,(p[1]+oy)*H):x.moveTo((p[0]+ox)*W,(p[1]+oy)*H));if(m.pts.length>2)x.closePath();x.fill();x.stroke();for(const p of m.pts){x.fillStyle='#ffc04d';x.fillRect((p[0]+ox)*W-5,(p[1]+oy)*H-5,10,10)}}
  else if(m.type==='bitmap'){const im=maskImg(m);if(im){const T=document.createElement('canvas');T.width=W;T.height=H;const tx=T.getContext('2d');tx.drawImage(im,ox*W,oy*H,W,H);tx.globalCompositeOperation='source-in';tx.fillStyle='rgba(255,170,60,.5)';tx.fillRect(0,0,W,H);x.drawImage(T,0,0)}}
  else{const b=m;x.beginPath();if(m.type==='ellipse')x.ellipse((b.x+b.w/2+ox)*W,(b.y+b.h/2+oy)*H,Math.abs(b.w*W/2),Math.abs(b.h*H/2),0,0,7);else x.rect((b.x+ox)*W,(b.y+oy)*H,b.w*W,b.h*H);x.fill();x.stroke();
   for(const[hx,hy]of[[b.x,b.y],[b.x+b.w,b.y],[b.x,b.y+b.h],[b.x+b.w,b.y+b.h]]){x.fillStyle='#ffc04d';x.fillRect((hx+ox)*W-6,(hy+oy)*H-6,12,12)}}x.restore()}
 if(S.exporting){x.fillStyle='rgba(0,0,0,.55)';x.fillRect(0,0,W,34*(devicePixelRatio||1));x.fillStyle='#fff';x.font=`${13*(devicePixelRatio||1)}px Inter`;x.fillText(`Exporting… ${Math.round(S.time/Math.max(.01,projDur())*100)}% — keep this tab visible`,12*(devicePixelRatio||1),22*(devicePixelRatio||1))}}

/* ---------- scopes ---------- */
const SC={c:document.createElement('canvas')};SC.c.width=192;SC.c.height=108;
function drawScopes(){const ids=['scW','scP','scV','scH'].map(i=>document.getElementById(i));if(!ids[0])return;const sx=SC.c.getContext('2d',{willReadFrequently:true});sx.drawImage(R.cv,0,0,192,108);let d;try{d=sx.getImageData(0,0,192,108).data}catch(e){return}
 const prep=cv=>{const r=cv.getBoundingClientRect();const w=Math.max(10,Math.round(r.width)),h=Math.max(10,Math.round(r.height));if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h}const x=cv.getContext('2d');x.fillStyle='#050607';x.fillRect(0,0,w,h);return[x,w,h]};
 {const[x,w,h]=prep(ids[0]);x.fillStyle='rgba(120,255,170,.22)';for(let i=0;i<d.length;i+=8){const p=i/4,px=p%192,L=(.2126*d[i]+.7152*d[i+1]+.0722*d[i+2])/255;x.fillRect(px/192*w,(1-L)*h,1.2,1.2)}grid(x,w,h)}
 {const[x,w,h]=prep(ids[1]);const cols=['rgba(255,70,70,.28)','rgba(70,255,110,.28)','rgba(80,140,255,.3)'];for(let ch=0;ch<3;ch++){x.fillStyle=cols[ch];for(let i=0;i<d.length;i+=8){const p=i/4,px=p%192;x.fillRect((ch+px/192)*w/3,(1-d[i+ch]/255)*h,1,1)}}grid(x,w,h)}
 {const[x,w,h]=prep(ids[2]);const cx=w/2,cy=h/2,r=Math.min(w,h)*.45;x.strokeStyle='#22303a';x.beginPath();x.arc(cx,cy,r,0,7);x.stroke();
  x.strokeStyle='rgba(255,170,120,.35)';x.beginPath();x.moveTo(cx,cy);x.lineTo(cx+Math.cos(-2.15)*r,cy+Math.sin(-2.15)*r);x.stroke();
  x.fillStyle='rgba(255,255,255,.22)';for(let i=0;i<d.length;i+=12){const R_=d[i]/255,G=d[i+1]/255,B=d[i+2]/255;const cb=-.1687*R_-.3313*G+.5*B,cr=.5*R_-.4187*G-.0813*B;x.fillRect(cx+cb*r*1.8,cy-cr*r*1.8,1.2,1.2)}}
 {const[x,w,h]=prep(ids[3]);const hs=[new Uint32Array(64),new Uint32Array(64),new Uint32Array(64)];for(let i=0;i<d.length;i+=4)for(let ch=0;ch<3;ch++)hs[ch][d[i+ch]>>2]++;const mx=Math.max(...hs.map(a=>Math.max(...a)))||1;
  x.globalCompositeOperation='lighter';['#ff4646','#46ff6e','#508cff'].forEach((col,ch)=>{x.fillStyle=col+'88';x.beginPath();x.moveTo(0,h);for(let i=0;i<64;i++)x.lineTo(i/63*w,h-hs[ch][i]/mx*h*.95);x.lineTo(w,h);x.fill()});x.globalCompositeOperation='source-over'}}
function grid(x,w,h){x.strokeStyle='rgba(255,255,255,.08)';for(let i=1;i<4;i++){x.beginPath();x.moveTo(0,h*i/4);x.lineTo(w,h*i/4);x.stroke()}}
