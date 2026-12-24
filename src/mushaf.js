'use strict';
// What the reading page needs and is not part of the app: the fonts of the printed mushaf, recitations and tafsir.
// Each file is downloaded once, when it is first needed, and is read from this PC after that.
const { app, net } = require('electron'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const fonts = require('./content/mushaf-fonts.json'), tajweed = require('./content/tajweed.json'), reciters = require('./content/reciters.json'), qutb = require('./core/qutb'), surahs = require('./core/surahs');
const TAFSIR = ['ar.muyassar', 'ar.jalalayn', 'ar.waseet', 'ar.baghawi', 'ar.qurtubi', 'ar.qutb'], MOST = 700 * 1024 * 1024; // the oldest recordings go when there are more than this
const place = (...p) => path.join(app.getPath('userData'), ...p), waiting = new Map();
const read = (f) => { try { return fs.readFileSync(f); } catch { return null; } };
function keep(f, b) { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f + '.tmp', b); fs.renameSync(f + '.tmp', f); }
// The same file is never downloaded twice at the same time.
function once(key, fn) { if (!waiting.has(key)) waiting.set(key, fn().catch(() => null).finally(() => waiting.delete(key))); return waiting.get(key); }
async function get(url, ms = 60000, headers = {}) { const r = await net.fetch(url, { signal: AbortSignal.timeout(ms), credentials: 'omit', headers }); if (!r.ok) throw Error(`${url}: ${r.status}`); return Buffer.from(await r.arrayBuffer()); }

const have = new Set(), sum = (b) => crypto.createHash('sha256').update(b).digest('hex');
// 0 is the font of the surah names, 1 to 47 are the pages in one colour, and 't1' to 't604' the pages with the colours of tajweed. A font that is not exactly the checked one is never shown.
const wanted = (id) => { const p = /^t(\d{1,3})$/.exec(id)?.[1]; if (p) { const f = tajweed.files[p - 1]; return f && { url: tajweed.from + f[0], file: ['mushaf', 'tajweed', f[0]], sha256: f[2] }; } const f = Number.isInteger(id) && fonts.files[id]; return f && { url: fonts.from + f.name, file: ['mushaf', f.name], sha256: f.sha256 }; };
function font(id) {
  const f = wanted(id); if (!f) return null;
  return once(`font${id}`, async () => { let b = read(place(...f.file)); if (!b || sum(b) !== f.sha256) { b = await get(f.url); if (sum(b) !== f.sha256) throw Error(f.url); keep(place(...f.file), b); } have.add(id); return b; });
}
// The rest of the mushaf comes quietly after the first page, so that it opens without the internet later. Only the kind that is read is fetched.
let rest = 0;
const kind = (colour) => (colour ? [0, 1, ...tajweed.files.map((_, i) => `t${i + 1}`)] : fonts.files.map((_, i) => i));
async function all(step, colour) { const me = ++rest; for (const id of kind(colour)) if (!have.has(id)) { if (me !== rest || !(await font(id))) break; step(progress(colour)); } if (me === rest) step(progress(colour)); }
const progress = (colour) => { const list = kind(colour); return { done: list.filter((id) => have.has(id)).length, of: list.length }; };

const sound = (b) => b.length > 1000 && (b.subarray(0, 3).toString('latin1') === 'ID3' || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0));
let kept = 0;
function tidy() {
  if (kept++ % 200) return; const list = [];
  let ids = []; try { ids = fs.readdirSync(place('recitations')); } catch {}
  for (const id of ids) { const d = place('recitations', id); let names = []; try { names = fs.readdirSync(d); } catch {} for (const x of names) try { const s = fs.statSync(path.join(d, x)); list.push([s.mtimeMs, s.size, path.join(d, x)]); } catch {} }
  let size = list.reduce((a, x) => a + x[1], 0); for (const x of list.sort((a, b) => a[0] - b[0])) { if (size <= MOST) break; try { fs.unlinkSync(x[2]); size -= x[1]; } catch {} }
}
// Where a verse of a reciter is. 'n' is the verse, from 0 to 6235, and 'key' its surah and number. Reciters with a folder come from everyayah.com, the others from the Islamic Network.
const three = (x) => String(x).padStart(3, '0'), source = (r, n, key) => (r.folder ? `https://everyayah.com/data/${r.folder}/${three(key[0])}${three(key[1])}.mp3` : `https://cdn.islamic.network/quran/audio/${r.rate}/${r.id}/${n + 1}.mp3`);
// Resolves to { bytes }, or null. A verse cut from a whole surah has more around it: it lasts 'length' seconds from 'from'.
function recite(n, id, key, count) {
  const r = reciters.find((x) => x.id === id); if (!r) return null; if (r.read) return part(r, n, key, count); const f = place('recitations', id, `${n + 1}.mp3`);
  return once(f, async () => { let b = read(f); if (!b || !sound(b)) { b = await get(source(r, n, key)); if (!sound(b)) throw Error(f); keep(f, b); tidy(); } return { bytes: b }; });
}
// mp3quran.net: what a surah's file is like and where its verses are is kept beside the verses.
const bytes = async (url, a, b) => { const x = await get(url, 60000, { Range: `bytes=${a}-${b}` }); if (x.length > b - a + 1) throw Error(`${url}: not a part`); return x; };
const about = (r, s, count) => { const f = place('recitations', r.id, `surah-${s}.json`); return once(f, async () => {
  try { const x = JSON.parse(read(f)); if (x.times.length === count) return x; } catch {}
  const url = `https://cdn.mp3quran.net/audio/${r.folder}/${three(s)}.mp3`, [list, head] = await Promise.all([get(`https://www.mp3quran.net/api/v3/ayat_timing?surah=${s}&read=${r.read}`, 20000), bytes(url, 0, 9)]), start = surahs.tag(head);
  const shape = surahs.shape(await bytes(url, start, start + 12000), start), times = surahs.times(JSON.parse(list), count); if (!shape || !times) throw Error(url); if (r.basmala && s > 1) times[0][0] = 0; const x = { url, shape, times }; keep(f, JSON.stringify(x)); return x;
}); };
async function part(r, n, [s, a], count) {
  const x = await about(r, s, count); if (!x) return null; const [from, to] = x.times[a - 1], [i, j] = surahs.range(x.shape, from, to), f = place('recitations', r.id, `${n + 1}.mp3`);
  const b = await once(f, async () => { let b = read(f); if (!b) { b = await bytes(x.url, i, j); if (surahs.first(b) < 0) throw Error(f); keep(f, b); tidy(); } return b; }); return b && surahs.cut(x.shape, b, i, from, to);
}
// Sayyid Qutb's tafsir comes a verse at a time, when it is opened. Where a verse has no words of its own, the nearest one before it that has them stands in: 'from' is its number.
const page = (s, a) => { const f = place('tafsir', `ar.qutb-${s}-${a}.txt`); return once(f, async () => { const old = read(f); if (old) return String(old).trim(); const t = qutb.read(String(await get(qutb.address(s, a), 20000)), s, a); if (t == null) throw Error(f); keep(f, t || ' '); return t; }); };
async function shade(s, a) { for (let k = a; k > Math.max(0, a - 12); k--) { const text = await page(s, k); if (text == null) return null; if (text) return { text, ...(k !== a && { from: k }) }; } return { text: '' }; }
// The others come a surah at a time. Returns { text }, or null when it could not be downloaded.
async function tafsir(s, a, count, id) {
  if (!TAFSIR.includes(id)) return null; if (id === 'ar.qutb') return shade(s, a); const f = place('tafsir', `${id}-${s}.json`);
  const list = await once(f, async () => {
    try { const x = JSON.parse(read(f)); if (x.length === count) return x; } catch {}
    const x = JSON.parse(await get(`https://api.alquran.cloud/v1/surah/${s}/${id}`)).data.ayahs.map((v) => String(v.text)); if (x.length !== count) throw Error(f); keep(f, JSON.stringify(x)); return x;
  });
  return list ? { text: list[a - 1] } : null;
}
module.exports = { font, all, progress, recite, source, tafsir, reciters, TAFSIR, tajweed };
