import asyncio, sys, base64
from playwright.async_api import async_playwright
ARGS=["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--autoplay-policy=no-user-gesture-required"]
PORT=sys.argv[1] if len(sys.argv)>1 else "8770"
JS=r"""
async()=>{
 const W=480,H=270; const mk=(c1,c2,txt)=>{const c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d');const g=x.createLinearGradient(0,0,W,H);g.addColorStop(0,c1);g.addColorStop(1,c2);x.fillStyle=g;x.fillRect(0,0,W,H);x.fillStyle='#fff';x.beginPath();x.arc(W*.65,H*.4,50,0,7);x.fill();x.font='bold 60px sans-serif';x.fillText(txt,30,H-30);return c};
 const A=mk('#c33','#320','A'),B=mk('#36c','#023','B');
 const sv=R.cv,sp=R.pool,spi=R.pi;const cv=document.createElement('canvas');cv.width=W;cv.height=H;R.cv=cv;R.pool=[];
 const ctx=cv.getContext('2d',{willReadFrequently:true});const res={};const sheet=document.createElement('canvas');const keys=Object.keys(TRANS);const cols=12,tw=120,th=68;
 sheet.width=cols*tw*3;sheet.height=Math.ceil(keys.length/cols)*(th+14);const sx=sheet.getContext('2d');sx.fillStyle='#111';sx.fillRect(0,0,sheet.width,sheet.height);sx.font='10px sans-serif';
 const diff=(a,b)=>{let s=0;for(let i=0;i<a.length;i+=16)s+=Math.abs(a[i]-b[i]);return s/(a.length/16)};
 const ad=(()=>{ctx.drawImage(A,0,0);return ctx.getImageData(0,0,W,H).data})(),bd=(()=>{ctx.drawImage(B,0,0);return ctx.getImageData(0,0,W,H).data})();
 const errs=[];const ow=console.warn;console.warn=(...a)=>errs.push(a.map(String).join(' '));
 keys.forEach((k,i)=>{const r=[];[.3,.5,.7].forEach((p,j)=>{R.pi=0;ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;ctx.filter='none';ctx.globalCompositeOperation='source-over';ctx.fillStyle='#000';ctx.fillRect(0,0,W,H);ctx.save();runTrans(ctx,A,B,p,{type:k,dur:1,int:1,dir:'left'},null);ctx.restore();const d=ctx.getImageData(0,0,W,H).data;r.push([diff(d,ad),diff(d,bd)]);
  const col=i%cols,row=Math.floor(i/cols);sx.drawImage(cv,(col*3+j)*tw,row*(th+14),tw,th)});
  const col=i%cols,row=Math.floor(i/cols);sx.fillStyle='#ddd';sx.fillText(k,col*3*tw+2,row*(th+14)+th+11);
  // "renders" = at mid it's not identical to A at .3 & .7 frames equal (i.e. something happens)
  const changed=r.some(([da,db])=>da>2)&&r.some(([da,db])=>db>2)||r.some(([da,db])=>da>2&&db>2);res[k]={r:r.map(v=>v.map(n=>Math.round(n))),ok:changed}});
 console.warn=ow;R.cv=sv;R.pool=sp;R.pi=spi;
 return {n:keys.length,bad:Object.entries(res).filter(([k,v])=>!v.ok).map(([k,v])=>k+JSON.stringify(v.r)),errs:errs.slice(0,20),gl:!!TGL.init(),sheet:sheet.toDataURL('image/jpeg',.85)}}
"""
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path="/usr/bin/google-chrome",args=ARGS)
        pg=await b.new_page(viewport={"width":1440,"height":900});errs=[]
        pg.on("pageerror",lambda e:errs.append("PE "+str(e)[:300]))
        pg.on("console",lambda m:errs.append(m.type+": "+m.text[:200]) if m.type=="error" and "Failed to load" not in m.text else None)
        await pg.goto(f"http://localhost:{PORT}/index.html");await pg.wait_for_timeout(2000)
        r=await pg.evaluate(JS)
        open("/home/claude/cstudio/test/trans_sheet.jpg","wb").write(base64.b64decode(r.pop("sheet").split(",")[1]))
        print(r);print("PAGE ERRS",errs[:10]);await b.close()
asyncio.run(main())
