'use strict';
/* ================= MUSIC ANALYSIS (local, Web Audio) ================= */
async function analyzeMedia(m,silent){if(!m)return;if(!m.buf){m.buf=await decodeAudio(m.blob);if(!m.buf){toast('This audio couldn’t be decoded for analysis');return}}
 if(!silent)toast('Analysing music — tempo, beats, drops…',4000);await sleep(30);const buf=m.buf,sr=buf.sampleRate,c0=buf.getChannelData(0),c1=buf.numberOfChannels>1?buf.getChannelData(1):c0;
 const hop=512,N=Math.floor(c0.length/hop),fr=sr/hop;const env=new Float32Array(N),bass=new Float32Array(N);let lp=0;const a=1-Math.exp(-2*Math.PI*150/sr);
 for(let i=0;i<N;i++){let e=0,b=0;const s0=i*hop;for(let j=s0;j<s0+hop;j++){const s=(c0[j]+c1[j])*.5;lp+=a*(s-lp);e+=s*s;b+=lp*lp}env[i]=Math.sqrt(e/hop);bass[i]=Math.sqrt(b/hop)}
 const L=v=>Math.log(1+100*v);const od=new Float32Array(N);for(let i=1;i<N;i++)od[i]=Math.max(0,L(env[i])-L(env[i-1]))+1.5*Math.max(0,L(bass[i])-L(bass[i-1]));
 let mean=0;for(const v of od)mean+=v;mean/=N||1;for(let i=0;i<N;i++)od[i]=Math.max(0,od[i]-mean*.5);
 const minL=Math.floor(60*fr/180),maxL=Math.ceil(60*fr/70);const ac=new Float32Array(maxL+2);const lim=Math.min(N,Math.round(fr*120));
 for(let lag=minL;lag<=maxL+1;lag++){let s=0;for(let i=0;i+lag<lim;i++)s+=od[i]*od[i+lag];const bpm=60*fr/lag;ac[lag]=s*Math.exp(-.5*Math.pow(Math.log2(bpm/115)/.9,2))}
 let best=minL;for(let l=minL;l<=maxL;l++)if(ac[l]>ac[best])best=l;const y0=ac[best-1]||0,y1=ac[best],y2=ac[best+1]||0;const den=y0-2*y1+y2;const lag=best+(den?.5*(y0-y2)/den:0);let bpm=60*fr/lag;
 let bo=0,bs=-1;for(let o=0;o<lag;o++){let s=0;for(let k=o;k<N;k+=lag)s+=od[Math.round(k)]||0;if(s>bs){bs=s;bo=o}}
 const beats=[];for(let k=bo;k<N;k+=lag){let bi=Math.round(k),bv=od[bi]||0;for(let d=-2;d<=2;d++)if((od[bi+d]||0)>bv*1.2){bv=od[bi+d];bi+=d}beats.push(+(bi/fr).toFixed(3))}
 let dp=0,dps=-1;for(let p=0;p<4;p++){let s=0;for(let i=p;i<beats.length;i+=4)s+=bass[Math.round(beats[i]*fr)]||0;if(s>dps){dps=s;dp=p}}const downbeats=beats.filter((_,i)=>i%4===dp);
 const bars=[];for(let i=0;i<downbeats.length;i++){const s=Math.round(downbeats[i]*fr),e=Math.round((downbeats[i+1]||downbeats[i]+4*60/bpm)*fr);let v=0,n=0;for(let j=s;j<Math.min(e,N);j++){v+=env[j];n++}bars.push(n?v/n:0)}
 const med=[...bars].sort((x,y)=>x-y)[bars.length>>1]||0;const drops=[],builds=[],breaks=[];
 for(let i=2;i<bars.length-1;i++){const before=(bars[i-1]+bars[i-2])/2,after=(bars[i]+bars[i+1])/2;if(after>before*1.45&&bars[i]>med*1.05&&(!drops.length||downbeats[i]-drops[drops.length-1]>8*4*60/bpm)){drops.push(downbeats[i]);if(i>=2)builds.push(downbeats[i-2])}}
 let inBreak=false;for(let i=0;i<bars.length;i++){const q=bars[i]<med*.45;if(q&&!inBreak&&downbeats[i]>2)breaks.push(downbeats[i]);inBreak=q}
 m.analysis={bpm:Math.round(bpm),beats,downbeats,drops,builds,breaks,energy:bars.map(v=>+(v/(med||1)).toFixed(2))};persistMedia(m);drawTimeline();renderLib();
 if(!silent)toast(`${Math.round(bpm)} BPM · ${beats.length} beats · ${drops.length} drop${drops.length===1?'':'s'} found. Teal lines = beats, red = drops.`,5000);emit('beat');return m.analysis}

