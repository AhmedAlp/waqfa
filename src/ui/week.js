'use strict';
// One week beside the week before it. Part of Statistics, with the helpers of home.js.
async function week() {
  const r = await waqfa.home('week', stWeek); if (tab !== 'stats' || !r) return;
  const a = r.now, b = r.before, sa = a.sum, sb = b.sum, running = stWeek === 0, long = (d, o) => L.date(new Date(d + 'T12:00'), o), had = b.to >= b.first;
  const one = (k, t, show = String, better = 1) => {
    const d = sa[k] - sb[k], done = !running && had && (k !== 'active' || (sa[k] && sb[k]));
    return el('div', { className: 'wk-row' }, el('span', {}, L.t(t)), el('b', {}, k === 'active' && !sa[k] ? '–' : show(sa[k], sa)), el('span', { className: 'soft' }, !had || (k === 'active' && !sb[k]) ? '–' : show(sb[k], sb)),
      done && d ? el('small', { className: d * better > 0 ? 'good' : 'soft' }, L.t(d > 0 ? 'wkMore' : 'wkLess', { n: k === 'active' || k === 'focus' ? dur(Math.abs(d)) : Math.abs(d) })) : el('small', { className: 'soft' }, done ? L.t('wkSame') : ''));
  };
  // Days side by side: this week in colour, the week before as a line across each column.
  const chart = (k, title, show) => { const most = Math.max(1, ...a.days.map((x) => x[k]), ...(had ? b.days.map((x) => x[k]) : []));
    return el('section', {}, el('h2', {}, L.t(title)), el('div', { className: `wk-cols ${k}` }, ...a.days.map((x, i) => { const was = had ? b.days[i][k] : 0, col = el('div', { className: x.later ? 'later' : '' }, el('b', {}, x[k] ? show(x[k], true) : ''), el('div', { className: 'wk-bar' }, el('i', { style: `height:${(x[k] / most) * 100}%` }), was ? el('u', { style: `bottom:${(was / most) * 100}%` }) : null), el('span', {}, long(x.date, { weekday: 'short' }))); const tip = `${long(x.date, { weekday: 'long' })}: ${x.later ? '–' : show(x[k])}${had ? `, ${L.t('wkBefore')}: ${show(was)}` : ''}`; col.dataset.tip = tip; for (const n of col.querySelectorAll('*')) n.dataset.tip = tip; return col; }))); };
  const hours = (n, short) => (short ? `${(n / 60).toLocaleString(L.code === 'ar' ? 'en-GB' : L.locale, { maximumFractionDigits: 1 })}` : dur(n)), of = (n, s) => L.t('stHeadS', { a: n, b: s.due });
  const go = (n) => () => { stWeek += n; stats(); };
  $('view').replaceChildren(el('div', { className: 'st wk' },
    el('div', { className: 'calhead' }, el('div', {}, el('h1', {}, L.t(running ? 'wkThis' : stWeek === 1 ? 'wkLast' : 'wkOf', { d: long(a.from, { day: 'numeric', month: 'long' }) })), el('p', { className: 'soft' }, L.t('range', { a: long(a.from, { day: 'numeric', month: 'long' }), b: long(a.to, { day: 'numeric', month: 'long' }) }))), stSeg(), el('button', { onclick: go(1), 'aria-label': L.t('wkPrev'), disabled: a.from <= a.first }, L.dir === 'rtl' ? '›' : '‹'), el('button', { onclick: go(-1), 'aria-label': L.t('wkNext'), disabled: running }, L.dir === 'rtl' ? '‹' : '›')),
    el('div', { className: 'wk-table' }, el('div', { className: 'wk-row wk-top soft' }, el('span', {}), el('span', {}, L.t(running ? 'wkSoFar' : 'wkWeek')), el('span', {}, L.t('wkBefore')), el('span', {})),
      one('prayed', 'wkPrayed', of), one('mosque', 'wkMosque'), one('walks', 'wkWalks'), one('active', 'wkScreen', dur, -1), one('focus', 'wkFocus', dur), one('quran', 'wkQuran')),
    el('div', { className: 'wk-charts' }, chart('prayed', 'wkPrayed', String), chart('active', 'wkHours', hours), had ? el('p', { className: 'soft wk-key' }, el('u'), L.t('wkBefore')) : null), el('div', { id: 'tip', hidden: true })));
}
