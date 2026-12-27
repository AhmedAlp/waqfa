'use strict';
// Finding things in the Quran: a verse, a page, a juz or a surah by its number or name, and verses by their words.
// A verse is known by its place in the whole Quran, from 0 to 6235.
const PAGES = 604, VERSES = 6236, COLOURS = ['gold', 'green', 'blue', 'red'];
const digits = (t) => t.replace(/[\u0660-\u0669\u06f0-\u06f9]/g, (d) => d.charCodeAt(0) & 15);
// Everyday spelling with nothing but the letters, so that vowels and the shapes of hamza make no difference.
const arabic = (t) => t.replace(/[\u0640\u064b-\u065f\u0670\u06d6-\u06ed]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/ء/g, '');
const latin = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/ı/g, 'i').replace(/[’‘`´ʿʾ]/g, "'").replace(/\s+/g, ' ');
const letters = (t) => latin(t).replace(/^(surah?|sure(si)?)\s+/, '').replace(/[^a-z]/g, '');
const isArabic = (t) => /[\u0621-\u064a]/.test(t);

class Mushaf {
  // book: quran.json. mushaf: mushaf.json. plain: quran-search.json.
  constructor(book, mushaf, plain) {
    this.book = book; this.mushaf = mushaf; this.plain = plain; this.first = []; this.page = []; this.keys = [];
    let n = 0; for (const s of book.surahs) { this.first.push(n); n += s.count; }
    book.pages.forEach((p, i) => p.forEach(([s, a]) => { this.page.push(i + 1); this.keys.push([s, a]); }));
  }
  at(s, a) { const x = this.book.surahs[s - 1]; return x && Number.isInteger(a) && a >= 1 && a <= x.count ? this.first[s - 1] + a - 1 : -1; }
  ok(n) { return Number.isInteger(n) && n >= 0 && n < VERSES; }
  juz(n) { return this.mushaf.juz.findLastIndex((x) => x <= n) + 1; }
  text(n) { const p = this.page[n], list = this.book.pages[p - 1], [s, a] = this.keys[n]; return list.find((x) => x[0] === s && x[1] === a)[2]; }

  // Places that a few words or numbers can mean: '2:255', '٢:٢٥٥', 'page 50', 'yasin 12', 'الكهف'.
  go(query) {
    const q = digits(String(query)).trim().slice(0, 80), out = [], surahs = this.book.surahs, add = (kind, n, at) => { if (at >= 0) out.push({ kind, n, at, page: this.page[at] }); };
    if (!q) return out; const nums = (q.match(/\d+/g) || []).map(Number), name = q.replace(/\d+/g, ' ').replace(/[:.,،\-–/]+/g, ' ').trim();
    const page = (n) => { if (n >= 1 && n <= PAGES) { const [s, a] = this.book.pages[n - 1][0]; out.push({ kind: 'page', n, at: this.at(s, a), page: n }); } }, juz = (n) => { if (n >= 1 && n <= 30) add('juz', n, this.mushaf.juz[n - 1]); }, surah = (n) => { if (surahs[n - 1]) add('surah', n, this.first[n - 1]); };
    if (nums.length === 2 && (!name || !this.named(name).length)) { add('verse', 0, this.at(nums[0], nums[1])); return out; }
    const word = isArabic(name) ? arabic(name) : latin(name);
    if (nums.length === 1 && /^(p|pg|page|sayfa|s|صفحه|ص)$/.test(word)) { page(nums[0]); return out; }
    if (nums.length === 1 && /^(j|juz|juz'|cuz|جزء|الجزء|جز|الجز)$/.test(word)) { juz(nums[0]); return out; }
    if (!name && nums.length === 1) { page(nums[0]); surah(nums[0]); juz(nums[0]); return out; }
    if (name) for (const n of this.named(name).slice(0, 6)) { if (nums.length) add('verse', 0, this.at(n, nums[0])); else surah(n); }
    return out;
  }
  // Surahs whose name begins with these letters, then those that only contain them.
  named(name) {
    const ar = isArabic(name), k = ar ? arabic(name).replace(/^سوره /, '').replace(/^ال/, '') : letters(name); if (k.length < 2 && !['ص', 'ق'].includes(k)) return [];
    const bare = (s) => (ar ? [arabic(s.ar).replace(/^ال/, '')] : [s.en, s.tr].flatMap((x) => { const l = letters(x); return [l, letters(x.replace(/^\p{L}+[-']\s?(?=\p{Lu})/u, '')), l.replace(/^al/, '')]; }));
    const rank = this.book.surahs.map((s, i) => { const b = bare(s); return [b.includes(k) ? 0 : b.some((x) => x.startsWith(k)) ? 1 : ar || k.length < 4 ? 9 : b.some((x) => x.includes(k)) ? 2 : 9, i + 1]; });
    return rank.filter((r) => r[0] < 9).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((r) => r[1]);
  }
  // Verses with these words, in Arabic or in the translation 'tr'. 'words' are the words of the verse that match, so the page can show them.
  find(query, tr, most = 200) {
    const q = String(query).trim().slice(0, 200), ar = isArabic(q), k = (ar ? arabic(q) : latin(q)).replace(/\s+/g, ' ').trim(), hits = []; let total = 0;
    if (k.length < 2 || (!ar && !tr)) return { total, hits };
    this.flat ??= this.plain.map((t) => arabic(t).replace(/\u00a0/g, '\u0001'));
    const list = ar ? this.flat : (this.tr?.of === tr ? this.tr.flat : (this.tr = { of: tr, flat: tr.map(latin) }).flat);
    const wide = ar ? new RegExp(k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/(^| )(يا|ها) /g, '$1$2 ?').replace(/ (?!\?)/g, '[ \u0001]').replace(/ \?/g, '[ \u0001]?'), 'g') : null;
    for (let n = 0; n < VERSES; n++) {
      if (!ar) { if (list[n].includes(k)) { total++; if (hits.length < most) hits.push({ n, words: [] }); } continue; }
      const words = new Set(); let m; wide.lastIndex = 0;
      while ((m = wide.exec(list[n]))) { const a = list[n].slice(0, m.index).split(' ').length - 1, b = a + m[0].split(' ').length; for (let i = a; i < b; i++) words.add(i); wide.lastIndex = m.index + 1; }
      if (words.size) { total++; if (hits.length < most) hits.push({ n, words: [...words] }); }
    }
    return { total, hits };
  }
}
// Bookmarks and notes, kept with the reading place: marks { '2:255': 'gold' }, notes { '2:255': 'text' }, pages { 77: 1 }.
const KEY = /^\d{1,3}:\d{1,3}$/, obj = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? x : {});
function saved(q) {
  const pick = (o, ok, fix = (v) => v) => Object.fromEntries(Object.entries(obj(o)).filter(([k, v]) => KEY.test(k) && ok(v)).slice(0, VERSES).map(([k, v]) => [k, fix(v)]));
  const marks = pick(q?.marks, (v) => COLOURS.includes(v)), notes = pick(q?.notes, (v) => typeof v === 'string' && v.trim(), (v) => v.slice(0, 2000));
  const pages = Object.fromEntries(Object.keys(obj(q?.pages)).filter((p) => /^\d{1,3}$/.test(p) && +p >= 1 && +p <= 604).map((p) => [+p, 1]));
  const read = Object.fromEntries(Object.entries(obj(q?.read)).filter(([p, d]) => /^\d{1,3}$/.test(p) && +p >= 1 && +p <= 604 && /^\d{4}-\d\d-\d\d$/.test(d)));
  return { ...(Object.keys(read).length && { read }), ...(Object.keys(pages).length && { pages }), ...(Object.keys(marks).length && { marks }), ...(Object.keys(notes).length && { notes }) };
}
module.exports = { Mushaf, saved, COLOURS, arabic, latin };
