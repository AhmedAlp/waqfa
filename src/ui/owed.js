'use strict';
// Prayers to make up, and the fasts. Uses the helpers of home.js.
let owedUndo = '', owedEdit = false;
const fastBtn = (date, kind, cur, text) => { const b = el('button', { onclick: async () => { await waqfa.home('fast', date, cur === kind ? null : kind); refresh(); } }, text); b.setAttribute('aria-pressed', cur === kind); b.dataset.f = kind; return b; };
const fastBtns = (date, ram, cur, owes) => el('div', { className: 'marks fasts' }, ...(ram ? [['ramadan', 'faKept'], ['missed', 'faNot']] : [['sunnah', 'faSunnah'], ['makeup', 'faMakeup']]).filter(([k]) => k !== 'makeup' || owes || cur === k).map(([k, t]) => fastBtn(date, k, cur, L.t(t))));
async function owed() {
  const o = await waqfa.home('owed'), f = o.fast; if (tab !== 'owed') return;
  const nm = (k) => (k === 'witr' ? L.t('witr') : NAME[k]), all = o.left + o.done, again = () => owed(), num = (n) => n.toLocaleString(L.code === 'ar' ? 'en-GB' : L.locale || L.code);
  const did = async (k, n) => { await waqfa.home('owedDone', k, n); owedUndo = n === 1 ? k : ''; again(); };
  const full = f.today === 'missed' ? 'missed' : f.today;
  // Nothing counted yet: work it out from years and months.
  const count = () => {
    const y = el('input', { type: 'number', min: 0, max: 80, value: 0, id: 'owY' }), m = el('input', { type: 'number', min: 0, max: 11, value: 0, id: 'owM' });
    return el('form', { className: 'ow-count', onsubmit: async (e) => { e.preventDefault(); const d = Math.round((Math.max(0, +y.value || 0) * 12 + Math.max(0, +m.value || 0)) * 30.4375); if (!d) return y.focus(); const w = $('owW').checked; for (const x of o.kinds) if (x.k !== 'witr' || w) await waqfa.home('owedSet', x.k, d); owedEdit = false; again(); } },
      el('label', {}, y, L.t('owYears')), el('label', {}, m, L.t('owMonths')), el('label', { className: 'opt' }, el('input', { type: 'checkbox', role: 'switch', className: 'switch', id: 'owW', checked: L.code === 'tr' }), el('span', {}, L.t('owWitr'))), el('button', { className: all ? '' : 'main', id: 'owGo' }, L.t('owCount')));
  };
  const rows = el('div', { className: 'ow-rows' }, ...o.kinds.filter((x) => x.k !== 'witr' || x.left || x.done || owedEdit).map((x) => { const r = el('div', { className: x.left ? '' : 'none' }, el('b', {}, nm(x.k)),
    owedEdit ? el('input', { type: 'number', min: 0, max: 99999, value: x.left, 'aria-label': nm(x.k), onchange: async (e) => { await waqfa.home('owedSet', x.k, +e.target.value); } }) : el('span', { className: 'ow-n' }, num(x.left)),
    owedEdit ? null : el('span', { className: 'ow-act' }, owedUndo === x.k ? el('button', { className: 'link', onclick: () => did(x.k, -1) }, L.t('owUndo')) : null, el('button', { disabled: !x.left, onclick: () => did(x.k, 1), 'aria-label': `${L.t('owOne')}: ${nm(x.k)}` }, L.t('owOne')))); r.dataset.k = x.k; return r; }));
  const left = el('section', { className: 'ow-pray' }, el('header', {}, el('h2', {}, L.t('owT')), all || owedEdit ? el('button', { className: 'link', id: 'owEdit', onclick: () => { owedEdit = !owedEdit; again(); } }, L.t(owedEdit ? 'owReady' : 'owEdit')) : null),
    all ? el('p', { className: 'ow-big' }, el('b', {}, num(o.left)), L.t(o.left ? 'owLeft' : 'owNone')) : el('p', { className: 'soft' }, L.t('owHow')),
    all ? el('div', { className: 'ow-bar' }, el('i', { style: `width:${(o.done / all) * 100}%` })) : null,
    all ? el('p', { className: 'soft' }, [L.t('owDone', { n: num(o.done), t: o.today }), o.ends ? L.t('qEnds', { d: L.date(o.ends, { day: 'numeric', month: 'long', year: 'numeric' }) }) : ''].filter(Boolean).join(' ')) : null,
    all || owedEdit ? rows : null, !all || owedEdit ? count() : null, !all && !owedEdit ? el('button', { className: 'link', id: 'owSelf', onclick: () => { owedEdit = true; again(); } }, L.t('owSelf')) : null,
    o.missed ? el('p', { className: 'soft ow-cal' }, L.t('owCal', { n: o.missed })) : null);
  const strip = f.ramadan ? el('section', {}, el('h3', {}, L.t('faRam')), el('div', { className: 'ow-ram' }, ...f.ramadan.map((d, i) => { const b = el('button', { disabled: d.later, className: `${d.state}${d.today ? ' today' : ''}`, 'aria-label': `${L.days.ramadan} ${i + 1}: ${d.state ? L.t(d.state === 'missed' ? 'faNot' : 'faKept') : L.notMarked}`, onclick: async () => { await waqfa.home('fast', d.date, d.state === 'ramadan' ? 'missed' : d.state === 'missed' ? null : 'ramadan'); again(); } }, String(i + 1)); return b; })), el('p', { className: 'soft' }, L.t('faTap'))) : null;
  const next = el('section', {}, el('h3', {}, L.t('faNext')), el('ul', {}, ...f.next.map((x) => el('li', {}, el('span', {}, L.date(new Date(x.date + 'T12:00'), { weekday: 'short', day: 'numeric', month: 'long' })), el('span', { className: 'soft' }, L.fast[x.kind])))));
  const right = el('aside', { className: 'ow-fast' }, el('h2', {}, L.t('faT')), el('p', { className: 'soft' }, f.ramadanNow ? L.t('dToday', { d: L.days.ramadan }) : f.why ? L.t('fToday', { d: L.fast[f.why] }) : L.t('faQ')), fastBtns(info.today, f.ramadanNow, full, f.left),
    el('div', { className: 'ow-left' }, el('span', {}, L.t('faLeft')), step({ n: f.left }, 'n', 0, 999, '', (v) => waqfa.home('owedSet', 'fasts', v).then(again))), f.year.sunnah || f.year.makeup ? el('p', { className: 'soft' }, L.t('faYear', { a: f.year.sunnah, b: f.year.makeup })) : null, strip, f.ramadanNow ? null : next);
  $('view').replaceChildren(head(L.t('owed'), ''), el('div', { className: 'ow' }, left, right));
}
