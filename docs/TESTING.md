# End-to-end test: the 17 scenarios

`tests/scenarios17.py` runs the editor in headless Chrome (software WebGL) with real media:

- 1080p H.264/AAC clips
- a 6240×4160 (26 MP) photo and a 2000×3000 portrait
- a 151 MB 40-second 4K video
- a 120 BPM music track
- a sync clip with a single white flash frame and a 1 kHz beep, both at exactly 2.0 s

The exported files are checked with `ffprobe`/`ffmpeg`. `tests/trans_all.py` renders all 116 transitions at three points each and makes a contact sheet.

Last run: 10 Dec 2026, 17/17 passed.

| # | Scenario | Result |
|---|---|---|
| 1 | Import multiple images and videos | 7 files imported at native resolution |
| 2 | Clips on several tracks | Main video, overlay video (the 4K file as picture-in-picture), title, music |
| 3 | Different transitions at several boundaries | Lens blur, whip pan and ink on three different cuts; each mid-transition frame differs from the clean frame |
| 4 | Two or more transitions in one session | 3 kinds at once |
| 5 | Individual durations | 1.2 s, 0.4 s and 0.8 s held independently |
| 6 | Several effects on one clip | Glow, vignette and grain stack plus built-in VHS; output changes when the stack is bypassed |
| 7 | Auto Cinematic | 5 clips analysed, then grade, look, motion and transitions applied |
| 8 | Beat sync | 120 BPM detected; every cut lands within 12 ms of a beat |
| 9 | Change timeline duration | 20 s → 15 s; undo restores 20 s |
| 10 | Ripple vs overwrite | Overwrite: nothing moves. Ripple: preview dialog, then the outgoing clip is trimmed and later clips shift. Clip count unchanged, so nothing is deleted |
| 11 | Preview the whole project | Played 9 s with no errors |
| 12 | Export 1080p and 4K | 1920×1080 H.264 at about 10 Mb/s and 3840×2160 H.264 at about 38 Mb/s, both with audio; both decode cleanly |
| 13 | Source vs output quality | Photos and videos are rendered from the original files at the export resolution (the 6240 px photo is sampled from full resolution, with aspect ratio kept and no crop). 1080p vs 4K-downscaled SSIM is 0.955; the gap comes from the random grain/VHS layers in the test, which differ between renders |
| 14 | Audio sync | Flash frame at 9.000 s. Beep onset at 9.039 s, against 2.020 s in the source file itself, so the export adds about 18 ms, under one frame (33 ms) |
| 15 | Undo / redo | 3 mixed edits undone to a byte-identical project, then redone byte-identically |
| 16 | Large media | The 26 MP photo and 151 MB 4K video import, play and export |
| 17 | Keyboard shortcuts | S, Ctrl+Z, Ctrl+Shift+Z, →, M, T, Shift+A, Space and ? all work |

Bug found and fixed during this run: a clip with malformed transform values could stop an export. `evalTf` now falls back to safe defaults.

Exporting in this headless test uses software rendering: about 4 minutes for 9 s at 1080p and about 12 minutes at 4K. With a normal GPU and hardware encoding, Chrome is many times faster.
