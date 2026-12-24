'use strict';
// The Quran: the printed Madinah mushaf, a page or two at a time, with everything about a verse beside it. Uses the helpers of home.js.
const readKahf = async () => { info = await waqfa.home('info'); const q = await waqfa.home('quran', null); qShown = q.kahf?.next || 293; qSurah = qShown === 293 ? 18 : 0; Q.panel = 'mine'; render(); };
let qSurah = 0, qShown = null; // a page other than the saved place, and the surah to scroll to in the text view
const Q = { q: null, index: null, pages: [], sel: null, open: new Set(), panel: 'mine', query: '', find: null, two: false, busy: 0, words: {} };
const pref = (k, v) => (v === undefined ? localStorage[k] || '' : (localStorage[k] = v)), arNum = (n) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]);
const qSize = () => Math.min(4, Math.max(0, +(localStorage.qSize ?? 0))), textView = () => pref('qView') === 'text' || !!Q.noFont;
const surahName = (s) => L.t('surah', { s: s.name }), comma = () => (L.code === 'ar' ? '، ' : ', '), verseName = (v) => `${Q.index.surahs[v.s - 1].name} ${v.s}:${v.a}`;
const svg = (d) => { const n = el('span', { className: 'gi', 'aria-hidden': 'true' }); n.innerHTML = `<svg viewBox="0 0 20 20"><path d="${d}"/></svg>`; return n; };
const GI = { play: 'M6.5 4v12l9-6z', pause: 'M6.5 4.5v11M13.5 4.5v11', next: 'M5 4.5v11l7.5-5.5zM15 4.5v11', prev: 'M15 4.5v11L7.5 10zM5 4.5v11', stop: 'M5 5l10 10M15 5L5 15', two: 'M10 4.5v11M2.5 4.5h15v11h-15z', hide: 'M3 10s2.6-4.6 7-4.6S17 10 17 10s-2.6 4.6-7 4.6S3 10 3 10zM4 16L16 4', side: 'M2.5 4h15v12h-15zM12.5 4v12', full: 'M3 7.5V3h4.5M12.5 3H17v4.5M17 12.5V17h-4.5M7.5 17H3v-4.5', more: 'M3 6h7M14.5 6H17M3 14h2.5M10 14h7M12.2 3.8v4.4M7.8 11.8v4.4', copy: 'M7 7h9.5v9.5H7zM13 7V3.5H3.5V13H7', find: 'M8.5 3.5a5 5 0 100 10 5 5 0 000-10zM12.2 12.2L16.5 16.5', left: 'M12.5 4L6.5 10l6 6', right: 'M7.5 4l6 6-6 6', up: 'M4 12.5l6-6 6 6', down: 'M4 7.5l6 6 6-6' };
const tool = (icon, name, props = {}) => el('button', { className: 'ib', title: L.t(name), 'aria-label': L.t(name), ...props }, svg(GI[icon]));

// ---- the page fonts ----
const faces = new Map();
function face1(n) {
  if (!faces.has(n)) faces.set(n, (async () => { const b = await waqfa.home('mushafFont', n); if (!b) return false; const f = new FontFace(`QM${n}`, b); await f.load(); document.fonts.add(f); return true; })().catch(() => false).then((ok) => { if (!ok) faces.delete(n); return ok; }));
  return faces.get(n);
}

// ---- drawing ----
const WIDE = 960; // the narrowest window that has room for two pages
const roomy = () => innerWidth - (document.body.classList.contains('full') ? 150 : 640) >= (innerHeight - 150) * 1.25, twoOn = () => (pref('qTwo') ? pref('qTwo') === '1' : roomy()); // an open book where it fits beside the side panel, until the person chooses
const LINE = 16300; // how wide a full line of the print is, in thousandths of the font size
// The size of a page and its parts, in the font size. The outer edge is wider: it holds the signs of juz, hizb and sajda, as in print.
const PAGE = { w: 21.35, h: 32.05, out: 2.3, in: 0.35, top: 1.75, bottom: 1.7, band: 0.95 };
// The painted border: a vine with flowers on a coloured band, between gold lines. Drawn for this app.
const drawn = new Map();
function art(key, draw) { if (!drawn.has(key)) { const t = document.createElement('template'); t.innerHTML = draw(); drawn.set(key, t.content.firstElementChild); } return drawn.get(key).cloneNode(true); }
const flower = (x, y, r, turn = 0) => `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${r})">${[0, 60, 120, 180, 240, 300].map((d) => `<path class="a3" transform="rotate(${d})" d="M0 0C-.55-.35-.5-1 0-1.05.5-1 .55-.35 0 0z"/>`).join('')}<circle class="a4" r=".34"/></g>`;
const star = (x, y, r) => `<path class="a2" d="M${Array.from({ length: 16 }, (_, i) => { const a = (i * Math.PI) / 8, k = i % 2 ? r * 0.72 : r; return `${(x + k * Math.cos(a)).toFixed(3)} ${(y + k * Math.sin(a)).toFixed(3)}`; }).join('L')}z"/>`;
// One length of the vine, from 0 to 1.9, on a band .95 high.
const vine = `<path class="v1" d="M0 .475C.24.05.71.05.95.475S1.66.9 1.9.475"/><path class="v2" d="M.2.27C.05.4.03.6.16.72.33.68.36.45.2.27zM.7.27c.15.13.17.33.04.45C.57.68.54.45.7.27zM1.15.68C1 .55.98.35 1.11.23c.17.04.2.27.04.45zM1.65.68c.15-.13.17-.33.04-.45-.17.04-.2.27-.04.45z"/>${flower(0.45, 0.52, 0.19)}${flower(1.4, 0.43, 0.19, 30)}<circle class="a4" cx=".95" cy=".2" r=".055"/><circle class="a4" cx=".95" cy=".75" r=".055"/>`;
function border(left) {
  const { w, h, out, band: d } = PAGE, x = left ? out : PAGE.in, y = PAGE.top, W = w - out - PAGE.in, H = h - y - PAGE.bottom, along = (n, at) => Array.from({ length: n }, (_, i) => `<g transform="${at(i * 1.9)}">${vine}</g>`).join('');
  const across = Math.round((W - 2 * d) / 1.9), down = Math.round((H - 2 * d) / 1.9), sx = (W - 2 * d) / across / 1.9, sy = (H - 2 * d) / down / 1.9;
  const box = (k, c, more = '') => `<rect class="${c}" x="${(x + k).toFixed(3)}" y="${(y + k).toFixed(3)}" width="${(W - 2 * k).toFixed(3)}" height="${(H - 2 * k).toFixed(3)}" ${more}/>`;
  return `<svg class="art" viewBox="0 0 ${w} ${h}" aria-hidden="true">${box(d / 2, 'field', `stroke-width="${d}"`)}<g transform="translate(${x + d} ${y}) scale(${sx} 1)">${along(across, (t) => `translate(${t} 0)`)}</g><g transform="translate(${x + d} ${y + H - d}) scale(${sx} 1)">${along(across, (t) => `translate(${t} 0)`)}</g><g transform="translate(${x + d} ${y + d}) rotate(90) scale(${sy} 1)">${along(down, (t) => `translate(${t} 0)`)}</g><g transform="translate(${x + W} ${y + d}) rotate(90) scale(${sy} 1)">${along(down, (t) => `translate(${t} 0)`)}</g>${[[0, 0], [W - d, 0], [0, H - d], [W - d, H - d]].map(([a, b]) => `<rect class="corner" x="${x + a}" y="${y + b}" width="${d}" height="${d}"/>${star(x + a + d / 2, y + b + d / 2, 0.4)}${flower(x + a + d / 2, y + b + d / 2, 0.22)}`).join('')}${box(0, 'gold')}${box(0.09, 'thin')}${box(d - 0.09, 'thin')}${box(d, 'gold')}</svg>`;
}
// The panel around the name of a surah: the same band with a pointed medallion in the middle.
const banner = () => `<svg class="ban" viewBox="0 0 16.3 1.66" preserveAspectRatio="none" aria-hidden="true"><rect class="ground" width="16.3" height="1.66"/>${[0.18, 1.98, 12.42, 14.22].map((x) => `<g transform="translate(${x} .355)">${vine}</g>`).join('')}<path class="medal" d="M3.65.83C4.15.75 4.3.2 5 .12H11.3c.7.08.85.63 1.35.71-.5.08-.65.63-1.35.71H5C4.3 1.46 4.15.91 3.65.83z"/><rect class="gold" x=".04" y=".04" width="16.22" height="1.58"/><rect class="thin" x=".13" y=".13" width="16.04" height="1.4"/></svg>`;
const rosette = (big) => `<svg viewBox="-1 -1 2 2" aria-hidden="true">${Array.from({ length: 12 }, (_, i) => `<circle class="${big ? 'r2' : 'r1'}" r=".17" cx="${(0.81 * Math.cos((i * Math.PI) / 6)).toFixed(3)}" cy="${(0.81 * Math.sin((i * Math.PI) / 6)).toFixed(3)}"/>`).join('')}<circle class="r3" r=".84"/><circle class="r4" r=".77"/></svg>`;
// The signs in the edge: every quarter of a hizb, the start of a juz, and the verses of sajda.
function signs(p) {
  const row = (n, last) => { const has = (l) => l.some((x) => x[0] === n); return last ? p.lines.findLastIndex(has) : p.lines.findIndex(has); }, out = [];
  const add = (line, cls, words, title) => { const x = el('span', { className: `sign ${cls}`, title }, art(cls, cls === 'saj' ? () => '<svg viewBox="-1 -1.2 2 2.2" aria-hidden="true"><path class="r3" d="M-.86.95V-.05C-.86-.6-.35-.75 0-1.1.35-.75.86-.6.86-.05V.95z"/></svg>' : () => rosette(cls === 'juz')), el('span', {}, ...words.map((w) => el('i', {}, w)))); x.style.setProperty('--at', line); out.push(x); return x; };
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
function sheet(p) {
  const s = Q.index.surahs, at = Q.q.surahsOn[p.page], left = p.page % 2 === 0, open = p.lines.length < 15, page = el('section', { className: `pg ${left ? 'left' : 'right'}${open ? ' open' : ''}`, 'aria-label': `${L.t('qPage', { n: p.page })}` });
  const lines = p.lines.map((l, i) => {
    if (l[0][0] === 'h') return el('div', { className: 'ln sura' }, art('banner', banner), el('span', {}, String.fromCharCode(0xf1f8 + l[0][1] - 1)));
    if (l[0][0] === 'b') return el('div', { className: 'ln bas' }, l[0][2]);
    const row = el('div', { className: 'ln' }), wide = p.widths[i];
    if (wide > 15000) row.style.transform = `scaleX(${(LINE / wide).toFixed(4)})`; // a full line reaches both edges, as in print
    for (const [n, words, end] of l) {
      for (const w of words ? words.split(' ') : []) { const x = el('span', { className: w[0] === '#' ? 'rub' : 'w' }, w.replace('#', '')); x.dataset.n = n; row.append(x); }
      if (end) { const x = el('span', { className: 'e' }, end); x.dataset.n = n; row.append(x); }
    }
    return row;
  });
  page.style.setProperty('--face', `QM${p.font}`);
  page.append(art(left ? 'left' : 'right', () => border(left)), el('header', {}, el('span', { className: at === 1 ? 'first' : '', 'aria-label': `سورة ${s[at - 1].ar}` }, headName(at)), el('span', { 'aria-label': `الجزء ${arNum(p.juz)}` }, String.fromCharCode(0xf2d0 + p.juz - 1))),
    el('div', { className: 'lines' }, ...lines, open ? el('div', { className: 'ln sura' }, art('banner', banner), el('b', {}, `آياتها ${arNum(s[at - 1].count)}`)) : '', ...signs(p)), el('footer', {}, el('i', { 'aria-hidden': 'true' }, '\ufaf3'), el('b', {}, arNum(p.page)), el('i', { 'aria-hidden': 'true' }, '\ufaf2')));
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
  const turn = ++Q.busy; if (!Q.index || Q.index.lang !== L.code) Q.index = { ...(await waqfa.home('mushafIndex')), lang: L.code };
  const q = await waqfa.home('quran', qShown); if (tab !== 'quran' || !q || turn !== Q.busy) return;
  Q.two = twoOn() && !textView() && innerWidth >= WIDE; Q.solo = document.body.classList.contains('full') || (Q.two && !roomy()); const first = Q.two && q.shown % 2 === 0 ? q.shown - 1 : q.shown;
  const pages = await waqfa.home('mushaf', Q.two ? [first, first + 1] : [q.shown]); if (tab !== 'quran' || turn !== Q.busy) return;
  Q.q = q; Q.pages = pages; if (Q.sel != null && !shows(Q.sel)) { Q.sel = null; if (Q.panel === 'verse') Q.panel = Q.back || 'mine'; } q.surahsOn = Object.fromEntries(pages.map((p) => [p.page, Q.index.surahs.findLastIndex((s) => s.first <= p.from) + 1])); q.ayahs.forEach((a, i) => { const p = pages.find((x) => x.page === q.shown); a.n = p.from + i; });
  const wasText = textView(); shell(); drawBook(turned, turn); if (wasText !== textView()) bar(); panel(); player();
  if (!wasText) {
    const ok = await Promise.all([...new Set([0, 1, ...pages.map((p) => p.font)])].map(face1)); if (tab !== 'quran' || turn !== Q.busy) return;
    if (ok.includes(false)) { Q.noFont = true; return quran(); } // the text view stands in until the pages can be downloaded
    document.querySelector('.book')?.classList.remove('wait'); const near = pages.at(-1).page + 1; if (near <= 604) waqfa.home('mushaf', [near]).then((p) => face1(p[0].font)).then(() => waqfa.home('mushafAll'));
  }
}
const goPage = (n, by = 0) => { n = Math.min(604, Math.max(1, n)); qShown = n === Q.q.page ? null : n; return quran(by); };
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
  const size = (d) => el('button', { className: 'ib', title: L.t(d < 0 ? 'qSmall' : 'qBig'), 'aria-label': L.t(d < 0 ? 'qSmall' : 'qBig'), disabled: qSize() + d < 0 || qSize() + d > 4, onclick: () => { localStorage.qSize = qSize() + d; quran(); } }, d < 0 ? 'A−' : 'A+');
  const side = tool('side', 'qSide', { id: 'qSide', onclick: () => { Q.side = !sideOn(); if (!Q.side) { Q.panel = 'mine'; Q.sel = null; paint(); } panel(); bar(); } }); side.setAttribute('aria-pressed', sideOn());
  const full = tool('full', 'qFull', { id: 'qFull', onclick: () => waqfa.home('fullScreen', !document.body.classList.contains('full')) }); full.setAttribute('aria-pressed', document.body.classList.contains('full'));
  document.querySelector('.mu-tools').replaceChildren(el('span', { className: 'seg' }, seg('qMus', ''), seg('qTxt', 'text')), size(-1), size(1), text || innerWidth < WIDE ? '' : flip('qTwo', 'two', 'qTwoL'), text ? '' : flip('qHide', 'hide', 'qHideL', () => { Q.open.clear(); drawBook(); bar(); panel(); }),
    ...(text ? [L.code === 'ar' ? '' : el('label', { className: 'opt' }, el('input', { type: 'checkbox', role: 'switch', className: 'switch', id: 'qTr', checked: localStorage.qTr === '1', onchange: (e) => { localStorage.qTr = e.target.checked ? '1' : ''; quran(); } }), el('span', {}, L.t('qTr')))] : [el('span', { className: 'papers', role: 'group', 'aria-label': L.t('qPaper') }, ...['cream', 'white', 'mint', 'night'].map((c) => { const b = el('button', { className: `paper ${c}`, title: L.t(`qp_${c}`), 'aria-label': L.t(`qp_${c}`), onclick: () => { pref('qPaper', paper() === c ? '' : c); drawBook(); bar(); } }); b.setAttribute('aria-pressed', paper() === c); return b; }))]), Q.solo ? side : '', full);
}
const paper = () => pref('qPaper') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'night' : 'cream');
function drawBook(turned = 0, turn) {
  const bk = document.querySelector('.book'), text = textView(), side = (by, icon, name) => tool(icon, name, { className: `ib turn ${by > 0 ? 'fore' : 'back'}`, disabled: by > 0 ? Q.pages.at(-1).page >= 604 : Q.pages[0].page <= 1, onclick: () => turnPage(by) });
  bk.className = `book ${paper()}${text ? ' text' : ''}${Q.two ? ' two' : ''}${pref('qHide') === '1' && !text ? ' hide' : ''}${!text && turn && !Q.pages.every((p) => document.fonts.check(`20px QM${p.font}`) && faces.has(p.font)) ? ' wait' : ''}`;
  // Like the book itself, it is read from right to left: the next page is on the left.
  const inner = text ? plain(Q.q) : el('div', { className: 'spread' }, ...Q.pages.map(sheet)); if (turned) inner.classList.add(turned > 0 ? 'fore' : 'back');
  bk.replaceChildren(side(1, 'left', 'qNextP'), el('div', { className: 'book-in' }, Q.noFont && pref('qView') !== 'text' ? el('div', { className: 'q-off', role: 'status' }, el('span', {}, L.t('qNoFont')), el('button', { id: 'qRetry', onclick: () => { Q.noFont = false; quran(); } }, L.t('qRetry'))) : '', inner, text ? '' : el('p', { className: 'q-load', role: 'status' }, L.t('qLoad'))), side(-1, 'right', 'qPrev'));
  fit(); paint(); if (text) { const h = qSurah && $(`s${qSurah}`); inner.scrollTop = h ? h.offsetTop - 12 : 0; }
}
// The largest page that fits, or larger with a scroll bar when the person asks for it.
function fit() {
  const x = document.querySelector('.book-in'); if (!x || !document.querySelector('.spread')) return; const w = x.clientWidth - 8, h = x.clientHeight - 8, n = Q.two ? 2 : 1;
  const size = Math.max(11, Math.min(w / (n * PAGE.w), h / PAGE.h)); x.style.setProperty('--f', `${Math.min(w / (n * PAGE.w), size * [1, 1.2, 1.45, 1.75, 2.1][qSize()]).toFixed(2)}px`);
}
function paint() {
  const bk = document.querySelector('.book'); if (!bk) return; const seen = {};
  for (const x of bk.querySelectorAll('[data-n]')) { const n = +x.dataset.n, i = x.className.startsWith('w') ? (seen[n] = (seen[n] ?? 0) + 1) - 1 /* a verse never goes over to the next page */ : -1; x.classList.toggle('sel', n === Q.sel); x.classList.toggle('on', n === Play.n && Play.on); x.classList.toggle('known', Q.open.has(n)); x.classList.toggle('hit', i >= 0 && !!Q.words[n]?.includes(i)); const c = Q.marks?.[n]; if (c) x.dataset.c = c; else delete x.dataset.c; }
}

// ---- one verse ----
async function pick(n, open = true) {
  if (n == null) { Q.sel = null; if (Q.panel === 'verse') Q.panel = Q.back || 'mine'; paint(); return panel(); }
  if (!shows(n)) return goVerse(n, open);
  Q.sel = n; Q.open.add(n); paint(); document.querySelector('.book .sel')?.scrollIntoView({ block: 'nearest' }); if (!Play.on) player();
  if (open) { if (Q.panel !== 'verse') Q.back = Q.panel; Q.panel = 'verse'; panel(); }
}
const step1 = (by) => { const n = Q.sel == null ? (by > 0 ? Q.pages[0].from : Q.pages.at(-1).to) : Q.sel + by; if (n >= 0 && n < 6236) return goVerse(n); };
async function loadMarks() { const list = await waqfa.home('quranMarks'); Q.list = list; Q.marks = Object.fromEntries(list.filter((x) => x.colour).map((x) => [x.n, x.colour])); }
async function verse(box) {
  const v = await waqfa.home('verse', Q.sel); if (!v || v.n !== Q.sel || Q.panel !== 'verse') return; const saved = Q.list.find((x) => x.n === v.n), colour = Q.marks[v.n], on = Play.on && Play.n === v.n;
  const mark = async (c) => { await waqfa.home('quranMark', v.n, c === colour ? null : c); await loadMarks(); paint(); panel(); };
  const note = el('textarea', { id: 'qNote', rows: 2, maxLength: 2000, value: saved?.note || '', placeholder: L.t('qNoteL'), 'aria-label': L.t('qNoteL'), onchange: async (e) => { await waqfa.home('quranNote', v.n, e.target.value); await loadMarks(); } });
  const id = Q.index.tafsir.includes(pref('qTaf')) ? pref('qTaf') : Q.index.tafsir[0], out = el('p', { className: 'taf', dir: 'rtl', lang: 'ar' }), from = el('p', { className: 'soft taf-from' });
  const load = async () => { out.textContent = L.t('qWait'); const t = await waqfa.home('tafsir', v.n, id); if (Q.sel === v.n) { out.textContent = t ? t.text || L.t('qTafNone') : L.t('qNoTaf'); out.dir = t?.text ? 'rtl' : L.dir; from.textContent = [t?.from ? L.t('qTafFrom', { v: `${v.s}:${t.from}` }) : '', t && id === 'ar.qutb' ? L.t('qTafBy', { s: 'quran-tafsir.net' }) : ''].filter(Boolean).join(' '); } };
  const taf = el('details', { id: 'qTaf', open: (localStorage.qTafOpen ?? (L.code === 'ar' ? '1' : '')) === '1', ontoggle: (e) => { localStorage.qTafOpen = e.target.open ? '1' : ''; if (e.target.open && !out.textContent) load(); } }, el('summary', {}, L.t('qTaf')), el('select', { 'aria-label': L.t('qTafPick'), onchange: (e) => { pref('qTaf', e.target.value); panel(); } }, ...Q.index.tafsir.map((t) => el('option', { value: t, selected: t === id }, L.t(`t_${t.slice(3)}`)))), from, out);
  if (taf.open) load();
  box.replaceChildren(el('header', { className: 'v-head' }, tool('up', 'qPrevV', { id: 'qPrevV', disabled: v.n === 0, onclick: () => step1(-1) }), el('h2', {}, verseName(v)), tool('down', 'qNextV', { id: 'qNextV', disabled: v.n === 6235, onclick: () => step1(1) }), tool('stop', 'close', { id: 'qShut', onclick: () => pick(null) })),
    el('div', { className: 'v-acts' }, el('button', { className: 'main', id: 'qPlay', onclick: () => (on ? Play.toggle() : Play.start(v.n)) }, svg(on && !Play.held ? GI.pause : GI.play), L.t(on && !Play.held ? 'qPause' : 'qListen')), tool('copy', 'qCopy', { id: 'qCopy', onclick: async (e) => { const b = e.currentTarget; if (await waqfa.home('verseCopy', v.n)) { b.title = L.t('qCopied'); b.classList.add('done'); } } })),
    el('div', { className: 'v-marks', role: 'group', 'aria-label': L.t('qMark') }, el('span', {}, L.t('qMark')), ...['gold', 'green', 'blue', 'red'].map((c) => { const b = el('button', { className: `mk-${c}`, 'aria-label': `${L.t('qMark')}: ${L.t('qc_' + c)}`, title: L.t('qc_' + c), onclick: () => mark(c) }); b.setAttribute('aria-pressed', c === colour); return b; })),
    v.sajda ? el('p', { className: 'soft' }, L.t('qSajda')) : '', el('p', { className: 'v-ar', dir: 'rtl', lang: 'ar' }, v.ar), v.tr ? el('p', { className: 'v-tr' }, v.tr) : '', taf, note);
}

// ---- the side ----
function panel() {
  const box = document.querySelector('.q-side'); if (!box) return; document.querySelector('.mu').classList.toggle('alone', !sideOn()); $('qSide')?.setAttribute('aria-pressed', sideOn()); if (!Q.list) return void loadMarks().then(() => { paint(); panel(); });
  if (Q.panel === 'verse' && Q.sel != null) return void verse(box); if (Q.panel === 'verse') Q.panel = 'mine';
  if (Q.panel === 'find') return found(box);
  const press = (k) => { const b = el('button', { id: `q_${k}`, onclick: () => { Q.panel = k; panel(); } }, L.t(`qt_${k}`)); b.setAttribute('aria-pressed', Q.panel === k); return b; };
  box.replaceChildren(el('div', { className: 'seg q-tabs' }, press('mine'), press('list'), press('marks')), ...({ mine, list, marks: markList })[Q.panel]()); box.querySelector('.now')?.scrollIntoView({ block: 'center' });
}
function mine() {
  const q = Q.q, on = Q.pages.map((p) => p.page), here = on.includes(q.page);
  const read = async () => { let end = false; for (const p of on.filter((p) => !here || p >= q.page)) end = (await waqfa.home('quranRead', p))?.finished || end; qSurah = 0; if (end) { qShown = null; return done(); } qShown = here ? null : Math.min(604, on.at(-1) + 1); quran(1); };
  const done = () => { Q.sel = null; $('view').replaceChildren(el('div', { className: 'q-fin' }, el('h1', {}, L.t('qFin')), el('p', { className: 'soft' }, L.t('qFinL')), el('button', { className: 'main', onclick: () => quran() }, surahName(q.surahs[0])))); };
  // One arch for each prayer of the day. It fills as the pages that go with it are read.
  const arches = q.goal ? el('div', { className: 'q-day', 'aria-hidden': 'true' }, ...P.map((_, i) => { const full = Math.min(1, Math.max(0, (q.today - i * q.every) / q.every)), x = el('i'); x.style.setProperty('--full', `${full * 100}%`); return x; })) : null;
  return [el('h2', {}, L.t('qToday')), el('p', { className: 'q-count' }, q.goal ? L.t('qOf', { a: q.today, b: q.goal }) : L.t('qNone', { a: q.today })), arches, el('button', { className: 'main', id: 'qRead', onclick: read }, L.t(on.length > 1 && (!here || q.page === on[0]) ? 'qRead2' : 'qRead')),
    q.kahf ? el('div', { className: 'q-kahf' }, el('b', {}, L.t('kahfT')), el('span', {}, q.kahf.next ? L.t('qOf', { a: q.kahf.read, b: 12 }) : L.t('kahfDone')), q.kahf.next ? el('button', { id: 'qKahf', onclick: () => { qSurah = q.kahf.next === 293 ? 18 : 0; goPage(q.kahf.next); } }, L.t('kahfGo')) : null) : null,
    here ? null : el('button', { id: 'qHere', onclick: () => { qSurah = 0; goPage(q.page); } }, L.t('qHere')), here ? null : el('button', { className: 'link', id: 'qMove', onclick: async () => { await waqfa.home('quranMove', on[0]); qShown = null; quran(); } }, L.t('qMove')),
    q.ends ? el('p', { className: 'soft', id: 'qEnds' }, L.t('qEnds', { d: L.date(q.ends, { day: 'numeric', month: 'long', year: 'numeric' }) })) : null, q.done ? el('p', { className: 'soft' }, L.t('qDone', { n: q.done })) : null,
    el('div', { className: 'q-goal' }, el('span', {}, L.t('qGoal')), step({ n: q.every }, 'n', 0, 10, L.t('uPages'), (v) => waqfa.home('quranEvery', v).then(() => quran()))), el('p', { className: 'soft q-got', hidden: Q.index.fonts.done >= Q.index.fonts.of || textView() }, L.t('qGot', { a: Q.index.fonts.done, b: Q.index.fonts.of }))].filter(Boolean);
}
const item = (big, name, sub, right, go, now) => el('button', { className: `it${now ? ' now' : ''}`, onclick: go }, el('b', {}, big), el('span', {}, el('span', {}, name), el('small', {}, sub)), right ? el('span', { className: 'it-ar', lang: 'ar' }, right) : '');
function list() {
  const juz = Q.juz, s = Q.index.surahs, p = Q.pages, press = (t, v) => { const b = el('button', { onclick: () => { Q.juz = v; panel(); } }, t); b.setAttribute('aria-pressed', !!juz === v); return b; };
  return [el('div', { className: 'sets' }, press(L.t('qSurahs'), false), press(L.t('qJuzs'), true)), el('div', { className: 'its', id: 'qList' }, ...(juz ? Q.index.juz.map((j, i) => item(i + 1, L.t('qJuz', { n: i + 1 }), `${s[j.s - 1].name} ${j.s}:${j.a}${comma()}${L.t('qPg', { n: j.page })}`, '', () => { qSurah = 0; goVerse(j.n, false); }, p[0].juz === i + 1))
    : s.map((x, i) => item(i + 1, x.name, `${L.t('qPg', { n: x.page })}${comma()}${L.t('qVerses', { n: x.count })}`, x.ar, () => { qSurah = i + 1; goPage(x.page); }, Q.q.surahsOn[p[0].page] === i + 1))))];
}
function markList() {
  if (!Q.list.length) return [el('p', { className: 'soft q-none' }, L.t('qNoMarks'))];
  return [el('div', { className: 'its', id: 'qMarks' }, ...Q.list.map((v) => { const b = item('', verseName(v), v.note || v.tr || v.ar, '', () => goVerse(v.n)); b.firstChild.className = `dot mk-${v.colour || 'none'}`; return b; }))];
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
// The recording of a verse, and where the voice begins and ends in it, in seconds. The sources leave up to three seconds of silence there.
const ready = new Map();
function verseSound(n, who) {
  const k = `${who} ${n}`; if (!ready.has(k)) { ready.set(k, waqfa.home('recite', n, who).then(async (bytes) => (bytes ? { bytes, ...(await edges(bytes)) } : null)).catch(() => null).then((x) => { if (!x) ready.delete(k); return x; })); if (ready.size > 6) ready.delete(ready.keys().next().value); }
  return ready.get(k);
}
const QUIET = 0.03, LEAD = 0.05, TAIL = 0.15; // sound this much below the voice counts as silence; this much of it stays before and after a verse
async function edges(bytes) {
  const rate = 8000, d = (await new OfflineAudioContext(1, 1, rate).decodeAudioData(bytes.slice().buffer)).getChannelData(0), size = 80, loud = [];
  for (let i = 0; i + size <= d.length; i += size) { let e = 0; for (let k = i; k < i + size; k++) e += d[k] * d[k]; loud.push(Math.sqrt(e / size)); }
  const line = [...loud].sort((a, b) => a - b)[Math.floor(loud.length * 0.95)] * QUIET, a = loud.findIndex((x) => x > line), b = loud.findLastIndex((x) => x > line), skip = delay(bytes), all = d.length / rate; if (a < 0) return { start: skip, end: skip + all };
  return { start: skip + Math.max(0, (a * size) / rate - LEAD), end: skip + Math.min(all, ((b + 1) * size) / rate + TAIL) };
}
// An MP3 encoder adds a little silence and notes how much. Decoding a file drops it; a stream keeps it.
function delay(b) {
  const id3 = b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33 ? 10 + ((b[6] << 21) | (b[7] << 14) | (b[8] << 7) | b[9]) : 0, at = (i, t) => [...t].every((c, k) => b[i + k] === c.charCodeAt(0));
  for (let i = id3; i < Math.min(id3 + 200, b.length - 180); i++) if (at(i, 'Xing') || at(i, 'Info')) {
    const f = b[i + 7], tag = i + 8 + (f & 1 ? 4 : 0) + (f & 2 ? 4 : 0) + (f & 4 ? 100 : 0) + (f & 8 ? 4 : 0); if (!at(tag, 'LAME') && !at(tag, 'Lav')) return 0;
    return (((b[tag + 21] << 4) | (b[tag + 22] >> 4)) + 529) / ([44100, 48000, 32000][(b[id3 + 2] >> 2) & 3] / ({ 3: 1, 2: 2, 0: 4 }[(b[id3 + 1] >> 3) & 3] || 1));
  }
  return 0;
}
const Play = {
  on: false, held: false, n: null, sound: null, turn: 0, from: 0, to: 0, fail: false, parts: [],
  opt(k, v) { const d = { who: 'ar.alafasy', part: 'on', each: '1', loop: '1', speed: '1', gap: '' }; if (v === undefined) return localStorage[`qr_${k}`] || d[k]; localStorage[`qr_${k}`] = v; },
  // What is recited: on and on, or one verse, page, surah, juz or a passage the person chose.
  async bounds(n) {
    const v = await waqfa.home('verse', n), s = Q.index.surahs[v.s - 1], part = Play.opt('part');
    if (part === 'verse') return [n, n]; if (part === 'surah') return [s.first, s.first + s.count - 1]; if (part === 'page') { const [p] = await waqfa.home('mushaf', [v.page]); return [p.from, p.to]; }
    if (part === 'juz') return [Q.index.juz[v.juz - 1].n, (Q.index.juz[v.juz]?.n ?? 6236) - 1];
    if (part === 'own' && Play.own && Play.own.s === v.s) return [s.first + Play.own.a - 1, s.first + Play.own.b - 1]; return [n, 6235];
  },
  async start(n) { Play.stop(true); Play.on = true; Play.fail = false; await waqfa.home('reciting', true); const [a, b] = await Play.bounds(n); Play.from = a; Play.to = b; if (n < a || n > b) n = a; return Play.say(n); },
  // The verses are joined into one stream without the silence at their edges, so a page or a surah sounds like one recording.
  // 'parts' is what the stream holds, each with its place in it. 'plan' is the verse that comes after them.
  async say(n, each = 1, round = 1) {
    const turn = ++Play.turn; clearInterval(Play.clock); Play.sound?.pause(); Play.n = n; Play.held = false; Play.parts = []; Play.plan = { n, each, round }; Play.end = 1; Play.rest = 0; Play.work = Promise.resolve(); Play.show(true);
    const box = (Play.box = new MediaSource()), a = (Play.sound = new Audio()), url = URL.createObjectURL(box); a.src = url; await new Promise((r) => box.addEventListener('sourceopen', r, { once: true })); URL.revokeObjectURL(url); if (turn !== Play.turn) return;
    Play.buf = box.addSourceBuffer('audio/mpeg'); a.onerror = () => turn === Play.turn && Play.broke(); a.onended = () => turn === Play.turn && Play.stop();
    await Play.feed(); if (turn !== Play.turn || !Play.parts.length) return; a.playbackRate = +Play.opt('speed'); a.currentTime = Play.parts[0].from; if (!Play.held) a.play().catch(() => {}); player(); Play.clock = setInterval(() => Play.tick(), 40);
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
  // Keeps the next verse, and at least half a minute, ready ahead of the voice. With a pause to repeat after the reciter, one verse at a time.
  feed: () => Play.then(async (live) => {
    const b = Play.buf, now = () => (Play.parts.length ? Play.sound.currentTime : 0);
    while (Play.plan && (Play.opt('gap') ? !Play.parts.length || Play.dry() : Play.parts.length < 2 || Play.parts.at(-2).from < now() || Play.end - now() < 30)) {
      const p = Play.plan, x = await verseSound(p.n, Play.opt('who')); if (!live()) return; if (!x) { if (Play.parts.length && !Play.dry()) { Play.lost = true; return; } return Play.broke(); }
      const old = Play.parts.find((q) => q.to > now() - 5)?.from; if (old > 1.1) { b.remove(0, old - 0.1); await Play.settled(b); if (!live()) return; Play.parts = Play.parts.filter((q) => q.to > old); }
      const to = Play.end + x.end - x.start; b.appendWindowStart = 0; b.appendWindowEnd = to; b.appendWindowStart = Play.end; b.timestampOffset = Play.end - x.start; b.appendBuffer(x.bytes); await Play.settled(b); if (!live()) return;
      Play.parts.push({ ...p, from: Play.end, to }); Play.end = to; Play.plan = Play.after(p); Play.lost = false; if (Play.plan) verseSound(Play.plan.n, Play.opt('who'));
    }
    if (!Play.plan && Play.box.readyState === 'open') Play.box.endOfStream();
  }),
  // A choice changed: the verse that is heard goes on, and what follows it is planned again.
  replan: () => Play.then(async (live) => {
    const t = Play.sound.currentTime, x = Play.parts.find((p) => t < p.to) || Play.parts.at(-1); if (!x) return; x.round = 1; Play.parts = Play.parts.filter((p) => p.from <= x.from); Play.end = x.to; Play.rest = 0; Play.plan = Play.after(x);
    if (Play.buf.buffered.length && Play.buf.buffered.end(Play.buf.buffered.length - 1) > x.to + 0.03) { Play.buf.remove(x.to, Infinity); await Play.settled(Play.buf); } if (live()) Play.feed();
  }),
  tick() {
    if (Play.held || !Play.parts.length) return; const t = Play.sound.currentTime, x = Play.parts.findLast((p) => t >= p.from - 0.02);
    if (x && x !== Play.now) { Play.now = x; if (x.n !== Play.n) { Play.n = x.n; Play.show(true); } }
    if (!Play.plan) return; if (!Play.opt('gap')) { if (!Play.lost || Play.dry()) { if (Play.parts.at(-1) === x || Play.end - t < 30) Play.feed(); } return; }
    if (!Play.dry()) return; if (!Play.rest) Play.rest = performance.now() + ((Play.end - x.from) / Play.sound.playbackRate) * 1000; else if (performance.now() >= Play.rest) { Play.rest = 0; Play.feed().then(() => { Play.sound?.play().catch(() => {}); }); }
  },
  skip(by) { const n = Play.n + by; if (n >= 0 && n < 6236) { if (n < Play.from || n > Play.to) { Play.from = Math.min(Play.from, n); Play.to = Math.max(Play.to, n); } if (Play.held) waqfa.home('reciting', true); Play.say(n); } },
  toggle() { if (!Play.on) return Play.start(Q.sel ?? Q.pages[0].from); Play.held = !Play.held; if (Play.held) Play.sound?.pause(); else Play.sound?.play().catch(() => {}); waqfa.home('reciting', !Play.held); Play.show(); },
  stop(quiet) { Play.turn++; clearInterval(Play.clock); Play.sound?.pause(); Play.sound = null; Play.parts = []; const was = Play.on; Play.on = Play.held = false; if (!quiet) { if (was) waqfa.home('reciting', false); Play.show(); } },
  // The page turns with the recitation while the tab is open.
  async show(follow) { player(); if (tab !== 'quran' || !Q.q) return; if (follow && !shows(Play.n)) { const v = await waqfa.home('verse', Play.n); if (Play.on && Play.n === v.n) await goPage(v.page, 1); } if (follow) Q.open.add(Play.n); paint(); if (follow) document.querySelector('.book .on')?.scrollIntoView({ block: 'nearest' }); if (follow && Q.panel === 'verse') { Q.sel = Play.n; paint(); } if (Q.panel === 'verse') panel(); },
};
function player() {
  let bar = $('player'); const seen = tab === 'quran' || Play.on; document.body.classList.toggle('playing', seen); if (!bar) { bar = el('section', { id: 'player' }); document.body.append(bar); new ResizeObserver(() => document.body.style.setProperty('--pl', `${bar.offsetHeight}px`)).observe(bar); } bar.hidden = !seen; if (!seen || !Q.index) return;
  const v = Play.n, s = v == null ? null : Q.index.surahs.findLastIndex((x) => x.first <= v), S = Q.index.surahs, again = () => { if (Play.on) { const n = Play.n; Play.bounds(n).then(([a, b]) => { Play.from = a; Play.to = b; Play.replan(); }); } player(); };
  const choose = (k, name, list, then = again) => el('label', {}, el('span', {}, L.t(name)), el('select', { id: `qr_${k}`, onchange: (e) => { Play.opt(k, e.target.value); then(); } }, ...list.map(([x, t]) => el('option', { value: x, selected: Play.opt(k) === x }, t)))), times = ['1', '2', '3', '5', '10', 'on'].map((x) => [x, x === 'on' ? L.t('qForever') : x === '1' ? L.t('qOnce') : L.t('qTimes', { n: x })]);
  const base = Play.on ? S[s] : Q.sel != null ? S[S.findLastIndex((x) => x.first <= Q.sel)] : Q.pages.length ? S[Q.q.surahsOn[Q.pages[0].page] - 1] : S[0], num = (k, lo, hi) => el('input', { type: 'number', id: `qr_${k}`, min: lo, max: hi, value: Play.own[k], 'aria-label': L.t(k === 'a' ? 'qFrom' : 'qTo'), onchange: (e) => { Play.own[k] = Math.min(hi, Math.max(lo, Math.round(+e.target.value) || lo)); if (Play.own.b < Play.own.a) Play.own[k === 'a' ? 'b' : 'a'] = Play.own[k]; again(); } });
  if (Play.opt('part') === 'own' && Play.own?.s !== S.indexOf(base) + 1) { const a = (Play.on ? v : Q.sel ?? base.first) - base.first + 1; Play.own = { s: S.indexOf(base) + 1, a: Math.max(1, a), b: Math.min(base.count, Math.max(1, a) + 4) }; if (Play.on) again(); }
  const own = Play.opt('part') === 'own' ? el('span', { className: 'own' }, el('span', {}, base.name), num('a', 1, base.count), el('span', {}, '–'), num('b', 1, base.count)) : '';
  const active = document.activeElement?.closest('#player') ? document.activeElement.id : '';
  bar.replaceChildren(el('div', { className: 'pl' }, el('div', { className: 'pl-go', dir: 'ltr' }, tool('prev', 'qPrevV', { disabled: !Play.on, id: 'plPrev', onclick: () => Play.skip(-1) }), tool(Play.on && !Play.held ? 'pause' : 'play', Play.on && !Play.held ? 'qPause' : 'qListen', { className: 'ib go', id: 'plPlay', onclick: () => Play.toggle() }), tool('next', 'qNextV', { disabled: !Play.on, id: 'plNext', onclick: () => Play.skip(1) })),
    el('button', { className: 'pl-at', id: 'plAt', disabled: !Play.on, onclick: () => { const go = () => goVerse(Play.n); if (tab === 'quran') go(); else { tab = 'quran'; refresh().then(() => setTimeout(go, 200)); } } }, Play.fail ? L.t('qNoSound') : Play.on ? `${S[s].name} ${s + 1}:${v - S[s].first + 1}` : L.t('qStartAt', { v: `${base.name} ${S.indexOf(base) + 1}:${(Q.sel ?? Q.pages[0]?.from ?? 0) - base.first + 1}` })),
    choose('who', 'qWho', Q.index.reciters.map((r) => [r.id, r.name]), () => { if (Play.on) Play.say(Play.n); else player(); }), choose('each', 'qEach', times), el('button', { id: 'plMore', 'aria-expanded': !!Play.more, onclick: () => { Play.more = !Play.more; player(); } }, svg(GI.more), L.t('qMore')), Play.on ? tool('stop', 'qStop', { id: 'plStop', onclick: () => Play.stop() }) : ''),
    Play.more ? el('div', { className: 'pl more' }, choose('part', 'qPart', ['on', 'verse', 'page', 'surah', 'juz', 'own'].map((x) => [x, L.t(`qa_${x}`)])), own, choose('loop', 'qLoop', times), choose('speed', 'qSpeed', ['0.75', '1', '1.25', '1.5'].map((x) => [x, `${x}×`]), () => { if (Play.sound) Play.sound.playbackRate = +Play.opt('speed'); }), choose('gap', 'qGap', [['', L.t('qGap0')], ['1', L.t('qGap1')]])) : '');
  if (active) $(active)?.focus();
}
waqfa.on('hush', () => { if (Play.on && !Play.held) { Play.held = true; Play.sound?.pause(); Play.show(); } }); // a lock or a call: it waits where it was
waqfa.on('mushaf', (p) => { if (Q.index) Q.index.fonts = p; const x = document.querySelector('.q-got'); if (x) { x.hidden = p.done >= p.of; x.textContent = L.t('qGot', { a: p.done, b: p.of }); } });
addEventListener('resize', () => { clearTimeout(Q.sized); Q.sized = setTimeout(() => { if (tab === 'quran' && document.querySelector('.mu')) quran(); }, 150); });
addEventListener('keydown', (e) => {
  if (tab !== 'quran' || !document.querySelector('.mu') || $('ask').open || e.altKey || e.metaKey) return;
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
