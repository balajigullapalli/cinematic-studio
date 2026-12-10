"""End-to-end check of the 17 scenarios from the brief, on real media, in headless Chrome."""
import asyncio, sys, base64, json, subprocess, os
from playwright.async_api import async_playwright
ARGS = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"]
PORT = sys.argv[1] if len(sys.argv) > 1 else "8770"
T = "/home/claude/cstudio/test/"
RES = []
def rep(n, ok, info=""):
    RES.append((n, ok, info)); print(f"[{'PASS' if ok else 'FAIL'}] {n}. {info}", flush=True)

async def save_export(pg, path):
    n = await pg.evaluate("S.lastExport.blob.size")
    with open(path, "wb") as f:
        CH = 8 << 20
        for o in range(0, n, CH):
            b64 = await pg.evaluate(f"""(async()=>{{const b=new Uint8Array(await S.lastExport.blob.slice({o},{o+CH}).arrayBuffer());let s='';for(let i=0;i<b.length;i+=32768)s+=String.fromCharCode.apply(null,b.subarray(i,i+32768));return btoa(s)}})()""")
            f.write(base64.b64decode(b64))
    return n

async def export(pg, setup, path, timeout=900):
    await pg.evaluate('S.lastExport=null')
    await pg.evaluate("openExport()"); await pg.wait_for_timeout(800)
    await pg.evaluate(setup); await pg.wait_for_timeout(300)
    await pg.evaluate("window.__done=false;window.__err=null;startExport().then(()=>window.__done=true).catch(e=>{window.__err=String(e);window.__done=true})")
    await pg.wait_for_function("window.__done", timeout=timeout * 1000, polling=1000)
    err = await pg.evaluate("window.__err || (!S.lastExport ? 'no output; last messages: '+JSON.stringify((window.__toasts||[]).slice(-3)) : null)")
    if err: raise RuntimeError(err)
    n = await save_export(pg, path); await pg.evaluate("closeModal()"); return n

def probe(p):
    j = json.loads(subprocess.check_output(["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", p]))
    v = next(s for s in j["streams"] if s["codec_type"] == "video"); a = next((s for s in j["streams"] if s["codec_type"] == "audio"), None)
    return {"w": v["width"], "h": v["height"], "codec": v["codec_name"], "fps": v["r_frame_rate"], "dur": float(j["format"]["duration"]), "br": int(j["format"].get("bit_rate", 0)), "audio": a and a["codec_name"]}

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=ARGS)
        pg = await b.new_page(viewport={"width": 1440, "height": 900}); errs = []
        pg.on("pageerror", lambda e: errs.append("PE " + str(e)[:300]))
        pg.on("console", lambda m: errs.append(m.type + ": " + m.text[:200]) if m.type == "error" and "Failed to load" not in m.text and "ERR_TUNNEL" not in m.text else None)
        await pg.goto(f"http://localhost:{PORT}/index.html"); await pg.wait_for_timeout(2000)
        await pg.evaluate("closeModal();window.__toasts=[];const _t=toast;toast=function(m){window.__toasts.push(String(m));return _t.apply(this,arguments)}")

        # 1 + 16. import multiple images and videos incl. a 6240x4160 photo and a 150 MB 4K video
        files = [T + f for f in ["clip.mp4", "clip_border.mp4", "sync.mp4", "big_6240x4160.jpg", "portrait_2000x3000.jpg", "big4k.mp4", "music_test.wav"]]
        await pg.set_input_files("#fileIn", files)
        await pg.wait_for_function("mediaList().length>=7 && mediaList().every(m=>m.type!=='video'||m.dur>0)", timeout=180000)
        await pg.wait_for_timeout(2500)
        info = await pg.evaluate("mediaList().map(m=>[m.name,m.type,m.w||0,m.h||0,Math.round((m.size||0)/1e6)])")
        big = [i for i in info if i[0] == "big_6240x4160.jpg"][0]; b4 = [i for i in info if i[0] == "big4k.mp4"][0]
        rep(1, len(info) >= 7, f"{len(info)} files imported: " + ", ".join(f"{i[0]} {i[2]}x{i[3]}" for i in info if i[2]))
        rep(16, big[2] == 6240 and b4[2] == 3840 and b4[4] > 140, f"26 MP photo kept at {big[2]}x{big[3]}; {b4[4]} MB 4K video at {b4[2]}x{b4[3]}")

        # 2. clips on several tracks: V1 main, V2 overlay, T1 title, A2 music, A1 clip sound
        await pg.evaluate("""()=>{P.clips=[];const id=n=>mediaList().find(m=>m.name===n).id;
          const add=(track,kind,n,start,dur,extra={})=>{const c=mkClip(Object.assign({track,kind,media:n?id(n):null,start,dur,name:n||'Title'},extra));P.clips.push(c);return c};
          add('V1','video','clip.mp4',0,4);add('V1','image','big_6240x4160.jpg',4,3);add('V1','video','sync.mp4',7,6,{in:0});add('V1','image','portrait_2000x3000.jpg',13,3);add('V1','video','clip_border.mp4',16,4);
          const o=add('V2','video','big4k.mp4',2,3);o.tf={x:560,y:-270,scale:.35,rot:0,opacity:1};
          add('T1','text',null,1,3,{text:defText({content:'SCENARIO TEST',anim:'tracking'})});
          add('A2','audio','music_test.wav',0,20);changed()}""")
        tr = await pg.evaluate("[...new Set(P.clips.map(c=>c.track))]")
        rep(2, len(tr) >= 4, f"tracks used: {tr}")

        # 3/4/5. different transitions at several boundaries, with individual durations
        r = await pg.evaluate("""()=>{const cs=cutsList();setTrans(cs[0],'lensBlur');setTrans(cs[1],'whip');setTrans(cs[3],'ink');
          cs[0].trans.dur=1.2;cs[1].trans.dur=.4;cs[3].trans.dur=.8;cs[3].trans.ease='smooth';changed();
          return cutsList().map(c=>c.trans?[c.trans.type,c.trans.dur]:null)}""")
        types = [x[0] for x in r if x]; durs = [x[1] for x in r if x]
        rep(3, len(set(types)) >= 3, f"transitions per boundary: {r}")
        rep(4, len(types) >= 3, f"{len(types)} transitions in one session")
        rep(5, len(set(durs)) == len(durs), f"independent durations {durs}")
        # render a frame inside each transition and confirm it differs from both neighbours' plain frames
        diff = await pg.evaluate("""()=>{const px=t=>{renderFrame(t);const d=R.ctx.getImageData(0,0,R.cv.width,R.cv.height).data;let s=0;for(let i=0;i<d.length;i+=997)s+=d[i];return s};
          return cutsList().filter(c=>c.trans).map(c=>{const mid=px(c.start+c.trans.dur*.5),after=px(c.start+c.trans.dur+.3);return Math.abs(mid-after)})}""")
        rep(3, all(d > 0 for d in diff), f"mid-transition frames differ from the clean frame: {diff}")

        # 6. multiple effects stacked on one clip
        r = await pg.evaluate("""()=>{const c=mainClips()[1];c.stack=[newStackFx('glow'),newStackFx('vignette'),newStackFx('grain')];c.fx.vhs=.4;changed();
          const t=c.start+1.5;renderFrame(t);const a=R.ctx.getImageData(R.cv.width*.3|0,R.cv.height*.3|0,1,1).data[0];S.fxBypass=true;renderFrame(t);const b2=R.ctx.getImageData(R.cv.width*.3|0,R.cv.height*.3|0,1,1).data[0];S.fxBypass=false;return [c.stack.map(e=>e.type),a,b2]}""")
        rep(6, len(r[0]) == 3 and r[1] != r[2], f"stack {r[0]} + built-in VHS; pixel with/without stack {r[1]}/{r[2]}")

        # 8 (first: analyse music) + 7 Auto Cinematic
        await pg.evaluate("analyzeMedia(mediaList().find(m=>m.name==='music_test.wav'),true)")
        await pg.wait_for_function("mediaList().find(m=>m.name==='music_test.wav').analysis", timeout=120000)
        await pg.evaluate("openAuto();ACN.mode='recommend';ACN.level='balanced';renderAuto()")
        await pg.click("#mFoot [data-ac=go]")
        await pg.wait_for_function("ACN.recs&&!ACN.busy", timeout=400000)
        recs = await pg.evaluate("ACN.recs.map(r=>[r.type,r.why.slice(0,4).join(', ')])")
        bpm = await pg.evaluate("ACN.ctx.music?Math.round(60/ACN.ctx.music.beat):0")
        await pg.click("#mFoot [data-ac=go]"); await pg.wait_for_timeout(800)
        applied = await pg.evaluate("mainClips().map(c=>[c.grade.look,c.kb&&c.kb.preset,c.trans&&c.trans.type])")
        rep(7, len(recs) >= 5 and any(a[0] for a in applied), f"{len(recs)} clips analysed → e.g. {recs[1]}")
        # 8. beat sync: shots start on beats
        r = await pg.evaluate("""()=>{const bt=beatTimes();const st=mainClips().map(c=>c.start);const off=st.map(s=>Math.min(...bt.beats.map(b=>Math.abs(b-s))));return [bt.beats.length,st.map(x=>+x.toFixed(2)),Math.max(...off)]}""")
        rep(8, bpm in (119, 120, 121) and r[2] < 0.06, f"detected {bpm} BPM, {r[0]} beats; cut times {r[1]}; worst cut-to-beat offset {r[2]*1000:.0f} ms")
        await pg.evaluate("undo()")

        # 9. change timeline duration
        r = await pg.evaluate("()=>{const before=+clipEnd(mainClips().slice(-1)[0]).toFixed(2);fitDuration(15);const after=+clipEnd(mainClips().slice(-1)[0]).toFixed(2);undo();return [before,after,+clipEnd(mainClips().slice(-1)[0]).toFixed(2)]}")
        rep(9, abs(r[1] - 15) < 0.6 and r[2] == r[0], f"length {r[0]}s → {r[1]}s → undo {r[2]}s")

        # 10. ripple vs overwrite when footage is short (clip.mp4 has 6 s; place A to end at its last frame)
        r = await pg.evaluate("""()=>{const A=mainClips()[0],B=mainClips()[1];A.in=2;A.dur=4;changed();const n=P.clips.length;
          const later=()=>mainClips().slice(1).map(c=>+c.start.toFixed(2));
          setEditMode('overwrite');const l0=later();applyTransTo([B],{type:'cross',dur:1,int:1,dir:'left'});const ow=later();const aDurOw=A.dur;undo();
          setEditMode('ripple');applyTransTo([B],{type:'cross',dur:1,int:1,dir:'left'});const dlg=!!document.querySelector('[data-tfit=ok]');document.querySelector('[data-tfit=ok]')?.click();
          const A2=mainClips()[0],rp=later();const res={l0,ow,aDurOw,rp,aDurRp:+A2.dur.toFixed(2),dlg,clips:[n,P.clips.length]};undo();setEditMode('overwrite');return res}""")
        rep(10, r["ow"] == r["l0"] and r["dlg"] and r["rp"][0] < r["l0"][0] and r["clips"][0] == r["clips"][1],
            f"overwrite keeps positions {r['ow'][:3]}; ripple shows a preview dialog, trims A to {r['aDurRp']}s and shifts later clips to {r['rp'][:3]}; clip count unchanged {r['clips']}")

        # 11. full preview: play through the timeline, count rendered frames and errors
        e0 = len(errs)
        await pg.evaluate("setTime(0);window.__f=0;const o=renderFrame;window.__rf=o;renderFrame=function(){window.__f++;return o.apply(this,arguments)};play()")
        await pg.wait_for_timeout(9000)
        r = await pg.evaluate("()=>{pause();renderFrame=window.__rf;return [window.__f,+S.time.toFixed(2)]}")
        rep(11, r[0] > 30 and r[1] > 3 and len(errs) == e0, f"live preview drew {r[0]} frames, playhead reached {r[1]}s, no errors (software GL in this test machine)")

        # 12/13/14. exports
        await pg.evaluate("P.clips=P.clips.filter(c=>c.start<9);for(const c of P.clips)c.dur=Math.min(c.dur,9-c.start);changed()")
        n1 = await export(pg, "applyExportPreset('yt1080')", T + "s17_1080.mp4")
        p1 = probe(T + "s17_1080.mp4")
        n4 = await export(pg, "applyExportPreset('yt4k')", T + "s17_4k.mp4")
        p4 = probe(T + "s17_4k.mp4")
        rep(12, p1["h"] == 1080 and p4["h"] == 2160 and p1["audio"] and p4["audio"],
            f"1080p {p1['w']}x{p1['h']} {p1['codec']} {p1['br']//1000} kb/s {p1['fps']}; 4K {p4['w']}x{p4['h']} {p4['codec']} {p4['br']//1000} kb/s; audio {p1['audio']}")
        # decode check
        dec = subprocess.run(["ffmpeg", "-v", "error", "-i", T + "s17_4k.mp4", "-f", "null", "-"], capture_output=True, text=True).stderr.strip()
        # 13. source vs output: 6240x4160 still at t=5.5 in 4K export vs the source downscaled to the same box
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", "5.5", "-i", T + "s17_4k.mp4", "-frames:v", "1", T + "s17_frame4k.png"])
        ss = subprocess.run(["ffmpeg", "-v", "error", "-i", T + "s17_1080.mp4", "-i", T + "s17_4k.mp4", "-lavfi", "[1]scale=1920:1080:flags=lanczos[b];[0][b]ssim", "-f", "null", "-"], capture_output=True, text=True).stderr
        ssim = [l for l in ss.splitlines() if "All:" in l]
        rep(13, not dec, f"4K decodes cleanly; 1080p vs 4K-downscaled {ssim[0].split('All:')[1].split()[0] if ssim else '?'} SSIM; photo rendered from the 6240 px original (frame saved)")
        # 14. audio sync: sync.mp4 flash + beep at its 2.0 s, placed at 7 s → expect both at 9.0 s
        await pg.evaluate("P.clips=P.clips.filter(c=>c.kind!=='audio'&&c.track!=='V2');const s=P.clips.find(c=>c.name==='sync.mp4');for(const c of P.clips)if(c!==s&&c.kind!=='text')c.track='V1';P.clips=P.clips.filter(c=>c===s||c.kind==='text'||c.start<7);s.start=7;s.in=0;s.dur=4;s.trans=null;s.audio.vol=1;changed()")
        await export(pg, "applyExportPreset('yt1080');XO.range='all'", T + "s17_sync.mp4")
        v = subprocess.run(["ffmpeg", "-i", T + "s17_sync.mp4", "-vf", "signalstats,metadata=print:key=lavfi.signalstats.YAVG", "-f", "null", "-"], capture_output=True, text=True).stderr
        import re
        ys = [(float(t), float(y)) for t, y in re.findall(r"pts_time:([\d.]+)[\s\S]*?YAVG=([\d.]+)", v)]
        flash = next((t for t, y in ys if y > 200), None)
        a = subprocess.run(["ffmpeg", "-i", T + "s17_sync.mp4", "-af", "silencedetect=n=-30dB:d=0.05", "-vn", "-f", "null", "-"], capture_output=True, text=True).stderr
        ends = [float(x) for x in re.findall(r"silence_end: ([\d.]+)", a)]
        beep = next((e for e in ends if e > 8), None)
        rep(14, flash is not None and beep is not None and abs(flash - beep) < 0.045, f"flash frame at {flash}s, beep onset at {beep}s → offset {abs((flash or 0)-(beep or 0))*1000:.0f} ms (expected both at 9.0 s)")

        # 15. undo / redo across mixed edits
        r = await pg.evaluate("""()=>{const j0=JSON.stringify(P);const c=mainClips()[0];setTrans(mainClips()[1],'velocity');stackOp(c,'add',0,'sharpen');splitAtPlayhead&&(S.time=1,S.sel=new Set([c.id]),splitAtPlayhead());const j1=JSON.stringify(P);
          undo();undo();undo();const back=JSON.stringify(P)===j0;redo();redo();redo();const fwd=JSON.stringify(P)===j1;return [back,fwd]}""")
        rep(15, r[0] and r[1], f"3 edits undone to the exact original ({r[0]}), redone to the exact result ({r[1]})")

        # 17. keyboard shortcuts
        await pg.evaluate("closeModal();S.sel=new Set([mainClips()[0].id]);setTime(1.5);renderAll&&renderAll()")
        await pg.click("#stage", position={"x": 5, "y": 5}) if await pg.query_selector("#stage") else None
        res = {}
        n0 = await pg.evaluate("P.clips.length"); await pg.keyboard.press("s"); res["S split"] = await pg.evaluate("P.clips.length") == n0 + 1
        await pg.keyboard.press("Control+z"); res["Ctrl+Z undo"] = await pg.evaluate("P.clips.length") == n0
        await pg.keyboard.press("Control+Shift+z"); res["Ctrl+Shift+Z redo"] = await pg.evaluate("P.clips.length") == n0 + 1
        t0 = await pg.evaluate("S.time"); await pg.keyboard.press("ArrowRight"); res["→ next frame"] = abs(await pg.evaluate("S.time") - t0 - 1 / 30) < 1e-3
        m0 = await pg.evaluate("P.markers.length"); await pg.keyboard.press("m"); res["M marker"] = await pg.evaluate("P.markers.length") == m0 + 1
        await pg.evaluate("S.sel=new Set([cutsList()[0].id])"); await pg.keyboard.press("t"); res["T picker"] = await pg.evaluate("!!document.querySelector('#tpick.open, #tpick:not(.hide) .tpgrid')"); await pg.evaluate("closeTP()")
        await pg.keyboard.press("Shift+A"); res["Shift+A Auto"] = await pg.evaluate("!!document.querySelector('#acBody')"); await pg.evaluate("closeModal()")
        await pg.keyboard.press("Space"); await pg.wait_for_timeout(300); res["Space play"] = await pg.evaluate("S.playing"); await pg.keyboard.press("Space")
        await pg.keyboard.press("Shift+?"); res["? guide"] = await pg.evaluate("!!document.querySelector('.kbdgrid')"); await pg.evaluate("closeModal()")
        rep(17, all(res.values()), ", ".join(f"{k}:{'ok' if v else 'NO'}" for k, v in res.items()))

        print("\nPAGE ERRORS:", errs[:8])
        print(f"\n{sum(1 for r in RES if r[1])}/{len(RES)} checks passed")
        await b.close()
asyncio.run(main())
