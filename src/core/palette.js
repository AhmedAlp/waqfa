'use strict';
// Writes the reader's colours into a colour font on its way to the screen; the file on the disk stays as it came. CSS can replace the colours of a font too,
// but on Windows the Chromium of Electron 45 ends the whole window as soon as two of them are replaced. The glyphs and every other table keep their bytes.
const zlib = require('zlib'), CPAL = 35; // its number in the WOFF2 list of known tables
// A table of palettes with its first two exchanged: 'inks' as the first, and one with nothing to see, for words that are hidden, as the second.
function paint(table, inks) {
  const t = Buffer.from(table), n = t.readUInt16BE(2), at = t.readUInt32BE(8), first = [t.readUInt16BE(12), t.readUInt16BE(14)]; if (inks.length !== n || t.readUInt16BE(4) < 2 || Math.abs(first[0] - first[1]) < n) throw Error('palettes');
  inks.forEach((c, i) => { const [r, g, b] = c === null ? [0, 0, 0] : [1, 3, 5].map((k) => parseInt(c.slice(k, k + 2), 16)); Buffer.from([b, g, r, c === null ? 0 : 255]).copy(t, at + (first[0] + i) * 4); t.writeUInt32BE(0, at + (first[1] + i) * 4); }); return t;
}
function woff2(f, inks) {
  const count = f.readUInt16BE(12), num = () => { let v = 0, x; do { x = f[i++]; v = v * 128 + (x & 127); } while (x & 128); return v; }; let i = 48, at = 0, found = null;
  for (let k = 0; k < count; k++) { const flag = f[i++], tag = flag & 63, way = flag >> 6, own = tag === 63 && f.toString('latin1', i, (i += 4)); let size = num(); if (tag === 10 || tag === 11 ? way !== 3 : way) { const s = num(); size = s; } if (tag === CPAL || own === 'CPAL') found = [at, size]; at += size; }
  const data = zlib.brotliDecompressSync(f.subarray(i, i + f.readUInt32BE(20))); if (!found || data.length !== at) throw Error('font'); paint(data.subarray(found[0], found[0] + found[1]), inks).copy(data, found[0]);
  const packed = zlib.brotliCompressSync(data, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 1 } }), head = Buffer.from(f.subarray(0, i)), out = Buffer.concat([head, packed, Buffer.alloc(-(i + packed.length) & 3)]);
  out.writeUInt32BE(out.length, 8); out.writeUInt32BE(packed.length, 20); out.fill(0, 28, 48); return out; // the notes at the end are left out
}
// The older format packs each table by itself. The new one is put at the end, unpacked.
function woff(f, inks) {
  for (let k = 0, i = 44; k < f.readUInt16BE(12); k++, i += 20) if (f.toString('latin1', i, i + 4) === 'CPAL') {
    const [at, size, full] = [4, 8, 12].map((x) => f.readUInt32BE(i + x)), raw = f.subarray(at, at + size), t = paint(size < full ? zlib.inflateSync(raw) : raw, inks), pad = Buffer.alloc(-f.length & 3), out = Buffer.concat([f, pad, t, Buffer.alloc(-t.length & 3)]); let sum = 0;
    for (let j = f.length + pad.length; j < out.length; j += 4) sum = (sum + out.readUInt32BE(j)) >>> 0; out.writeUInt32BE(out.length, 8); out.writeUInt32BE(f.length + pad.length, i + 4); out.writeUInt32BE(full, i + 8); out.writeUInt32BE(sum, i + 16); out.fill(0, 24, 44); return out;
  }
  throw Error('font');
}
const tint = (f, inks) => (f.toString('latin1', 0, 4) === 'wOF2' ? woff2(f, inks) : woff(f, inks));
module.exports = { tint, paint };
