'use strict';
// The reading page: one page of the mushaf at a time, with the goal beside it. Uses the helpers of home.js.
const readKahf = async () => { info = await waqfa.home('info'); const q = await waqfa.home('quran', null); qShown = q.kahf?.next || 293; qSurah = qShown === 293 ? 18 : 0; render(); };
let qSurah = 0, qShown = null; // a page other than the saved place
const arNum = (n) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]);
const qSize = () => Math.min(4, Math.max(0, +(localStorage.qSize ?? 1)));
async function quran() {
  const q = await waqfa.home('quran', qShown); if (tab !== 'quran' || !q) return;
  const words = L.code !== 'ar' && localStorage.qTr === '1', here = q.shown === q.page, go = (n, s = 0) => { qSurah = s; qShown = n === q.page ? null : n; quran(); };
  const body = el('div', { className: `q-text${words ? ' both' : ''}`, dir: 'rtl', lang: 'ar', style: `--q:${[24, 28, 32, 37, 43][qSize()]}px` });
  let run = null;
  for (const a of q.ayahs) {
    if (a.a === 1 || !run) {
      if (a.a === 1) body.append(el('h2', { id: `s${a.s}` }, `سورة ${q.surahs[a.s - 1].ar}`), ...(a.s === 1 || a.s === 9 ? [] : [el('p', { className: 'q-bas' }, q.bas)]));
      run = el(words ? 'div' : 'p', { className: 'q-run' }); body.append(run);
    }
    const ar = a.ar.replace(/ (?=[\u06d6-\u06ed])/g, '\u00a0'); // a pause sign stays with its word
    const mark = el('span', { className: 'q-no' }, `\u06dd${arNum(a.a)}`);
    if (words) run.append(el('p', {}, ar + '\u00a0', mark), el('p', { className: 'q-tr', dir: 'ltr', lang: L.code }, `${a.a}. ${a.tr}`)); else run.append(ar + '\u00a0', mark, ' ');
  }
  const first = q.surahs[(q.ayahs.some((a) => a.s === qSurah) ? qSurah : q.ayahs[0].s) - 1].name, size = (d) => () => { localStorage.qSize = qSize() + d; quran(); };
  const sheet = el('section', { className: 'q-sheet', tabIndex: 0, 'aria-label': L.t('qPage', { n: q.shown }) }, body);
  const read = async () => { const r = await waqfa.home('quranRead', q.shown); if (r?.finished) { qShown = null; return done(); } if (!here) return go(Math.min(604, q.shown + 1)); qShown = null; qSurah = 0; quran(); };
  const done = () => $('view').replaceChildren(el('div', { className: 'q-fin' }, el('h1', {}, L.t('qFin')), el('p', { className: 'soft' }, L.t('qFinL')), el('button', { className: 'main', onclick: quran }, surahName(q.surahs[0]))));
  const surahName = (s) => L.t('surah', { s: s.name });
  // One arch for each prayer of the day. It fills as the pages that go with it are read.
  const arches = q.goal ? el('div', { className: 'q-day', 'aria-hidden': 'true' }, ...P.map((_, i) => { const full = Math.min(1, Math.max(0, (q.today - i * q.every) / q.every)), x = el('i'); x.style.setProperty('--full', `${full * 100}%`); return x; })) : null;
  const every = step({ n: q.every }, 'n', 0, 10, L.t('uPages'), (v) => waqfa.home('quranEvery', v).then(quran));
  const jump = el('select', { id: 'qGo', 'aria-label': L.t('qGo'), onchange: (e) => go(q.surahs[e.target.value - 1].page, +e.target.value) }, el('option', { value: '', selected: true, disabled: true }, L.t('qGo')), ...q.surahs.map((s, i) => el('option', { value: i + 1 }, `${i + 1}. ${s.name}`)));
  $('view').replaceChildren(head(surahName({ name: first }), `${L.t('qJuz', { n: q.juz })}${L.code === 'ar' ? '، ' : ', '}${L.t('qPage', { n: q.shown })}`, el('div', { className: 'q-tools' }, L.code === 'ar' ? null : el('label', { className: 'opt' }, el('input', { type: 'checkbox', role: 'switch', className: 'switch', id: 'qTr', checked: words, onchange: (e) => { localStorage.qTr = e.target.checked ? '1' : ''; quran(); } }), el('span', {}, L.t('qTr'))),
    el('span', { className: 'seg' }, el('button', { 'aria-label': L.t('qSmall'), title: L.t('qSmall'), disabled: qSize() === 0, onclick: size(-1) }, 'A−'), el('button', { 'aria-label': L.t('qBig'), title: L.t('qBig'), disabled: qSize() === 4, onclick: size(1) }, 'A+')))),
    el('div', { className: 'q' }, el('div', { className: 'q-main' }, sheet, el('div', { className: 'q-turn' }, el('button', { disabled: q.shown === 1, onclick: () => go(q.shown - 1) }, L.t('qPrev')), el('button', { className: 'main', id: 'qRead', onclick: read }, L.t('qRead')), el('button', { disabled: q.shown === 604, onclick: () => go(q.shown + 1) }, L.t('qNextP')))),
      el('aside', { className: 'q-side' }, el('h2', {}, L.t('qToday')), el('p', { className: 'q-count' }, q.goal ? L.t('qOf', { a: q.today, b: q.goal }) : L.t('qNone', { a: q.today })), arches, q.kahf ? el('div', { className: 'q-kahf' }, el('b', {}, L.t('kahfT')), el('span', {}, q.kahf.next ? L.t('qOf', { a: q.kahf.read, b: 12 }) : L.t('kahfDone')), q.kahf.next ? el('button', { id: 'qKahf', onclick: () => go(q.kahf.next, q.kahf.next === 293 ? 18 : 0) }, L.t('kahfGo')) : null) : null, q.ends ? el('p', { className: 'soft', id: 'qEnds' }, L.t('qEnds', { d: L.date(q.ends, { day: 'numeric', month: 'long', year: 'numeric' }) })) : null, q.done ? el('p', { className: 'soft' }, L.t('qDone', { n: q.done })) : null,
        el('div', { className: 'q-goal' }, el('span', {}, L.t('qGoal')), every), jump, here ? null : el('button', { id: 'qHere', onclick: () => go(q.page) }, L.t('qHere')), here ? null : el('button', { className: 'link', id: 'qMove', onclick: async () => { await waqfa.home('quranMove', q.shown); go(q.shown); qShown = null; } }, L.t('qMove')))));
  const sh = document.querySelector('.q-sheet'), h = qSurah && $(`s${qSurah}`); sh.scrollTop = h ? h.offsetTop - 12 : 0;
}
// A small number with minus and plus that is saved at once, for choices that need no password.
function step(o, k, min, max, unit, put) {
  const b = (t, d, n) => el('button', { type: 'button', 'aria-label': L.t(n), disabled: o[k] + d < min || o[k] + d > max, onclick: () => put(o[k] + d) }, t);
  return el('span', { className: 'step' }, b('−', -1, 'less'), el('b', {}, String(o[k])), el('span', {}, unit), b('+', 1, 'plus'));
}
