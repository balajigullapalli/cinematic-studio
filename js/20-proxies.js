'use strict';
/* ================= PROXIES ================= */
async function makeProxy(m){if(m.proxyUrl)return toast('Proxy already made for this clip');const mime=['video/webm;codecs=vp8,opus','video/webm','video/mp4'].find(t=>typeof MediaRecorder!=='undefined'&&MediaRecorder.isTypeSupported(t));if(!mime)return toast('Proxy recording isn’t supported in this browser');
 toast(`Making a 540p proxy of “${m.name}” — it plays through once (${fmtT(m.dur)}).`,m.dur*1000+4000);try{const v=document.createElement('video');v.src=m.url;v.playsInline=true;await new Promise((r,j)=>{v.onloadeddata=r;v.onerror=j});
 const h=540,w=Math.round(h*m.w/m.h/2)*2;const cv=document.createElement('canvas');cv.width=w;cv.height=h;const x=cv.getContext('2d');const ac=new AudioContext();const src=ac.createMediaElementSource(v);const dest=ac.createMediaStreamDestination();src.connect(dest);
 const st=cv.captureStream(30);dest.stream.getAudioTracks().forEach(t=>st.addTrack(t));const rec=new MediaRecorder(st,{mimeType:mime,videoBitsPerSecond:2.5e6});const ch=[];rec.ondataavailable=e=>e.data.size&&ch.push(e.data);const done=new Promise(r=>rec.onstop=r);
 rec.start(500);await v.play();let on=true;const dr=()=>{if(!on)return;x.drawImage(v,0,0,w,h);requestAnimationFrame(dr)};dr();await new Promise(r=>v.onended=r);on=false;rec.stop();await done;ac.close();
 m.proxyUrl=URL.createObjectURL(new Blob(ch,{type:mime.split(';')[0]}));renderLib();toast('Proxy ready. Turn on “Use proxies” in Project settings (click an empty timeline area).',5000)}catch(e){toast('Proxy failed: '+e.message)}}

