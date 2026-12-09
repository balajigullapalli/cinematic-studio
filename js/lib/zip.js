'use strict';
/* Minimal ZIP writer (store method, no compression) for lossless image-sequence masters. MIT. */
const Zip = (() => {
  const T = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; T[n] = c >>> 0; }
  const crc32 = u => { let c = 0xFFFFFFFF; for (let i = 0; i < u.length; i++) c = T[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  class Writer {
    constructor() { this.parts = []; this.dir = []; this.off = 0; }
    add(name, data) { // data: Uint8Array
      const nm = new TextEncoder().encode(name), crc = crc32(data), n = data.length;
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
      h.setUint32(14, crc, true); h.setUint32(18, n, true); h.setUint32(22, n, true); h.setUint16(26, nm.length, true);
      this.parts.push(new Uint8Array(h.buffer), nm, data);
      this.dir.push({ nm, crc, n, off: this.off });
      this.off += 30 + nm.length + n;
      if (this.off > 0xFFFFFFFF) throw new Error('This master is over 4 GB — export a shorter range or a smaller size.');
    }
    blob() {
      const cd = []; let size = 0;
      for (const e of this.dir) {
        const h = new DataView(new ArrayBuffer(46));
        h.setUint32(0, 0x02014b50, true); h.setUint16(4, 20, true); h.setUint16(6, 20, true); h.setUint16(8, 0x0800, true);
        h.setUint32(16, e.crc, true); h.setUint32(20, e.n, true); h.setUint32(24, e.n, true); h.setUint16(28, e.nm.length, true); h.setUint32(42, e.off, true);
        cd.push(new Uint8Array(h.buffer), e.nm); size += 46 + e.nm.length;
      }
      const end = new DataView(new ArrayBuffer(22));
      end.setUint32(0, 0x06054b50, true); end.setUint16(8, this.dir.length, true); end.setUint16(10, this.dir.length, true);
      end.setUint32(12, size, true); end.setUint32(16, this.off, true);
      return new Blob([...this.parts, ...cd, new Uint8Array(end.buffer)], { type: 'application/zip' });
    }
  }
  return { Writer, crc32 };
})();
/* WAV (16-bit PCM) from an AudioBuffer */
function wavFromBuffer(b) {
  const ch = b.numberOfChannels, n = b.length, sr = b.sampleRate, buf = new ArrayBuffer(44 + n * ch * 2), v = new DataView(buf);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + n * ch * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * ch * 2, true); v.setUint16(32, ch * 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * ch * 2, true);
  const d = []; for (let c = 0; c < ch; c++) d.push(b.getChannelData(c));
  let o = 44; for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) { const s = Math.max(-1, Math.min(1, d[c][i])); v.setInt16(o, s < 0 ? s * 32768 : s * 32767, true); o += 2; }
  return new Uint8Array(buf);
}
