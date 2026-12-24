'use strict';
// Verses as one lossless stream. Spliced MP3 files leave a hole of about 15 ms at every join, heard as a tick; here the sound itself is joined.
// A stream is an MP4 with FLAC frames that hold the samples as they are: 16 bits, two channels.
const Pcm = (() => {
  const RATE = 44100, BLOCK = 4096;
  const u16 = (n) => [(n >> 8) & 255, n & 255], u32 = (n) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255], str = (s) => [...s].map((c) => c.charCodeAt(0)), zero = (n) => Array(n).fill(0);
  const box = (name, ...parts) => { const d = parts.flat(); return [...u32(d.length + 8), ...str(name), ...d]; }, full = (name, version, flags, ...parts) => box(name, [version, ...u32(flags).slice(1)], ...parts);
  const matrix = [0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000].flatMap(u32);
  // What the stream is, once at its start.
  function head() {
    const info = [...u16(BLOCK), ...u16(BLOCK), ...zero(6), ...[(RATE >> 12) & 255, (RATE >> 4) & 255, ((RATE & 15) << 4) | (1 << 1), 15 << 4], ...zero(4), ...zero(16)];
    const entry = box('fLaC', zero(6), u16(1), zero(8), u16(2), u16(16), zero(4), u32(RATE * 65536), full('dfLa', 0, 0, [0x80, 0, 0, info.length], info));
    const table = box('stbl', full('stsd', 0, 0, u32(1), entry), full('stts', 0, 0, u32(0)), full('stsc', 0, 0, u32(0)), full('stsz', 0, 0, u32(0), u32(0)), full('stco', 0, 0, u32(0)));
    const media = box('mdia', full('mdhd', 0, 0, zero(8), u32(RATE), u32(0), u16(0x55c4), u16(0)), full('hdlr', 0, 0, zero(4), str('soun'), zero(12), [0]), box('minf', full('smhd', 0, 0, zero(4)), box('dinf', full('dref', 0, 0, u32(1), full('url ', 0, 1))), table));
    const track = box('trak', full('tkhd', 0, 3, zero(8), u32(1), zero(4), u32(0), zero(8), zero(4), u16(0x100), zero(2), matrix, zero(8)), media);
    return new Uint8Array([...box('ftyp', str('isom'), u32(512), str('isomiso6mp41')), ...box('moov', full('mvhd', 0, 0, zero(8), u32(RATE), u32(0), u32(0x10000), u16(0x100), zero(10), matrix, zero(24), u32(2)), track, box('mvex', full('trex', 0, 0, u32(1), u32(1), u32(0), u32(0), u32(0))))]);
  }
  const crc8 = new Uint8Array(256), crc16 = new Uint16Array(256);
  for (let i = 0; i < 256; i++) { let a = i, b = i << 8; for (let k = 0; k < 8; k++) { a = a & 128 ? (a << 1) ^ 7 : a << 1; b = b & 0x8000 ? (b << 1) ^ 0x8005 : b << 1; } crc8[i] = a; crc16[i] = b; }
  // A number in the way FLAC writes the place of a frame, like a long UTF-8 character.
  function place(n) { if (n < 128) return [n]; const out = []; let room = 64; do { out.unshift(128 | (n % 64)); n = Math.floor(n / 64); room >>= 1; } while (n >= room); return [(0xff & ~(room * 2 - 1)) | n, ...out]; }
  function frame(l, r, from, size, at) {
    const h = [0xff, 0xf9, 0x79, 0x18, ...place((at + from) % 2 ** 31), ...u16(size - 1)], b = new Uint8Array(h.length + 1 + 2 * (1 + size * 2) + 2); let c = 0; for (const x of h) c = crc8[c ^ x]; b.set(h); b[h.length] = c; let k = h.length + 1;
    for (const side of [l, r]) { b[k++] = 2; for (let i = from; i < from + size; i++) { b[k++] = (side[i] >> 8) & 255; b[k++] = side[i] & 255; } }
    let d = 0; for (let i = 0; i < k; i++) d = ((d << 8) & 0xffff) ^ crc16[(d >> 8) ^ b[i]]; b[k] = d >> 8; b[k + 1] = d & 255; return b;
  }
  // Samples (two Int16Array) as a piece of the stream that begins at sample 'at'.
  let count = 0;
  function piece(l, r, at) {
    const frames = [], sizes = []; for (let i = 0; i < l.length; i += BLOCK) { const n = Math.min(BLOCK, l.length - i); frames.push(frame(l, r, i, n, at)); sizes.push(n); }
    const total = frames.reduce((a, f) => a + f.length, 0), moof = (offset) => box('moof', full('mfhd', 0, 0, u32(++count)), box('traf', full('tfhd', 0, 0x20000, u32(1)), full('tfdt', 1, 0, u32(Math.floor(at / 2 ** 32)), u32(at)), full('trun', 0, 0x301, u32(frames.length), u32(offset), frames.flatMap((f, i) => [...u32(sizes[i]), ...u32(f.length)]))));
    const m = moof(moof(0).length + 8), out = new Uint8Array(m.length + 8 + total); out.set(m); out.set([...u32(total + 8), ...str('mdat')], m.length); let k = m.length + 8; for (const f of frames) { out.set(f, k); k += f.length; } return out;
  }

  // ---- joining ----
  const OVER = Math.round(0.03 * RATE), IN = Math.round(0.006 * RATE); // the end of a verse fades under the beginning of the next for this long
  const QUIET = 0.03, LEAD = 0.02, TAIL = 0.09; // sound this much below the voice counts as silence; this much of it stays before and after a verse
  // The voice of a verse without the silence around it, as { l, r, size }. Most recordings were cut from one long recitation and have none; others leave up to three seconds.
  function trim(l, r) {
    const size = 441, loud = []; for (let i = 0; i + size <= l.length; i += size) { let e = 0; for (let k = i; k < i + size; k++) { const v = l[k] + r[k]; e += v * v; } loud.push(Math.sqrt(e / size)); }
    const line = ([...loud].sort((a, b) => a - b)[Math.floor(loud.length * 0.95)] || 0) * QUIET, a = loud.findIndex((x) => x > line), b = loud.findLastIndex((x) => x > line); let from = 0, to = l.length;
    if (a >= 0) { from = Math.max(0, Math.round(a * size - LEAD * RATE)); to = Math.min(l.length, Math.round((b + 1) * size + TAIL * RATE)); if (to - from < 3 * OVER) { from = 0; to = l.length; } }
    const cut = (x) => { const o = new Int16Array(to - from); for (let i = 0; i < o.length; i++) o[i] = Math.max(-32768, Math.min(32767, Math.round(x[from + i] * 32767))); return o; };
    return { l: cut(l), r: cut(r), size: to - from };
  }
  // What comes after the last pause of more than a second: two reciters seek refuge first in their recording of the basmala.
  function last(v) {
    const size = 441, n = Math.floor(v.size / size), loud = Array.from({ length: n }, (_, i) => { let e = 0; for (let k = i * size; k < (i + 1) * size; k++) { const x = v.l[k] + v.r[k]; e += x * x; } return Math.sqrt(e / size); });
    const line = ([...loud].sort((a, b) => a - b)[Math.floor(n * 0.95)] || 0) * 0.06; let from = 0, still = 0; loud.forEach((x, i) => { if (x > line) { if (still > 100 && i > still) from = i * size - Math.round(LEAD * RATE); still = 0; } else still++; });
    return from ? { l: v.l.slice(from), r: v.r.slice(from), size: v.size - from } : v;
  }
  // Pauses of more than a second inside a verse become 0.7 s. No voice is ever taken out.
  function tight(v) {
    const size = 441, n = Math.floor(v.size / size), loud = Array.from({ length: n }, (_, i) => { let e = 0; for (let k = i * size; k < (i + 1) * size; k++) { const x = v.l[k] + v.r[k]; e += x * x; } return Math.sqrt(e / size); });
    const line = ([...loud].sort((a, b) => a - b)[Math.floor(n * 0.95)] || 0) * QUIET, keep = []; let from = 0, still = 0; loud.forEach((x, i) => { if (x <= line) return void still++; if (still > 100 && i > still) { keep.push([from, (i - still + 35) * size]); from = (i - 35) * size; } still = 0; });
    return [...keep, [from, v.size]].map(([a, b]) => ({ l: v.l.slice(a, b), r: v.r.slice(a, b), size: b - a })).reduce((a, b) => join(a, b));
  }
  // Two voices as one, joined like the verses of the stream.
  function join(a, b) {
    const size = a.size + b.size - OVER, put = (s) => { const o = new Int16Array(size), end = tail(a); o.set(a[s].subarray(0, a.size - OVER)); o.set(b[s], a.size - OVER); for (let i = 0; i < OVER; i++) o[a.size - OVER + i] = Math.max(-32768, Math.min(32767, Math.round(b[s][i] * Math.min(1, (i + 1) / IN) + end[s][i] * (1 - (i + 1) / OVER)))); return o; };
    return { l: put('l'), r: put('r'), size };
  }
  const tail = (v) => ({ l: v.l.slice(-OVER), r: v.r.slice(-OVER) });
  // Samples 'from' to 'to' of a verse. The first ones carry the end of the verse before it, the last ones fade when nothing follows.
  // With 'flow' the verse begins with the very sound that ended the one before it, so the two together must not be louder than one.
  function part(v, from, to, before) {
    const out = ['l', 'r'].map((s) => {
      const o = v[s].slice(from, to); for (let i = from; i < Math.min(to, OVER); i++) o[i - from] = Math.max(-32768, Math.min(32767, Math.round(o[i - from] * Math.min(1, (i + 1) / (v.flow && before ? OVER : IN)) + (before ? before[s][i] * (1 - (i + 1) / OVER) : 0))));
      for (let i = Math.max(from, v.size - OVER); i < to; i++) o[i - from] = Math.round(o[i - from] * ((v.size - 1 - i) / OVER)); return o;
    }); return out;
  }
  return { RATE, OVER, head, piece, trim, last, tight, join, tail, part, type: 'audio/mp4; codecs="flac"' };
})();
if (typeof module !== 'undefined') module.exports = Pcm;
