'use strict';
// Verses out of recordings that hold a whole surah in one MP3. mp3quran.net says where each verse begins and ends; only those bytes are downloaded.
const RATES = [[0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160]], HZ = [[44100, 48000, 32000], [22050, 24000, 16000]];

// Where the sound begins in a file, from its first ten bytes: after the ID3 tag, when there is one.
const tag = (b) => (b.subarray(0, 3).toString('latin1') === 'ID3' ? 10 + ((b[6] << 21) | (b[7] << 14) | (b[8] << 7) | b[9]) : 0);
// A frame of layer 3, as { size, rate, hz, count }, or null. It holds 1152 samples in MPEG-1 and half of that in MPEG-2.
function frame(b, i) {
  if (i + 4 > b.length || b[i] !== 0xff || (b[i + 1] & 0xf6) !== 0xf2) return null; const two = b[i + 1] & 8 ? 0 : 1, rate = RATES[two][b[i + 2] >> 4], hz = HZ[two][(b[i + 2] >> 2) & 3], count = two ? 576 : 1152; if (!rate || !hz) return null;
  return { size: Math.floor((count * 125 * rate) / hz) + ((b[i + 2] >> 1) & 1), rate, hz, count };
}
// The first place from 'i' on where three frames follow each other.
function first(b, i = 0) { for (; i < b.length - 4; i++) { const a = frame(b, i), c = a && frame(b, i + a.size), d = c && c.hz === a.hz && frame(b, i + a.size + c.size); if (d && d.hz === a.hz) return i; } return -1; }
// What the beginning of the sound says about the file: { at, rate, hz }, or null when its frames do not all have one size.
function shape(b, start) {
  const i = first(b); if (i < 0) return null; const f = frame(b, i); if (b.subarray(i, i + f.size).includes('Xing')) return null;
  let k = i, n = 0; for (let x; n < 12 && (x = frame(b, k)); n++) { if (x.rate !== f.rate && n > 1) return null; k += x.size; } return { at: start + i, rate: frame(b, i + f.size).rate, hz: f.hz, count: f.count };
}
// The bytes that hold 'from' to 'to' (seconds), with a little more before for the decoder to settle and after for the end of the last frame.
const LEAD = 0.35, REST = 0.12;
const range = (s, from, to) => { const each = (s.rate * 1000) / 8; return [Math.max(s.at, Math.floor(s.at + (from - LEAD) * each)), Math.ceil(s.at + (to + REST) * each)]; };
// Whole frames of what came, and where in them the verse is.
function cut(s, b, offset, from, to) {
  const i = first(b); if (i < 0) return null; const each = (s.count * 125 * s.rate) / s.hz, at = (Math.round((offset + i - s.at) / each) * s.count) / s.hz; return { bytes: b.subarray(i), from: Math.max(0, from - at), length: to - from, flow: true };
}
// The answer of mp3quran.net as [from, to] in seconds for each verse, or null when a verse is missing. What stands before the first verse is left out.
function times(list, count) {
  if (!Array.isArray(list)) return null; const by = new Map(list.map((x) => [x.ayah, [x.start_time / 1000, x.end_time / 1000]])), out = [];
  for (let a = 1; a <= count; a++) { const t = by.get(a); if (!t || !(t[1] - t[0] > 0.3)) return null; out.push(t); }
  // A verse runs into the next one, and 30 ms under it, so that the two join as they were recorded, with the echo of the hall. Only a pause of more than a second is left out.
  return out.map(([from, to], i) => { const next = out[i + 1]?.[0] ?? Infinity; return [from, next - to <= 1 ? Math.max(to, next) + 0.03 : to + 0.3]; });
}
module.exports = { tag, frame, first, shape, range, cut, times };
