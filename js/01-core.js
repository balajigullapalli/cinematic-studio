'use strict';
/* ================= CORE: utils, project model, history, storage, media ================= */
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const clamp=(v,a,b)=>v<a?a:v>b?b:v, lerp=(a,b,t)=>a+(b-a)*t;
const uid=()=>Math.random().toString(36).slice(2,10);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const I=n=>`<svg class="i"><use href="#i-${n}"/></svg>`;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const deep=o=>JSON.parse(JSON.stringify(o));
function fmtTC(t,fps=30){t=Math.max(0,t||0);const h=Math.floor(t/3600),m=Math.floor(t/60)%60,s=Math.floor(t)%60,f=Math.floor((t-Math.floor(t))*fps+1e-6);const p=n=>String(n).padStart(2,'0');return `${p(h)}:${p(m)}:${p(s)}:${p(f)}`}
function fmtT(t){t=Math.max(0,t||0);const m=Math.floor(t/60),s=t-m*60;return `${m}:${s<10?'0':''}${s.toFixed(1)}`}
function fmtBytes(b){if(!b&&b!==0)return '—';const u=['B','KB','MB','GB'];let i=0;while(b>=1024&&i<3){b/=1024;i++}return b.toFixed(i?1:0)+' '+u[i]}
function lsGet(k,d){try{const v=localStorage.getItem(k);return v==null?d:JSON.parse(v)}catch(e){return d}}
function lsSet(k,v){try{localStorage.setItem(k,JSON.stringify(v));return true}catch(e){return false}}

const ASPECTS={'16:9':[1920,1080],'9:16':[1080,1920],'1:1':[1080,1080],'4:5':[1080,1350],'21:9':[2560,1080]};
const KIND_COL={video:'#4b5bd6',image:'#3d8fe0',audio:'#2fa597',text:'#8a6cf0',sticker:'#c45fd1'};

/* ---------- project model ---------- */
function newProject(){return {v:1,name:'Untitled Project',aspect:'16:9',w:1920,h:1080,fps:30,letterbox:0,
 tracks:[{id:'T1',kind:'text',name:'Titles & graphics'},{id:'V2',kind:'video',name:'Overlay video'},{id:'V1',kind:'video',name:'Main video'},{id:'A1',kind:'audio',name:'Voice & clip audio'},{id:'A2',kind:'audio',name:'Music'}].map(t=>Object.assign(t,{locked:false,muted:false,hidden:false})),
 clips:[],markers:[]}}
function defCurves(){return {m:[[0,0],[1,1]],r:[[0,0],[1,1]],g:[[0,0],[1,1]],b:[[0,0],[1,1]],hh:[[0,.5],[1,.5]],hs:[[0,.5],[1,.5]],hl:[[0,.5],[1,.5]]}}
function defGrade(){return {profile:'rec709',exposure:0,contrast:0,highlights:0,shadows:0,whites:0,blacks:0,temp:0,tint:0,sat:0,vib:0,hue:0,
 lift:{x:0,y:0,l:0},gamma:{x:0,y:0,l:0},gain:{x:0,y:0,l:0},offset:0,curves:defCurves(),look:null,lookAmt:1,lut:null,lutAmt:1,vignette:0,grain:0,bloom:0,halation:0,sharpen:0}}
function defFx(){return {blur:0,dirBlur:0,dirAngle:0,ca:0,glitch:0,vhs:0,distort:0,lightLeak:0,filmBurn:0,flare:0,dust:0,rain:0,fog:0,shake:0,motionBlur:0,beatZoom:0,flicker:0,pix:0,mirror:0,key:null}}
function defAnim(){return {in:{type:'none',dur:.6},out:{type:'none',dur:.6},loop:{type:'none',speed:1}}}
function defAudio(){return {vol:1,pan:0,fadeIn:0,fadeOut:0,eqL:0,eqM:0,eqH:0,reverb:0,delay:0,comp:0,enhance:false,denoise:false,mute:false}}
function mkClip(o){const c=Object.assign({id:uid(),track:'V1',kind:'video',media:null,start:0,dur:3,in:0,speed:1,reverse:false,ramp:null,
 tf:{x:0,y:0,scale:1,rot:0,opacity:1},fit:'fit',blend:'source-over',kf:{},grade:defGrade(),fx:defFx(),stack:[],audio:defAudio(),trans:null,kb:null,
 text:null,sticker:null,mask:null,behind:null,stab:null,fadeIn:0,fadeOut:0,group:null,name:'',anim:defAnim(),crop:{l:0,t:0,r:0,b:0},flipX:false,flipY:false,bgFill:null,bgColor:'#000000'},o);return c}
function defText(o){return Object.assign({content:'Your Title',font:'Playfair Display',size:110,weight:600,spacing:0,lh:1.15,color:'#ffffff',stroke:0,strokeColor:'#000000',shadow:.35,bg:0,bgColor:'#000000',align:'center',x:.5,y:.5,anim:'fade',animOut:'fade',animDur:.9,upper:false,italic:false,sub:'',subSize:.4,line:false},o)}

let P=newProject();
const M={};            // media id -> media record (runtime)
const LUTS={};         // lut id -> {name,size,data:Float32Array}
const S={mode:'beginner',time:0,playing:false,sel:new Set(),tool:'select',pps:70,scrollX:0,res:.5,compare:false,cmpX:.5,guides:false,
 snapOn:true,dirty:true,libTab:'media',inspTab:null,bin:'All',search:'',useProxy:false,exporting:false,clipboard:null,maskEdit:false,loop:false,
 lastSel:null,bins:['All','Favourites']};
const proj=()=>P;
const trackById=id=>P.tracks.find(t=>t.id===id);
const clipById=id=>P.clips.find(c=>c.id===id);
const clipEnd=c=>c.start+c.dur;
const projDur=()=>P.clips.reduce((m,c)=>Math.max(m,clipEnd(c)),0);
const selClips=()=>P.clips.filter(c=>S.sel.has(c.id));
const sel1=()=>{const a=selClips();return a.length?a[a.length-1]:null};
const isVis=c=>['video','image','text','sticker'].includes(c.kind);
const kindsFor=t=>t.kind==='video'?['video','image']:t.kind==='text'?['text','sticker']:['audio'];
const trackClips=tid=>P.clips.filter(c=>c.track===tid).sort((a,b)=>a.start-b.start);

/* ---------- history ---------- */
const H={u:[],r:[]};
function snap(){H.u.push(JSON.stringify(P));if(H.u.length>150)H.u.shift();H.r.length=0;updHistBtns()}
function undo(){if(!H.u.length){toast('Nothing to undo');return}H.r.push(JSON.stringify(P));P=JSON.parse(H.u.pop());afterProjectLoad();changed();toast('Undone')}
function redo(){if(!H.r.length){toast('Nothing to redo');return}H.u.push(JSON.stringify(P));P=JSON.parse(H.r.pop());afterProjectLoad();changed();toast('Redone')}
function updHistBtns(){const u=$('#bUndo'),r=$('#bRedo'),z=$('#bReset');if(u)u.disabled=!H.u.length;if(r)r.disabled=!H.r.length;if(z)z.disabled=!H.u.length}
let _saveT=null;
function changed(o={}){S.dirty=true;for(const id of [...S.sel])if(!clipById(id))S.sel.delete(id);
 if(typeof drawTimeline==='function')drawTimeline();if(o.insp!==false&&typeof renderInsp==='function')renderInsp();
 updHistBtns();clearTimeout(_saveT);_saveT=setTimeout(autosave,700);if(typeof updEmpty==='function')updEmpty();if(S.playing&&typeof aeResched==='function')aeResched()}
function afterProjectLoad(){const a=ASPECTS[P.aspect]||[P.w,P.h];if(!P.w){P.w=a[0];P.h=a[1]}
 $('#pname').value=P.name;$('#selAspect').value=P.aspect;if(typeof resizeStage==='function')resizeStage();if(typeof renderHeads==='function')renderHeads()}

/* ---------- storage: IndexedDB (media blobs, LUTs, project) with localStorage fallback ---------- */
const DB={db:null,async open(){if(this.db)return this.db;try{this.db=await new Promise((res,rej)=>{const r=indexedDB.open('cinematic-studio',2);
 r.onupgradeneeded=()=>{const d=r.result;if(!d.objectStoreNames.contains('media'))d.createObjectStore('media',{keyPath:'id'});if(!d.objectStoreNames.contains('kv'))d.createObjectStore('kv')};
 r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)})}catch(e){this.db=null}return this.db},
 async tx(store,mode,fn){const d=await this.open();if(!d)return null;return new Promise(res=>{try{const t=d.transaction(store,mode),s=t.objectStore(store);const rq=fn(s);
  t.oncomplete=()=>res(rq&&rq.result);t.onerror=()=>res(null);t.onabort=()=>res(null)}catch(e){res(null)}})},
 put(store,v,k){return this.tx(store,'readwrite',s=>k===undefined?s.put(v):s.put(v,k))},
 get(store,k){return this.tx(store,'readonly',s=>s.get(k))},
 all(store){return this.tx(store,'readonly',s=>s.getAll())},
 del(store,k){return this.tx(store,'readwrite',s=>s.delete(k))}};
async function autosave(){const json=JSON.stringify(P);let ok=await DB.put('kv',json,'project');if(!ok)ok=lsSet('cs-project',json);
 const el=$('#saved');if(el)el.textContent=ok?'Autosaved '+new Date().toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}):'Autosave unavailable in this browser'}
function mediaMeta(m){const o={};for(const k of ['id','name','type','mime','size','dur','w','h','fps','thumbs','thumb','fav','bin','analysis','note','wave','raf','profileHint','hasAudio','scene'])o[k]=m[k];if(o.wave)o.wave=Array.from(o.wave);return o}
async function persistMedia(m){if(m.size>1.5e9){m.note=(m.note?m.note+' · ':'')+'Too large to keep between sessions';return}await DB.put('media',{id:m.id,meta:mediaMeta(m),blob:m.blob})}
async function restoreSession(){let json=await DB.get('kv','project');if(!json)json=lsGet('cs-project',null)&&localStorage.getItem('cs-project');if(!json)return false;
 let p;try{p=JSON.parse(json)}catch(e){return false}if(!p||!p.clips)return false;
 const rows=await DB.all('media')||[];for(const r of rows){if(!r||!r.blob)continue;const m=Object.assign({},r.meta,{blob:r.blob,url:URL.createObjectURL(r.blob)});if(m.wave)m.wave=Float32Array.from(m.wave);M[m.id]=m;
  if(m.type==='image')loadImg(m);else if(m.size<8e8)decodeAudio(m.blob).then(b=>{if(b){m.buf=b;for(const c of P.clips)if(c.media===m.id&&typeof dropEl==='function')dropEl(c.id)}});}
 const luts=await DB.get('kv','luts');if(luts)for(const k in luts)LUTS[k]={name:luts[k].name,size:luts[k].size,data:Float32Array.from(luts[k].data)};
 P=p;afterProjectLoad();return true}
async function saveLuts(){const o={};for(const k in LUTS)o[k]={name:LUTS[k].name,size:LUTS[k].size,data:Array.from(LUTS[k].data)};await DB.put('kv',o,'luts')}

/* ---------- learning progress ---------- */
const STAGES=[['import','Import media'],['arrange','Arrange clips on the timeline'],['trim','Cut & trim'],['music','Add music'],['transition','Add a transition'],['title','Add a title'],['color','Colour grade'],['export','Export']];
let LEARN=lsGet('cs-learn',{});
const listeners=[];
function emit(ev,d){if(STAGES.some(s=>s[0]===ev)&&!LEARN[ev]){LEARN[ev]=Date.now();lsSet('cs-learn',LEARN);renderLearn();
  const s=STAGES.find(s=>s[0]===ev);if(S.mode==='beginner')toast(`Nice — “${s[1]}” complete. ${nextStageHint()}`,4200)}
 for(const f of listeners)try{f(ev,d)}catch(e){}}
function nextStageHint(){const n=STAGES.find(s=>!LEARN[s[0]]);return n?`Next: ${n[1]}.`:'You have completed the full editing path!'}
function renderLearn(){const el=$('#learn');if(!el)return;const cur=STAGES.findIndex(s=>!LEARN[s[0]]);
 el.innerHTML=STAGES.map((s,i)=>`<i class="${LEARN[s[0]]?'done':i===cur?'cur':''}" title="${esc(s[1])}"></i>`).join('');
 $('#learnLbl').textContent=cur<0?'Editing path complete':`Step ${cur+1}/8 · ${STAGES[cur][1]}`}

/* ---------- UI helpers ---------- */
let _toastT;
function toast(msg,ms=2600,action){const t=$('#toast');t.innerHTML='';const s=document.createElement('span');s.textContent=msg;t.appendChild(s);
 if(action){const b=document.createElement('button');b.textContent=action.label;b.onclick=()=>{action.fn();t.classList.remove('show')};t.appendChild(b)}
 t.classList.add('show');clearTimeout(_toastT);_toastT=setTimeout(()=>t.classList.remove('show'),ms)}
function openModal(title,html,foot='',wide=true){$('#mTitle').textContent=title;$('#mBody').innerHTML=html;$('#mFoot').innerHTML=foot;$('#mFoot').style.display=foot?'flex':'none';
 $('#mbox').classList.toggle('sm',!wide);$('#modal').classList.add('open');S.modalOpen=true}
function closeModal(){$('#modal').classList.remove('open');S.modalOpen=false;if(S.onModalClose){const f=S.onModalClose;S.onModalClose=null;f()}}
function highlight(sel){const el=typeof sel==='string'?$(sel):sel;if(!el)return;el.scrollIntoView({block:'nearest',behavior:'smooth'});el.classList.remove('hl');void el.offsetWidth;el.classList.add('hl');setTimeout(()=>el.classList.remove('hl'),3800)}

/* ---------- media import ---------- */
const EXT_TYPE={mp4:'video',mov:'video',mkv:'video',avi:'video',m4v:'video',webm:'video',mts:'video',wav:'audio',mp3:'audio',m4a:'audio',aac:'audio',flac:'audio',ogg:'audio',jpg:'image',jpeg:'image',png:'image',tif:'image',tiff:'image',raf:'image',webp:'image',heic:'image',gif:'image'};
async function importFiles(files){files=[...files];if(!files.length)return;let n=0;const photos=[],fails=[],ok=[];
 for(const f of files){toast(`Importing ${f.name}…`,8000);try{const m=await addMediaFile(f);if(m){n++;ok.push(m);if(m.type==='image')photos.push(m)}}catch(e){fails.push([f,e])}}
 renderLib();if(n){emit('import');if(!S.replaceTarget&&autoAddOn())autoPlace(ok);else toast(`Imported ${n} file${n>1?'s':''}. Press + on a thumbnail (or drag it) to put it on the timeline.`,4200)}
 if(S.replaceTarget&&ok.length){const c=clipById(S.replaceTarget),m=ok[0];S.replaceTarget=null;if(c&&((m.type==='audio')===(c.kind==='audio'))){snap();c.media=m.id;c.kind=m.type==='audio'?'audio':m.type==='image'?'image':'video';c.name=m.name;if(m.type!=='image')c.in=clamp(c.in,0,Math.max(0,m.dur-srcSpan(c)));if(typeof dropEl==='function')dropEl(c.id);changed();toast('Clip replaced — its position, length and edits are kept.')}}
 if(fails.length)importHelp(fails);
if(!autoAddOn()){ const odd=photos.filter(m=>Math.abs(m.w/m.h-P.w/P.h)>.02);if(odd.length&&S.mode==='beginner'&&!fails.length)setTimeout(()=>framingHint(odd[0]),600)}}
function importHelp(fails){const vid=fails.some(([f])=>/\.(mov|mp4|mkv|avi|mts|m4v|hevc)$/i.test(f.name)||/^video/.test(f.type));
 openModal(`${fails.length} file${fails.length>1?'s':''} couldn’t be opened`,`<ul class="small">${fails.map(([f,e])=>`<li><b>${esc(f.name)}</b> — ${esc(e.message)}</li>`).join('')}</ul>
 ${vid?`<div class="card2" style="margin-top:10px"><b>Shooting on the Fujifilm X-M5?</b><p class="small">Its highest-quality modes record <b>H.265 (HEVC) 10-bit 4:2:2</b>. Web browsers can’t decode that format (it needs a native editor like DaVinci Resolve). Your file is fine — the browser just can’t read it. Easy fixes:</p>
 <ol class="small"><li><b>For clips you’ll edit here:</b> in the camera’s movie settings choose <b>H.264</b> (8-bit 4:2:0) — same resolution and frame rate.</li><li><b>Convert existing clips</b> with the free HandBrake app: preset “Production Standard” or “Fast 2160p60 4K” → H.264 MP4, keep the same frame rate. Then import the converted file.</li><li>On a Mac, Safari can often play 10-bit HEVC 4:2:0 files.</li></ol></div>`:''}
 <p class="small muted">Photos: JPEG, PNG and Fujifilm RAF work. TIFF and HEIC usually need converting to JPEG first.</p>`,'<button class="pri" id="cfNo">OK</button>',false)}
function framingHint(m){toast(`“${m.name}” is ${m.w}×${m.h}, a different shape from your ${P.aspect} video. It will be shown whole with bars (never cropped). Choose “Fill frame” or Ken Burns in the inspector if you prefer.`,7000)}
async function rafPreview(file){const buf=await file.slice(0,100).arrayBuffer();const dv=new DataView(buf);const sig=new TextDecoder().decode(new Uint8Array(buf,0,15));
 if(!sig.startsWith('FUJIFILM'))throw new Error('Not a Fujifilm RAF file');const off=dv.getUint32(84),len=dv.getUint32(88);
 const jb=file.slice(off,off+len,'image/jpeg');const h=new Uint8Array(await jb.slice(0,2).arrayBuffer());if(h[0]!==0xFF||h[1]!==0xD8)throw new Error('No embedded JPEG found in RAF');return jb}
function probeVideo(url){return new Promise((res,rej)=>{const v=document.createElement('video');v.preload='metadata';v.muted=true;v.playsInline=true;let done=false;
 const to=setTimeout(()=>{if(!done){done=true;rej(new Error('This browser can’t decode this video codec (try MP4 H.264, or HEVC on hardware that supports it)'))}},20000);
 v.onloadedmetadata=()=>{if(done)return;done=true;clearTimeout(to);res(v)};v.onerror=()=>{if(done)return;done=true;clearTimeout(to);rej(new Error('Unsupported video codec/container in this browser (AVI, some MKV and 10-bit H.265 files may need converting)'))};v.src=url})}
async function grabFrames(url,times,tw=192){const v=await probeVideo(url);const th=Math.round(tw*v.videoHeight/Math.max(1,v.videoWidth))||108;const c=document.createElement('canvas');c.width=tw;c.height=th;const x=c.getContext('2d');const out=[];
 for(const t of times){await seekEl(v,Math.min(t,Math.max(0,v.duration-.05)));x.drawImage(v,0,0,tw,th);out.push(c.toDataURL('image/jpeg',.7))}v.removeAttribute('src');v.load();return out}
function seekEl(el,t){return new Promise(res=>{if(Math.abs(el.currentTime-t)<.001&&el.readyState>=2){res();return}let d=false;const f=()=>{if(d)return;d=true;el.removeEventListener('seeked',f);res()};el.addEventListener('seeked',f);setTimeout(f,3000);el.currentTime=t})}
function loadImg(m){return new Promise((res,rej)=>{const im=new Image();im.decoding='async';im.onload=()=>{m.el=im;m.w=im.naturalWidth;m.h=im.naturalHeight;res(im)};im.onerror=()=>rej(new Error('This browser can’t decode this image (TIFF/HEIC usually need converting to JPEG or PNG; Safari can open TIFF)'));im.src=m.url})}
let _decCtx=null;
async function decodeAudio(blob){try{_decCtx=_decCtx||new OfflineAudioContext(2,44100,44100);const ab=await blob.arrayBuffer();return await _decCtx.decodeAudioData(ab)}catch(e){return null}}
function peaksFrom(buf,perSec=100){const ch=buf.getChannelData(0),ch2=buf.numberOfChannels>1?buf.getChannelData(1):null;const step=Math.max(1,Math.floor(buf.sampleRate/perSec));const n=Math.ceil(ch.length/step);const out=new Float32Array(n);
 for(let i=0;i<n;i++){let mx=0;const e=Math.min(ch.length,(i+1)*step);for(let j=i*step;j<e;j+=4){const v=Math.abs(ch2?(ch[j]+ch2[j])*.5:ch[j]);if(v>mx)mx=v}out[i]=mx}return out}
async function addMediaFile(file,opt={}){const ext=(file.name.split('.').pop()||'').toLowerCase();let type=(file.type||'').split('/')[0];let blob=file,note='';
 if(!['video','audio','image'].includes(type))type=EXT_TYPE[ext]||'';if(!type)throw new Error('Unknown file type');
 if(ext==='raf'){blob=await rafPreview(file);type='image';note='Fujifilm RAF — using the embedded full JPEG preview (RAW demosaicing isn’t possible in a browser)'}
 const m={id:uid(),name:file.name,type,mime:blob.type||file.type,size:file.size,blob,url:URL.createObjectURL(blob),fav:false,bin:S.bin!=='All'&&S.bin!=='Favourites'?S.bin:'All',note,raf:ext==='raf',fileDate:file.lastModified};
 if(type==='video'){const v=await probeVideo(m.url);m.dur=v.duration;m.w=v.videoWidth;m.h=v.videoHeight;v.removeAttribute('src');v.load();
  const n=6;m.thumbs=await grabFrames(m.url,Array.from({length:n},(_,i)=>m.dur*(i+.5)/n)).catch(()=>[]);m.thumb=m.thumbs[1]||m.thumbs[0];
  if(/fuji|dscf|_?xm5/i.test(file.name))m.profileHint='Fujifilm clip — if you shot in F-Log/F-Log2, choose that camera profile in Colour › Camera profile. Nothing is converted automatically.';
  const ab=file.size<8e8?await decodeAudio(blob):null;if(ab){m.wave=peaksFrom(ab);m.buf=ab;m.hasAudio=true}else m.hasAudio=file.size>=8e8}
 else if(type==='image'){await loadImg(m);const c=document.createElement('canvas');const tw=240;c.width=tw;c.height=Math.round(tw*m.h/m.w);c.getContext('2d').drawImage(m.el,0,0,c.width,c.height);m.thumb=c.toDataURL('image/jpeg',.75);m.dur=0}
 else{const ab=await decodeAudio(blob);if(!ab)throw new Error('This audio format can’t be decoded here');m.dur=ab.duration;m.buf=ab;m.wave=peaksFrom(ab)}
 if(opt.name)m.name=opt.name;M[m.id]=m;persistMedia(m);return m}
function mediaList(){return Object.values(M)}
