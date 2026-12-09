'use strict';
/* MP4 muxer for WebCodecs output: H.264, HEVC and VP9 video; AAC and Opus audio. Written for Cinematic Studio, MIT. */
/* ---------- MP4 muxer: WebCodecs chunks -> .mp4 (H.264 / HEVC / VP9 video, AAC / Opus audio) ---------- */
const MP4 = (() => {
  const enc = new TextEncoder();
  const u8 = n => [n & 255];
  const u16 = n => [(n >>> 8) & 255, n & 255];
  const u24 = n => [(n >>> 16) & 255, (n >>> 8) & 255, n & 255];
  const u32 = n => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
  const u64 = n => { const hi = Math.floor(n / 4294967296), lo = n >>> 0; return [...u32(hi), ...u32(lo)]; };
  const str = s => [...enc.encode(s)];
  const MATRIX = [...u32(0x00010000), ...u32(0), ...u32(0), ...u32(0), ...u32(0x00010000), ...u32(0), ...u32(0), ...u32(0), ...u32(0x40000000)];

  function cat(parts) {
    let n = 0; for (const p of parts) n += p.length;
    const out = new Uint8Array(n); let o = 0;
    for (const p of parts) { out.set(p, o); o += p.length; }
    return out;
  }
  function box(type, ...body) {
    const parts = body.map(b => b instanceof Uint8Array ? b : new Uint8Array(b));
    const inner = cat(parts);
    return cat([new Uint8Array([...u32(inner.length + 8), ...str(type)]), inner]);
  }
  const full = (type, v, f, ...body) => box(type, [v, ...u24(f)], ...body);

  function descr(tag, bytes) { // MPEG-4 descriptor with 4-byte length
    const n = bytes.length;
    return [tag, 0x80 | ((n >> 21) & 127), 0x80 | ((n >> 14) & 127), 0x80 | ((n >> 7) & 127), n & 127, ...bytes];
  }
  function esds(asc, bitrate) {
    const dsi = descr(5, [...asc]);
    const dcd = descr(4, [0x40, 0x15, ...u24(0), ...u32(bitrate), ...u32(bitrate), ...dsi]);
    const es = descr(3, [...u16(1), 0, ...dcd, ...descr(6, [2])]);
    return full('esds', 0, 0, es);
  }

  function stts(deltas) {
    const runs = [];
    for (const d of deltas) { const l = runs[runs.length - 1]; if (l && l[1] === d) l[0]++; else runs.push([1, d]); }
    return full('stts', 0, 0, u32(runs.length), ...runs.map(r => [...u32(r[0]), ...u32(r[1])]));
  }

  class Muxer {
    constructor({ video, audio }) {
      this.v = video ? { ...video, samples: [] } : null;   // {codec,width,height,timescale,fps}
      this.a = audio ? { ...audio, samples: [] } : null;   // {codec,sampleRate,channels,bitrate}
      this.vdesc = null; this.adesc = null;
    }
    addVideoChunk(chunk, meta) {
      if (meta && meta.decoderConfig && meta.decoderConfig.description && !this.vdesc)
        this.vdesc = new Uint8Array(meta.decoderConfig.description instanceof ArrayBuffer ? meta.decoderConfig.description : meta.decoderConfig.description.buffer.slice(meta.decoderConfig.description.byteOffset, meta.decoderConfig.description.byteOffset + meta.decoderConfig.description.byteLength));
      const d = new Uint8Array(chunk.byteLength); chunk.copyTo(d);
      this.v.samples.push({ data: d, ts: chunk.timestamp, dur: chunk.duration || 0, key: chunk.type === 'key' });
    }
    addAudioChunk(chunk, meta) {
      if (meta && meta.decoderConfig && meta.decoderConfig.description && !this.adesc) {
        const ds = meta.decoderConfig.description;
        this.adesc = new Uint8Array(ds instanceof ArrayBuffer ? ds : ds.buffer.slice(ds.byteOffset, ds.byteOffset + ds.byteLength));
      }
      const d = new Uint8Array(chunk.byteLength); chunk.copyTo(d);
      this.a.samples.push({ data: d, ts: chunk.timestamp, dur: chunk.duration || 0, key: true });
    }

    videoEntry() {
      const v = this.v, c = v.codec;
      const visual = (fourcc, ...children) => box(fourcc,
        [0, 0, 0, 0, 0, 0, ...u16(1), ...u16(0), ...u16(0), ...u32(0), ...u32(0), ...u32(0),
          ...u16(v.width), ...u16(v.height), ...u32(0x00480000), ...u32(0x00480000), ...u32(0), ...u16(1),
          ...new Array(32).fill(0), ...u16(0x18), ...u16(0xffff)],
        ...children,
        box('colr', str('nclx'), u16(1), u16(1), u16(1), [0]),
        box('pasp', u32(1), u32(1)));
      if (c.startsWith('avc1')) return visual('avc1', box('avcC', this.vdesc));
      if (c.startsWith('hvc1') || c.startsWith('hev1')) return visual('hvc1', box('hvcC', this.vdesc));
      if (c.startsWith('vp09')) {
        const p = c.split('.'); const prof = +p[1], lvl = +p[2], bd = +p[3] || 8;
        return visual('vp09', full('vpcC', 1, 0, [prof, lvl, (bd << 4) | (1 << 1) | 0, 1, 1, 1, ...u16(0)]));
      }
      throw new Error('Unsupported video codec ' + c);
    }
    audioEntry() {
      const a = this.a;
      const sound = (fourcc, child) => box(fourcc,
        [0, 0, 0, 0, 0, 0, ...u16(1), ...u32(0), ...u32(0), ...u16(a.channels), ...u16(16), ...u16(0), ...u16(0), ...u32(a.sampleRate * 65536 >>> 0)],
        child);
      if (a.codec.startsWith('mp4a')) {
        let asc = this.adesc;
        if (!asc) { // build AudioSpecificConfig for AAC-LC
          const idx = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000].indexOf(a.sampleRate);
          asc = new Uint8Array([(2 << 3) | (idx >> 1), ((idx & 1) << 7) | (a.channels << 3)]);
        }
        return sound('mp4a', esds(asc, a.bitrate || 192000));
      }
      if (a.codec === 'opus') {
        let pre = 312;
        if (this.adesc && this.adesc.length >= 12 && String.fromCharCode(...this.adesc.slice(0, 8)) === 'OpusHead') pre = this.adesc[10] | (this.adesc[11] << 8);
        return sound('Opus', box('dOps', [0, a.channels, ...u16(pre), ...u32(a.sampleRate), ...u16(0), 0]));
      }
      throw new Error('Unsupported audio codec ' + a.codec);
    }

    finalize() {
      const tracks = [];
      if (this.v && this.v.samples.length) {
        const ts = this.v.timescale;
        const s = this.v.samples.sort((x, y) => x.ts - y.ts);
        const t0 = s[0].ts;
        const ticks = s.map(x => Math.round((x.ts - t0) * ts / 1e6));
        const last = Math.max(1, Math.round((s[s.length - 1].dur || 1e6 / this.v.fps) * ts / 1e6));
        const deltas = ticks.map((t, i) => i < ticks.length - 1 ? Math.max(1, ticks[i + 1] - t) : last);
        tracks.push({ kind: 'vide', id: 1, ts, samples: s, deltas, entry: this.videoEntry(), key: true });
      }
      if (this.a && this.a.samples.length) {
        const ts = this.a.sampleRate;
        const s = this.a.samples.sort((x, y) => x.ts - y.ts);
        const t0 = s[0].ts;
        const ticks = s.map(x => Math.round((x.ts - t0) * ts / 1e6));
        const last = Math.max(1, Math.round((s[s.length - 1].dur || 20000) * ts / 1e6));
        const deltas = ticks.map((t, i) => i < ticks.length - 1 ? Math.max(1, ticks[i + 1] - t) : last);
        tracks.push({ kind: 'soun', id: tracks.length + 1, ts, samples: s, deltas, entry: this.audioEntry() });
      }
      // interleave samples by time
      const all = [];
      for (const tr of tracks) tr.samples.forEach((x, i) => all.push({ tr, i, t: x.ts }));
      all.sort((a, b) => a.t - b.t || a.tr.id - b.tr.id);
      let mdatSize = 0; for (const e of all) mdatSize += e.tr.samples[e.i].data.length;
      const ftyp = box('ftyp', str('isom'), u32(512), str('isom'), str('iso2'), str('avc1'), str('mp41'));
      const big = mdatSize + 16 > 0xffffffff;
      const mdatHdr = big ? new Uint8Array([...u32(1), ...str('mdat'), ...u64(mdatSize + 16)]) : new Uint8Array([...u32(mdatSize + 8), ...str('mdat')]);
      let off = ftyp.length + mdatHdr.length;
      const offsets = tracks.map(() => []);
      for (const e of all) { offsets[tracks.indexOf(e.tr)][e.i] = off; off += e.tr.samples[e.i].data.length; }
      const co64 = off > 0xffffffff;

      const movieTs = 1000;
      let movieDur = 0;
      const traks = tracks.map((tr, ti) => {
        const dur = tr.deltas.reduce((a, b) => a + b, 0);
        const mdur = Math.round(dur * movieTs / tr.ts); movieDur = Math.max(movieDur, mdur);
        const isV = tr.kind === 'vide';
        const tkhd = full('tkhd', 0, 3, u32(0), u32(0), u32(tr.id), u32(0), u32(mdur), u32(0), u32(0), u16(0), u16(0), u16(isV ? 0 : 0x0100), u16(0), MATRIX,
          u32(isV ? this.v.width * 65536 >>> 0 : 0), u32(isV ? this.v.height * 65536 >>> 0 : 0));
        const mdhd = full('mdhd', 0, 0, u32(0), u32(0), u32(tr.ts), u32(dur), u16(0x55c4), u16(0));
        const hdlr = full('hdlr', 0, 0, u32(0), str(tr.kind), u32(0), u32(0), u32(0), str(isV ? 'VideoHandler' : 'SoundHandler'), [0]);
        const mhd = isV ? full('vmhd', 0, 1, u16(0), u16(0), u16(0), u16(0)) : full('smhd', 0, 0, u16(0), u16(0));
        const dinf = box('dinf', full('dref', 0, 0, u32(1), full('url ', 0, 1)));
        const n = tr.samples.length;
        const stsd = full('stsd', 0, 0, u32(1), tr.entry);
        const stsc = full('stsc', 0, 0, u32(1), u32(1), u32(1), u32(1));
        const sizes = new Uint8Array(n * 4); { const dv = new DataView(sizes.buffer); tr.samples.forEach((x, i) => dv.setUint32(i * 4, x.data.length)); }
        const stsz = full('stsz', 0, 0, u32(0), u32(n), sizes);
        let stco;
        if (co64) { const b = new Uint8Array(n * 8); const dv = new DataView(b.buffer); offsets[ti].forEach((o, i) => { dv.setUint32(i * 8, Math.floor(o / 4294967296)); dv.setUint32(i * 8 + 4, o >>> 0); }); stco = full('co64', 0, 0, u32(n), b); }
        else { const b = new Uint8Array(n * 4); const dv = new DataView(b.buffer); offsets[ti].forEach((o, i) => dv.setUint32(i * 4, o)); stco = full('stco', 0, 0, u32(n), b); }
        const parts = [stsd, stts(tr.deltas)];
        if (isV) { const keys = []; tr.samples.forEach((x, i) => { if (x.key) keys.push(i + 1); }); if (keys.length < n) parts.push(full('stss', 0, 0, u32(keys.length), ...keys.map(k => u32(k)))); }
        parts.push(stsc, stsz, stco);
        return box('trak', tkhd, box('mdia', mdhd, hdlr, box('minf', mhd, dinf, box('stbl', ...parts))));
      });
      const mvhd = full('mvhd', 0, 0, u32(0), u32(0), u32(movieTs), u32(movieDur), u32(0x00010000), u16(0x0100), u16(0), u32(0), u32(0), MATRIX, new Array(24).fill(0), u32(tracks.length + 1));
      const moov = box('moov', mvhd, ...traks);
      const blobParts = [ftyp, mdatHdr];
      for (const e of all) blobParts.push(e.tr.samples[e.i].data);
      blobParts.push(moov);
      return new Blob(blobParts, { type: 'video/mp4' });
    }
  }
  return { Muxer };
})();
