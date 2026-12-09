'use strict';
/* ---------- text ---------- */
const TEXT_ANIMS={none:'None',fade:'Fade',slide:'Slide up',scale:'Scale',blur:'Blur reveal',tracking:'Tracking reveal',typewriter:'Typewriter',glitch:'Glitch',kinetic:'Kinetic pop',word:'Word by word',char:'Character by character',mask:'Mask reveal',roll:'Credits roll',reveal:'Wipe reveal',bounce:'Bouncy letters',pop:'Word pop'};
const FONTS=['Playfair Display','Bebas Neue','Cormorant Garamond','Montserrat','Inter','DM Serif Display','Oswald','Caveat'];
const _fontReady={};
function ensureFont(f,w){const k=f+w;if(_fontReady[k])return;_fontReady[k]=1;try{document.fonts.load(`${w} 40px "${f}"`).then(()=>{S.dirty=true;drawTimeline&&drawTimeline()})}catch(e){}}
function drawText(ctx,c,l){const T=c.text;ensureFont(T.font,T.weight);const tf=evalTf(c,l);const dur=T.animDur||.8;const pi=clamp(l/dur,0,1),po=T.animOut==='none'?1:clamp((c.dur-l)/(dur*.8),0,1);
 const content=(T.upper?T.content.toUpperCase():T.content)||' ';const lines=content.split('\n');const size=T.size;ctx.font=`${T.italic?'italic ':''}${T.weight} ${size}px "${T.font}", Inter, sans-serif`;ctx.textBaseline='alphabetic';
 let sp=T.spacing*size/100;if(T.anim==='tracking')sp=lerp(sp+size*.45,sp,EASE.easeOut(pi));
 const lw=lines.map(s=>[...s].reduce((a,ch)=>a+ctx.measureText(ch).width+sp,0)-sp);const lh=size*T.lh;const subH=T.sub?size*T.subSize*1.5:0;const totalH=lh*lines.length+subH;
 const an=animState(c,l);const cx=T.x*P.w+tf.x+an.x,cy=T.y*P.h+tf.y+an.y;ctx.save();ctx.translate(cx,cy);if(tf.rot+an.rot)ctx.rotate((tf.rot+an.rot)*Math.PI/180);let gs=tf.scale*an.s;const gs0=gs;if(T.anim==='scale')gs*=lerp(.75,1,EASE.easeOut(pi));ctx.scale(gs*an.sx,gs);if(an.blur>0)ctx.filter=`blur(${an.blur*(R.cv.width/P.w)}px)`;
 let a=tf.opacity*fadeMul(c,l)*an.a;const inE=EASE.easeOut(pi);const outE=EASE.easeOut(po);
 if(['fade','slide','scale','blur','tracking','mask'].includes(T.anim))a*=inE;if(T.animOut!=='none')a*=outE;
 let oy=0;if(T.anim==='slide')oy=(1-inE)*size*.6;if(T.animOut==='slide')oy-=(1-outE)*size*.6;if(T.anim==='roll')oy=lerp(P.h*.6+totalH/2,-P.h*.6-totalH/2,clamp(l/c.dur,0,1));
 if(T.anim==='blur'&&pi<1)ctx.filter=`blur(${(1-inE)*24*(R.cv.width/P.w)}px)`;if(T.animOut==='blur'&&po<1)ctx.filter=`blur(${(1-outE)*24*(R.cv.width/P.w)}px)`;
 ctx.globalAlpha=clamp(a,0,1);const maxW=Math.max(...lw,1);const ax=T.align==='left'?0:T.align==='right'?-maxW:-maxW/2;const top=-totalH/2+oy;R.rects.set(c.id,{cx,cy,rot:tf.rot+an.rot,s:gs0,sx:an.sx,lx:ax+maxW/2,ly:0,w:maxW+size*.2,h:totalH,kind:'text'});
 if(T.anim==='reveal'){ctx.save();ctx.beginPath();ctx.rect(ax-size,top-size,(maxW+size*2)*inE,totalH+size*2);ctx.clip();T._clip=1}
 if(T.deco)drawDeco(ctx,T,ax,top,maxW,totalH,size,inE,outE,a);
 if(T.bg>0){ctx.save();ctx.globalAlpha*=T.bg;ctx.fillStyle=T.bgColor;const pd=size*.35;rr(ctx,ax-pd,top-pd*.6,maxW+pd*2,totalH+pd*1.2,size*.12);ctx.fill();ctx.restore()}
 if(T.line){ctx.save();ctx.fillStyle=T.color;const w=maxW*(T.anim==='none'?1:inE);ctx.fillRect(T.align==='center'?-w/2:ax,top+lh*lines.length+size*.05,w,Math.max(2,size*.035));ctx.restore()}
 const totalChars=lines.reduce((s,x)=>s+x.length,0);const words=content.split(/\s+/).filter(Boolean).length;let ci=0,wi=0;
 ctx.shadowColor='rgba(0,0,0,.75)';ctx.shadowBlur=T.shadow*size*.35;ctx.shadowOffsetY=T.shadow*size*.04;if(T.glow>0){ctx.shadowColor=T.glowColor||T.color;ctx.shadowBlur=T.glow*size*.7;ctx.shadowOffsetY=0}
 const gx0=ax,gy0=top,gw=maxW,gh=totalH;
 if(T.stroke>0){ctx.lineWidth=T.stroke*size*.08;ctx.strokeStyle=T.strokeColor;ctx.lineJoin='round'}
 const r=mulberry(Math.floor(l*20)+3);
 lines.forEach((line,li)=>{const w=lw[li];let x0=T.align==='left'?ax:T.align==='right'?-w:-w/2;const yb=top+lh*li+size*.82;
  if(T.anim==='mask'){ctx.save();ctx.beginPath();ctx.rect(-P.w,top+lh*li-size*.15,P.w*3,lh+size*.1);ctx.clip()}
  let prevSpace=true;for(const ch of line){const cw=ctx.measureText(ch).width;let dy=0,ca=1,sc=1,dx=0;const isSp=/\s/.test(ch);if(!isSp&&prevSpace)wi++;prevSpace=isSp;ci++;
   if(T.anim==='typewriter'&&ci>pi*totalChars)break;
   if(T.anim==='char'){const u=clamp(pi*(totalChars+6)/6-ci/6,0,1);ca=EASE.easeOut(u);dy=(1-ca)*size*.4}
   if(T.anim==='word'){const u=clamp(pi*(words+2)/2-(wi-1)/2,0,1);ca=EASE.easeOut(u);dy=(1-ca)*size*.35}
   if(T.anim==='kinetic'){const u=clamp(pi*(words+1.5)-(wi-1),0,1);sc=EASE.overshoot(u);ca=u>0?1:0}
   if(T.anim==='mask')dy=(1-inE)*lh;
   if(T.anim==='bounce'){const u=clamp(pi*(totalChars+5)/5-ci/5,0,1);ca=u>0?1:0;dy=-(1-EASE.overshoot(u))*size*.6;sc=lerp(.6,1,EASE.easeOut(u))}
   if(T.anim==='pop'){const u=clamp(pi*(words+1)-(wi-1)*.6,0,1);sc=EASE.overshoot(u);ca=u>0?1:0}
   if(T.loop==='wave')dy+=Math.sin(l*4-ci*.45)*size*.07;if(T.loop==='float')dy+=Math.sin(l*1.6)*size*.05;if(T.loop==='flicker')ca*=.75+.25*Math.sin(l*37+ci)*Math.sin(l*13);
   if(T.anim==='glitch'&&pi<1){dx=(r()-.5)*size*.3*(1-pi);ca=r()>(1-pi)*.5?1:.2}
   if(ca>0){ctx.save();ctx.globalAlpha=clamp(a,0,1)*ca;ctx.translate(x0+cw/2+dx,yb+dy);if(sc!==1)ctx.scale(sc,sc);
    if(T.anim==='glitch'&&pi<1){ctx.fillStyle='rgba(255,0,80,.7)';ctx.fillText(ch,-cw/2+size*.04,0);ctx.fillStyle='rgba(0,220,255,.7)';ctx.fillText(ch,-cw/2-size*.04,0)}
    const tx=x0+cw/2+dx,ty=yb+dy;
    if(T.depth>0){const sh=ctx.shadowBlur;ctx.shadowBlur=0;const n=Math.max(2,Math.round(T.depth*size*.12)),ang=(T.depthAng??45)*Math.PI/180;ctx.fillStyle=T.depthColor||'#333';for(let i=n;i>=1;i--)ctx.fillText(ch,-cw/2+Math.cos(ang)*i,Math.sin(ang)*i);ctx.shadowBlur=sh}
    let fs=T.color;if(T.grad){const ag=(T.gradAng??90)*Math.PI/180,cx2=gx0+gw/2-tx,cy2=gy0+gh/2-ty,rx=Math.cos(ag)*gw/2,ry=Math.sin(ag)*gh/2;fs=ctx.createLinearGradient(cx2-rx,cy2-ry,cx2+rx,cy2+ry);fs.addColorStop(0,T.color);fs.addColorStop(1,T.color2||'#ff4fd8')}
    if(T.stroke>0)ctx.strokeText(ch,-cw/2,0);ctx.fillStyle=fs;ctx.fillText(ch,-cw/2,0);if(T.glow>0){ctx.globalCompositeOperation='lighter';ctx.globalAlpha*=.35*Math.min(1,T.glow);ctx.fillText(ch,-cw/2,0)}ctx.restore()}
   x0+=cw+sp}
  if(T.anim==='typewriter'&&pi<1&&ci>=pi*totalChars&&Math.floor(l*2.5)%2===0){ctx.fillStyle=T.color;ctx.fillRect(x0,yb-size*.75,size*.05,size*.85)}
  if(T.anim==='mask')ctx.restore()});
 if(T.sub){ctx.font=`400 ${size*T.subSize}px Inter, sans-serif`;ctx.fillStyle=T.color;ctx.globalAlpha=clamp(a,0,1)*.85*(T.anim==='none'?1:clamp((pi-.3)/.7,0,1));ctx.textAlign=T.align==='center'?'center':T.align;ctx.letterSpacing&&(ctx.letterSpacing='0px');
  const sx=T.align==='center'?0:T.align==='left'?ax:ax+maxW;ctx.fillText(T.sub,sx,top+lh*lines.length+size*T.subSize*1.25+(T.line?size*.12:0));ctx.textAlign='start'}
 if(T._clip){ctx.restore();T._clip=0}
 ctx.restore();ctx.filter='none'}
/* lower-third / title decorations */
function drawDeco(ctx,T,ax,top,w,h,size,inE,outE,a){const acc=T.accent||'#ff3b5c',pd=size*.35;ctx.save();ctx.shadowBlur=0;ctx.globalAlpha=clamp(a,0,1);ctx.fillStyle=acc;
 if(T.deco==='bar'){ctx.fillRect(ax-pd*.9,top-pd*.2,size*.1,(h+pd*.4)*inE)}
 else if(T.deco==='box'){ctx.globalAlpha*=.92;ctx.fillRect(ax-pd,top-pd*.5,(w+pd*2)*inE,h+pd);ctx.fillStyle='rgba(255,255,255,.9)';ctx.fillRect(ax-pd,top-pd*.5,size*.06,(h+pd)*inE)}
 else if(T.deco==='frame'){ctx.strokeStyle=acc;ctx.lineWidth=Math.max(2,size*.04);const W2=(w+pd*2),H2=h+pd,per=2*(W2+H2)*inE;ctx.setLineDash([per,1e5]);ctx.strokeRect(ax-pd,top-pd*.5,W2,H2)}
 else if(T.deco==='pill'){ctx.globalAlpha*=.9;rr(ctx,ax-pd,top-pd*.45,(w+pd*2)*EASE.easeOut(inE),h+pd*.9,(h+pd)/2);ctx.fill()}
 else if(T.deco==='brackets'){ctx.strokeStyle=acc;ctx.lineWidth=Math.max(2,size*.05);const q=size*.4*inE;for(const[sx,sy]of[[-1,-1],[1,-1],[1,1],[-1,1]]){const X=sx<0?ax-pd:ax+w+pd,Y=sy<0?top-pd*.4:top+h+pd*.4;ctx.beginPath();ctx.moveTo(X,Y-sy*q);ctx.lineTo(X,Y);ctx.lineTo(X-sx*q,Y);ctx.stroke()}}
 ctx.restore()}
function rr(x,X,Y,W,H,r){x.beginPath();x.moveTo(X+r,Y);x.arcTo(X+W,Y,X+W,Y+H,r);x.arcTo(X+W,Y+H,X,Y+H,r);x.arcTo(X,Y+H,X,Y,r);x.arcTo(X,Y,X+W,Y,r);x.closePath()}

/* ---------- stickers & graphics (vector, drawn live) ---------- */
const STICKERS={arrow:'Arrow',ring:'Circle highlight',pin:'Location pin',heart:'Heart',star:'Star',sparkle:'Sparkle',sun:'Sun',plane:'Plane route',frame:'Camera viewfinder',corners:'Corner brackets',underline:'Brush underline',compass:'Compass',mountain:'Mountain badge',bars:'Letterbox bars',rect:'Rectangle',circle:'Solid circle',triangle:'Triangle',line:'Line',play:'Play button',bell:'Subscribe bell',check:'Check mark',cross:'Cross'};
function drawSticker(ctx,c,l){const s=c.sticker,tf=evalTf(c,l);const pi=clamp(l/.5,0,1);const an=animState(c,l);let sc=tf.scale*(s.size||1)*an.s,a=tf.opacity*fadeMul(c,l)*an.a,rot=(tf.rot+an.rot)*Math.PI/180,oy=an.y;
 if(s.anim==='pop')sc*=EASE.overshoot(pi);if(s.anim==='fade')a*=pi;if(s.anim==='float')oy=Math.sin(l*2)*12;if(s.anim==='spin')rot+=l*1.2;if(s.anim==='pulse')sc*=1+.06*Math.sin(l*5);
 ctx.save();ctx.globalAlpha=clamp(a,0,1);if(s.shape==='bars'){ctx.fillStyle='#000';const h=P.w/2.39;const bar=Math.max(0,(P.h-h)/2)*EASE.smooth(pi);ctx.fillRect(0,0,P.w,bar);ctx.fillRect(0,P.h-bar,P.w,bar);ctx.restore();return}
 ctx.translate(s.x*P.w+tf.x+an.x,s.y*P.h+tf.y+oy);ctx.rotate(rot);ctx.scale(sc*an.sx,sc);R.rects.set(c.id,{cx:s.x*P.w+tf.x+an.x,cy:s.y*P.h+tf.y+oy,rot:rot*180/Math.PI,s:sc,sx:1,lx:0,ly:0,w:['frame'].includes(s.shape)?P.w*.85/sc:300,h:['frame'].includes(s.shape)?P.h*.8/sc:260,kind:'sticker'});const C=s.color||'#fff';ctx.fillStyle=C;ctx.strokeStyle=C;ctx.lineWidth=10;ctx.lineCap='round';ctx.lineJoin='round';ctx.shadowColor='rgba(0,0,0,.45)';ctx.shadowBlur=18;
 const R0=120;switch(s.shape){
 case'rect':ctx.globalAlpha*=.9;rr(ctx,-R0*1.4,-R0*.8,R0*2.8*EASE.easeOut(pi),R0*1.6,14);ctx.fill();break;case'circle':ctx.beginPath();ctx.arc(0,0,R0*EASE.overshoot(pi),0,7);ctx.fill();break;
 case'triangle':ctx.beginPath();ctx.moveTo(0,-R0);ctx.lineTo(R0*.95,R0*.7);ctx.lineTo(-R0*.95,R0*.7);ctx.closePath();ctx.fill();break;case'line':ctx.lineWidth=10;ctx.beginPath();ctx.moveTo(-R0*1.6,0);ctx.lineTo(lerp(-R0*1.6,R0*1.6,EASE.easeOut(pi)),0);ctx.stroke();break;
 case'play':rr(ctx,-R0*1.2,-R0*.8,R0*2.4,R0*1.6,R0*.4);ctx.fill();ctx.fillStyle='#fff';ctx.beginPath();ctx.moveTo(-R0*.3,-R0*.42);ctx.lineTo(R0*.45,0);ctx.lineTo(-R0*.3,R0*.42);ctx.closePath();ctx.fill();break;
 case'bell':{const w=Math.sin(l*14)*.25*Math.exp(-l*1.5);ctx.rotate(w);ctx.beginPath();ctx.moveTo(-R0*.6,R0*.45);ctx.quadraticCurveTo(-R0*.6,-R0*.7,0,-R0*.72);ctx.quadraticCurveTo(R0*.6,-R0*.7,R0*.6,R0*.45);ctx.lineTo(R0*.75,R0*.6);ctx.lineTo(-R0*.75,R0*.6);ctx.closePath();ctx.fill();ctx.beginPath();ctx.arc(0,R0*.72,R0*.14,0,7);ctx.fill();break}
 case'check':ctx.lineWidth=R0*.22;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(-R0*.6,0);ctx.lineTo(-R0*.15,R0*.45*Math.min(1,pi*2));if(pi>.5)ctx.lineTo(lerp(-R0*.15,R0*.7,(pi-.5)*2),lerp(R0*.45,-R0*.5,(pi-.5)*2));ctx.stroke();break;
 case'cross':ctx.lineWidth=R0*.22;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(-R0*.5,-R0*.5);ctx.lineTo(R0*.5,R0*.5);ctx.moveTo(R0*.5,-R0*.5);ctx.lineTo(-R0*.5,R0*.5);ctx.stroke();break;
 case'arrow':ctx.beginPath();ctx.moveTo(-R0,30);ctx.quadraticCurveTo(-20,-80,R0*.8,-10);ctx.stroke();ctx.beginPath();ctx.moveTo(R0*.8,-10);ctx.lineTo(R0*.45,-40);ctx.moveTo(R0*.8,-10);ctx.lineTo(R0*.5,30);ctx.stroke();break;
 case'ring':ctx.lineWidth=12;ctx.beginPath();ctx.ellipse(0,0,R0*1.3,R0*.9,-.1,0,Math.PI*2*Math.min(1,pi*1.2+.001));ctx.stroke();break;
 case'pin':ctx.beginPath();ctx.moveTo(0,R0);ctx.bezierCurveTo(-R0*.9,-R0*.1,-R0*.55,-R0*.95,0,-R0*.95);ctx.bezierCurveTo(R0*.55,-R0*.95,R0*.9,-R0*.1,0,R0);ctx.fill();ctx.fillStyle='rgba(0,0,0,.35)';ctx.beginPath();ctx.arc(0,-R0*.42,R0*.25,0,7);ctx.fill();break;
 case'heart':ctx.beginPath();ctx.moveTo(0,R0*.7);ctx.bezierCurveTo(-R0*1.4,-R0*.2,-R0*.5,-R0*1.1,0,-R0*.35);ctx.bezierCurveTo(R0*.5,-R0*1.1,R0*1.4,-R0*.2,0,R0*.7);ctx.fill();break;
 case'star':ctx.beginPath();for(let i=0;i<10;i++){const r=i%2?R0*.42:R0,an=i*Math.PI/5-Math.PI/2;ctx.lineTo(Math.cos(an)*r,Math.sin(an)*r)}ctx.closePath();ctx.fill();break;
 case'sparkle':ctx.beginPath();for(let i=0;i<8;i++){const r=i%2?R0*.18:R0,an=i*Math.PI/4-Math.PI/2;ctx.lineTo(Math.cos(an)*r,Math.sin(an)*r)}ctx.closePath();ctx.fill();break;
 case'sun':ctx.beginPath();ctx.arc(0,0,R0*.45,0,7);ctx.fill();for(let i=0;i<12;i++){const an=i*Math.PI/6+l*.3;ctx.beginPath();ctx.moveTo(Math.cos(an)*R0*.62,Math.sin(an)*R0*.62);ctx.lineTo(Math.cos(an)*R0*.95,Math.sin(an)*R0*.95);ctx.stroke()}break;
 case'plane':{ctx.setLineDash([18,16]);ctx.beginPath();ctx.moveTo(-R0*2,R0*.5);ctx.quadraticCurveTo(0,-R0*1.2,R0*2*pi-0,R0*.2-R0*.6*pi);ctx.stroke();ctx.setLineDash([]);ctx.translate(R0*2*pi,R0*.2-R0*.6*pi);ctx.rotate(-.5);ctx.beginPath();ctx.moveTo(30,0);ctx.lineTo(-25,-22);ctx.lineTo(-15,0);ctx.lineTo(-25,22);ctx.closePath();ctx.fill();break}
 case'frame':{ctx.lineWidth=6;const w=P.w*.42/sc,h=P.h*.4/sc,q=60;[[-1,-1],[1,-1],[1,1],[-1,1]].forEach(([sx,sy])=>{ctx.beginPath();ctx.moveTo(sx*w,sy*h-sy*q);ctx.lineTo(sx*w,sy*h);ctx.lineTo(sx*w-sx*q,sy*h);ctx.stroke()});
  if(Math.floor(l*2)%2===0){ctx.fillStyle='#ff3b30';ctx.beginPath();ctx.arc(-w+50,-h+60,14,0,7);ctx.fill()}ctx.fillStyle=C;ctx.font='600 34px Inter';ctx.fillText('REC',-w+75,-h+72);ctx.fillText(fmtTC(l,P.fps),w-260,-h+72);break}
 case'corners':{ctx.lineWidth=8;const w=R0*1.6,h=R0,q=40;[[-1,-1],[1,-1],[1,1],[-1,1]].forEach(([sx,sy])=>{ctx.beginPath();ctx.moveTo(sx*w,sy*h-sy*q);ctx.lineTo(sx*w,sy*h);ctx.lineTo(sx*w-sx*q,sy*h);ctx.stroke()});break}
 case'underline':ctx.lineWidth=22;ctx.globalAlpha*=.9;ctx.beginPath();ctx.moveTo(-R0*1.8,10);ctx.bezierCurveTo(-R0,-12,R0,22,lerp(-R0*1.8,R0*1.8,EASE.easeOut(pi)),-6);ctx.stroke();break;
 case'compass':ctx.lineWidth=6;ctx.beginPath();ctx.arc(0,0,R0,0,7);ctx.stroke();ctx.beginPath();ctx.moveTo(0,-R0*.85);ctx.lineTo(R0*.18,0);ctx.lineTo(0,R0*.85);ctx.lineTo(-R0*.18,0);ctx.closePath();ctx.fill();ctx.font='700 40px Inter';ctx.textAlign='center';ctx.fillText('N',0,-R0-16);break;
 case'mountain':ctx.lineWidth=7;ctx.beginPath();ctx.arc(0,0,R0,0,7);ctx.stroke();ctx.beginPath();ctx.moveTo(-R0*.7,R0*.4);ctx.lineTo(-R0*.2,-R0*.35);ctx.lineTo(R0*.05,0);ctx.lineTo(R0*.3,-R0*.2);ctx.lineTo(R0*.7,R0*.4);ctx.closePath();ctx.fill();break}
 ctx.restore()}

/* ---------- frame composition ---------- */
function renderFrame(t,opt={}){const cv=R.cv,ctx=R.ctx,W=cv.width,H=cv.height,k=W/P.w;R.pi=0;ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';ctx.filter='none';ctx.fillStyle='#000';ctx.fillRect(0,0,W,H);
 const bypass=!!opt.bypass,lm={};if(!bypass)R.rects.clear();R.bt=P.clips.some(c=>c.fx&&c.fx.beatZoom>0)?beatTimes():null;
 for(const tr of P.tracks.filter(q=>q.kind==='video').reverse()){if(tr.hidden)continue;const B=P.clips.find(c=>c.track===tr.id&&t>=c.start&&t<clipEnd(c));if(!B)continue;
  const tt=B.trans;if(tt&&tt.type&&t<B.start+tt.dur){const A=prevAdj(B);const LA=A?drawClipLayer(A,t,bypass):layer();const LB=drawClipLayer(B,t,bypass);lm[B.id]=LB;if(A)lm[A.id]=LA;
   ctx.save();runTrans(ctx,LA,LB,clamp((t-B.start)/tt.dur,0,1),tt,B);ctx.restore();ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';ctx.filter='none'}
  else{const L=drawClipLayer(B,t,bypass);lm[B.id]=L;ctx.globalCompositeOperation=B.blend||'source-over';ctx.drawImage(L,0,0);ctx.globalCompositeOperation='source-over'}}
 for(const tr of P.tracks.filter(q=>q.kind==='text').reverse()){if(tr.hidden)continue;for(const c of P.clips){if(c.track!==tr.id||t<c.start||t>=clipEnd(c))continue;const l=t-c.start;
  ctx.save();ctx.setTransform(k,0,0,k,0,0);if(c.kind==='text')drawText(ctx,c,l);else if(c.kind==='sticker')drawSticker(ctx,c,l);ctx.restore();
  const sc=c.behind&&clipById(c.behind);if(sc&&lm[sc.id]&&sc.mask){const T=layer(),x=T.getContext('2d');drawMaskShape(x,sc,t-sc.start,W,H);x.globalCompositeOperation='source-in';x.drawImage(lm[sc.id],0,0);ctx.drawImage(T,0,0)}}}
 if(P.letterbox>0){const h=W/P.letterbox;if(h<H){const b=(H-h)/2;ctx.fillStyle='#000';ctx.fillRect(0,0,W,b);ctx.fillRect(0,H-b,W,b)}}}
function frameAll(t){if(S.compare&&!S.exporting){renderFrame(t,{bypass:true});const C=R.cmp;if(C.width!==R.cv.width||C.height!==R.cv.height){C.width=R.cv.width;C.height=R.cv.height}C.getContext('2d').drawImage(R.cv,0,0);renderFrame(t);
  const w=Math.round(R.cv.width*S.cmpX);if(w>0)R.ctx.drawImage(C,0,0,w,C.height,0,0,w,C.height)}else renderFrame(t)}
