'use strict';
/* ================= INIT ================= */
async function init(){R.cv=$('#cv');R.ctx=R.cv.getContext('2d');TL.c=$('#tlc');TL.r=$('#ruler');GLR.init();S.bins=lsGet('cs-bins',['All','Favourites']);const md=lsGet('cs-mode','beginner');
 bindAll();renderRail();renderEbar();renderLearn();renderHeads();resizeStage();renderLib();renderInsp();updHistBtns();updEmpty();requestAnimationFrame(loop);if(md==='pro')setMode('pro');
 const restored=await restoreSession().catch(()=>false);if(restored){renderLib();changed();zoomFit();toast('Welcome back — your last session was recovered.',3500)}
 if(!GLR.ok)toast('WebGL isn’t available, so colour grading uses a simplified preview.',6000);
 try{if(window.claude&&window.claude.use){window.claude.use('downloads').then(d=>{DL=d}).catch(()=>{});window.claude.use('sample').then(s=>{SAMPLE=s;if(s)$('#aiMode').textContent='Claude + coach'}).catch(()=>{})}}catch(e){}
 if(!lsGet('cs-onboarded',false)&&!restored){lsSet('cs-onboarded',true);openModal('Welcome to Cinematic Studio',`<p style="font-size:15px">This editor teaches you as you go. Three ways to start:</p><div class="style-grid" style="margin-top:12px">
  <button class="tile" data-ob="tour" style="border-color:var(--acc)"><b>Guide me step by step</b><span class="small muted">A short walkthrough: import, cut, transition, title, music, export. It waits for you at each step.</span></button>
  <button class="tile" data-ob="sample"><b>Practice with a sample</b><span class="small muted">Six landscape photos and a music track, already edited. Play it, then change anything.</span></button>
  <button class="tile" data-ob="import"><b>Import my footage</b><span class="small muted">Your Fujifilm videos and photos. Files stay on your computer, untouched.</span></button>
  <button class="tile" data-ob="wizard"><b>Create a cinematic edit</b><span class="small muted">A guided workflow that builds a first cut from your media and music.</span></button>
  <button class="tile" data-ob="academy"><b>Learn the basics first</b><span class="small muted">Two-minute lessons with practice exercises.</span></button></div>
  <p class="small muted" style="margin-top:12px">Tip: hover anything for an explanation, click <b>?</b> for a full guide, and use the <b>Assistant</b> to ask questions. Switch to <b>Professional</b> mode any time — your edit stays the same.</p>`,'',true);
  $('#mBody').addEventListener('click',e=>{const b=e.target.closest('[data-ob]');if(!b)return;const a=b.dataset.ob;closeModal();if(a==='sample')loadSample();if(a==='import')$('#fileIn').click();if(a==='wizard')openWizard();if(a==='academy')openAcademy('interface');if(a==='tour')startTour(0)})}}
init();
