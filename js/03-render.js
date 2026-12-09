'use strict';
/* ================= RENDER: layers, clips, transitions, text, stickers, overlays, masks ================= */
const R={cv:null,ctx:null,pool:[],pi:0,cmp:document.createElement('canvas'),rects:new Map(),bt:null};
function layer(){let c=R.pool[R.pi];if(!c){c=document.createElement('canvas');R.pool.push(c)}R.pi++;if(c.width!==R.cv.width||c.height!==R.cv.height){c.width=R.cv.width;c.height=R.cv.height}
 const x=c.getContext('2d');x.setTransform(1,0,0,1,0,0);x.globalAlpha=1;x.globalCompositeOperation='source-over';x.filter='none';x.shadowBlur=0;x.shadowColor='transparent';x.clearRect(0,0,c.width,c.height);return c}
const _h=n=>{const s=Math.sin(n*127.1+311.7)*43758.5453;return s-Math.floor(s)};
function vnoise(t){const i=Math.floor(t),f=t-i,u=f*f*(3-2*f);return lerp(_h(i),_h(i+1),u)}
function fadeMul(c,l){let f=1;if(c.fadeIn>0)f*=clamp(l/c.fadeIn,0,1);if(c.fadeOut>0)f*=clamp((c.dur-l)/c.fadeOut,0,1);return f}
const KB={in:'Slow zoom in',out:'Slow zoom out',left:'Pan left',right:'Pan right',up:'Tilt up',down:'Tilt down',diag:'Diagonal drift',pushin:'Cinematic push-in',pullout:'Cinematic pull-out',parallax:'Parallax drift (simulated)',subject:'Push to subject (auto)',depth:'3D depth — subject pops out (AI)'};
function kbState(c,l){if(!c.kb)return{s:1,x:0,y:0,sh:0};const p=(EASE[c.kb.ease||'easeInOut']||ez)(clamp(l/c.dur,0,1)),a=c.kb.amt??.15;
 switch(c.kb.preset){case'in':return{s:1+a*p,x:0,y:0};case'out':return{s:1+a*(1-p),x:0,y:0};case'left':return{s:1+a,x:a/2*(1-2*p),y:0};case'right':return{s:1+a,x:-a/2*(1-2*p),y:0};
 case'up':return{s:1+a,x:0,y:a/2*(1-2*p)};case'down':return{s:1+a,x:0,y:-a/2*(1-2*p)};case'diag':return{s:1+a*(.5+.5*p),x:a/4*(1-2*p),y:a/6*(1-2*p)};
 case'pushin':return{s:1+a*EASE.smooth(clamp(l/c.dur,0,1)),x:0,y:0};case'pullout':return{s:1+a*(1-EASE.smooth(clamp(l/c.dur,0,1))),x:0,y:0};
 case'parallax':return{s:1+a,x:a/2*(1-2*p),y:0,sh:(1-2*p)*a*.25};
 case'subject':case'depth':{const fx=c.kb.fx??.5,fy=c.kb.fy??.5,q=EASE.smooth(clamp(l/c.dur,0,1)),s=1+a*(c.kb.rev?1-q:q);return{s,x:-(fx-.5)*(s-1),y:-(fy-.5)*(s-1)}}
 case'tiltUp':return{s:1+a,x:0,y:-a/2*(1-2*p)};case'tiltDown':return{s:1+a,x:0,y:a/2*(1-2*p)};default:return{s:1,x:0,y:0}}}
function hasMotion(c){return ['x','y','scale','rot'].some(k=>c.kf[k]&&c.kf[k].length>1)||!!c.kb||c.fx.shake>0}
function stabAt(c,l){const s=c.stab;if(!s||!s.length)return[0,0];if(l<=s[0].t)return[s[0].dx,s[0].dy];for(let i=0;i<s.length-1;i++)if(l<s[i+1].t){const u=(l-s[i].t)/(s[i+1].t-s[i].t);return[lerp(s[i].dx,s[i+1].dx,u),lerp(s[i].dy,s[i+1].dy,u)]}const L=s[s.length-1];return[L.dx,L.dy]}
function maskOffset(c,l){const t=c.mask&&c.mask.trk;if(!t||!t.length)return[0,0];if(l<=t[0].t)return[t[0].dx,t[0].dy];for(let i=0;i<t.length-1;i++)if(l<t[i+1].t){const u=(l-t[i].t)/(t[i+1].t-t[i].t);return[lerp(t[i].dx,t[i+1].dx,u),lerp(t[i].dy,t[i+1].dy,u)]}const L=t[t.length-1];return[L.dx,L.dy]}
const _maskImg={};
function maskImg(m){if(!m.bmp)return null;let im=_maskImg[m.bmp.slice(-40)+m.bmp.length];if(!im){im=new Image();im.onload=()=>S.dirty=true;im.src=m.bmp;_maskImg[m.bmp.slice(-40)+m.bmp.length]=im}return im.complete?im:null}
function drawMaskShape(x,c,l,W,H,scale=1,feather=true){const m=c.mask;if(!m)return;const[ox,oy]=maskOffset(c,l);x.save();if(feather&&m.feather>0)x.filter=`blur(${m.feather*W*.015}px)`;x.fillStyle='#fff';
 const cx=(m.cx??.5)+ox,cy=(m.cy??.5)+oy;x.translate(cx*W,cy*H);x.scale(scale,scale);x.translate(-cx*W,-cy*H);
 if(m.type==='poly'&&m.pts&&m.pts.length>2){x.beginPath();m.pts.forEach((p,i)=>i?x.lineTo((p[0]+ox)*W,(p[1]+oy)*H):x.moveTo((p[0]+ox)*W,(p[1]+oy)*H));x.closePath();x.fill()}
 else if(m.type==='rect'){x.fillRect((m.x+ox)*W,(m.y+oy)*H,m.w*W,m.h*H)}
 else if(m.type==='ellipse'){x.beginPath();x.ellipse((m.x+m.w/2+ox)*W,(m.y+m.h/2+oy)*H,Math.abs(m.w*W/2),Math.abs(m.h*H/2),0,0,Math.PI*2);x.fill()}
 else if(m.type==='bitmap'){const im=maskImg(m);if(im)x.drawImage(im,ox*W,oy*H,W,H)}x.restore()}
function maskBox(m){if(!m)return null;if(m.type==='poly'&&m.pts&&m.pts.length){const xs=m.pts.map(p=>p[0]),ys=m.pts.map(p=>p[1]);return{x:Math.min(...xs),y:Math.min(...ys),w:Math.max(...xs)-Math.min(...xs),h:Math.max(...ys)-Math.min(...ys)}}
 if(m.type==='bitmap')return m.box||{x:.3,y:.2,w:.4,h:.6};return{x:m.x,y:m.y,w:m.w,h:m.h}}
function clipSource(c){const m=M[c.media];if(!m)return null;if(m.type==='image')return m.el&&m.el.complete&&m.el.naturalWidth?{el:m.el,w:m.w,h:m.h}:null;
 const e=getEl(c);if(!e||e.el.readyState<2||!e.el.videoWidth)return null;return{el:e.el,w:e.el.videoWidth,h:e.el.videoHeight}}
const ANIM_IN={none:'None',fade:'Fade in',zoomIn:'Zoom in',zoomOut:'Zoom out',slideL:'Slide in ←',slideR:'Slide in →',slideU:'Slide up',slideD:'Slide down',spin:'Spin in',bounce:'Bounce in',blur:'Blur in',flip:'Flip in',swing:'Swing in',rise:'Rise',drop:'Drop in'};
const ANIM_OUT={none:'None',fade:'Fade out',zoomIn:'Zoom toward',zoomOut:'Shrink away',slideL:'Slide out ←',slideR:'Slide out →',slideU:'Slide out up',slideD:'Slide out down',spin:'Spin out',blur:'Blur out',flip:'Flip out',sink:'Sink & fade',bounce:'Pop out'};
const ANIM_LOOP={none:'None',pulse:'Pulse',breathe:'Slow breathe',shake:'Shake',wobble:'Wobble',float:'Float',spin:'Rotate',flicker:'Flicker',swing:'Pendulum'};
function animState(c,l){const r={s:1,x:0,y:0,rot:0,a:1,blur:0,sx:1};const A=c.anim;if(!A)return r;
 const ap=(type,u,out)=>{const e=EASE.easeOut(clamp(u,0,1)),iv=1-e,sg=out?-1:1;switch(type){
  case'fade':r.a*=e;break;case'zoomIn':r.s*=out?lerp(1.5,1,e):lerp(.5,1,e);r.a*=e;break;case'zoomOut':r.s*=out?lerp(.4,1,e):lerp(1.5,1,e);r.a*=e;break;
  case'slideL':r.x+=(out?-1:1)*iv*P.w;break;case'slideR':r.x+=(out?1:-1)*iv*P.w;break;case'slideU':r.y+=(out?-1:1)*iv*P.h;break;case'slideD':r.y+=(out?1:-1)*iv*P.h;break;
  case'spin':r.rot+=iv*180*sg;r.s*=lerp(.3,1,e);r.a*=e;break;case'bounce':r.s*=Math.max(0,out?e:EASE.overshoot(clamp(u,0,1)));break;case'blur':r.blur+=iv*30;r.a*=e;break;
  case'flip':r.sx*=Math.max(.001,e);break;case'swing':r.rot+=iv*-20;r.y-=iv*40;r.a*=e;break;case'rise':r.y+=iv*80;r.a*=e;break;case'sink':r.y+=iv*60;r.a*=e;break;
  case'drop':r.y-=(1-EASE.overshoot(clamp(u,0,1)))*P.h*.5;r.a*=clamp(u*3,0,1);break}};
 if(A.in&&A.in.type&&A.in.type!=='none'){const d=Math.min(A.in.dur||.6,c.dur);if(l<d)ap(A.in.type,l/d,false)}
 if(A.out&&A.out.type&&A.out.type!=='none'){const d=Math.min(A.out.dur||.6,c.dur);if(l>c.dur-d)ap(A.out.type,(c.dur-l)/d,true)}
 const L=A.loop&&A.loop.type;if(L&&L!=='none'){const sp=A.loop.speed||1,q=l*sp;switch(L){case'pulse':r.s*=1+.05*Math.sin(q*6);break;case'breathe':r.s*=1+.035*Math.sin(q*1.6);break;case'shake':r.x+=(vnoise(q*14)-.5)*26;r.y+=(vnoise(q*14+7)-.5)*26;break;
  case'wobble':r.rot+=Math.sin(q*5)*3;break;case'float':r.y+=Math.sin(q*2)*14;break;case'spin':r.rot+=q*40;break;case'flicker':r.a*=.7+.3*vnoise(q*25);break;case'swing':r.rot+=Math.sin(q*2.5)*8;break}}
 return r}
function lastBeat(t){const bt=R.bt;if(!bt||!bt.beats.length)return null;let lo=0,hi=bt.beats.length-1;if(t<bt.beats[0])return null;while(lo<hi){const m=(lo+hi+1)>>1;if(bt.beats[m]<=t)lo=m;else hi=m-1}return bt.beats[lo]}
function drawClipLayer(c,t,bypass){const L=layer(),x=L.getContext('2d'),k=L.width/P.w,l=t-c.start;const src=clipSource(c);
 if(!src){if(!M[c.media]){x.setTransform(k,0,0,k,0,0);x.fillStyle='#2a1416';x.fillRect(0,0,P.w,P.h);x.fillStyle='#ff8a80';x.font='600 48px Inter';x.textAlign='center';x.fillText('Media offline — re-import “'+(c.name||'clip')+'”',P.w/2,P.h/2)}return L}
 const cr=c.crop||{},cl=cr.l||0,ct=cr.t||0,crr=cr.r||0,cb=cr.b||0,fw=Math.max(.05,1-cl-crr),fh=Math.max(.05,1-ct-cb);const cw=src.w*fw,ch=src.h*fh;
 const tf=evalTf(c,l),kb=kbState(c,l),an=animState(c,l);const fit=c.fit==='fill'?Math.max(P.w/cw,P.h/ch):Math.min(P.w/cw,P.h/ch);const dw=cw*fit,dh=ch*fit;
 let ox=tf.x+kb.x*dw+an.x,oy=tf.y+kb.y*dh+an.y,rot=tf.rot+an.rot,sc=tf.scale*kb.s*an.s;
 if(c.fx.shake>0){const s=c.fx.shake;ox+=(vnoise(t*7+1)-.5)*s*70;oy+=(vnoise(t*7+9)-.5)*s*70;rot+=(vnoise(t*5+3)-.5)*s*2.5}
 if(c.fx.beatZoom>0){const b=lastBeat(t);if(b!=null){const isDown=R.bt.down.some(d=>Math.abs(d-b)<.01);sc*=1+c.fx.beatZoom*(isDown?.14:.08)*Math.exp(-(t-b)*9)}}
 if(c.stab&&c.stab.length){const o=stabAt(c,l);ox+=o[0]*P.w;oy+=o[1]*P.h;sc*=1+(c.stabZoom??.08)}
 const rect={cx:P.w/2+ox,cy:P.h/2+oy,rot,s:sc,sx:an.sx*(c.flipX?-1:1),lx:0,ly:0,w:dw,h:dh,kind:c.kind,crop:[cl,ct,fw,fh]};L._rect=rect;L._clip=c;L._t=t;if(!bypass)R.rects.set(c.id,rect);
 const U=gradeU(c,l,bypass);let img=src.el,iw=src.w,ih=src.h;
 if(GLR.ok){const pw=Math.max(2,Math.min(src.w,Math.round(dw/fw*sc*k),4096)),ph=Math.max(2,Math.min(src.h,Math.round(dh/fh*sc*k),4096));const r=GLR.render(src.el,pw,ph,U,t);if(r){img=r;iw=pw;ih=ph}}
 else if(!U.bypass){x.filter=`brightness(${Math.pow(2,U.exp||0)}) contrast(${1+(U.con||0)}) saturate(${1+(U.sat||0)}) hue-rotate(${U.hue||0}deg)`}
 const blit=(xx,X,Y,W2,H2)=>xx.drawImage(img,cl*iw,ct*ih,fw*iw,fh*ih,X,Y,W2,H2);
 const alpha=tf.opacity*fadeMul(c,l)*an.a;const fl=x.filter;
 if(c.bgFill&&c.fit!=='fill'&&(Math.abs(dw-P.w)>2||Math.abs(dh-P.h)>2)){x.save();x.setTransform(k,0,0,k,0,0);x.globalAlpha=alpha;if(c.bgFill==='blur'){const f=Math.max(P.w/cw,P.h/ch)*1.08;x.filter=`blur(${30*k}px) brightness(.72) saturate(1.15)`;blit(x,P.w/2-cw*f/2,P.h/2-ch*f/2,cw*f,ch*f);x.filter='none'}else{x.fillStyle=c.bgColor||'#000';x.fillRect(0,0,P.w,P.h)}x.restore()}
 if(c.fx.motionBlur>0&&hasMotion(c)){for(let i=3;i>=1;i--){const lt=l-i*c.fx.motionBlur*.6/P.fps,t2=evalTf(c,lt),k2=kbState(c,lt);x.save();x.setTransform(k,0,0,k,0,0);x.translate(P.w/2+t2.x+k2.x*dw,P.h/2+t2.y+k2.y*dh);x.rotate(t2.rot*Math.PI/180);x.scale(t2.scale*k2.s,t2.scale*k2.s);x.globalAlpha=alpha*.25;blit(x,-dw/2,-dh/2,dw,dh);x.restore()}}
 x.save();x.setTransform(k,0,0,k,0,0);x.translate(P.w/2+ox,P.h/2+oy);if(rot)x.rotate(rot*Math.PI/180);if(kb.sh)x.transform(1,0,kb.sh,1,0,0);x.scale(sc*an.sx*(c.flipX?-1:1),sc*(c.flipY?-1:1));x.globalAlpha=alpha;
 const b=kfVal(c,'blur',l)+an.blur;x.filter=b>0&&!bypass?`blur(${b*k}px)`:fl||'none';blit(x,-dw/2,-dh/2,dw,dh);x.filter='none';
 if(!bypass&&U.bloom>0){x.globalCompositeOperation='screen';x.globalAlpha=alpha*Math.min(1,U.bloom*1.2);x.filter=`brightness(.85) contrast(1.9) blur(${22*k}px)`;blit(x,-dw/2,-dh/2,dw,dh)}
 if(!bypass&&U.halation>0){x.globalCompositeOperation='screen';x.globalAlpha=alpha*Math.min(1,U.halation);x.filter=`contrast(2.2) brightness(.7) blur(${9*k}px) sepia(1) saturate(6) hue-rotate(-28deg)`;blit(x,-dw/2,-dh/2,dw,dh)}
 x.restore();x.filter='none';x.globalCompositeOperation='source-over';
 if(!bypass&&c.kb&&c.kb.preset==='depth'){const sm=subjMaskFor(c,t);if(sm){const fx=c.kb.fx??.5,fy=c.kb.fy??.5,q=EASE.smooth(clamp(l/c.dur,0,1)),z=1+(c.kb.amt??.15)*.45*(c.kb.rev?1-q:q),px=((fx-cl)/fw-.5)*dw,py=((fy-ct)/fh-.5)*dh;
  const T=layer(),u=T.getContext('2d');u.setTransform(1,0,0,1,0,0);u.clearRect(0,0,T.width,T.height);u.setTransform(k,0,0,k,0,0);u.translate(P.w/2+ox,P.h/2+oy);if(rot)u.rotate(rot*Math.PI/180);u.scale(sc*(c.flipX?-1:1),sc*(c.flipY?-1:1));u.translate(px,py);u.scale(z,z);u.translate(-px,-py);
  blit(u,-dw/2,-dh/2,dw,dh);u.globalCompositeOperation='destination-in';u.drawImage(sm,cl*sm.width,ct*sm.height,fw*sm.width,fh*sm.height,-dw/2,-dh/2,dw,dh);u.setTransform(1,0,0,1,0,0);u.globalCompositeOperation='source-over';
  x.save();x.globalAlpha=alpha;x.shadowColor='rgba(0,0,0,.35)';x.shadowBlur=24*k*(z-1)*8;x.drawImage(T,0,0);x.restore()}}
 if(!bypass)drawOverlays(x,c,t,l,k);
 if(!bypass&&!S.fxBypass&&c.stack&&c.stack.length)applyStack(L,c,t);
 if(c.mask&&c.mask.role!=='subject'&&!bypass){x.save();x.setTransform(1,0,0,1,0,0);x.globalCompositeOperation=c.mask.invert?'destination-out':'destination-in';drawMaskShape(x,c,l,L.width,L.height);x.restore()}
 return L}

/* ---------- procedural overlays (light leaks, burns, dust, rain, fog, flare) ---------- */
function drawOverlays(x,c,t,l,k){const f=c.fx;if(!(f.lightLeak||f.filmBurn||f.dust||f.rain||f.fog||f.flare||f.flicker))return;const W=P.w,H=P.h;x.save();x.setTransform(k,0,0,k,0,0);
 if(f.lightLeak>0){x.globalCompositeOperation='screen';for(let i=0;i<2;i++){const px=W*(.15+.7*vnoise(t*.15+i*7)),py=H*(.2+.6*vnoise(t*.11+i*3)),r=W*(.35+.2*i);const g=x.createRadialGradient(px,py,0,px,py,r);
  g.addColorStop(0,`rgba(255,${120+i*60},${60+i*40},${.55*f.lightLeak})`);g.addColorStop(1,'rgba(255,80,40,0)');x.fillStyle=g;x.fillRect(0,0,W,H)}}
 if(f.filmBurn>0){x.globalCompositeOperation='screen';const fl=.75+.25*vnoise(t*9);const g=x.createRadialGradient(W*.92,H*.15,0,W*.92,H*.15,W*.7);g.addColorStop(0,`rgba(255,240,200,${.9*f.filmBurn*fl})`);g.addColorStop(.3,`rgba(255,130,30,${.6*f.filmBurn*fl})`);g.addColorStop(1,'rgba(160,20,0,0)');x.fillStyle=g;x.fillRect(0,0,W,H)}
 if(f.flare>0){x.globalCompositeOperation='lighter';const fx=W*(.25+.5*vnoise(t*.2+4)),fy=H*.32;let g=x.createRadialGradient(fx,fy,0,fx,fy,H*.25);g.addColorStop(0,`rgba(255,250,235,${.8*f.flare})`);g.addColorStop(1,'rgba(255,200,150,0)');x.fillStyle=g;x.fillRect(0,0,W,H);
  g=x.createLinearGradient(0,0,W,0);g.addColorStop(0,'rgba(80,140,255,0)');g.addColorStop(fx/W,`rgba(140,190,255,${.55*f.flare})`);g.addColorStop(1,'rgba(80,140,255,0)');x.fillStyle=g;x.fillRect(0,fy-H*.006,W,H*.012);
  for(let i=1;i<4;i++){const gx=W/2+(W/2-fx)*i*.5,gy=H/2+(H/2-fy)*i*.5;x.fillStyle=`rgba(${[120,255,180][i-1]},${[200,160,255][i-1]},255,${.12*f.flare})`;x.beginPath();x.arc(gx,gy,H*.03*i,0,7);x.fill()}}
 if(f.fog>0){x.globalCompositeOperation='screen';for(let i=0;i<3;i++){const px=W*((vnoise(t*.05+i*5)*1.4-.2)),py=H*(.55+.3*vnoise(i*2+t*.03)),r=W*.55;const g=x.createRadialGradient(px,py,0,px,py,r);g.addColorStop(0,`rgba(220,228,235,${.35*f.fog})`);g.addColorStop(1,'rgba(220,228,235,0)');x.fillStyle=g;x.fillRect(0,0,W,H)}}
 if(f.rain>0){x.globalCompositeOperation='screen';const r=mulberry(7);x.strokeStyle=`rgba(200,215,235,${.35*f.rain})`;x.lineWidth=1.6;x.beginPath();const n=Math.round(260*f.rain);for(let i=0;i<n;i++){const sx=r()*W*1.2-W*.1,sp=1400+r()*900,y=((r()*H+t*sp)%(H+120))-60;x.moveTo(sx+y*.12,y);x.lineTo(sx+y*.12+5,y+38)}x.stroke()}
 if(f.dust>0){x.globalCompositeOperation='source-over';const fr=Math.floor(t*12),r=mulberry(fr*13+5);const n=Math.round(40*f.dust);for(let i=0;i<n;i++){const px=r()*W,py=r()*H,s=r()*3+.6,v=r()>.5?235:15;x.fillStyle=`rgba(${v},${v},${v},${.55*f.dust*r()})`;x.beginPath();x.arc(px,py,s,0,7);x.fill()}
  if(r()<.4*f.dust){x.strokeStyle=`rgba(20,20,20,${.5*f.dust})`;x.lineWidth=1.2;x.beginPath();const hx=r()*W,hy=r()*H;x.moveTo(hx,hy);x.quadraticCurveTo(hx+30*r(),hy+40,hx+10,hy+80*r()+20);x.stroke()}}
  if(f.flicker>0){x.globalCompositeOperation='source-atop';x.fillStyle=`rgba(0,0,0,${f.flicker*.35*vnoise(t*24)})`;x.fillRect(0,0,W,H)}
 x.restore()}

