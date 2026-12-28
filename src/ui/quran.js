'use strict';
// The Quran: the printed Madinah mushaf, a page or two at a time, with everything about a verse beside it. Uses the helpers of home.js.
const readKahf = async () => { info = await waqfa.home('info'); const q = await waqfa.home('quran', null); qShown = q.kahf?.next || 293; qSurah = qShown === 293 ? 18 : 0; Q.panel = 'mine'; render(); };
let qSurah = 0, qShown = null; // a page other than the saved place, and the surah to scroll to in the text view
const Q = { q: null, index: null, pages: [], sel: null, open: new Set(), panel: 'mine', query: '', find: null, two: false, busy: 0, words: {} };
const pref = (k, v) => (v === undefined ? localStorage[k] || '' : (localStorage[k] = v)), arNum = (n) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]);
const qSize = () => Math.min(4, Math.max(0, +(localStorage.qSize ?? 0))), textView = () => pref('qView') === 'text' || !!Q.noFont;
const surahName = (s) => L.t('surah', { s: s.name }), comma = () => (L.code === 'ar' ? '، ' : ', '), verseName = (v) => `${Q.index.surahs[v.s - 1].name} ${v.s}:${v.a}`;
const svg = (d) => { const n = el('span', { className: 'gi', 'aria-hidden': 'true' }); n.innerHTML = `<svg viewBox="0 0 20 20"><path d="${d}"/></svg>`; return n; };
const GI = { frame: 'M3.500 3.500h13v13h-13zM6.500 6.500h7v7h-7z', mic: 'M10 2.500a2.500 2.500 0 00-2.500 2.500v5a2.500 2.500 0 005 0V5A2.500 2.500 0 0010 2.500zM4.500 9.500a5.500 5.500 0 0011 0M10 15v2.500', tick: 'M4.500 10.500l3.800 3.800 7.200-8', taj: 'M10 3.2c2.6 3 4.4 5.2 4.4 7.6a4.4 4.4 0 01-8.8 0C5.600 8.400 7.400 6.200 10 3.200zM10 12.900a2.100 2.100 0 002.100-2.100', ribbon: 'M6 3h8v14l-4-3.200L6 17z', play: 'M6.5 4v12l9-6z', pause: 'M6.5 4.5v11M13.5 4.5v11', next: 'M5 4.5v11l7.5-5.5zM15 4.5v11', prev: 'M15 4.5v11L7.5 10zM5 4.5v11', stop: 'M5 5l10 10M15 5L5 15', two: 'M10 4.5v11M2.5 4.5h15v11h-15z', hide: 'M3 10s2.6-4.6 7-4.6S17 10 17 10s-2.6 4.6-7 4.6S3 10 3 10zM4 16L16 4', side: 'M2.5 4h15v12h-15zM12.5 4v12', full: 'M3 7.5V3h4.5M12.5 3H17v4.5M17 12.5V17h-4.5M7.5 17H3v-4.5', more: 'M3 6h7M14.5 6H17M3 14h2.5M10 14h7M12.2 3.8v4.4M7.8 11.8v4.4', copy: 'M7 7h9.5v9.5H7zM13 7V3.5H3.5V13H7', find: 'M8.5 3.5a5 5 0 100 10 5 5 0 000-10zM12.2 12.2L16.5 16.5', left: 'M12.5 4L6.5 10l6 6', right: 'M7.5 4l6 6-6 6', up: 'M4 12.5l6-6 6 6', down: 'M4 7.5l6 6 6-6' };
const tool = (icon, name, props = {}) => el('button', { className: 'ib', title: L.t(name), 'aria-label': L.t(name), ...props }, svg(GI[icon]));

// ---- the page fonts ----
const faces = new Map(), family = (n) => (String(n)[0] === 't' ? `QT${String(n).slice(1)}` : `QM${n}`), fontOf = (p) => (p.taj ? `t${p.page}` : p.font); // each page with tajweed has a font of its own; all stand on one line
// The colours of tajweed: the letters of the print carry the number of their rule. A few rules have a colour at first; the others stay in ink until the reader wants them.
const RULES = { madd: { at: [3, 9], day: '#c0332c', night: '#ff8a7d', on: 1 }, ghunna: { at: [6], day: '#15803f', night: '#62d08c', on: 1 }, qalqala: { at: [8], day: '#1f7fc4', night: '#6cc0f5', on: 1 }, silent: { at: [1, 2, 15], day: '#a39c8c', night: '#7c8290', on: 1 }, short: { at: [4, 5], day: '#c47a12', night: '#eab25c' }, heavy: { at: [7], day: '#5a4fc0', night: '#a9a4ff' } };
const tajOn = () => pref('qTaj') !== '0', ruleOn = (k) => { const v = localStorage[`qTaj_${k}`]; return v === undefined ? !!RULES[k].on : v === '1'; };
const INK = { cream: '#1d1710', white: '#111111', mint: '#14211a', night: '#ece4d2' }; // as --ink2 in mushaf.css
function inks() {
  const c = Art.INKS[paper()], night = paper() === 'night', list = Array(16).fill(INK[paper()]); list[10] = night ? '#72c79c' : '#1c7350'; list[11] = c.gold[0]; list[12] = c.plaque; list[14] = null; /* 14 is a small frame around the vowels that are dropped when the reader stops: left out, to keep the page calm */
  for (const [k, r] of Object.entries(RULES)) if (ruleOn(k)) for (const i of r.at) list[i] = r[night ? 'night' : 'day']; return list;
}
// Arabic letters do not stand in the middle of their line, and each word differs. This gives how far to move words, one under the other, so that what is drawn of them is centred.
let pen = null;
function sit(words, gap = 1.05) {
  pen ??= document.createElement('canvas').getContext('2d'); pen.font = '100px "Amiri Quran"'; const m = words.map((w) => pen.measureText(w)), base = (m[0].fontBoundingBoxAscent - m[0].fontBoundingBoxDescent) / 200, half = ((words.length - 1) * gap) / 2;
  return `0 ${(-(-half + base - m[0].actualBoundingBoxAscent / 100 + half + base + m.at(-1).actualBoundingBoxDescent / 100) / 2).toFixed(3)}em`;
}
// The font of a page has its colours inside, so another paper or rule loads it again. The old one stays until the new one is ready.
function face1(n) {
  const page = String(n)[0] === 't', list = page ? inks() : null, key = String(list), was = faces.get(n); if (was?.key === key) return was.ok;
  const it = { key }; it.ok = (async () => {
    const b = await waqfa.home('mushafFont', n, list); if (!b) return false; const f = new FontFace(family(n), b, page ? { ascentOverride: '148.24%', descentOverride: '79.44%', lineGapOverride: '0%' } : {}); await f.load(); if (was) await was.ok;
    if (faces.get(n) !== it) return true; document.fonts.add(f); if (was?.face) document.fonts.delete(was.face); it.face = f; return true;
  })().catch(() => false).then((ok) => { if (!ok && faces.get(n) === it) faces.delete(n); return ok; });
  faces.set(n, it); return it.ok;
}
const recolour = () => { for (const p of Q.pages) if (p.taj) face1(`t${p.page}`); };

// ---- drawing ----
const WIDE = 960; // the narrowest window that has room for two pages
const roomy = () => innerWidth - (document.body.classList.contains('full') ? 150 : 640) >= (innerHeight - 150) * 1.25, twoOn = () => (pref('qTwo') ? pref('qTwo') === '1' : roomy()); // an open book where it fits beside the side panel, until the person chooses
const LINE = 16300; // how wide a full line of the print is, in thousandths of the font size
const PAGE = Art.PAGE, BARE = { w: 18.7, h: 29.3 };
// The plain page has only the text, larger. The painted frame and the book around it are a choice.
const bare = () => pref('qFrame') !== '1', size = () => (bare() ? BARE : PAGE);
// The signs in the edge: every quarter of a hizb, the start of a juz, and the verses of sajda.
function signs(p) {
  const row = (n, last) => { const has = (l) => l.some((x) => x[0] === n); return last ? p.lines.findLastIndex(has) : p.lines.findIndex(has); }, out = [];
  const add = (line, cls, words, title) => { const x = el('span', { className: `sign ${cls}`, title }, el('span', {}, ...words.map((w) => el('i', {}, w)))); x.firstChild.style.translate = sit(words, cls.endsWith(' q') ? 1 : 1.05); x.style.setProperty('--at', line); out.push(x); return x; };
  for (const [n, i] of p.quarters) {
    const h = Math.floor(i / 4) + 1, q = i % 4, line = row(n), name = `${L.t('qHizb', { n: h })}`; if (p.page < 3) continue;
    if (i % 8 === 0) { const j = i / 8 + 1; add(line, 'juz', ['الجزء', arNum(j)], L.t('qJuz', { n: j })); add(line, 'hz under', ['الحزب', arNum(h)], name); }
    else add(line, `hz${q ? ' q' : ''}`, q ? [...[['ربع'], ['نصف'], ['ثلاثة', 'أرباع']][q - 1], `الحزب ${arNum(h)}`] : ['الحزب', arNum(h)], q ? `${name}, ${['¼', '½', '¾'][q - 1]}` : name);
  }
  for (const n of p.sajda) add(row(n, true), 'saj', ['سجدة'], L.t('qSajda')); return out;
}
// Names as the print writes them above the page. Short surahs that share a page share one drawing.
const NAMES = [[1, 1]]; { let g = 2; for (const k of [...Array(84).fill(1), 2, 1, 1, 1, 2, 2, 2, 2, 2, 2, 3, 3, 3, 3]) { NAMES.push([g, k]); g += k; } }
const headName = (s) => (s === 1 ? '\uf1f8' : String.fromCharCode(0xf26c + NAMES.findIndex(([g, k]) => s >= g && s < g + k) - 1));
const centred = (t) => el('b', {}, el('span', { style: `translate:${sit([t])}` }, t));
// A silk ribbon at the top of a page keeps the place of the whole page.
const ribbon = (n) => { const on = !!Q.ribbons?.includes(n), b = el('button', { className: 'ribbon', title: L.t(on ? 'qRibOff' : 'qRibOn'), 'aria-label': `${L.t(on ? 'qRibOff' : 'qRibOn')}: ${L.t('qPgN', { n })}`, onclick: async (e) => { e.stopPropagation(); await waqfa.home('pageMark', n); await loadMarks(); b.replaceWith(ribbon(n)); if (Q.panel === 'marks') panel(); } }); b.setAttribute('aria-pressed', on); return b; };
// The foot of a page: its number, a button for "I have read this page", and a sign on the page where the next reading starts.
function foot(n) {
  const q = Q.q, on = q.read.includes(n), b = el('button', { className: 'read', title: L.t(on ? 'qReadOff' : 'qReadOn'), 'aria-label': `${L.t('qReadOn')}: ${L.t('qPgN', { n })}`, onclick: (e) => { e.stopPropagation(); readPage(n); } }, svg(GI.tick), el('span', { className: 'long' }, L.t(on ? 'qReadIs' : 'qReadOn')), el('span', { className: 'short' }, L.t(on ? 'qReadIs' : 'qReadQ'))); b.setAttribute('aria-pressed', on);
  return el('footer', {}, centred(arNum(n)), b, n === q.page && (q.read.length || q.page > 1 || q.done) ? el('span', { className: 'from' }, svg(GI.play), L.t('qStart')) : '');
}
async function readPage(n) {
  const r = await waqfa.home('quranDone', n); if (!r || tab !== 'quran') return; if (r.finished) return finished();
  const q = Q.q, now = await waqfa.home('quran', q.shown); if (tab !== 'quran' || q !== Q.q) return; Object.assign(q, { page: now.page, read: now.read, done: now.done, today: now.today, goal: now.goal, ends: now.ends, kahf: now.kahf }); qShown = q.shown === q.page ? null : q.shown;
  for (const x of document.querySelectorAll('.spread .pg[data-page]')) x.querySelector('footer').replaceWith(foot(+x.dataset.page)); document.querySelector(`.pg[data-page="${n}"] .read`)?.focus({ preventScroll: true }); if (Q.panel === 'mine') panel();
  const next = Math.min(604, n + 1); if (!r.on) return tip(L.t('qTipOff', { n }));
  if (r.moved) return tip(L.t(q.every ? 'qTipNext' : 'qTipSaved', { n: q.page }));
  tip(L.t('qTipKept', { n: q.page }), q.kahf && n >= 293 && n <= 304 ? null : [L.t('qTipMove', { n: next }), async () => { await waqfa.home('quranMove', next); qShown = q.shown; quran(); tip(L.t(q.every ? 'qTipNext' : 'qTipSaved', { n: next })); }]);
}
// A word about what a click did. It goes away by itself.
function tip(text, act) {
  clearTimeout(Q.tip); $('qTip')?.remove(); const box = document.querySelector('.book'); if (!box) return; const x = el('div', { id: 'qTip', role: 'status' }, el('span', {}, text), act ? el('button', { onclick: () => { x.remove(); act[1](); } }, act[0]) : ''); document.querySelector('.mu-main').append(x); Q.tip = setTimeout(() => x.remove(), act ? 9000 : 4500);
}
const finished = () => { Q.sel = null; qShown = null; $('view').replaceChildren(el('div', { className: 'q-fin' }, el('h1', {}, L.t('qFin')), el('p', { className: 'soft' }, L.t('qFinL')), el('button', { className: 'main', onclick: () => quran() }, surahName(Q.q.surahs[0])))); };
function sheet(p) {
  const s = Q.index.surahs, at = Q.q.surahsOn[p.page], left = p.page % 2 === 0, open = p.lines.length < 15, page = el('section', { className: `pg ${left ? 'left' : 'right'}${open ? ' open' : ''}`, 'aria-label': `${L.t('qPage', { n: p.page })}` });
  let k = 0, seen = 0; const T = Q.index.tajweed, glyphs = (w) => (p.taj ? [...w].map(() => { if (T.lack[p.page] === seen++) return ''; if (T.skip[p.page] === k) k++; return String.fromCharCode(T.first + k++); }).join('') : w), lines = p.lines.map((l, i) => {
    if (l[0][0] === 'h') return el('div', { className: 'ln sura' }, el('span', {}, String.fromCharCode(0xf1f8 + l[0][1] - 1)));
    if (l[0][0] === 'b') return el('div', { className: 'ln bas' }, l[0][2]);
    const row = el('div', { className: 'ln' }), wide = (p.taj && T.widths[p.page]?.[i]) || p.widths[i];
    if (wide > 15000) row.style.transform = `scaleX(${(LINE / wide).toFixed(4)})`; // a full line reaches both edges, as in print
    for (const [n, words, end] of l) {
      for (const w of words ? words.split(' ') : []) { const x = el('span', { className: w[0] === '#' ? 'rub' : 'w' }, glyphs(w.replace('#', ''))); x.dataset.n = n; row.append(x); }
      if (end) { const x = el('span', { className: 'e' }, glyphs(end)); x.dataset.n = n; row.append(x); }
    }
    return row;
  });
  page.style.setProperty('--face', family(fontOf(p))); page.dataset.page = p.page; if (p.taj) page.classList.add('taj');
  page.append(el('header', {}, el('span', { className: at === 1 ? 'first' : '', 'aria-label': `سورة ${s[at - 1].ar}` }, headName(at)), el('span', { 'aria-label': `الجزء ${arNum(p.juz)}` }, String.fromCharCode(0xf2d0 + p.juz - 1))),
    el('div', { className: 'lines' }, ...lines, open ? el('div', { className: 'ln sura' }, centred(`آياتها ${arNum(s[at - 1].count)}`)) : '', ...signs(p)), foot(p.page), ribbon(p.page));
  return page;
}
// The same page as plain text, larger if wanted and with the translation under each verse.
function plain(q) {
  const words = L.code !== 'ar' && localStorage.qTr === '1', body = el('div', { className: `q-text${words ? ' both' : ''}`, dir: 'rtl', lang: 'ar', style: `--q:${[26, 30, 35, 41, 48][qSize()]}px` }); let run = null;
  for (const a of q.ayahs) {
    if (a.a === 1 || !run) {
      if (a.a === 1) body.append(el('h2', { id: `s${a.s}` }, `سورة ${q.surahs[a.s - 1].ar}`), ...(a.s === 1 || a.s === 9 ? [] : [el('p', { className: 'q-bas' }, q.bas)]));
      run = el(words ? 'div' : 'p', { className: 'q-run' }); body.append(run);
    }
    const ar = a.ar.replace(/ (?=[\u06d6-\u06ed])/g, '\u00a0'), mark = el('span', { className: 'q-no' }, `\u06dd${arNum(a.a)}`), v = el(words ? 'p' : 'span', { className: 'v' }, ar + '\u00a0', mark); // a pause sign stays with its word
    v.dataset.n = a.n; run.append(v, words ? el('p', { className: 'q-tr', dir: 'ltr', lang: L.code }, `${a.a}. ${a.tr}`) : ' ');
  }
  return el('section', { className: 'q-sheet', tabIndex: 0, 'aria-label': L.t('qPage', { n: q.shown }) }, body);
}

async function quran(turned = 0) {
  const turn = ++Q.busy; if (!Q.index || Q.index.lang !== L.code) Q.index = { ...(await waqfa.home('mushafIndex', tajOn())), lang: L.code }; if (!Q.index.reciters.some((r) => r.id === Play.opt('who'))) delete localStorage.qr_who; // a reciter who left the list
  const q = await waqfa.home('quran', qShown); if (tab !== 'quran' || !q || turn !== Q.busy) return;
  Q.two = twoOn() && !textView() && innerWidth >= WIDE; Q.solo = document.body.classList.contains('full') || innerWidth < 760 || (Q.two && !roomy()); const first = Q.two && q.shown % 2 === 0 ? q.shown - 1 : q.shown;
  const pages = await waqfa.home('mushaf', Q.two ? [first, first + 1] : [q.shown]); if (tab !== 'quran' || turn !== Q.busy) return;
  Q.q = q; Q.pages = pages; for (const p of pages) p.taj = tajOn() && !Q.noTaj; if (!Q.list) await loadMarks(); await document.fonts.load('20px "Amiri Quran"'); if (tab !== 'quran' || turn !== Q.busy) return; if (Q.sel != null && !shows(Q.sel)) { Q.sel = null; if (Q.panel === 'verse') Q.panel = Q.back || 'mine'; } q.surahsOn = Object.fromEntries(pages.map((p) => [p.page, Q.index.surahs.findLastIndex((s) => s.first <= p.from) + 1])); q.ayahs.forEach((a, i) => { const p = pages.find((x) => x.page === q.shown); a.n = p.from + i; });
  const wasText = textView(); shell(); drawBook(turned, turn); if (document.body.classList.contains('full') !== !!Q.wasFull) { Q.wasFull = !Q.wasFull; if (Q.wasFull) wake(2500); } if (wasText !== textView()) bar(); panel(); player();
  if (!wasText) {
    const need = [...new Set([0, 1, ...pages.map(fontOf)])], ok = await Promise.all(need.map(face1)); if (tab !== 'quran' || turn !== Q.busy) return;
    if (ok.some((x, i) => !x && String(need[i])[0] === 't') && !Q.noTaj) { Q.noTaj = true; return quran(turned); } // without the internet the page may be there in one colour
    if (ok.includes(false)) { Q.noFont = true; return quran(); } // the text view stands in until the pages can be downloaded
    document.querySelector('.book')?.classList.remove('wait'); if (turned) flip(Q.old, turned); Q.old = null; const near = pages.at(-1).page + 1; if (near <= 604) waqfa.home('mushaf', [near]).then(([p]) => face1(pages[0].taj ? `t${p.page}` : p.font)).then(() => waqfa.home('mushafAll', !!pages[0].taj));
  }
}
const goPage = (n, by = 0) => { Q.noTaj = false; n = Math.min(604, Math.max(1, n)); qShown = n === Q.q.page ? null : n; return quran(by); };
const turnPage = (by) => { const to = by > 0 ? Q.pages.at(-1).page + 1 : Q.pages[0].page - 1; if (to >= 1 && to <= 604) return goPage(to, by); };
const shows = (n) => Q.pages.some((p) => n >= p.from && n <= p.to);
async function goVerse(n, open = true) { const v = await waqfa.home('verse', n); if (!v) return; if (!shows(n)) await goPage(v.page); pick(n, open); }

// The frame of the tab is made once. Typing in the search box must not lose its place when the page turns.
function shell() {
  if (!document.querySelector('.mu')) {
    const box = el('input', { type: 'search', id: 'qFind', placeholder: L.t('qFindS'), title: L.t('qFindL'), 'aria-label': L.t('qFindL'), value: Q.query, oninput: (e) => { Q.query = e.target.value; clearTimeout(Q.wait); Q.wait = setTimeout(search, 160); }, onkeydown: (e) => { if (e.key === 'Enter') { clearTimeout(Q.wait); search().then(() => { const g = Q.find?.go[0], h = Q.find?.hits[0]; if (g) goPlace(g); else if (h) goVerse(h.n); }); } if (e.key === 'Escape') { closeFind(); e.target.blur(); } } });
    $('view').replaceChildren(el('div', { className: 'mu' }, el('header', { className: 'mu-bar' }, el('div', { className: 'mu-at' }), el('label', { className: 'mu-find' }, svg(GI.find), box), el('div', { className: 'mu-tools' })), el('div', { className: 'mu-main' }, el('div', { className: 'book' }), el('aside', { className: 'q-side' }))));
    const bk = document.querySelector('.book'); new ResizeObserver(fit).observe(bk);
    bk.onclick = (e) => { const n = e.target.closest('[data-n]')?.dataset.n; if (n != null) (+n === Q.sel && Q.panel === 'verse' && !pref('qHide') ? pick(null) : pick(+n)); };
  }
  bar();
}
const sideOn = () => !Q.solo || !!Q.side || ['verse', 'find'].includes(Q.panel);
function bar() {
  const s = Q.index.surahs[Q.q.surahsOn[Q.pages[0].page] - 1], own = qSurah && Q.q.ayahs.some((a) => a.s === qSurah) ? Q.index.surahs[qSurah - 1] : s, text = textView(), on = (k) => (k === 'qTwo' ? twoOn() : pref(k) === '1');
  document.querySelector('.mu-at').replaceChildren(el('h1', {}, surahName(own)), el('p', { className: 'soft' }, `${L.t('qJuz', { n: Q.pages[0].juz })}${comma()}${Q.two ? L.t('qPages2', { a: Q.pages[0].page, b: Q.pages.at(-1).page }) : L.t('qPage', { n: Q.q.shown })}`));
  const seg = (k, v) => { const b = el('button', { id: k, onclick: () => { pref('qView', v); if (!v) Q.noFont = false; quran(); } }, L.t(k)); b.setAttribute('aria-pressed', text === !!v); return b; };
  const flip = (k, icon, name, then = () => quran()) => { const b = tool(icon, name, { id: k, onclick: () => { pref(k, on(k) ? (k === 'qTwo' ? '0' : '') : '1'); then(); } }); b.setAttribute('aria-pressed', on(k)); return b; };
  const larger = (d) => el('button', { className: 'ib', title: L.t(d < 0 ? 'qSmall' : 'qBig'), 'aria-label': L.t(d < 0 ? 'qSmall' : 'qBig'), disabled: qSize() + d < 0 || qSize() + d > 4, onclick: () => { localStorage.qSize = qSize() + d; quran(); } }, d < 0 ? 'A−' : 'A+');
  const taj = tool('taj', 'qTajL', { id: 'qTaj', onclick: () => { pref('qTaj', tajOn() ? '0' : '1'); Q.noTaj = false; Q.index = null; quran(); } }); taj.setAttribute('aria-pressed', tajOn());
  const side = tool('side', 'qSide', { id: 'qSide', onclick: () => { Q.side = !sideOn(); if (!Q.side) { Q.panel = 'mine'; Q.sel = null; paint(); } panel(); bar(); } }); side.setAttribute('aria-pressed', sideOn());
  const full = tool('full', 'qFull', { id: 'qFull', onclick: () => waqfa.home('fullScreen', !document.body.classList.contains('full')) }); full.setAttribute('aria-pressed', document.body.classList.contains('full'));
  document.querySelector('.mu-tools').replaceChildren(el('span', { className: 'seg' }, seg('qMus', ''), seg('qTxt', 'text')), larger(-1), larger(1), text || innerWidth < WIDE ? '' : flip('qTwo', 'two', 'qTwoL'), text ? '' : taj, text ? '' : flip('qFrame', 'frame', 'qFrameL', () => { drawBook(); bar(); }), text ? '' : flip('qHide', 'hide', 'qHideL', () => { Q.open.clear(); Test.end(); Test.view = null; Test.state = Test.state === 'done' ? '' : Test.state; if (Q.panel === 'test') Q.panel = 'mine'; drawBook(); bar(); panel(); Test.show(); }),
    ...(text ? [L.code === 'ar' ? '' : el('label', { className: 'opt' }, el('input', { type: 'checkbox', role: 'switch', className: 'switch', id: 'qTr', checked: localStorage.qTr === '1', onchange: (e) => { localStorage.qTr = e.target.checked ? '1' : ''; quran(); } }), el('span', {}, L.t('qTr')))] : [el('span', { className: 'papers', role: 'group', 'aria-label': L.t('qPaper') }, ...['cream', 'white', 'mint', 'night'].map((c) => { const b = el('button', { className: `paper ${c}`, title: L.t(`qp_${c}`), 'aria-label': L.t(`qp_${c}`), onclick: () => { pref('qPaper', paper() === c ? '' : c); drawBook(); bar(); } }); b.setAttribute('aria-pressed', paper() === c); return b; }))]), Q.solo ? side : '', full);
}
const paper = () => pref('qPaper') || (({ light: false, dark: true }[document.documentElement.style.colorScheme] ?? matchMedia('(prefers-color-scheme: dark)').matches) ? 'night' : 'cream');
// The page that turns: strips of it, each hinged on the one before, so it bends like paper. It lies over the new pages and is taken away at the end.
let flying = null;
const land = () => { cancelAnimationFrame(flying?.frame); flying?.box.remove(); flying = null; };
function flip(old, by) {
  land(); const now = document.querySelector('.spread'), box = document.querySelector('.book-in'); if (old && now && bare()) { now.classList.add(by > 0 ? 'came' : 'goes'); return; } if (!old || !now || qSize() || matchMedia('(prefers-reduced-motion: reduce)').matches || box.scrollHeight > box.clientHeight + 4) return;
  const pages = (x) => [...x.querySelectorAll(':scope > .pg')], a = pages(by > 0 ? old : now), b = pages(by > 0 ? now : old), two = Q.two && a.length === 2 && b.length === 2; if (a.length !== b.length || (a.length === 2 && !two)) return;
  const copy = (x) => { const c = x.cloneNode(true); for (const e of c.querySelectorAll('[data-n]')) delete e.dataset.n; return c; }; // only the real pages can be clicked
  // In a book read from right to left the left page turns to the right. One page alone turns around its right edge, and its back is empty paper.
  const front = copy(two ? a[1] : a[0]), back = two ? copy(b[0]) : el('section', { className: 'pg blank' }), still = by > 0 ? (two ? copy(a[0]) : '') : copy(two ? b[1] : b[0]), N = 9, W = PAGE.w, leaf = el('div', { className: 'leaf' }), over = el('div', { className: `flip${two ? '' : ' one'}`, 'aria-hidden': 'true' });
  if (still) { still.classList.add('still', by > 0 ? 'at-right' : 'at-left'); over.append(still); }
  const strips = []; let into = leaf; const side = (page, i, name) => { const c = i ? page.cloneNode(true) : page, f = el('div', { className: `face ${name}` }, c, el('i')); c.style.left = `${name === 'front' ? -(N - 1 - i) * (W / N) : -i * (W / N)}em`; return f; };
  const fronts = [front, ...Array.from({ length: N - 1 }, () => front.cloneNode(true))], backs = [back, ...Array.from({ length: N - 1 }, () => back.cloneNode(true))];
  for (let i = 0; i < N; i++) { const s = el('div', { className: 'strip' }, side(fronts[i], i, 'front'), side(backs[i], i, 'back')); into.append(s); strips.push(s); into = s; }
  const shade = el('div', { className: 'cast' }); over.append(shade, leaf); now.append(over); box.classList.add('turning');
  const long = 760, begin = performance.now(), me = (flying = { box: over, frame: 0 }), ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
  const step = (time) => {
    if (flying !== me) return; const raw = Math.min(1, Math.max(0, (time - begin) / long)), t = by > 0 ? ease(raw) : 1 - ease(raw), up = Math.sin(Math.PI * t), bend = (by > 0 ? -1 : 1) * up * 7.5, base = 180 * t - (bend * (N - 1)) / 2; let sum = 0, before = null;
    strips.forEach((s, i) => { const turn = i ? bend : base; sum += turn; s.style.transform = `rotateY(${turn.toFixed(2)}deg)`; const dark = (1 - Math.abs(Math.cos((sum * Math.PI) / 180))) * 0.4, ink = (x) => `rgb(36 20 4/${x.toFixed(3)})`, from = before ?? dark; before = dark; s.children[0].lastChild.style.background = `linear-gradient(to left,${ink(from)},${ink(dark)})`; s.children[1].lastChild.style.background = `linear-gradient(to right,${ink(from * 0.75)},${ink(dark * 0.75)})`; });
    shade.style.opacity = (up * 0.5).toFixed(3); shade.classList.toggle('past', t > 0.5); if (!two) leaf.style.opacity = Math.min(1, (1 - t) * 3).toFixed(3);
    if (raw < 1) me.frame = requestAnimationFrame(step); else { land(); box.classList.remove('turning'); }
  };
  step(begin);
}
function drawBook(turned = 0, turn) {
  const bk = document.querySelector('.book'), text = textView(), side = (by, icon, name) => tool(icon, name, { className: `ib turn ${by > 0 ? 'fore' : 'back'}`, disabled: by > 0 ? Q.pages.at(-1).page >= 604 : Q.pages[0].page <= 1, onclick: () => turnPage(by) });
  bk.className = `book ${paper()}${text ? ' text' : bare() ? ' bare' : ''}${Q.two ? ' two' : ''}${pref('qHide') === '1' && !text ? ' hide' : ''}${!text && turn && !Q.pages.every((p) => document.fonts.check(`20px ${family(fontOf(p))}`) && faces.has(fontOf(p))) ? ' wait' : ''}`;
  // Like the book itself, it is read from right to left: the next page is on the left.
  const inner = text ? plain(Q.q) : el('div', { className: 'spread' }, el('i', { className: 'edge l' }), el('i', { className: 'edge r' }), ...Q.pages.map(sheet)); Q.old = turned && !text ? document.querySelector('.spread') : null; land();
  if (!text) { recolour(); const c = paper(), done = Q.pages[0].page / 604; for (const k of ['left', 'right', 'panel', 'sign', 'juz', 'arch', 'number']) bk.style.setProperty(`--${k}`, Art.picture(k, c)); bk.style.setProperty('--grain', Art.paper()); inner.style.setProperty('--le', `${(0.2 + 0.65 * (1 - done)).toFixed(2)}em`); inner.style.setProperty('--re', `${(0.2 + 0.65 * done).toFixed(2)}em`); }
  bk.replaceChildren(side(1, 'left', 'qNextP'), el('div', { className: 'book-in' }, Q.noFont && pref('qView') !== 'text' ? el('div', { className: 'q-off', role: 'status' }, el('span', {}, L.t('qNoFont')), el('button', { id: 'qRetry', onclick: () => { Q.noTaj = false; Q.noFont = false; quran(); } }, L.t('qRetry'))) : '', inner, text ? '' : el('p', { className: 'q-load', role: 'status' }, L.t('qLoad'))), side(-1, 'right', 'qPrev'));
  fit(); paint(); for (const x of bk.querySelectorAll('.book-in,.q-sheet')) x.addEventListener('scroll', near, { passive: true }); near(); if (text) { const h = qSurah && $(`s${qSurah}`); inner.scrollTop = h ? h.offsetTop - 12 : 0; }
}
// The largest page that fits, or larger with a scroll bar when the person asks for it.
function fit() {
  const x = document.querySelector('.book-in'); if (!x || !document.querySelector('.spread')) return; const w = x.clientWidth - 8, h = x.clientHeight - 8, n = Q.two ? 2 : 1, wide = n * size().w + (bare() ? 0 : 3), tall = size().h + (bare() ? 0 : 1.3); // with the cover
  const f = Math.max(11, Math.min(w / wide, h / tall)); x.style.setProperty('--f', `${Math.min(w / wide, f * [1, 1.2, 1.45, 1.75, 2.1][qSize()]).toFixed(2)}px`);
}
function paint() {
  const bk = document.querySelector('.book'); if (!bk) return; const seen = {};
  for (const x of bk.querySelectorAll('[data-n]')) { const n = +x.dataset.n, i = x.className.startsWith('w') ? (seen[n] = (seen[n] ?? 0) + 1) - 1 /* a verse never goes over to the next page */ : -1; x.classList.toggle('sel', n === Q.sel); x.classList.toggle('on', n === Play.n && Play.on); const t = Test.view?.verses[n], no = i >= 0 && !!t?.wrong.includes(i + 1), ok = i >= 0 && !no && !!t?.said.includes(i + 1); const say = i >= 0 && Test.say?.n === n && i + 1 >= Test.say.a && i + 1 <= Test.say.b; x.classList.toggle('known', Q.open.has(n) || no || ok || say || (i >= 0 && !!t?.free.includes(i + 1))); x.classList.toggle('due', i >= 0 && Test.on && Test.view?.here?.[0] === n && Test.view.here[1] === i + 1); x.classList.toggle('say', say); x.classList.toggle('no', no); x.classList.toggle('ok', ok); x.classList.toggle('good', i < 0 && t?.mark === 'good'); x.classList.toggle('bad', i < 0 && t?.mark === 'bad'); x.classList.toggle('hit', i >= 0 && !!Q.words[n]?.includes(i)); const c = Q.marks?.[n]; if (c) x.dataset.c = c; else delete x.dataset.c; }
  Test.show();
  // The words stay clean. A fine line beside the text shows how far a verse goes, and a tab on the edge of the page where a marked one begins.
  for (const x of bk.querySelectorAll('.pg:not(.still) .bar,.tab')) x.remove(); if (textView()) return;
  Q.pages.forEach((p, k) => {
    const page = bk.querySelectorAll('.spread>.pg')[k], box = page?.querySelector('.lines'); if (!box) return; const lines = [...box.querySelectorAll('.ln')].map((l) => new Set([...l.querySelectorAll('[data-n]')].map((x) => +x.dataset.n))), tops = [...box.querySelectorAll('.ln')];
    const place = (n) => [lines.findIndex((l) => l.has(n)), lines.findLastIndex((l) => l.has(n))], em = parseFloat(getComputedStyle(box).fontSize);
    for (const [n, cls] of [[Q.sel, 'at'], [Play.on ? Play.n : null, 'say']]) { if (n == null) continue; const [i, j] = place(n); if (i < 0) continue; const b = el('i', { className: `bar ${cls}` }); b.style.top = `${tops[i].offsetTop / em + 0.2}em`; b.style.height = `${(tops[j].offsetTop + tops[j].offsetHeight - tops[i].offsetTop) / em - 0.4}em`; box.append(b); }
    const used = {}; for (const [n, c] of Object.entries(Q.marks || {})) { const [i] = place(+n); if (i < 0) continue; const more = (used[i] = (used[i] ?? -1) + 1), t = el('button', { className: `tab mk-${c}`, title: verseName({ s: Q.index.surahs.findLastIndex((x) => x.first <= n) + 1, a: n - Q.index.surahs.findLast((x) => x.first <= n).first + 1 }), onclick: () => pick(+n) }); t.setAttribute('aria-label', `${L.t('qMark')}: ${t.title}`); t.style.top = `${3 + (tops[i].offsetTop + tops[i].offsetHeight / 2) / em + more * 0.62}em`; page.append(t); }
  });
}

// ---- one verse ----
async function pick(n, open = true) {
  if (n == null) { Q.sel = null; if (Q.panel === 'verse') Q.panel = Q.back || 'mine'; paint(); return panel(); }
  if (!shows(n)) return goVerse(n, open); if (Test.hearing) return Test.jump(n);
  Q.sel = n; Q.open.add(n); paint(); document.querySelector('.book .sel')?.scrollIntoView({ block: 'nearest' }); if (!Play.on) player();
  if (open) { if (Q.panel !== 'verse') Q.back = Q.panel; Q.panel = 'verse'; panel(); }
}
// In full screen there is only the page. The tools and the player come when the mouse goes to an edge, and leave again.
const wake = (ms = 700) => { document.body.classList.add('awake'); clearTimeout(Q.sleep); const rest = () => { if (document.querySelector(':is(.mu-bar,#player):hover,.mu-bar input:focus,#player :focus-visible,dialog[open]')) { Q.sleep = setTimeout(rest, 700); return; } document.body.classList.remove('awake'); }; Q.sleep = setTimeout(rest, ms); };
addEventListener('mousemove', (e) => { if (document.body.classList.contains('full') && tab === 'quran' && (e.clientY < 70 || e.clientY > innerHeight - 70)) wake(); });
addEventListener('focusin', (e) => { if (e.target.closest?.('.mu-bar,#player')) wake(); });
const step1 = (by) => { const n = Q.sel == null ? (by > 0 ? Q.pages[0].from : Q.pages.at(-1).to) : Q.sel + by; if (n >= 0 && n < 6236) return goVerse(n); };
async function loadMarks() { const [list, pages] = await Promise.all([waqfa.home('quranMarks'), waqfa.home('pageMarks')]); Q.list = list; Q.ribbons = pages; Q.marks = Object.fromEntries(list.filter((x) => x.colour).map((x) => [x.n, x.colour])); }
async function verse(box) {
  const v = await waqfa.home('verse', Q.sel); if (!v || v.n !== Q.sel || Q.panel !== 'verse') return; const saved = Q.list.find((x) => x.n === v.n), colour = Q.marks[v.n], on = Play.on && Play.n === v.n;
  const mark = async (c) => { await waqfa.home('quranMark', v.n, c === colour ? null : c); await loadMarks(); paint(); panel(); };
  const note = el('textarea', { id: 'qNote', rows: 2, maxLength: 2000, value: saved?.note || '', placeholder: L.t('qNoteL'), 'aria-label': L.t('qNoteL'), onchange: async (e) => { await waqfa.home('quranNote', v.n, e.target.value); await loadMarks(); } });
  const id = Q.index.tafsir.includes(pref('qTaf')) ? pref('qTaf') : Q.index.tafsir[0], out = el('p', { className: 'taf', dir: 'rtl', lang: 'ar' }), from = el('p', { className: 'soft taf-from' });
  const load = async () => { out.textContent = L.t('qWait'); const t = await waqfa.home('tafsir', v.n, id); if (Q.sel === v.n) { out.textContent = t ? t.text || L.t('qTafNone') : L.t('qNoTaf'); out.dir = t?.text ? 'rtl' : L.dir; from.textContent = [t?.from ? L.t('qTafFrom', { v: `${v.s}:${t.from}` }) : '', t && id === 'ar.qutb' ? L.t('qTafBy', { s: 'quran-tafsir.net' }) : ''].filter(Boolean).join(' '); } };
  const taf = el('details', { id: 'qTaf', open: (localStorage.qTafOpen ?? (L.code === 'ar' ? '1' : '')) === '1', ontoggle: (e) => { localStorage.qTafOpen = e.target.open ? '1' : ''; if (e.target.open && !out.textContent) load(); } }, el('summary', {}, L.t('qTaf')), Pick.tafsir(id), from, out);
  if (taf.open) load();
  box.replaceChildren(el('header', { className: 'v-head' }, tool('up', 'qPrevV', { id: 'qPrevV', disabled: v.n === 0, onclick: () => step1(-1) }), el('h2', {}, verseName(v)), tool('down', 'qNextV', { id: 'qNextV', disabled: v.n === 6235, onclick: () => step1(1) }), tool('stop', 'close', { id: 'qShut', onclick: () => pick(null) })),
    el('div', { className: 'v-acts' }, el('button', { className: 'main', id: 'qPlay', onclick: () => (Play.on && Play.n === v.n ? Play.toggle() : Play.start(v.n)) }, svg(on && !Play.held ? GI.pause : GI.play), L.t(on && !Play.held ? 'qPause' : 'qListen')), tool('copy', 'qCopy', { id: 'qCopy', onclick: async (e) => { const b = e.currentTarget; if (await waqfa.home('verseCopy', v.n)) { b.title = L.t('qCopied'); b.classList.add('done'); } } })),
    el('div', { className: 'v-marks', role: 'group', 'aria-label': L.t('qMark') }, el('span', {}, L.t('qMark')), ...['gold', 'green', 'blue', 'red'].map((c) => { const b = el('button', { className: `mk-${c}`, 'aria-label': `${L.t('qMark')}: ${L.t('qc_' + c)}`, title: L.t('qc_' + c), onclick: () => mark(c) }); b.setAttribute('aria-pressed', c === colour); return b; })),
    v.sajda ? el('p', { className: 'soft' }, L.t('qSajda')) : '', el('p', { className: 'v-ar', dir: 'rtl', lang: 'ar' }, v.ar), v.tr ? el('p', { className: 'v-tr' }, v.tr) : '', taf, note);
}

// ---- the side ----
function panel() {
  const box = document.querySelector('.q-side'); if (!box) return; document.querySelector('.mu').classList.toggle('alone', !sideOn()); $('qSide')?.setAttribute('aria-pressed', sideOn()); if (!Q.list) return void loadMarks().then(() => { paint(); panel(); });
  if (Q.panel === 'verse' && Q.sel != null) return void verse(box); if (Q.panel === 'verse') Q.panel = 'mine';
  if (Q.panel === 'find') return found(box);
  const press = (k) => { const b = el('button', { id: `q_${k}`, onclick: () => { Q.panel = k; panel(); } }, L.t(`qt_${k}`)); b.setAttribute('aria-pressed', Q.panel === k); return b; };
  box.replaceChildren(el('div', { className: 'seg q-tabs' }, press('mine'), press('list'), press('marks'), ...(Test.view && !Test.on ? [press('test')] : [])), ...({ mine, list, marks: markList, test: Test.list })[Q.panel]()); box.querySelector('.now')?.scrollIntoView({ block: 'center' });
}
function mine() {
  const q = Q.q, on = Q.pages.map((p) => p.page), here = on.includes(q.page);
  const read = async () => { let end = false; for (const p of on.filter((p) => !here || p >= q.page)) end = (await waqfa.home('quranRead', p))?.finished || end; qSurah = 0; if (end) return finished(); qShown = here ? null : Math.min(604, on.at(-1) + 1); quran(1); };
  // One arch for each prayer of the day. It fills as the pages that go with it are read.
  const arches = q.goal ? el('div', { className: 'q-day', 'aria-hidden': 'true' }, ...P.map((_, i) => { const full = Math.min(1, Math.max(0, (q.today - i * q.every) / q.every)), x = el('i'); x.style.setProperty('--full', `${full * 100}%`); return x; })) : null;
  return [el('h2', {}, L.t('qToday')), el('p', { className: 'q-count' }, q.goal ? L.t('qOf', { a: q.today, b: q.goal }) : L.t('qNone', { a: q.today })), arches, el('button', { className: 'main', id: 'qRead', onclick: read }, L.t(on.length > 1 && (!here || q.page === on[0]) ? 'qRead2' : 'qRead')),
    q.kahf ? el('div', { className: 'q-kahf' }, el('b', {}, L.t('kahfT')), el('span', {}, q.kahf.next ? L.t('qOf', { a: q.kahf.read, b: 12 }) : L.t('kahfDone')), q.kahf.next ? el('button', { id: 'qKahf', onclick: () => { qSurah = q.kahf.next === 293 ? 18 : 0; goPage(q.kahf.next); } }, L.t('kahfGo')) : null) : null,
    here ? null : el('button', { id: 'qHere', onclick: () => { qSurah = 0; goPage(q.page); } }, L.t('qHere')), here ? null : el('button', { className: 'link', id: 'qMove', onclick: async () => { await waqfa.home('quranMove', on[0]); qShown = null; quran(); } }, L.t('qMove')),
    q.ends ? el('p', { className: 'soft', id: 'qEnds' }, L.t('qEnds', { d: L.date(q.ends, { day: 'numeric', month: 'long', year: 'numeric' }) })) : null, q.done ? el('p', { className: 'soft' }, L.t('qDone', { n: q.done })) : null,
    el('div', { className: 'q-goal' }, el('span', {}, L.t('qGoal')), step({ n: q.every }, 'n', 0, 10, L.t('uPages'), (v) => waqfa.home('quranEvery', v).then(() => quran()))), textView() || !tajOn() ? null : el('div', { className: 'q-taj' }, el('h2', {}, L.t('qTajL')), el('p', { className: 'soft' }, L.t('qTajH')), el('div', { className: 'rules' }, ...Object.entries(RULES).map(([k, r]) => { const b = el('button', { id: `rule_${k}`, style: `--c:${r[paper() === 'night' ? 'night' : 'day']}`, onclick: () => { localStorage[`qTaj_${k}`] = ruleOn(k) ? '0' : '1'; recolour(); panel(); } }, el('i', {}), L.t(`r_${k}`)); b.setAttribute('aria-pressed', ruleOn(k)); return b; }))), el('p', { className: 'soft q-got', hidden: Q.index.fonts.done >= Q.index.fonts.of || textView() }, L.t('qGot', { a: Q.index.fonts.done, b: Q.index.fonts.of }))].filter(Boolean);
}
const item = (big, name, sub, right, go, now) => el('button', { className: `it${now ? ' now' : ''}`, onclick: go }, el('b', {}, big), el('span', {}, el('span', {}, name), el('small', {}, sub)), right ? el('span', { className: 'it-ar', lang: 'ar' }, right) : '');
function list() {
  const juz = Q.juz, s = Q.index.surahs, p = Q.pages, press = (t, v) => { const b = el('button', { onclick: () => { Q.juz = v; panel(); } }, t); b.setAttribute('aria-pressed', !!juz === v); return b; };
  return [el('div', { className: 'sets' }, press(L.t('qSurahs'), false), press(L.t('qJuzs'), true)), el('div', { className: 'its', id: 'qList' }, ...(juz ? Q.index.juz.map((j, i) => item(i + 1, L.t('qJuz', { n: i + 1 }), `${s[j.s - 1].name} ${j.s}:${j.a}${comma()}${L.t('qPg', { n: j.page })}`, '', () => { qSurah = 0; goVerse(j.n, false); }, p[0].juz === i + 1))
    : s.map((x, i) => item(i + 1, x.name, `${L.t('qPg', { n: x.page })}${comma()}${L.t('qVerses', { n: x.count })}`, x.ar, () => { qSurah = i + 1; goPage(x.page); }, Q.q.surahsOn[p[0].page] === i + 1))))];
}
function markList() {
  if (!Q.list.length && !Q.ribbons.length) return [el('p', { className: 'soft q-none' }, L.t('qNoMarks'))]; const on = (n) => Q.index.surahs.findLast((x) => x.page <= n).name;
  return [el('div', { className: 'its', id: 'qMarks' }, ...Q.ribbons.map((n) => { const b = item('', L.t('qPgN', { n }), on(n), '', () => { qSurah = 0; goPage(n); }, Q.pages.some((p) => p.page === n)); b.firstChild.className = 'dot rib'; return b; }), ...Q.list.map((v) => { const b = item('', verseName(v), v.note || v.tr || v.ar, '', () => goVerse(v.n)); b.firstChild.className = `dot mk-${v.colour || 'none'}`; return b; }))];
}

// ---- search ----
const goPlace = (g) => { qSurah = g.kind === 'surah' ? g.n : 0; return g.kind === 'verse' ? goVerse(g.at) : goPage(g.page); };
function closeFind() { Q.query = ''; Q.find = null; Q.words = {}; const b = $('qFind'); if (b) b.value = ''; if (Q.panel === 'find') Q.panel = 'mine'; paint(); panel(); }
async function search() {
  const text = Q.query; if (!text.trim()) return closeFind(); const r = await waqfa.home('quranFind', text); if (text !== Q.query || !r) return; Q.find = r; Q.words = Object.fromEntries(r.hits.map((h) => [h.n, h.words])); Q.panel = 'find'; panel();
}
function found(box) {
  const r = Q.find, name = (g) => { const s = Q.index.surahs[g.key[0] - 1].name; return { verse: `${s} ${g.key[0]}:${g.key[1]}`, surah: L.t('surah', { s }), page: L.t('qPgN', { n: g.n }), juz: L.t('qJuz', { n: g.n }) }[g.kind]; };
  const words = (h) => { const p = el('span', { className: 'hit-ar', dir: 'rtl', lang: 'ar' }), w = h.ar.split(' '), at = []; let k = -1; w.forEach((x, i) => { if (/[\u0621-\u064a\u0671]/.test(x)) k++; at[i] = k; }); const from = Math.max(0, at.indexOf(h.words[0] ?? 0) - 6); if (from) p.append('… '); w.slice(from, from + 22).forEach((x, i) => p.append(h.words.includes(at[from + i]) ? el('mark', {}, x) : x, ' ')); if (w.length > from + 22) p.append('…'); return p; };
  box.replaceChildren(el('header', { className: 'v-head' }, el('h2', {}, r.total === 1 ? L.t('qHit1') : r.total || !r.go.length ? L.t('qHits', { n: new Intl.NumberFormat(L.locale + '-u-nu-latn').format(r.total) }) : L.t('qGoTo')), tool('stop', 'close', { onclick: closeFind })),
    el('div', { className: 'its', id: 'qHits' }, ...r.go.map((g) => item('', name(g), g.kind === 'page' ? '' : L.t('qPg', { n: g.page }), '', () => goPlace(g))), ...r.hits.map((h) => el('button', { className: 'it hit', onclick: () => goVerse(h.n) }, el('span', {}, el('small', {}, `${verseName(h)}${comma()}${L.t('qPg', { n: h.page })}`), words(h), h.words.length || !h.tr ? '' : el('span', { className: 'hit-tr' }, h.tr)))), r.total > r.hits.length ? el('p', { className: 'soft' }, L.t('qMoreHits', { n: r.hits.length })) : '', !r.total && !r.go.length ? el('p', { className: 'soft q-none' }, L.t('qNoHits')) : ''));
}

// ---- recitation ----
// The voice of a verse as plain sound, ready to be joined to the next one (pcm.js).
const ready = new Map();
function verseSound(n, who) {
  const k = `${who} ${n}`; if (!ready.has(k)) { ready.set(k, waqfa.home('recite', n, who).then(async (got) => {
    if (!got) return null; const d = await new OfflineAudioContext(2, 1, Pcm.RATE).decodeAudioData(got.bytes.slice().buffer), at = Math.round((got.from || 0) * Pcm.RATE), side = (k) => d.getChannelData(k).subarray(at, got.length ? at + Math.round(got.length * Pcm.RATE) : undefined); const v = Pcm.trim(side(0), side(d.numberOfChannels > 1 ? 1 : 0)); return got.flow ? { ...Pcm.tight(v), flow: true } : v;
  }).catch(() => null).then((x) => { if (!x) ready.delete(k); return x; })); if (ready.size > 4) ready.delete(ready.keys().next().value); }
  return ready.get(k);
}
// A surah opens with the basmala, but for the first, whose first verse it is, and the ninth, which has none. A few recordings hold it in the first verse already.
const opens = (n, who) => { const s = Q.index.surahs.findIndex((x) => x.first === n); return s > 0 && s !== 8 && !Q.index.reciters.find((r) => r.id === who)?.basmala; };
async function voice({ n, each }, who) {
  if (each > 1 || Play.opt('part') === 'verse' || !opens(n, who)) return verseSound(n, who);
  const [a, b] = await Promise.all([verseSound(0, who), verseSound(n, who)]); return a && b && Pcm.join(Pcm.last(a), { ...b, flow: false });
}
// Two reciters moved to another source in 0.18: under the first one's name was another recording.
if (['ar.minshawimujawwad', 'ar.husarymujawwad'].includes(localStorage.qr_who)) localStorage.qr_who = localStorage.qr_who.replace('ar.', 'ea.');
const Play = {
  on: false, held: false, n: null, sound: null, turn: 0, from: 0, to: 0, fail: false, parts: [], ahead: 30,
  opt(k, v) { const d = { who: 'ar.husary', part: 'on', each: '1', loop: '1', speed: '1', gap: '' }; if (v === undefined) return localStorage[`qr_${k}`] || d[k]; localStorage[`qr_${k}`] = v; },
  // What is recited: on and on, or one verse, page, surah, juz or a passage the person chose.
  async bounds(n) {
    const v = await waqfa.home('verse', n), s = Q.index.surahs[v.s - 1], part = Play.opt('part');
    if (part === 'verse') return [n, n]; if (part === 'surah') return [s.first, s.first + s.count - 1]; if (part === 'page') { const [p] = await waqfa.home('mushaf', [v.page]); return [p.from, p.to]; }
    if (part === 'juz') return [Q.index.juz[v.juz - 1].n, (Q.index.juz[v.juz]?.n ?? 6236) - 1];
    if (part === 'own' && Play.own && Play.own.s === v.s) return [s.first + Play.own.a - 1, s.first + Play.own.b - 1]; return [n, 6235];
  },
  async start(n) { Play.stop(true); Play.on = true; Play.fail = false; Play.last = null; await waqfa.home('reciting', true); const [a, b] = await Play.bounds(n); Play.from = a; Play.to = b; if (n < a || n > b) n = a; return Play.say(n); },
  // The verses are joined into one stream without the silence at their edges, so a page or a surah sounds like one recording.
  // 'parts' is what the stream holds, each with its place in it. 'plan' is the verse that comes after them. 'src' is the verse being written, 'at' the samples written so far and 'tail' the end of the last verse, kept back to fade under the next.
  get end() { return Play.at / Pcm.RATE; },
  async say(n, each = 1, round = 1) {
    const turn = ++Play.turn; clearInterval(Play.clock); Play.sound?.pause(); Play.n = n; Play.held = false; Play.parts = []; Play.plan = { n, each, round }; Play.src = Play.tail = Play.now = null; Play.at = 0; Play.rest = 0; Play.busy = 0; Play.work = Promise.resolve(); Play.show(true);
    const box = (Play.box = new MediaSource()), a = (Play.sound = new Audio()), url = URL.createObjectURL(box); a.src = url; await new Promise((r) => box.addEventListener('sourceopen', r, { once: true })); URL.revokeObjectURL(url); if (turn !== Play.turn) return;
    Play.buf = box.addSourceBuffer(Pcm.type); a.onerror = () => turn === Play.turn && Play.broke(); a.onended = () => turn === Play.turn && Play.stop(); Play.buf.appendBuffer(Pcm.head()); await Play.settled(Play.buf); if (turn !== Play.turn) return;
    await Play.feed(); if (turn !== Play.turn || !Play.parts.length) return; a.playbackRate = +Play.opt('speed'); if (!Play.held) a.play().catch(() => {}); player(); Play.clock = setInterval(() => Play.tick(), 40);
  },
  broke() { Play.stop(); Play.fail = true; player(); },
  after({ n, each, round }) {
    const many = (k) => (Play.opt(k) === 'on' ? Infinity : +Play.opt(k)); if (each < many('each')) return { n, each: each + 1, round };
    if (n < Play.to) return { n: n + 1, each: 1, round }; return round < many('loop') ? { n: Play.from, each: 1, round: round + 1 } : null;
  },
  // Changes to the stream wait for each other.
  then(fn) { const turn = Play.turn; return (Play.work = Play.work.then(() => (turn === Play.turn ? fn(() => turn === Play.turn) : null)).catch(() => turn === Play.turn && Play.broke())); },
  settled: (b) => new Promise((r) => (b.updating ? b.addEventListener('updateend', r, { once: true }) : r())),
  dry: () => Play.sound.currentTime > Play.end - 0.4 && Play.sound.readyState < 3, // the stream has nothing more to play
  // Adds a piece of sound. A phone with little memory takes less than half a minute: then what was heard goes, and less is kept ready from now on.
  async add(b, piece, now) {
    try { b.appendBuffer(piece); } catch (e) { const left = Play.end - now(); if (e.name !== 'QuotaExceededError' || left < 1) throw e; Play.ahead = Math.max(3, Math.min(Play.ahead, left) - 1); if (now() > 1.5) b.remove(0, now() - 1); await Play.settled(b); return false; }
    await Play.settled(b); return true;
  },
  // Keeps half a minute ready ahead of the voice, two seconds at a time. With a pause to repeat after the reciter, one verse at a time.
  feed: () => { Play.busy++; const turn = Play.turn; return Play.then(async (live) => {
    const b = Play.buf, now = () => Play.sound.currentTime;
    while (Play.end - now() < Play.ahead) {
      if (!Play.src) {
        if (!Play.plan || (Play.opt('gap') && Play.parts.length && !Play.dry())) break;
        const p = Play.plan, x = await voice(p, Play.opt('who')); if (!live()) return; if (!x) { if (Play.parts.length && !Play.dry()) { Play.lost = true; return; } return Play.broke(); }
        Play.src = { ...p, x, done: 0, from: Play.end, to: (Play.at + x.size - Pcm.OVER) / Pcm.RATE, last: Play.at + x.size - Pcm.OVER, tail: Pcm.tail(x) }; Play.parts.push(Play.src); Play.plan = Play.after(p); Play.lost = false; if (Play.plan) voice(Play.plan, Play.opt('who'));
      }
      if (now() > Play.ahead / 2) { b.remove(0, now() - Play.ahead / 6); await Play.settled(b); if (!live()) return; Play.parts = Play.parts.filter((q) => q.to > now() - Play.ahead / 6); }
      const s = Play.src, alone = !Play.plan || Play.opt('gap'), stop = alone ? s.x.size : s.x.size - Pcm.OVER, to = Math.min(stop, s.done + 2 * Pcm.RATE), [l, r] = Pcm.part(s.x, s.done, to, Play.tail);
      const fits = await Play.add(b, Pcm.piece(l, r, Play.at), now); if (!live()) return; if (!fits) break; Play.at += to - s.done; s.done = to; if (to >= Pcm.OVER) Play.tail = null; if (to >= stop) { Play.tail = alone ? null : s.tail; s.x = null; Play.src = null; }
    }
    if (!Play.plan && !Play.src && Play.box.readyState === 'open') Play.box.endOfStream();
  }).finally(() => { if (turn === Play.turn) Play.busy--; }); },
  // A choice changed: the verse that is heard goes on, and what follows it is planned again.
  replan: () => Play.then(async (live) => {
    const t = Play.sound.currentTime, x = Play.parts.find((p) => t < p.to) || Play.parts.at(-1); if (!x) return; x.round = 1; Play.parts = Play.parts.filter((p) => p.from <= x.from); Play.rest = 0; Play.plan = Play.after(x);
    if (Play.src !== x) { Play.src = null; if (Play.at > x.last) { Play.buf.remove(x.to, Infinity); await Play.settled(Play.buf); } Play.at = x.last; Play.tail = x.tail; } if (live()) Play.feed();
  }),
  tick() {
    if (Play.held || !Play.parts.length) return; const t = Play.sound.currentTime, x = Play.parts.findLast((p) => t >= p.from - 0.02);
    if (x && x !== Play.now) { Play.now = x; if (x.n !== Play.n) { Play.n = x.n; Play.show(true); } }
    if (!Play.plan && !Play.src) return; if (Play.src || !Play.opt('gap')) { if (!Play.busy && (!Play.lost || Play.dry()) && Play.end - t < Play.ahead - 2) Play.feed(); return; }
    if (!Play.dry()) return; if (!Play.rest) Play.rest = performance.now() + ((Play.end - x.from) / Play.sound.playbackRate) * 1000; else if (performance.now() >= Play.rest) { Play.rest = 0; Play.feed().then(() => { Play.sound?.play().catch(() => {}); }); }
  },
  skip(by) { const n = Play.n + by; if (n >= 0 && n < 6236) { if (n < Play.from || n > Play.to) { Play.from = Math.min(Play.from, n); Play.to = Math.max(Play.to, n); } if (Play.held) waqfa.home('reciting', true); Play.say(n); } },
  toggle() { if (!Play.on) return Play.start(Q.sel ?? Q.pages[0].from); Play.held = !Play.held; if (Play.held) Play.sound?.pause(); else Play.sound?.play().catch(() => {}); waqfa.home('reciting', !Play.held); Play.show(); },
  stop(quiet) { Play.turn++; clearInterval(Play.clock); Play.sound?.pause(); Play.sound = null; Play.parts = []; const was = Play.on; Play.on = Play.held = false; if (!quiet) { if (was) waqfa.home('reciting', false); Play.show(); } },
  // The reader is never moved: nothing scrolls, and an opened verse stays open. Only who has the page of the recitation in front of them sees it turn when the voice goes over to the next one.
  last: null,
  async show(follow) {
    player(); if (tab !== 'quran' || !Q.q) return; const was = Play.last; if (follow) { Play.last = Play.n; Q.open.add(Play.n); }
    if (follow && was != null && !shows(Play.n) && shows(was)) { const v = await waqfa.home('verse', Play.n); if (Play.on && Play.n === v.n) await goPage(v.page, Play.n > was ? 1 : -1); }
    paint(); near(); if (Q.panel === 'verse' && (!follow || Q.sel === was || Q.sel === Play.n)) heard();
  },
};
// The button that brings the reader to the verse that is recited, there only while it is out of sight.
const inSight = () => { const x = document.querySelector('.book .on'), b = x?.closest('.book-in,.q-sheet'); if (!b) return false; const r = [...document.querySelectorAll('.book .on')].map((e) => e.getBoundingClientRect()), v = b.getBoundingClientRect(); return r.some((e) => e.bottom > v.top + 6 && e.top < v.bottom - 6); };
function near() {
  const box = document.querySelector('.book'), want = Play.on && tab === 'quran' && !!box && !inSight(); let b = $('qGoPlay'); if (!want) return void b?.remove(); if (b) return;
  b = el('button', { id: 'qGoPlay', onclick: toPlayed }, svg(GI.play), L.t('qGoPlay')); box.append(b);
}
async function toPlayed() { const n = Play.n; if (!shows(n)) { const v = await waqfa.home('verse', n); await goPage(v.page); } document.querySelector('.book .on')?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); setTimeout(near, 500); near(); }
// The play button of the opened verse, without drawing the verse again.
function heard() { const b = $('qPlay'); if (!b) return; const on = Play.on && Play.n === Q.sel; b.replaceChildren(svg(on && !Play.held ? GI.pause : GI.play), L.t(on && !Play.held ? 'qPause' : 'qListen')); }
function player() {
  let bar = $('player'); const seen = tab === 'quran' || Play.on; document.body.classList.toggle('playing', seen); if (!bar) { bar = el('section', { id: 'player' }); document.body.append(bar); new ResizeObserver(() => document.body.style.setProperty('--pl', `${bar.offsetHeight}px`)).observe(bar); } bar.hidden = !seen; if (!seen || !Q.index) return;
  const v = Play.n, s = v == null ? null : Q.index.surahs.findLastIndex((x) => x.first <= v), S = Q.index.surahs, again = () => { if (Play.on) { const n = Play.n; Play.bounds(n).then(([a, b]) => { Play.from = a; Play.to = b; Play.replan(); }); } player(); };
  const choose = (k, name, list, then = again) => el('label', {}, el('span', {}, L.t(name)), el('select', { id: `qr_${k}`, onchange: (e) => { Play.opt(k, e.target.value); then(); } }, ...list.map(([x, t]) => el('option', { value: x, selected: Play.opt(k) === x }, t)))), times = ['1', '2', '3', '5', '10', 'on'].map((x) => [x, x === 'on' ? L.t('qForever') : x === '1' ? L.t('qOnce') : L.t('qTimes', { n: x })]);
  const base = Play.on ? S[s] : Q.sel != null ? S[S.findLastIndex((x) => x.first <= Q.sel)] : Q.pages.length ? S[Q.q.surahsOn[Q.pages[0].page] - 1] : S[0], num = (k, lo, hi) => el('input', { type: 'number', id: `qr_${k}`, min: lo, max: hi, value: Play.own[k], 'aria-label': L.t(k === 'a' ? 'qFrom' : 'qTo'), onchange: (e) => { Play.own[k] = Math.min(hi, Math.max(lo, Math.round(+e.target.value) || lo)); if (Play.own.b < Play.own.a) Play.own[k === 'a' ? 'b' : 'a'] = Play.own[k]; again(); } });
  if (Play.opt('part') === 'own' && Play.own?.s !== S.indexOf(base) + 1) { const a = (Play.on ? v : Q.sel ?? base.first) - base.first + 1; Play.own = { s: S.indexOf(base) + 1, a: Math.max(1, a), b: Math.min(base.count, Math.max(1, a) + 4) }; if (Play.on) again(); }
  const own = Play.opt('part') === 'own' ? el('span', { className: 'own' }, el('span', {}, base.name), num('a', 1, base.count), el('span', {}, '–'), num('b', 1, base.count)) : '';
  const active = document.activeElement?.closest('#player') ? document.activeElement.id : '';
  bar.replaceChildren(el('div', { className: 'pl' }, el('div', { className: 'pl-go', dir: 'ltr' }, tool('prev', 'qPrevV', { disabled: !Play.on, id: 'plPrev', onclick: () => Play.skip(-1) }), tool(Play.on && !Play.held ? 'pause' : 'play', Play.on && !Play.held ? 'qPause' : 'qListen', { className: 'ib go', id: 'plPlay', onclick: () => Play.toggle() }), tool('next', 'qNextV', { disabled: !Play.on, id: 'plNext', onclick: () => Play.skip(1) })),
    el('button', { className: 'pl-at', id: 'plAt', disabled: !Play.on, onclick: () => { const go = toPlayed; if (tab === 'quran') go(); else { tab = 'quran'; refresh().then(() => setTimeout(go, 200)); } } }, Play.fail ? L.t('qNoSound') : Play.on ? `${S[s].name} ${s + 1}:${v - S[s].first + 1}` : L.t('qStartAt', { v: `${base.name} ${S.indexOf(base) + 1}:${(Q.sel ?? Q.pages[0]?.from ?? 0) - base.first + 1}` })),
    Pick.reciter(), choose('each', 'qEach', times), el('button', { id: 'plMore', 'aria-expanded': !!Play.more, onclick: () => { Play.more = !Play.more; player(); } }, svg(GI.more), L.t('qMore')), Play.on ? tool('stop', 'qStop', { id: 'plStop', onclick: () => Play.stop() }) : ''),
    Play.more ? el('div', { className: 'pl more' }, choose('part', 'qPart', ['on', 'verse', 'page', 'surah', 'juz', 'own'].map((x) => [x, L.t(`qa_${x}`)])), own, choose('loop', 'qLoop', times), choose('speed', 'qSpeed', ['0.75', '1', '1.25', '1.5'].map((x) => [x, `${x}×`]), () => { if (Play.sound) Play.sound.playbackRate = +Play.opt('speed'); }), choose('gap', 'qGap', [['', L.t('qGap0')], ['1', L.t('qGap1')]])) : '');
  if (active) $(active)?.focus();
}
waqfa.on('hush', () => { if (Play.on && !Play.held) { Play.held = true; Play.sound?.pause(); Play.show(); } }); // a lock or a call: it waits where it was
waqfa.on('mushaf', (p) => { if (Q.index) Q.index.fonts = p; const x = document.querySelector('.q-got'); if (x) { x.hidden = p.done >= p.of; x.textContent = L.t('qGot', { a: p.done, b: p.of }); } });
addEventListener('resize', () => { clearTimeout(Q.sized); Q.sized = setTimeout(() => { if (tab === 'quran' && document.querySelector('.mu')) quran(); }, 150); });
addEventListener('keydown', (e) => {
  if (tab !== 'quran' || !document.querySelector('.mu') || document.querySelector('dialog[open]') || e.altKey || e.metaKey) return;
  if ((e.key === 'f' && e.ctrlKey) || (e.key === '/' && !/INPUT|TEXTAREA/.test(e.target.tagName))) { e.preventDefault(); return $('qFind').select(); }
  if (e.key === 'Escape') { if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return e.target.blur(); if (Q.sel != null) return void pick(null); if (document.body.classList.contains('full')) waqfa.home('fullScreen', false); return; }
  if (e.key === 'F11') { e.preventDefault(); return void waqfa.home('fullScreen', !document.body.classList.contains('full')); }
  if (e.ctrlKey || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
  const does = { ArrowLeft: () => turnPage(1), PageDown: () => turnPage(1), ArrowRight: () => turnPage(-1), PageUp: () => turnPage(-1), ArrowDown: () => step1(1), ArrowUp: () => step1(-1), ' ': () => (e.target.tagName === 'BUTTON' ? null : Play.toggle()) }[e.key];
  if (does && !(e.key === ' ' && e.target.tagName === 'BUTTON') && !(textView() && /Arrow(Up|Down)/.test(e.key) && Q.sel == null)) { e.preventDefault(); does(); }
});
// A small number with minus and plus that is saved at once, for choices that need no password.
function step(o, k, min, max, unit, put) {
  const b = (t, d, n) => el('button', { type: 'button', 'aria-label': L.t(n), disabled: o[k] + d < min || o[k] + d > max, onclick: () => put(o[k] + d) }, t);
  return el('span', { className: 'step' }, b('−', -1, 'less'), el('b', {}, String(o[k])), el('span', {}, unit), b('+', 1, 'plus'));
}
