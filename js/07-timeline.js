'use strict';
/* ================= TIMELINE ================= */
const TH={video:78,text:46,audio:60};
const TL={c:null,x:null,r:null,rx:null,w:0,h:0,drag:null,hover:null,imgs:{},cuts:[],hoverCut:null,hoverClip:null};
function rows(){let y=0;return P.tracks.map(t=>{const o={t,y,h:TH[t.kind]};y+=o.h;return o})}
const t2x=t=>t*S.pps-S.scrollX, x2t=x=>(x+S.scrollX)/S.pps;
function thumbImg(src){if(!src)return null;let im=TL.imgs[src];if(!im){im=new Image();im.onload=()=>drawTimeline();im.src=src;TL.imgs[src]=im}return im.complete&&im.naturalWidth?im:null}
function beatTimes(){const out={beats:[],down:[],drops:[],builds:[],breaks:[]};for(const c of P.clips){const m=M[c.media];if(c.kind!=='audio'||!m||!m.analysis)continue;const A=m.analysis;
 const map=b=>c.reverse?null:c.start+(b-c.in)/c.speed;const inR=t=>t!=null&&t>=c.start-.001&&t<=clipEnd(c)+.001;
 for(const b of A.beats){const t=map(b);if(inR(t))out.beats.push(t)}for(const b of A.downbeats){const t=map(b);if(inR(t))out.down.push(t)}
 for(const k of['drops','builds','breaks'])for(const b of A[k]||[]){const t=map(b);if(inR(t))out[k].push(t)}}return out}
function renderHeads(){const H=$('#heads');H.innerHTML=rows().map(({t,h})=>{const col=t.kind==='video'?'#4b6be0':t.kind==='text'?'#8a6cf0':'#2fb3a2';
 const vis=t.kind==='audio'?`<button data-tk="mute" data-id="${t.id}" class="${t.muted?'off':''}" data-tip="${t.muted?'Unmute':'Mute'} track|Silences every clip on this track."><svg class="i"><use href="#i-vol"/></svg></button>`:`<button data-tk="hide" data-id="${t.id}" class="${t.hidden?'off':''}" data-tip="${t.hidden?'Show':'Hide'} track|Hides this track from the preview and export."><svg class="i"><use href="#i-eye"/></svg></button>`;
 return `<div class="th2" style="height:${h}px"><span class="bar" style="background:${col}"></span><span class="tn" data-tk="rename" data-id="${t.id}">${esc(t.name)} <small>${esc(t.id)}${t.id==='V1'?' · main':''}</small></span>${vis}<button data-tk="lock" data-id="${t.id}" class="${t.locked?'off':''}" data-tip="${t.locked?'Unlock':'Lock'} track|A locked track can’t be changed by accident."><svg class="i"><use href="#i-lock"/></svg></button></div>`}).join('')+
 `<div class="row" style="padding:6px 8px;gap:4px"><button class="small" data-tk="add" data-kind="video" data-tip="Add video track|For overlays, picture-in-picture and B-roll.">+V</button><button class="small" data-tk="add" data-kind="audio" data-tip="Add audio track">+A</button><button class="small" data-tk="add" data-kind="text" data-tip="Add text / graphics track">+T</button></div>`;drawTimeline()}
function addTrack(kind){snap();const n=P.tracks.filter(t=>t.kind===kind).length+1;const id=(kind==='video'?'V':kind==='audio'?'A':'T')+n;const t={id:P.tracks.some(q=>q.id===id)?id+uid().slice(0,2):id,kind,name:kind==='video'?'Video':kind==='audio'?'Audio':'Graphics',locked:false,muted:false,hidden:false};
 if(kind==='audio')P.tracks.push(t);else if(kind==='text')P.tracks.unshift(t);else{const i=P.tracks.findIndex(q=>q.kind==='video');P.tracks.splice(Math.max(0,i),0,t)}renderHeads();changed()}

function niceStep(){const st=[.1,.2,.5,1,2,5,10,15,30,60,120,300];for(const s of st)if(s*S.pps>=80)return s;return 600}
function sizeCanvas(c,w,h){const d=devicePixelRatio||1;if(c.width!==Math.round(w*d)||c.height!==Math.round(h*d)){c.width=Math.round(w*d);c.height=Math.round(h*d);c.style.height=h+'px'}const x=c.getContext('2d');x.setTransform(d,0,0,d,0,0);return x}
let _tlQueued=false;function drawTimeline(){if(_tlQueued)return;_tlQueued=true;requestAnimationFrame(()=>{_tlQueued=false;try{_drawTL()}catch(e){console.error(e)}})}
function drawTimelinePlayhead(){if(S.playing){const x=t2x(S.time),w=TL.w;if(x>w-40||x<0){S.scrollX=Math.max(0,S.time*S.pps-w*.2);updHS()}}_drawTL()}
function _drawTL(){const wrap=$('#tlwrap');const R_=rows();const w=wrap.clientWidth||600,h=R_.reduce((a,r)=>a+r.h,0);TL.w=w;TL.h=h;const x=sizeCanvas(TL.c,w,h);
 x.fillStyle='#111318';x.fillRect(0,0,w,h);const st=niceStep();
 for(const r of R_){x.fillStyle=r.t.kind==='video'?'#14171d':r.t.kind==='text'?'#15141c':'#121719';x.fillRect(0,r.y,w,r.h-1);x.fillStyle='#21252e';x.fillRect(0,r.y+r.h-1,w,1)}
 x.strokeStyle='rgba(255,255,255,.035)';x.beginPath();for(let t=Math.floor(x2t(0)/st)*st;t<x2t(w);t+=st){const X=Math.round(t2x(t))+.5;x.moveTo(X,0);x.lineTo(X,h)}x.stroke();
 const bt=beatTimes();if(S.showBeats!==false){x.strokeStyle='rgba(47,194,176,.16)';x.beginPath();for(const b of bt.beats){const X=Math.round(t2x(b))+.5;if(X<0||X>w)continue;x.moveTo(X,0);x.lineTo(X,h)}x.stroke();
  x.strokeStyle='rgba(47,194,176,.34)';x.beginPath();for(const b of bt.down){const X=Math.round(t2x(b))+.5;if(X<0||X>w)continue;x.moveTo(X,0);x.lineTo(X,h)}x.stroke();
  x.strokeStyle='rgba(61,220,255,.55)';x.setLineDash([4,4]);x.beginPath();for(const b of bt.drops){const X=Math.round(t2x(b))+.5;x.moveTo(X,0);x.lineTo(X,h)}x.stroke();x.setLineDash([])}
 for(const r of R_){const tr=r.t;for(const c of P.clips){if(c.track!==tr.id)continue;const X0=t2x(c.start),X1=t2x(clipEnd(c));if(X1<-2||X0>w+2)continue;drawClip(x,c,r,X0,X1)}
  if(tr.locked){x.fillStyle='rgba(0,0,0,.35)';x.fillRect(0,r.y,w,r.h-1);x.strokeStyle='rgba(255,255,255,.05)';x.beginPath();for(let i=-r.h;i<w;i+=14){x.moveTo(i,r.y+r.h);x.lineTo(i+r.h,r.y)}x.stroke()}}
 x.font='500 12px Inter';x.fillStyle='rgba(255,255,255,.28)';for(const r of R_){if(P.clips.some(c=>c.track===r.t.id))continue;const msg=r.t.id==='V1'?'Main video — drag videos & photos here, or press + on a thumbnail':r.t.kind==='video'?'Overlay video — clips here sit on top (picture-in-picture, overlays)':r.t.kind==='text'?'Titles & graphics appear here':P.clips.some(c=>c.kind==='audio')?'':'Drop music or voice-over here';x.fillText(msg,12-Math.min(0,0),r.y+r.h/2+4)}
 TL.cuts=[];for(const r of R_){if(r.t.kind!=='video')continue;for(const c of P.clips){if(c.track!==r.t.id||!(c.kind==='video'||c.kind==='image'))continue;const pv=prevAdj(c);if(!pv)continue;const X=t2x(c.start);if(X<-12||X>TL.w+12)continue;const Y=r.y+r.h/2+6;TL.cuts.push({x:X,y:Y,c});const hov=TL.hoverCut===c.id,has=c.trans&&c.trans.type;
  x.save();x.translate(X,Y);x.rotate(Math.PI/4);const s_=hov?12:10;x.fillStyle=has?'#ffc04d':hov?'#3ddcff':'#1b1e25';x.strokeStyle=has?'#1a1205':'#fff';x.lineWidth=1.5;x.fillRect(-s_/2-2,-s_/2-2,s_+4,s_+4);x.strokeRect(-s_/2-2,-s_/2-2,s_+4,s_+4);x.restore();
  if(!has){x.strokeStyle='#fff';x.lineWidth=1.6;x.beginPath();x.moveTo(X-3.5,Y);x.lineTo(X+3.5,Y);x.moveTo(X,Y-3.5);x.lineTo(X,Y+3.5);x.stroke()}x.lineWidth=1}}
 if(TL.drag&&TL.drag.snapX!=null){x.strokeStyle='#ffc04d';x.lineWidth=1;x.beginPath();x.moveTo(TL.drag.snapX+.5,0);x.lineTo(TL.drag.snapX+.5,h);x.stroke()}
 if(TL.dropHint){x.fillStyle='rgba(61,220,255,.25)';x.fillRect(TL.dropHint.x,TL.dropHint.y,TL.dropHint.w,TL.dropHint.h);x.strokeStyle='#3ddcff';x.strokeRect(TL.dropHint.x+.5,TL.dropHint.y+.5,TL.dropHint.w-1,TL.dropHint.h-1)}
 const PX=Math.round(t2x(S.time))+.5;x.strokeStyle='#3ddcff';x.lineWidth=1.5;x.beginPath();x.moveTo(PX,0);x.lineTo(PX,h);x.stroke();x.lineWidth=1;
 drawRuler(bt);updHS()}
function drawClip(x,c,r,X0,X1){const sel=S.sel.has(c.id),m=M[c.media],y=r.y+3,h=r.h-7,w=Math.max(2,X1-X0);const col=KIND_COL[c.kind]||'#555';
 x.save();rr(x,X0+.5,y+.5,w-1,h-1,5);x.fillStyle=col+'55';x.fill();x.clip();
 if((c.kind==='video'||c.kind==='image')&&m){const th=h-14;const tw=th*(m.w&&m.h?m.w/m.h:16/9);const n=Math.ceil(w/tw)+1;
  for(let i=0;i<n;i++){const px=X0+i*tw;if(px>TL.w||px+tw<0)continue;let src=m.thumb;if(c.kind==='video'&&m.thumbs&&m.thumbs.length){const st=srcTime(c,(i+.5)*tw/S.pps);src=m.thumbs[clamp(Math.floor(st/m.dur*m.thumbs.length),0,m.thumbs.length-1)]}
   const im=thumbImg(src);if(im){x.globalAlpha=.85;x.drawImage(im,px,y+14,tw,th);x.globalAlpha=1}}
  if(c.kind==='video'&&m.wave&&!c.audio.mute){drawWave(x,c,m,X0,X1,y+h-14,12,'rgba(160,230,220,.55)')}}
 if(c.kind==='audio'&&m&&m.wave)drawWave(x,c,m,X0,X1,y+14,h-16,'rgba(120,235,215,.8)');
 if(c.kind==='audio'||(c.kind==='video'&&m&&m.hasAudio)){const kv=c.kf.vol;if(kv&&kv.length){x.strokeStyle='#ffc04d';x.beginPath();for(let px=Math.max(X0,0);px<=Math.min(X1,TL.w);px+=3){const v=kfVal(c,'vol',x2t(px)-c.start);const yy=y+h-(v/2)*(h-14)-2;px===Math.max(X0,0)?x.moveTo(px,yy):x.lineTo(px,yy)}x.stroke()}}
 x.fillStyle='rgba(0,0,0,.55)';x.fillRect(X0,y,w,14);x.fillStyle='#fff';x.font='600 10.5px Inter';let lbl=c.kind==='text'?'T  '+(c.text.content.split('\n')[0]):c.kind==='sticker'?'◆ '+(STICKERS[c.sticker.shape]||'Graphic'):(c.name||(m?m.name:'Offline'));
 if(c.speed!==1||c.ramp)lbl=(c.ramp?'Ramp ':c.speed.toFixed(2).replace(/\.?0+$/,'')+'× ')+lbl;if(c.reverse)lbl='⟲ '+lbl;if(c.group)lbl='⛓ '+lbl;x.fillText(lbl,X0+5,y+10.5);
 if(c.kind==='text'&&h>20){x.fillStyle='rgba(255,255,255,.7)';x.font='italic 11px Inter';x.fillText(c.text.anim!=='none'?TEXT_ANIMS[c.text.anim]:'',X0+5,y+h-5)}
 if(c.fadeIn>0||c.audio.fadeIn>0){const f=Math.max(c.fadeIn,c.audio.fadeIn)*S.pps;x.fillStyle='rgba(0,0,0,.35)';x.beginPath();x.moveTo(X0,y+14);x.lineTo(X0+f,y+14);x.lineTo(X0,y+h);x.fill()}
 if(c.fadeOut>0||c.audio.fadeOut>0){const f=Math.max(c.fadeOut,c.audio.fadeOut)*S.pps;x.fillStyle='rgba(0,0,0,.35)';x.beginPath();x.moveTo(X1,y+14);x.lineTo(X1-f,y+14);x.lineTo(X1,y+h);x.fill()}
 x.restore();
 if(c.trans&&c.trans.type){const tw=Math.max(10,c.trans.dur*S.pps);const g=x.createLinearGradient(X0,0,X0+tw,0);g.addColorStop(0,'rgba(255,192,77,.75)');g.addColorStop(1,'rgba(255,192,77,.15)');x.fillStyle=g;rr(x,X0,y+14,tw,h-14,3);x.fill();x.fillStyle='#1a1205';x.font='700 9.5px Inter';if(tw>40)x.fillText((TRANS[c.trans.type]||{n:''}).n.slice(0,Math.floor(tw/6)),X0+4,y+26)}
 x.lineWidth=sel?2:1;x.strokeStyle=sel?'#3ddcff':'rgba(255,255,255,.18)';rr(x,X0+.5,y+.5,w-1,h-1,5);x.stroke();x.lineWidth=1;
 if(sel){const ts=new Set();for(const k in c.kf)for(const q of c.kf[k])ts.add(Math.round(q.t*100)/100);x.fillStyle='#ffc04d';for(const t of ts){const kx=t2x(c.start+t);x.save();x.translate(kx,y+h-6);x.rotate(Math.PI/4);x.fillRect(-3.5,-3.5,7,7);x.restore()}
  for(const[hx,dir]of[[X0,1],[X1,-1]]){x.fillStyle='#3ddcff';rr(x,dir>0?hx:hx-9,y,9,h,dir>0?4:4);x.fill();x.strokeStyle='rgba(255,255,255,.9)';x.lineWidth=1.2;x.beginPath();const cx=dir>0?hx+4.5:hx-4.5;x.moveTo(cx-1.5,y+h/2-7);x.lineTo(cx-1.5,y+h/2+7);x.moveTo(cx+1.5,y+h/2-7);x.lineTo(cx+1.5,y+h/2+7);x.stroke();x.lineWidth=1}}
 if(!sel&&TL.hoverClip===c.id){x.strokeStyle='rgba(255,255,255,.55)';rr(x,X0+.5,y+.5,w-1,h-1,5);x.stroke()}}
function drawWave(x,c,m,X0,X1,y,h,col){x.fillStyle=col;const a=Math.max(0,Math.floor(X0)),b=Math.min(TL.w,Math.ceil(X1));const mid=y+h/2;for(let px=a;px<b;px+=2){const st=srcTime(c,x2t(px)-c.start);const i=Math.floor(st*100);const v=m.wave[i]||0;const vol=clipVol(c,x2t(px)-c.start)||0;const hh=Math.max(1,v*h*Math.min(1.5,vol));x.fillRect(px,mid-hh/2,1.5,hh)}}
function drawRuler(bt){const w=TL.w,h=26,x=sizeCanvas(TL.r,w,h);x.fillStyle='#16181d';x.fillRect(0,0,w,h);const st=niceStep();x.fillStyle='#8a90a0';x.strokeStyle='#3a404d';x.font='10px Inter';
 x.beginPath();for(let t=Math.floor(x2t(0)/st)*st;t<x2t(w);t+=st){if(t<0)continue;const X=Math.round(t2x(t))+.5;x.moveTo(X,h-10);x.lineTo(X,h);x.fillText(st<1?t.toFixed(1)+'s':fmtT(t).replace(/\.0$/,''),X+3,11);for(let j=1;j<5;j++){const XX=Math.round(t2x(t+st*j/5))+.5;x.moveTo(XX,h-4);x.lineTo(XX,h)}}x.stroke();
 if(bt){x.fillStyle='#2fc2b0';for(const b of bt.beats){const X=t2x(b);if(X>0&&X<w)x.fillRect(X-.5,h-6,1.5,6)}for(const b of bt.down){const X=t2x(b);if(X>0&&X<w)x.fillRect(X-1,h-11,2,11)}
  x.font='700 9px Inter';for(const[k,lbl,col]of[['drops','DROP','#ff4d43'],['builds','BUILD','#ffb020'],['breaks','BREAK','#7aa8ff']])for(const b of bt[k]){const X=t2x(b);if(X<-40||X>w)continue;x.fillStyle=col;x.fillRect(X,13,34,11);x.fillStyle='#000';x.fillText(lbl,X+3,22)}}
 for(const mk of P.markers){const X=t2x(mk.t);x.fillStyle='#ffc04d';x.beginPath();x.moveTo(X,h);x.lineTo(X-5,h-8);x.lineTo(X+5,h-8);x.fill()}
 const PX=t2x(S.time);x.fillStyle='#3ddcff';x.beginPath();x.moveTo(PX-6,0);x.lineTo(PX+6,0);x.lineTo(PX+6,10);x.lineTo(PX,16);x.lineTo(PX-6,10);x.fill()}
function maxScroll(){return Math.max(0,(projDur()+15)*S.pps-TL.w)}
function updHS(){const ms=maxScroll();$('#hs').value=ms?Math.round(S.scrollX/ms*1000):0}
function zoomTo(pps,anchorX){const t=x2t(anchorX??TL.w/2);S.pps=clamp(pps,4,600);S.scrollX=Math.max(0,t*S.pps-(anchorX??TL.w/2));$('#zoom').value=Math.log(S.pps);drawTimeline()}
function zoomFit(){const d=Math.max(5,projDur());S.pps=clamp((TL.w-40)/d,4,600);S.scrollX=0;$('#zoom').value=Math.log(S.pps);drawTimeline()}

/* ---------- hit testing & editing ops ---------- */
function rowAt(y){return rows().find(r=>y>=r.y&&y<r.y+r.h)}
function hit(px,py){const r=rowAt(py);if(!r)return null;const t=x2t(px);const cs=P.clips.filter(c=>c.track===r.t.id);
 for(const c of cs){const X0=t2x(c.start),X1=t2x(clipEnd(c));if(px>=X0-5&&px<=X1+5){let part='body';const ez_=Math.min(11,Math.max(4,(X1-X0)/4));if(px<X0+ez_)part='l';else if(px>X1-ez_)part='r';
   if(part==='l'){const pv=prevAdj(c);if(pv&&S.tool==='roll')return{c:pv,c2:c,part:'roll',r}}if(part==='r'){const nx=nextAdj(c);if(nx&&S.tool==='roll')return{c,c2:nx,part:'roll',r}}
   if(px>=X0&&px<=X1||part!=='body')return{c,part,r,t}}}return{r,t}}
function srcAvail(c){const m=M[c.media];if(!m||m.type==='image'||c.kind==='text'||c.kind==='sticker')return Infinity;return m.dur}
function splitClip(c,t){if(t<=c.start+1/P.fps||t>=clipEnd(c)-1/P.fps)return null;const l=t-c.start;const c2=deep(c);c2.id=uid();c2.start=t;c2.dur=c.dur-l;c2.trans=null;c2.fadeIn=0;c2.audio.fadeIn=0;
 if(!c.reverse)c2.in=c.in+srcAdv(c,l);c.dur=l;c.fadeOut=0;c.audio.fadeOut=0;for(const k in c2.kf){c2.kf[k]=c2.kf[k].map(q=>({...q,t:q.t-l})).filter(q=>q.t>=-1e-6);if(!c2.kf[k].length){const v=kfVal(c,k,l);c2.kf[k]=[{t:0,v,e:'linear'}]}}
 for(const k in c.kf){const v=kfVal(c,k,l);c.kf[k]=c.kf[k].filter(q=>q.t<=l+1e-6);if(!c.kf[k].some(q=>Math.abs(q.t-l)<1e-3))c.kf[k].push({t:l,v,e:'linear'})}
 if(c.mask&&c.mask.trk){c2.mask.trk=c.mask.trk.map(q=>({...q,t:q.t-l}))}P.clips.push(c2);return c2}
function splitAtPlayhead(){const t=S.time;let tgt=selClips().filter(c=>t>c.start&&t<clipEnd(c));if(!tgt.length)tgt=P.clips.filter(c=>t>c.start&&t<clipEnd(c)&&!trackById(c.track).locked&&(c.track==='V1'||!P.clips.some(o=>o.track==='V1'&&t>o.start&&t<clipEnd(o))));
 if(!tgt.length){toast('Move the playhead over a clip to split it.');return}snap();let n=0;for(const c of tgt){if(splitClip(c,t))n++}changed();toast(`Split ${n} clip${n>1?'s':''} at ${fmtT(t)}`);emit('trim');emit('split')}
function resolveOverlaps(ids){const moved=new Set(ids);for(const id of ids){const m=clipById(id);if(!m)continue;for(const o of [...P.clips]){if(moved.has(o.id)||o.track!==m.track)continue;const ms=m.start,me=clipEnd(m),os=o.start,oe=clipEnd(o);if(oe<=ms+1e-4||os>=me-1e-4)continue;
  if(os>=ms-1e-4&&oe<=me+1e-4){P.clips.splice(P.clips.indexOf(o),1)}
  else if(os<ms&&oe>me){const r=deep(o);r.id=uid();r.start=me;r.in=o.reverse?o.in:o.in+srcAdv(o,me-os);r.dur=oe-me;r.trans=null;o.dur=ms-os;P.clips.push(r)}
  else if(os<ms){o.dur=ms-os}else{const d=me-os;if(!o.reverse)o.in+=srcAdv(o,d);o.start=me;o.dur-=d;o.trans=null}}}}
function deleteSel(ripple){const cs=selClips().filter(c=>!trackById(c.track).locked);if(!cs.length){toast('Select a clip first (click it on the timeline).');return}snap();
 for(const c of cs){P.clips.splice(P.clips.indexOf(c),1);if(ripple){for(const o of P.clips)if(o.track===c.track&&o.start>=clipEnd(c)-1e-4)o.start-=c.dur}}S.sel.clear();changed();
 toast(ripple?'Deleted — the gap closed automatically. (Ctrl+Z to undo)':'Deleted. (Shift+Delete = Ripple Delete closes the gap.)');emit('delete')}
function duplicateSel(){const cs=selClips();if(!cs.length)return;snap();S.sel.clear();for(const c of cs){const d=deep(c);d.id=uid();d.start=clipEnd(c);P.clips.push(d);resolveOverlaps([d.id]);S.sel.add(d.id)}changed();toast('Duplicated')}
function copySel(){const cs=selClips();if(!cs.length)return;S.clipboard=deep(cs);toast(`Copied ${cs.length} clip${cs.length>1?'s':''}`)}
function pasteClips(){if(!S.clipboard)return toast('Nothing copied yet');snap();const t0=Math.min(...S.clipboard.map(c=>c.start));S.sel.clear();const ids=[];for(const c of S.clipboard){const d=deep(c);d.id=uid();d.start=S.time+(c.start-t0);if(!trackById(d.track))d.track=P.tracks.find(t=>kindsFor(t).includes(d.kind)).id;P.clips.push(d);ids.push(d.id);S.sel.add(d.id)}resolveOverlaps(ids);changed();toast('Pasted at playhead')}
function groupSel(un){const cs=selClips();if(!cs.length)return;snap();const g=un?null:uid();for(const c of cs)c.group=g;changed();toast(un?'Ungrouped':'Grouped — these clips now move together')}
function addMarker(){snap();P.markers.push({t:S.time,label:'Marker'});changed();toast('Marker added (M)')}
function detachAudio(){const c=sel1();if(!c||c.kind!=='video'||!M[c.media]||!M[c.media].hasAudio)return toast('Select a video clip that has sound');snap();const a=deep(c);a.id=uid();a.kind='audio';a.track=P.tracks.find(t=>t.kind==='audio').id;a.grade=defGrade();a.fx=defFx();a.trans=null;a.kb=null;a.mask=null;
 P.clips.push(a);resolveOverlaps([a.id]);c.audio.mute=true;changed();toast('Audio detached to its own track — now you can move or trim it separately.')}
async function freezeFrame(){const c=P.clips.find(c=>c.kind==='video'&&c.track==='V1'&&S.time>=c.start&&S.time<clipEnd(c))||(sel1()&&sel1().kind==='video'?sel1():null);if(!c)return toast('Put the playhead over a video clip');
 const e=getEl(c);if(!e||e.el.readyState<2)return toast('Frame not ready yet — try again in a moment');pause();const cv=document.createElement('canvas');cv.width=e.el.videoWidth;cv.height=e.el.videoHeight;cv.getContext('2d').drawImage(e.el,0,0);
 const blob=await new Promise(r=>cv.toBlob(r,'image/png'));const m=await addMediaFile(new File([blob],`Freeze ${fmtT(S.time)}.png`,{type:'image/png'}));snap();const t=S.time;const c2=splitClip(c,t)||null;const fd=2;
 for(const o of P.clips)if(o.track===c.track&&o.start>=t-1e-4&&o!==c)o.start+=fd;const f=mkClip({track:c.track,kind:'image',media:m.id,start:t,dur:fd,grade:deep(c.grade),name:'Freeze frame',fit:c.fit,tf:deep(c.tf)});P.clips.push(f);S.sel=new Set([f.id]);renderLib();changed();toast('Freeze frame inserted (2 s). Later clips moved to make room.')}
function addClipFromMedia(m,trackId,t,opt={}){const tr=trackById(trackId);const kind=m.type==='audio'?'audio':m.type==='image'?'image':'video';
 const c=mkClip({track:trackId,kind,media:m.id,start:Math.max(0,t),dur:kind==='image'?(opt.dur||4):Math.max(.2,m.dur||4),name:m.name});if(opt.dur&&kind!=='image')c.dur=Math.min(opt.dur,m.dur);P.clips.push(c);if(!opt.noResolve)resolveOverlaps([c.id]);return c}
function appendMedia(m){snap();let tid,t;if(m.type==='audio'){const music=P.tracks.find(x=>x.id==='A2')||P.tracks.filter(x=>x.kind==='audio').pop();const hasMusic=P.clips.some(c=>c.track===music.id);tid=hasMusic?P.tracks.find(x=>x.kind==='audio').id:music.id;t=hasMusic?S.time:0}
 else{tid='V1';if(!trackById(tid))tid=P.tracks.find(x=>x.kind==='video').id;t=trackClips(tid).reduce((a,c)=>Math.max(a,clipEnd(c)),0)}
 const c=addClipFromMedia(m,tid,t);S.sel=new Set([c.id]);changed();emit('arrange');if(m.type==='audio')emit('music');if(c.kind==='image'&&Math.abs(m.w/m.h-P.w/P.h)>.02&&S.mode==='beginner')framingHint(m);return c}

/* ---------- snapping ---------- */
function snapPts(excl){const pts=[S.time,0];for(const c of P.clips){if(excl.has(c.id))continue;pts.push(c.start,clipEnd(c))}const bt=beatTimes();pts.push(...bt.beats,...bt.down,...bt.drops);for(const m of P.markers)pts.push(m.t);return pts}
function snapT(t,pts){if(!S.snapOn)return{t,s:null};let best=null,bd=8/S.pps;for(const p of pts){const d=Math.abs(p-t);if(d<bd){bd=d;best=p}}return best==null?{t,s:null}:{t:best,s:best}}

/* ---------- pointer handling ---------- */
function tlDown(e){if(e.button!==0)return;const r=TL.c.getBoundingClientRect(),px=e.clientX-r.left,py=e.clientY-r.top;const cut=TL.cuts.find(q=>Math.hypot(q.x-px,q.y-py)<11);if(cut){openTransPicker(cut.c,e.clientX,e.clientY-8);return}const h=hit(px,py);if(!h)return;
 const c=h.c;if(S.tool==='blade'&&c){if(trackById(c.track).locked)return toast('Track is locked');let t=x2t(px);if(Math.abs(t2x(S.time)-px)<8)t=S.time;snap();if(splitClip(c,t)){changed();emit('trim');emit('split');toast('Cut! (Blade tool — press V to go back to Select)')}return}
 if(!c){if(!e.shiftKey)S.sel.clear();setTime(x2t(px));pause();changed();TL.drag={type:'scrub'};capture(e);return}
 if(trackById(c.track).locked){toast('This track is locked — click the lock icon on the left to unlock it.');return}
 if(e.shiftKey||e.metaKey||e.ctrlKey){S.sel.has(c.id)?S.sel.delete(c.id):S.sel.add(c.id)}else if(!S.sel.has(c.id)){S.sel=new Set([c.id]);if(c.group)for(const o of P.clips)if(o.group===c.group)S.sel.add(o.id)}
 S.lastSel=c.id;renderInsp();drawTimeline();
 const t0=x2t(px);const orig=new Map();const store=o=>orig.set(o.id,{start:o.start,dur:o.dur,in:o.in,track:o.track});
 let type=h.part==='roll'?'roll':h.part==='l'?'trimL':h.part==='r'?'trimR':S.tool==='slip'?'slip':S.tool==='slide'?'slide':'move';
 const ids=type==='move'?[...S.sel]:[c.id];ids.forEach(id=>store(clipById(id)));if(h.c2)store(h.c2);
 const pv=prevAdj(c),nx=nextAdj(c);if(type==='slide'){if(pv)store(pv);if(nx)store(nx)}
 const later=(S.tool==='ripple'&&(type==='trimL'||type==='trimR'))?P.clips.filter(o=>o.track===c.track&&o.start>=clipEnd(c)-1e-4&&o!==c):[];later.forEach(store);
 const R_=rows();TL.drag={type,c,c2:h.c2,ids,orig,t0,row0:R_.findIndex(q=>q.t.id===c.track),moved:false,pts:snapPts(new Set(ids)),pv,nx,later};capture(e)}
function capture(e){TL.c.setPointerCapture(e.pointerId)}
function tlMove(e){const r=TL.c.getBoundingClientRect(),px=e.clientX-r.left,py=e.clientY-r.top;const d=TL.drag;
 if(!d){const cut=TL.cuts.find(q=>Math.hypot(q.x-px,q.y-py)<11);const hc=cut?cut.c.id:null;if(hc!==TL.hoverCut){TL.hoverCut=hc;drawTimeline()}if(cut){TL.c.style.cursor='pointer';return}const h=hit(px,py);const hcl=h&&h.c?h.c.id:null;if(hcl!==TL.hoverClip){TL.hoverClip=hcl;drawTimeline()}let cur='default';if(S.tool==='blade')cur='crosshair';else if(h&&h.c){cur=h.part==='roll'?'col-resize':h.part==='l'||h.part==='r'?'ew-resize':S.tool==='slip'||S.tool==='slide'?'ew-resize':'grab'}TL.c.style.cursor=cur;return}
 if(d.type==='scrub'){setTime(x2t(px));return}
 let dt=x2t(px)-d.t0;if(!d.moved){if(Math.abs(dt*S.pps)<3&&d.type==='move'&&Math.abs(py-(rows()[d.row0].y+20))<6)return;d.moved=true;snap()}
 const o=d.orig.get(d.c.id),c=d.c,m=M[c.media];d.snapX=null;
 if(d.type==='move'){let ns=o.start+dt;const a=snapT(ns,d.pts),b=snapT(ns+o.dur,d.pts);if(a.s!=null){dt=a.t-o.start;d.snapX=t2x(a.s)}else if(b.s!=null){dt=b.t-o.dur-o.start;d.snapX=t2x(b.s)}
  const minStart=Math.min(...d.ids.map(id=>d.orig.get(id).start));if(minStart+dt<0)dt=-minStart;const R_=rows();const ri=R_.findIndex(q=>py>=q.y&&py<q.y+q.h);const drow=ri<0?0:ri-d.row0;
  for(const id of d.ids){const cc=clipById(id),oo=d.orig.get(id);cc.start=oo.start+dt;const i0=R_.findIndex(q=>q.t.id===oo.track);const tgt=R_[clamp(i0+drow,0,R_.length-1)].t;cc.track=(kindsFor(tgt).includes(cc.kind)&&!tgt.locked)?tgt.id:oo.track}}
 else if(d.type==='trimL'){const sp=c.speed||1;let ns=o.start+dt;const sn=snapT(ns,d.pts);if(sn.s!=null){ns=sn.t;d.snapX=t2x(sn.s)}dt=ns-o.start;dt=Math.min(dt,o.dur-.1);if(srcAvail(c)!==Infinity&&!c.reverse)dt=Math.max(dt,-o.in/sp);if(S.tool!=='ripple')dt=Math.max(dt,-o.start);
  if(S.tool==='ripple'){c.start=o.start;c.dur=o.dur-dt;if(!c.reverse)c.in=Math.max(0,o.in+dt*sp);for(const l of d.later)l.start=d.orig.get(l.id).start-dt}else{c.start=o.start+dt;c.dur=o.dur-dt;if(!c.reverse)c.in=Math.max(0,o.in+dt*sp)}}
 else if(d.type==='trimR'){let ne=o.start+o.dur+dt;const sn=snapT(ne,d.pts);if(sn.s!=null){ne=sn.t;d.snapX=t2x(sn.s)}let nd=Math.max(.1,ne-o.start);const av=srcAvail(c);if(av!==Infinity&&!c.ramp)nd=Math.min(nd,(av-c.in)/(c.speed||1));c.dur=nd;if(S.tool==='ripple')for(const l of d.later)l.start=d.orig.get(l.id).start+(nd-o.dur)}
 else if(d.type==='roll'){const A=c,B=d.c2,oA=d.orig.get(A.id),oB=d.orig.get(B.id);dt=clamp(dt,-oA.dur+.1,oB.dur-.1);if(srcAvail(A)!==Infinity)dt=Math.min(dt,(srcAvail(A)-A.in)/A.speed-oA.dur);if(srcAvail(B)!==Infinity)dt=Math.max(dt,-oB.in/B.speed);A.dur=oA.dur+dt;B.start=oB.start+dt;B.in=oB.in+dt*B.speed;B.dur=oB.dur-dt}
 else if(d.type==='slip'){if(m&&m.type!=='image'){c.in=clamp(o.in-dt*c.speed,0,Math.max(0,m.dur-srcSpan(c)))}}
 else if(d.type==='slide'){const pv=d.pv,nx=d.nx;if(pv){const op=d.orig.get(pv.id);dt=Math.max(dt,-op.dur+.1);if(srcAvail(pv)!==Infinity)dt=Math.min(dt,(srcAvail(pv)-pv.in)/pv.speed-op.dur)}else dt=Math.max(dt,-o.start);
  if(nx){const on=d.orig.get(nx.id);dt=Math.min(dt,on.dur-.1);if(srcAvail(nx)!==Infinity)dt=Math.max(dt,-on.in/nx.speed)}c.start=o.start+dt;if(pv)pv.dur=d.orig.get(pv.id).dur+dt;if(nx){const on=d.orig.get(nx.id);nx.start=on.start+dt;nx.in=on.in+dt*nx.speed;nx.dur=on.dur-dt}}
 S.dirty=true;drawTimeline()}
function tlUp(){const d=TL.drag;TL.drag=null;if(!d)return;if(d.type==='scrub'){drawTimeline();return}if(!d.moved){drawTimeline();return}
 if(d.type==='move'){resolveOverlaps(d.ids);emit('arrange')}else emit('trim');changed()}

/* ---------- drops from library ---------- */
function tlDragOver(e){e.preventDefault();const r=TL.c.getBoundingClientRect(),px=e.clientX-r.left,py=e.clientY-r.top;const row=rowAt(py);if(!row){TL.dropHint=null;drawTimeline();return}
 const t=Math.max(0,x2t(px));const dur=(S.dragInfo&&S.dragInfo.dur)||3;TL.dropHint={x:t2x(t),y:row.y+3,w:dur*S.pps,h:row.h-7};drawTimeline()}
function tlDrop(e){e.preventDefault();TL.dropHint=null;const r=TL.c.getBoundingClientRect(),px=e.clientX-r.left,py=e.clientY-r.top;const row=rowAt(py);const t=Math.max(0,x2t(px));const dt=e.dataTransfer;
 if(dt.files&&dt.files.length){importFiles(dt.files);return}const raw=dt.getData('text/plain');if(!raw){drawTimeline();return}let o;try{o=JSON.parse(raw)}catch(x){return}
 const h=hit(px,py);
 if(o.media){const m=M[o.media];if(!m)return;let tid=row?row.t.id:'V1';const ok=row&&kindsFor(row.t).includes(m.type==='audio'?'audio':m.type==='image'?'image':'video');if(!ok)tid=(m.type==='audio'?P.tracks.find(q=>q.kind==='audio'):P.tracks.find(q=>q.id==='V1')||P.tracks.find(q=>q.kind==='video')).id;
  if(trackById(tid).locked)return toast('That track is locked');snap();const sn=snapT(t,snapPts(new Set()));const c=addClipFromMedia(m,tid,sn.t);S.sel=new Set([c.id]);changed();emit('arrange');if(m.type==='audio')emit('music');toast('Added to timeline')}
 else if(o.trans){if(!h||!h.c||!(h.c.kind==='video'||h.c.kind==='image'))return toast('Drop transitions onto a video or photo clip — it plays where that clip begins.');applyTransition(h.c,o.trans)}
 else if(o.text){addTextPreset(o.text,t)}else if(o.sticker){addSticker(o.sticker,t)}
 else if(o.look){if(!h||!h.c||h.c.kind==='audio'||h.c.kind==='text')return toast('Drop looks onto a video or photo clip');snap();h.c.grade.look=o.look;h.c.grade.lookAmt=h.c.grade.lookAmt||.8;S.sel=new Set([h.c.id]);changed();emit('color');toast(`${LOOKS[o.look].name} applied — adjust its strength in the inspector`)}
 else if(o.fx){if(!h||!h.c||h.c.kind==='audio'||h.c.kind==='text')return toast('Drop effects onto a video or photo clip');applyFx(h.c,o.fx)}}
function applyTransition(c,type,dur){snap();c.trans={type,dur:dur||(c.trans&&c.trans.dur)||Math.min(.8,c.dur/2),int:1,dir:'left'};if(type==='aiAuto')c.trans.resolved=autoTransition(c);const pv=prevAdj(c);S.sel=new Set([c.id]);S.inspTab='trans';changed();emit('transition');
 toast(pv?`${TRANS[type].n} added between clips.`:`${TRANS[type].n} added at the start of this clip (from black — place a clip right before it to blend between shots).`,4200);setTime(Math.max(0,c.start-.6));}
