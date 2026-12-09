'use strict';
/* ================= SCENE ANALYSIS ================= */
function statsOf(d,W,H){let s=0,s2=0,col=0,lap=0;const g=new Float32Array(W*H);for(let i=0;i<W*H;i++){const r=d[i*4],gg=d[i*4+1],b=d[i*4+2];const l=(r*.3+gg*.59+b*.11)/255;g[i]=l;s+=l;s2+=l*l;col+=Math.abs(r-gg)+Math.abs(.5*(r+gg)-b)}
 const n=W*H,mean=s/n;for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){const i=y*W+x;const v=4*g[i]-g[i-1]-g[i+1]-g[i-W]-g[i+W];lap+=v*v}return{lum:mean,con:Math.sqrt(Math.max(0,s2/n-mean*mean)),color:col/n/255,sharp:lap/n*100,g}}
async function analyzeScenes(list,onP){const W=96,H=54;const cv=document.createElement('canvas');cv.width=W;cv.height=H;const x=cv.getContext('2d',{willReadFrequently:true});let k=0;
 for(const m of list){k++;onP&&onP(k/list.length,m.name);try{
  if(m.type==='image'){x.drawImage(m.el,0,0,W,H);const st=statsOf(x.getImageData(0,0,W,H).data,W,H);m.scene={lum:st.lum,con:st.con,color:st.color,sharp:st.sharp,motion:0,cam:'still photo',bestT:0,sig:Array.from(st.g.filter((_,i)=>i%6===0)).map(v=>+v.toFixed(2))}}
  else if(m.type==='video'){const v=await probeVideo(m.url);const pts=[.15,.38,.62,.85].map(f=>f*m.dur);let bestS=-1,bestT=pts[0],agg={lum:0,con:0,color:0,sharp:0,motion:0,shift:0,resid:0},sig=null;
   for(const t of pts){await seekEl(v,t);x.drawImage(v,0,0,W,H);const a=statsOf(x.getImageData(0,0,W,H).data,W,H);await seekEl(v,Math.min(m.dur-.05,t+.25));x.drawImage(v,0,0,W,H);const b=statsOf(x.getImageData(0,0,W,H).data,W,H);
    let diff=0;for(let i=0;i<W*H;i++)diff+=Math.abs(a.g[i]-b.g[i]);diff/=W*H;let bs=Infinity,bx=0,by=0;for(let dy=-4;dy<=4;dy++)for(let dx=-6;dx<=6;dx++){let s=0,n=0;for(let y=8;y<H-8;y+=2)for(let xx=10;xx<W-10;xx+=2){s+=Math.abs(a.g[y*W+xx]-b.g[(y+dy)*W+xx+dx]);n++}s/=n;if(s<bs){bs=s;bx=dx;by=dy}}
    const sc=a.sharp*.5+a.con*2+a.color*2-Math.abs(a.lum-.45)*1.5-diff*2;if(sc>bestS){bestS=sc;bestT=t}if(!sig)sig=Array.from(a.g.filter((_,i)=>i%6===0)).map(v=>+v.toFixed(2));
    agg.lum+=a.lum/4;agg.con+=a.con/4;agg.color+=a.color/4;agg.sharp+=a.sharp/4;agg.motion+=diff/4;agg.shift+=Math.hypot(bx,by)/4;agg.resid+=bs/4}
   v.removeAttribute('src');v.load();const cam=agg.motion<.02?'static':agg.shift>1.2&&agg.resid<agg.motion*.6?(Math.abs(agg.shift)>0?'camera move (pan/tilt)':'camera move'):agg.motion>.05?'subject motion':'gentle motion';
   m.scene={lum:agg.lum,con:agg.con,color:agg.color,sharp:agg.sharp,motion:agg.motion,cam,bestT,sig}}}catch(e){m.scene={lum:.5,con:.2,color:.2,sharp:1,motion:0,cam:'unknown',bestT:0,sig:null}}
  const s=m.scene;s.score=clamp(s.sharp*.25+s.con*1.6+s.color*1.2+(1-Math.abs(s.lum-.45)*2)*.6,0,3)}
 for(const a of list)for(const b of list){if(a===b||!a.scene||!b.scene||!a.scene.sig||!b.scene.sig||a.scene.sig.length!==b.scene.sig.length)continue;let d=0;for(let i=0;i<a.scene.sig.length;i++)d+=Math.abs(a.scene.sig[i]-b.scene.sig[i]);d/=a.scene.sig.length;if(d<.045&&mediaList().indexOf(a)>mediaList().indexOf(b))a.scene.dupOf=b.id}
 return list}

