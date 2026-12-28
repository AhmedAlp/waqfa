/* global $, el, L, Q, Play, Test, Pick, GI, svg, tool, pref, tab, info, waqfa, act, ico, sheet1, textView, tajOn, paper, qSize, surahName, sideOn, turnPage, toPlayed */
'use strict';
// The mushaf on a phone: one page over the whole screen, a line of small signs above it and one below. Full screen leaves the page alone.
// src/ui/quran.js draws the page and does the work. Here is only what looks different on a narrow screen; a tablet keeps the book.
const slim = () => innerWidth < 760, Leaf = { tools: [], seek: false, pl: false }, fullNow = () => document.body.classList.contains('full');
const tapTool = (id) => Leaf.tools.map((x) => (x.id === id ? x : x.querySelector?.(`#${id}`))).find(Boolean)?.click();
Object.assign(GI, { grid: 'M4 4h4.500v4.500H4zM11.500 4H16v4.500h-4.500zM4 11.500h4.500V16H4zM11.500 11.500H16V16h-4.500z', small: 'M8 3v5H3M12 3v5h5M12 17v-5h5M8 17v-5H3' });

{ const was = render; render = function () { document.documentElement.classList.toggle('slim', slim()); return was(); }; }
{ const was = quran; quran = function (...a) { document.documentElement.classList.toggle('slim', slim()); return was(...a); }; }
{ const was = shell; shell = function () { was(); const mu = document.querySelector('.mu'); if (slim() && !mu.querySelector('.mu-foot')) { mu.append(el('footer', { className: 'mu-foot' })); below(); } }; }
{ const was = bar; bar = function () { was(); if (!slim()) return void document.querySelector('.mu-foot')?.remove(); above(); below(); }; }
{ const was = panel; panel = function () { was(); if (!slim()) return; below(); const t = document.querySelector('.q-side>.q-tabs'); if (t && !t.parentNode.querySelector('.lf-top')) { const top = el('div', { className: 'lf-top' }); t.replaceWith(top); top.append(t, tool('stop', 'close', { id: 'lfShut', onclick: shutSide })); } }; }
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
  const f = document.querySelector('.mu-foot'); if (!f || !Q.q || !Q.pages.length) return; const n = Q.q.shown, read = Q.q.read?.includes(n), text = textView(), full = tool(fullNow() ? 'small' : 'full', 'qFull', { id: 'qFull', onclick: () => waqfa.home('fullScreen', !fullNow()) }), done = tool('tick', read ? 'qReadOff' : 'qReadOn', { id: 'lfRead', onclick: () => readPage(n) }), hide = tool('mic', 'tMic', { id: 'qHide', onclick: () => { if (Q.panel === 'verse') pick(null); tapTool('qHide'); } }); done.setAttribute('aria-pressed', !!read); hide.setAttribute('aria-pressed', pref('qHide') === '1');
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
addEventListener('click', (e) => { if (tab === 'quran' && slim() && Q.side && e.target.closest?.('.book')) { e.stopPropagation(); return shutSide(); } if (tab === 'quran' && slim() && fullNow() && e.target.closest?.('.book') && !e.target.closest('[data-n],button')) waqfa.home('fullScreen', false); }, true);
