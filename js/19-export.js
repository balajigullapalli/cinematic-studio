'use strict';
/* ================= EXPORT ================= */
const FORMATS=[['mp4h264','MP4 · H.264 (recommended for YouTube)','video/mp4;codecs=avc1.640028,mp4a.40.2','mp4'],['mp4h264b','MP4 · H.264 (compatible)','video/mp4;codecs=avc1.42E01E,mp4a.40.2','mp4'],['mp4','MP4 (browser default)','video/mp4','mp4'],['hevc','MP4 · H.265 / HEVC','video/mp4;codecs=hvc1.1.6.L120.90,mp4a.40.2','mp4'],['vp9','WebM · VP9','video/webm;codecs=vp9,opus','webm'],['vp8','WebM · VP8','video/webm;codecs=vp8,opus','webm'],['prores','MOV · Apple ProRes',null,'mov']];
const fmtOK=f=>!!(f[2]&&typeof MediaRecorder!=='undefined'&&MediaRecorder.isTypeSupported(f[2]));
const XP={yt1080:['YouTube 1080p',1080,12],yt4k:['YouTube 4K',2160,40],reel:['Shorts / Reels (vertical)',1080,10],draft:['Draft 720p (fast check)',720,5]};
let XO=null;
function openExport(){if(!projDur())return toast('Your timeline is empty — add clips first.');const f=FORMATS.find(fmtOK);XO=XO||{preset:'yt1080',fmt:f?f[0]:'',short:1080,fps:P.fps,vb:12,ab:192};renderExport()}
function renderExport(){const o=XO;const fm=FORMATS.find(f=>f[0]===o.fmt);const sc=o.short/Math.min(P.w,P.h);const W=Math.round(P.w*sc/2)*2,H=Math.round(P.h*sc/2)*2;const d=projDur();const mb=(o.vb*1e6+o.ab*1e3)*d/8/1e6;
 openModal('Export',`<div class="beg">Pick the YouTube preset if you’re unsure. Export plays your film through once in real time — a 2-minute video takes about 2 minutes. Keep this tab in front.</div>
 <div class="row w" style="margin-bottom:12px">${Object.entries(XP).map(([k,p])=>`<span class="chip ${o.preset===k?'on':''}" data-xp="${k}">${p[0]}</span>`).join('')}<span class="chip ${o.preset==='custom'?'on':''}" data-xp="custom">Custom</span></div>
 ${o.preset==='reel'&&P.aspect!=='9:16'?`<div class="card2" style="margin-bottom:10px">Your project is ${P.aspect}. Vertical videos need a 9:16 project — clips are re-framed (never stretched). <button class="small" data-xact="vertical">Switch project to 9:16</button></div>`:''}
 <div class="grid2"><div>
 <div class="ctl" style="grid-template-columns:110px minmax(0,1fr)"><label>Format</label><select data-xo="fmt">${FORMATS.map(f=>`<option value="${f[0]}" ${o.fmt===f[0]?'selected':''} ${fmtOK(f)?'':'disabled'}>${f[1]}${fmtOK(f)?'':' — not available in this browser'}</option>`).join('')}</select></div>
 <div class="ctl" style="grid-template-columns:110px minmax(0,1fr)"><label>Resolution</label><select data-xo="short">${[[720,'720p'],[1080,'1080p (Full HD)'],[1440,'1440p (2K)'],[2160,'2160p (4K UHD)']].map(([v,n])=>`<option value="${v}" ${o.short==v?'selected':''}>${n}</option>`).join('')}</select></div>
 <div class="ctl" style="grid-template-columns:110px minmax(0,1fr)"><label>Frame rate</label><select data-xo="fps">${[24,25,30,50,60].map(v=>`<option ${Math.round(o.fps)==v?'selected':''}>${v}</option>`).join('')}</select></div>
 <div class="ctl" style="grid-template-columns:110px minmax(0,1fr) 60px"><label>Video bitrate</label><input type="range" min="2" max="80" step="1" value="${o.vb}" data-xo="vb"><span class="small">${o.vb} Mbps</span></div>
 <div class="ctl" style="grid-template-columns:110px minmax(0,1fr)"><label>Audio bitrate</label><select data-xo="ab">${[128,192,256,320].map(v=>`<option ${o.ab==v?'selected':''}>${v}</option>`).join('')}</select></div></div>
 <div class="card2"><b>Output</b><p style="font-size:20px;font-weight:700;margin:6px 0">${W} × ${H}</p><p class="small">${P.aspect} · ${o.fps} fps · ${fm?esc(fm[1]):'—'}<br>Length ${fmtT(d)} · estimated size <b>${mb<1024?mb.toFixed(1)+' MB':(mb/1024).toFixed(2)+' GB'}</b></p>
 <p class="small muted">Source quality is preserved as far as the codec and bitrate allow; photos and clips are scaled once, never upscaled twice.${o.short>=2160?' 4K renders in real time and may drop frames on slower computers — try 1440p if playback stutters.':''}</p>
 <p class="small muted">ProRes and true 10-bit masters need a native encoder (e.g. DaVinci Resolve); browsers can only record the codecs listed as available.</p></div></div>`,
 `<button data-xact="project">Download project file</button><span class="sp"></span><button data-xact="cancel">Cancel</button><button class="pri" data-xact="start" ${fm&&fmtOK(fm)?'':'disabled'}>${I('export')} Start export</button>`,true)}
let XR=null;
async function startExport(){const o=XO,fm=FORMATS.find(f=>f[0]===o.fmt);if(!fm||!fmtOK(fm))return;if(o.fps!==P.fps)P.fps=+o.fps;closeModal();pause();ensureAC();if(AC&&AC.state!=='running')try{await AC.resume()}catch(e){}
 S.compare=false;updCmp();S.exportScale=o.short/Math.min(P.w,P.h);S.exporting=true;resizeStage();S.time=0;syncMedia(0);const t0=performance.now();
 while(performance.now()-t0<5000){const ok=P.clips.filter(c=>c.start<.05&&M[c.media]&&M[c.media].type!=='image').every(c=>{const e=getEl(c);return e&&e.el.readyState>=3});if(ok)break;await sleep(100);syncMedia(0)}frameAll(0);
 const stream=R.cv.captureStream(+o.fps);if(AU.rec)for(const tr of AU.rec.stream.getAudioTracks())stream.addTrack(tr);let rec;
 try{rec=new MediaRecorder(stream,{mimeType:fm[2],videoBitsPerSecond:o.vb*1e6,audioBitsPerSecond:o.ab*1e3})}catch(e){S.exporting=false;resizeStage();return toast('This format failed to start here: '+e.message,6000)}
 XR={rec,chunks:[],fm,cancel:false,stopping:false};rec.ondataavailable=e=>{if(e.data&&e.data.size)XR.chunks.push(e.data)};rec.onstop=onExportStop;rec.start(500);
 openModal('Exporting…',`<div class="prog"><i id="xP"></i></div><p class="small" id="xL" style="margin-top:8px">Starting…</p><p class="small muted">Rendering in real time. Please keep this tab visible and don’t switch apps.</p>`,`<button data-xact="abort">Cancel export</button>`,false);
 S.playing=true;_last=performance.now();S.dirty=true}
function exportTick(){const p=clamp(S.time/Math.max(.01,projDur()),0,1);const i=$('#xP');if(i)i.style.width=(p*100).toFixed(1)+'%';const l=$('#xL');if(l)l.textContent=`${Math.round(p*100)}% · ${fmtT(S.time)} of ${fmtT(projDur())}`}
function finishExport(){if(!XR||XR.stopping)return;XR.stopping=true;S.playing=false;for(const id in EL)EL[id].el.pause();setTimeout(()=>{try{XR&&XR.rec.state!=='inactive'&&XR.rec.stop()}catch(e){}},350)}
function onExportStop(){const x=XR;XR=null;S.exporting=false;resizeStage();S.dirty=true;if(!x)return;if(x.cancel){$('#modal').classList.remove('open');S.modalOpen=false;toast('Export cancelled');return}
 const blob=new Blob(x.chunks,{type:x.fm[2].split(';')[0]});const url=URL.createObjectURL(blob);const name=(P.name||'Cinematic Studio').replace(/[^\w\- ]+/g,'').trim()+'.'+x.fm[3];S.lastExport={blob,name};emit('export');
 openModal('Your video is ready',`<video src="${url}" controls playsinline style="width:100%;max-height:52vh;background:#000;border-radius:8px"></video><p class="small">${esc(name)} · ${fmtBytes(blob.size)} · ${esc(x.fm[1])}</p><p class="small muted">If saving doesn’t start, use the video’s ⋮ menu or right-click › Save video as…</p>`,`<button data-xact="again">Export again</button><button class="pri" data-xact="save">${I('save')} Save video file</button>`,true)}
async function saveBlob(blob,name){if(DL){try{await DL.save({filename:name,data:blob});toast('Saved '+name);return true}catch(e){if(e&&(e.code==='declined'||e.code==='cancelled')){toast('Save cancelled');return false}}}
 try{const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();a.remove()}catch(e){}toast('If no download appeared, right-click the video and choose “Save video as…”.',6000);return false}

