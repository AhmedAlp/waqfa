'use strict';
// The phone's version of src/mushaf.js: the fonts of the print, recitations and tafsir, each fetched once when it is first needed.
const { read, keep, names, tidy, sum, get, once } = require('./store');
const fonts = require('../../src/content/mushaf-fonts.json'), tajweed = require('../../src/content/tajweed.json'), reciters = require('../../src/content/reciters.json'), qutb = require('../../src/core/qutb'), surahs = require('../../src/core/surahs');
const TAFSIR = ['ar.muyassar', 'ar.jalalayn', 'ar.waseet', 'ar.baghawi', 'ar.qurtubi', 'ar.qutb'], MOST = 400 * 1024 * 1024;
const bytes = (b) => (b ? Buffer.from(b.buffer, b.byteOffset, b.byteLength) : null), have = new Set();
const wanted = (id) => { const p = /^t(\d{1,3})$/.exec(id)?.[1]; if (p) { const f = tajweed.files[p - 1]; return f && { url: tajweed.from + f[0], file: `mushaf/tajweed/${f[0]}`, sha256: f[2] }; } const f = Number.isInteger(id) && fonts.files[id]; return f && { url: fonts.from + f.name, file: `mushaf/${f.name}`, sha256: f.sha256 }; };
function font(id) {
  const f = wanted(id); if (!f) return null;
  return once(f.file, async () => { let b = bytes(await read(f.file)); if (!b || (await sum(b)) !== f.sha256) { b = await get(f.url); if ((await sum(b)) !== f.sha256) throw Error(f.url); await keep(f.file, b); } have.add(id); return b; });
}
const kind = (colour) => (colour ? [0, 1, ...tajweed.files.map((_, i) => `t${i + 1}`)] : fonts.files.map((_, i) => i));
const look = async () => { const k = await names(); for (const id of [...kind(true), ...kind(false)]) if (k.has(wanted(id).file)) have.add(id); };
let rest = 0;
// The rest of the mushaf comes after the first page, over Wi-Fi only: it is more than a phone plan should pay for without asking.
const free = () => navigator.connection?.type !== 'cellular' && !navigator.connection?.saveData;
async function all(step, colour) { const me = ++rest; for (const id of kind(colour)) if (!have.has(id)) { if (me !== rest || !free() || !(await font(id))) break; step(progress(colour)); } if (me === rest) step(progress(colour)); }
const progress = (colour) => { const list = kind(colour); return { done: list.filter((id) => have.has(id)).length, of: list.length }; };

const sound = (b) => b.length > 1000 && (b.subarray(0, 3).toString('latin1') === 'ID3' || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0));
let kept = 0; const clear = () => { if (!(kept++ % 100)) tidy('recitations', MOST).catch(() => {}); };
const three = (x) => String(x).padStart(3, '0'), source = (r, n, key) => (r.folder ? `https://everyayah.com/data/${r.folder}/${three(key[0])}${three(key[1])}.mp3` : `https://cdn.islamic.network/quran/audio/${r.rate}/${r.id}/${n + 1}.mp3`);
function recite(n, id, key, count) {
  const r = reciters.find((x) => x.id === id); if (!r) return null; if (r.read) return part(r, n, key, count); const f = `recitations/${id}/${n + 1}`;
  return once(f, async () => { let b = bytes(await read(f)); if (!b || !sound(b)) { b = await get(source(r, n, key)); if (!sound(b)) throw Error(f); keep(f, b); clear(); } return { bytes: b }; });
}
const piece = async (url, a, b) => { const x = await get(url, 60000, `bytes=${a}-${b}`); if (x.length > b - a + 1) throw Error(`${url}: not a part`); return x; };
const about = (r, s, count) => { const f = `about/${r.id}/${s}`; return once(f, async () => {
  const old = await read(f); if (old?.times?.length === count) return old;
  const url = `https://cdn.mp3quran.net/audio/${r.folder}/${three(s)}.mp3`, [list, head] = await Promise.all([get(`https://www.mp3quran.net/api/v3/ayat_timing?surah=${s}&read=${r.read}`, 20000), piece(url, 0, 9)]), start = surahs.tag(head);
  const shape = surahs.shape(await piece(url, start, start + 12000), start), times = surahs.times(JSON.parse(String(list)), count); if (!shape || !times) throw Error(url); if (r.basmala && s > 1) times[0][0] = 0; const x = { url, shape, times }; keep(f, x); return x;
}); };
async function part(r, n, [s, a], count) {
  const x = await about(r, s, count); if (!x) return null; const [from, to] = x.times[a - 1], [i, j] = surahs.range(x.shape, from, to), f = `recitations/${r.id}/${n + 1}`;
  const b = await once(f, async () => { let b = bytes(await read(f)); if (!b) { b = await piece(x.url, i, j); if (surahs.first(b) < 0) throw Error(f); keep(f, b); clear(); } return b; }); return b && surahs.cut(x.shape, b, i, from, to);
}
const page = (s, a) => { const f = `tafsir/ar.qutb-${s}-${a}`; return once(f, async () => { const old = await read(f); if (old) return old.trim(); const t = qutb.read(String(await get(qutb.address(s, a), 20000)), s, a); if (t == null) throw Error(f); keep(f, t || ' '); return t; }); };
async function shade(s, a) { for (let k = a; k > Math.max(0, a - 12); k--) { const text = await page(s, k); if (text == null) return null; if (text) return { text, ...(k !== a && { from: k }) }; } return { text: '' }; }
async function tafsir(s, a, count, id) {
  if (!TAFSIR.includes(id)) return null; if (id === 'ar.qutb') return shade(s, a); const f = `tafsir/${id}-${s}`;
  const list = await once(f, async () => { const old = await read(f); if (old?.length === count) return old; const x = JSON.parse(String(await get(`https://api.alquran.cloud/v1/surah/${s}/${id}`))).data.ayahs.map((v) => String(v.text)); if (x.length !== count) throw Error(f); keep(f, x); return x; });
  return list ? { text: list[a - 1] } : null;
}
module.exports = { font, all, progress, look, recite, tafsir, reciters, TAFSIR, tajweed };
