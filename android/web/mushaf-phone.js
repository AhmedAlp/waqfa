/* global $, el, L, Q, Play, Test, Pick, GI, svg, tool, pref, tab, info, waqfa, act, ico, sheet1, textView, tajOn, paper, qSize, surahName, sideOn, turnPage, toPlayed */
'use strict';
// The mushaf on a phone: one page over the whole screen, a line of small signs above it and one below. Full screen leaves the page alone.
// src/ui/quran.js draws the page and does the work. Here is only what looks different on a narrow screen; a tablet keeps the book.
const slim = () => innerWidth < 760, Leaf = { tools: [], seek: false, pl: false, open: false, ink: false }, fullNow = () => document.body.classList.contains('full');
const tapTool = (id) => Leaf.tools.map((x) => (x.id === id ? x : x.querySelector?.(`#${id}`))).find(Boolean)?.click();
Object.assign(GI, { grid: 'M4 4h4.500v4.500H4zM11.500 4H16v4.500h-4.500zM4 11.500h4.500V16H4zM11.500 11.500H16V16h-4.500z', small: 'M8 3v5H3M12 3v5h5M12 17v-5h5M8 17v-5H3', pen: 'M4 16l.8-3.400L13.500 3.900l2.600 2.600L7.400 15.200zM11.800 5.600l2.600 2.600', taf: 'M10 5.500C8 4 5.500 3.700 3 4v11.500c2.500-.3 5 0 7 1.500 2-1.500 4.500-1.800 7-1.500V4c-2.500-.3-5 0-7 1.500zM10 5.500V17', chev: 'M5 12.500l5-5 5 5' });

{ const was = render; render = function () { document.documentElement.classList.toggle('slim', slim()); return was(); }; }
{ const was = quran; quran = function (...a) { document.documentElement.classList.toggle('slim', slim()); return was(...a); }; }
{ const was = shell; shell = function () { was(); const mu = document.querySelector('.mu'); if (slim() && !mu.querySelector('.mu-foot')) { mu.append(el('footer', { className: 'mu-foot' })); below(); } }; }
{ const was = bar; bar = function () { was(); if (!slim()) return void document.querySelector('.mu-foot')?.remove(); above(); below(); }; }
{ const was = panel; panel = function () { was(); const side = document.querySelector('.q-side'); side?.classList.toggle('vbar', slim() && Q.panel === 'verse' && Q.sel != null && !Leaf.open); if (!slim()) return; below(); const t = document.querySelector('.q-side>.q-tabs'); if (t && !t.parentNode.querySelector('.lf-top')) { const top = el('div', { className: 'lf-top' }); t.replaceWith(top); top.append(t, tool('stop', 'close', { id: 'lfShut', onclick: shutSide })); } }; }
const shutSide = () => { Q.side = false; Q.panel = 'mine'; Q.sel = null; paint(); panel(); };
{ const was = readPage; readPage = async function (n) { await was(n); if (slim()) below(); }; }

const pill = (text, name, fn, cls = '') => el('button', { className: `lf-pill ${cls}`, 'aria-label': name, title: name, onclick: fn }, el('span', {}, text), svg('M8 5l5 5-5 5'));
const contents = (k) => { Q.side = true; Q.sel = null; Q.panel = k; paint(); panel(); };
// Above the page: the surah, the search, the choices, the juz and the ribbon.
function above() {
  const box = document.querySelector('.mu-tools'), s = Q.index.surahs[Q.q.surahsOn[Q.pages[0].page] - 1], own = qSurah && Q.q.ayahs.some((a) => a.s === qSurah) ? Q.index.surahs[qSurah - 1] : s; Leaf.tools = [...box.children];
  document.querySelector('.mu-at').replaceChildren(pill(own.name, `${surahName(own)}. ${L.t('qt_list')}`, () => contents('list')));
  box.replaceChildren(tool('find', 'qFindS', { id: 'lfFind', onclick: () => seek(true) }), tool('grid', 'lfMenu', { id: 'lfMenu', onclick: choices }), pill(L.t('qJuz', { n: Q.pages[0].juz }), `${L.t('qJuz', { n: Q.pages[0].juz })}. ${L.t('qt_mine')}`, () => contents('mine')), textView() ? el('i') : ribbon(Q.pages[0].page)); seek(Leaf.seek && !!Q.query, true);
}
function seek(on, still) {
  Leaf.seek = on; const b = document.querySelector('.mu-bar'); if (!b) return; b.classList.toggle('seek', on); if (!b.querySelector('.lf-x')) b.append(tool('stop', 'close', { className: 'ib lf-x', onclick: () => { closeFind(); seek(false); } })); if (on && !still) $('qFind').focus();
}
{ const was = closeFind; closeFind = function () { was(); if (slim()) seek(false); }; }
// Below it: the number, "I have read this page", reciting from memory, listening, and full screen.
function below() {
  const f = document.querySelector('.mu-foot'); if (!f || !Q.q || !Q.pages.length) return; const n = Q.q.shown, read = Q.q.read?.includes(n), text = textView(), full = tool(fullNow() ? 'small' : 'full', 'qFull', { id: 'qFull', onclick: () => waqfa.home('fullScreen', !fullNow()) }), done = tool('tick', read ? 'qReadOff' : 'qReadOn', { id: 'lfRead', onclick: () => readPage(n) }), hide = tool('mic', 'tMic', { id: 'qHide', onclick: () => { if (Q.panel === 'verse') pick(null); tapTool('qHide'); if (pref('qHide') === '1') waqfa.home('hearWarm'); } }); done.setAttribute('aria-pressed', !!read); hide.setAttribute('aria-pressed', pref('qHide') === '1');
  f.replaceChildren(pill(String(n), `${L.t('qPgN', { n })}. ${L.t('qt_list')}`, () => contents('list'), 'lf-n'), n === Q.q.page && (Q.q.read.length || n > 1 || Q.q.done) ? el('span', { className: 'lf-from' }, L.t('qStart')) : '', el('i', { className: 'gap' }), done, text ? '' : hide, Play.on || Leaf.pl ? '' : tool('play', 'qListen', { id: 'lfPlay', onclick: () => { Leaf.pl = true; Play.toggle(); below(); } }), full);
}
// What is chosen seldom.
function choices() {
  const row = (name, on, fn) => el('label', { className: 'f' }, el('span', {}, name), el('input', { type: 'checkbox', role: 'switch', className: 'switch', checked: on, onchange: fn })), text = textView(), seg = (id, on) => { const b = el('button', { onclick: () => { d.close(); tapTool(id); } }, L.t(id)); b.setAttribute('aria-pressed', on); return b; };
  const d = sheet1(L.t('lfMenu'), el('div', { className: 'seg lf-view' }, seg('qMus', !text), seg('qTxt', text)),
    el('div', { className: 'f' }, el('span', {}, L.t('qPaper')), el('span', { className: 'papers', role: 'group', 'aria-label': L.t('qPaper') }, ...['cream', 'white', 'mint', 'night'].map((c) => { const b = el('button', { className: `paper ${c}`, 'aria-label': L.t(`qp_${c}`), onclick: () => { pref('qPaper', paper() === c ? '' : c); drawBook(); bar(); for (const x of d.querySelectorAll('.paper')) x.setAttribute('aria-pressed', x.classList.contains(paper())); } }); b.setAttribute('aria-pressed', paper() === c); return b; }))),
    ...(text ? [el('div', { className: 'f' }, el('span', {}, L.t('lfSize')), el('span', { className: 'lf-size' }, ...[-1, 1].map((by) => el('button', { className: 'ib', 'aria-label': L.t(by < 0 ? 'qSmall' : 'qBig'), onclick: () => { const v = qSize() + by; if (v < 0 || v > 4) return; localStorage.qSize = v; quran(); } }, by < 0 ? 'A−' : 'A+')))), L.code === 'ar' ? null : row(L.t('qTr'), localStorage.qTr === '1', (e) => { localStorage.qTr = e.target.checked ? '1' : ''; quran(); })]
      : [row(L.t('qTajL'), tajOn(), () => tapTool('qTaj'))]),
    el('div', { className: 'list1 lf-go' }, el('button', { className: 'way', onclick: () => { d.close(); contents('mine'); } }, ico('quran'), el('span', {}, L.t('qt_mine'))), el('button', { className: 'way', onclick: () => { d.close(); contents('marks'); } }, ico('scenes'), el('span', {}, L.t('qt_marks'))), el('button', { className: 'way', onclick: () => { d.close(); Leaf.pl = true; Play.more = true; player(); below(); } }, ico('adhan'), el('span', {}, L.t('lfVoice')))));
}
// The recitation has its bar only while it is used, so that the page has the room.
{ const was = player; player = function () { was(); const b = $('player'); if (!b || tab !== 'quran' || !slim()) return; if (!Play.on && !Leaf.pl) b.hidden = true; else if (!Play.on && Leaf.pl) b.querySelector('.pl')?.append(tool('stop', 'close', { id: 'plShut', onclick: () => { Leaf.pl = Play.more = false; player(); below(); } })); document.body.style.setProperty('--pl', b.hidden ? '0px' : `${b.offsetHeight}px`); }; }
{ const was = Play.stop; Play.stop = function (quiet) { if (!quiet) Leaf.pl = false; const r = was.call(Play, quiet); if (!quiet && tab === 'quran' && slim()) below(); return r; }; }

// The lines reach from side to side, and share the height of the screen between them.
{ const was = fit; fit = function () {
  if (!slim() || textView()) return was(); const x = document.querySelector('.book-in'); if (!x || !document.querySelector('.spread')) return; const h = x.clientHeight, w = x.clientWidth, n = 15, top = fullNow() ? 1.9 : 0.3 /* the names above the page */, f = Math.min(w / 17.3, h / (n * 1.62 + top)), ln = Math.min(2.35, (h / f - top) / n); x.style.setProperty('--f', `${f.toFixed(2)}px`); x.style.setProperty('--ln', ln.toFixed(3));
}; }
// The new page comes in from the side it lies on: the next one from the left.
{ const was = flip; flip = function (old, by) { if (!slim()) return was(old, by); land(); const x = document.querySelector('.spread'); if (!old || !x || matchMedia('(prefers-reduced-motion: reduce)').matches) return; x.animate([{ transform: `translateX(${by > 0 ? -100 : 100}%)` }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.7,.2,1)' }); }; }
// The whole screen takes the colour of the paper.
{ const was = drawBook; drawBook = function (...a) { was(...a); const c = getComputedStyle(document.querySelector('.book')); for (const [k, v] of [['--qp', '--paper'], ['--qi', '--ink2'], ['--qd', '--deco']]) document.documentElement.style.setProperty(k, c.getPropertyValue(v)); bars(); }; }
// In full screen a tap beside the words brings everything back.
addEventListener('click', (e) => { if (tab === 'quran' && slim() && Q.side && e.target.closest?.('.book')) { e.stopPropagation(); return shutSide(); } if (tab === 'quran' && slim() && Q.sel != null && Q.panel === 'verse' && e.target.closest?.('.book') && !e.target.closest('[data-n],button')) { e.stopPropagation(); return void pick(null); } if (tab === 'quran' && slim() && fullNow() && e.target.closest?.('.book') && !e.target.closest('[data-n],button')) waqfa.home('fullScreen', false); }, true);

// A tapped verse has a bar as high as the tabs, in their place, so that the page stays free. It opens to the whole panel, with the verse and its tafsir, and back.
function small() { Leaf.open = false; panel(); }
const large = async (id, focus) => { Leaf.open = true; Leaf.to = id && [id, focus]; panel(); };
{ const was = pick; pick = function (n, ...a) { Leaf.ink = false; if (n == null) Leaf.open = false; return was(n, ...a); }; }
const drag = (x, up, down) => { let y = null; x.addEventListener('touchstart', (e) => { y = e.touches[0].clientY; }, { passive: true }); x.addEventListener('touchend', (e) => { const d = y == null ? 0 : e.changedTouches[0].clientY - y; y = null; if (d < -24) up(); else if (d > 24) down(); }, { passive: true }); return x; };
{ const was = verse; verse = async function (box) {
  box.classList.toggle('vbar', slim() && !Leaf.open); if (!slim()) return was(box);
  if (Leaf.open) { await was(box); if (!Leaf.open || !box.querySelector('.v-head') || box.querySelector('.lf-grab')) return; box.prepend(drag(el('button', { className: 'lf-grab', 'aria-label': L.t('lfLess'), title: L.t('lfLess'), onclick: small }, el('i')), () => {}, small)); if (Leaf.to) { const [id, focus] = Leaf.to, x = $(id); Leaf.to = null; x?.scrollIntoView({ block: focus ? 'center' : 'start' }); if (focus) x?.focus(); } return; }
  const n = Q.sel, s = Q.index.surahs.findLastIndex((x) => x.first <= n), name = verseName({ s: s + 1, a: n - Q.index.surahs[s].first + 1 }), colour = Q.marks[n], mark = async (c) => { Leaf.ink = false; await waqfa.home('quranMark', n, c); await loadMarks(); paint(); panel(); };
  const dots = ['gold', 'green', 'blue', 'red'].map((c) => { const b = el('button', { className: `ib lf-dot mk-${c}`, 'aria-label': `${L.t('qMark')}: ${L.t(`qc_${c}`)}`, title: L.t(`qc_${c}`), onclick: () => mark(c === colour ? null : c) }, el('i')); b.setAttribute('aria-pressed', c === colour); return b; });
  const ink = el('button', { id: 'lfInk', className: `ib lf-dot ${colour ? `mk-${colour}` : 'all'}`, 'aria-label': L.t('qMark'), title: L.t('qMark'), onclick: () => { Leaf.ink = true; panel(); } }, el('i'));
  const row = Leaf.ink ? [...dots, tool('stop', 'close', { onclick: () => { Leaf.ink = false; panel(); } })] : [tool('play', 'qListen', { id: 'qPlay', onclick: () => (Play.on && Play.n === n ? Play.toggle() : Play.start(n)) }), tool('copy', 'qCopy', { id: 'qCopy', onclick: async (e) => { const b = e.currentTarget; if (await waqfa.home('verseCopy', n)) { b.title = L.t('qCopied'); b.classList.add('done'); } } }), ink, tool('taf', 'qTaf', { id: 'lfTaf', onclick: () => { localStorage.qTafOpen = '1'; large('qTaf'); } }), tool('pen', 'qNoteL', { id: 'lfNote', onclick: () => large('qNote', true) }), tool('chev', 'lfOpen', { id: 'lfOpen', onclick: () => large() }), tool('stop', 'close', { id: 'qShut', onclick: () => pick(null) })];
  box.replaceChildren(drag(el('div', { className: 'lf-row' }, el('b', { 'aria-label': name }, name.split(' ').at(-1)), ...row), () => large(), () => pick(null))); heard();
}; }
{ const was = heard; heard = function () { was(); const b = $('qPlay'); if (!b?.closest('.vbar')) return; const t = b.textContent; b.replaceChildren(b.querySelector('svg')); b.title = t; b.setAttribute('aria-label', t); }; }

// The whole verse is shaded, as one soft shape that follows its lines, behind the words. A colour the reader gave it, the verse being recited, the chosen one and what the listening found all look alike.
const NS = 'http://www.w3.org/2000/svg';
function outline(rows, R) { // the rows of one shape from top to bottom, each [left, right, top, bottom]
  const p = []; rows.forEach(([, r, t, b]) => p.push([r, t], [r, b])); [...rows].reverse().forEach(([l, , t, b]) => p.push([l, b], [l, t]));
  const q = p.filter(([x, y], i) => { const a = p[(i + p.length - 1) % p.length], b = p[(i + 1) % p.length]; return !((a[0] === x && b[0] === x) || (a[1] === y && b[1] === y)); }), f = (x) => x.toFixed(2);
  return `${q.map(([x, y], i) => { const to = (o) => { const d = Math.hypot(o[0] - x, o[1] - y), k = Math.min(R, d / 2) / d; return `${f(x + (o[0] - x) * k)} ${f(y + (o[1] - y) * k)}`; }; return `${i ? 'L' : 'M'}${to(q[(i + q.length - 1) % q.length])}Q${f(x)} ${f(y)} ${to(q[(i + 1) % q.length])}`; }).join('')}Z`;
}
function shade() {
  if (!slim() || textView()) return; const had = Leaf.had || new Set(), now = new Set();
  document.querySelectorAll('.spread>.pg .lines').forEach((box) => {
    const em = parseFloat(getComputedStyle(box).fontSize), at = box.getBoundingClientRect(), verses = new Map();
    box.querySelectorAll('.ln').forEach((ln, i) => { for (const x of ln.querySelectorAll('[data-n]')) { const n = +x.dataset.n, r = x.getBoundingClientRect(); if (!r.width) continue; if (!verses.has(n)) verses.set(n, new Map()); const v = verses.get(n), o = v.get(i); if (o) { o[0] = Math.min(o[0], r.left - at.left); o[1] = Math.max(o[1], r.right - at.left); } else v.set(i, [r.left - at.left, r.right - at.left, ln.offsetTop, ln.offsetTop + ln.offsetHeight]); } });
    const paths = []; for (const [n, lines] of verses) {
      const mark = Test.view?.verses[n]?.mark, on = Play.on && Play.n === n, c = Q.marks?.[n], as = [c && `mk-${c}`, ['good', 'bad'].includes(mark) && mark, on && 'on', n === Q.sel && (c || on ? 'sel line' : 'sel')].filter(Boolean); if (!as.length) continue;
      const rows = [...lines.values()].map(([l, r, t, b]) => [l - em * 0.12, r + em * 0.12, t, b]), shapes = [];
      for (const r of rows) { const g = shapes.at(-1), o = g?.at(-1); if (o) for (const k of [0, 1]) if (Math.abs(o[k] - r[k]) < em * 0.7) { const v = k ? Math.max(o[k], r[k]) : Math.min(o[k], r[k]); for (const x of g) if (x[k] === o[k]) x[k] = v; r[k] = v; } if (o && Math.min(o[1], r[1]) - Math.max(o[0], r[0]) > em * 0.7) g.push(r); else shapes.push([r]); }
      for (const g of shapes) { const gap = Math.max(em * 0.04, (g[0][3] - g[0][2] - em * 1.95) / 2); g[0][2] += gap; g.at(-1)[3] -= gap; }
      const d = shapes.map((g) => outline(g, em * 0.42)).join(''); for (const k of as) { now.add(`${n} ${k}`); paths.push([d, `${k}${had.has(`${n} ${k}`) ? '' : ' new'}`]); }
    }
    const old = box.querySelector('.shades'), key = JSON.stringify(paths.map(([d, k]) => [d, k.replace(' new', '')])); if (old?.key === key) return; old?.remove(); if (!paths.length) return;
    const s = document.createElementNS(NS, 'svg'); s.setAttribute('class', 'shades'); s.setAttribute('aria-hidden', 'true'); s.key = key; for (const [d, k] of paths) { const x = document.createElementNS(NS, 'path'); x.setAttribute('d', d); x.setAttribute('class', k); s.append(x); } box.prepend(s);
  }); Leaf.had = now;
}
{ const was = paint; paint = function () { was(); shade(); }; }
{ const was = fit; fit = function () { was(); shade(); }; }
