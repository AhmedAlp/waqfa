'use strict';
// The widgets shared by the desktop wallpaper and the lock screen. Build(p, L, now) returns the elements for what main.js panelView() sent.
const Widgets = (() => {
  const el = (tag, cls, ...kids) => { const n = document.createElement(tag); if (cls) n.className = cls; n.append(...kids.filter((x) => x != null && x !== '')); return n; };
  const PLACE = { mosque: 'M7.5 .4h1v1.9C11 4 12.6 5.3 12.6 8.2H15V14.4H9.9v-2.7a1.9 1.9 0 00-3.8 0v2.7H1V8.2h2.4C3.4 5.3 5 4 7.5 2.3z', home: 'M1.8 7.6L8 2.2l6.2 5.4M3.6 6.6V14h8.8V6.6' };
  function icon(k) { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); s.setAttribute('viewBox', '0 0 16 16'); s.setAttribute('class', 'ic ' + k); p.setAttribute('d', PLACE[k] || 'M3 8.6l3.2 3.2L13 5'); s.append(p); return s; }
  const mark = (k, L) => { if (k === 'none') return null; const m = el('i', 'mk ' + k); if (k === 'missed') m.textContent = '×'; else m.append(icon(k)); m.title = L.kind[k]; m.setAttribute('role', 'img'); m.setAttribute('aria-label', L.kind[k]); return m; };
  function build(p, L, now) {
    const d = new Date(now), h = new Date(d), out = []; h.setDate(h.getDate() + p.hijri);
    const date = el('p', 'w-date', `${L.date(d, { weekday: 'long', day: 'numeric', month: 'long' })}, ${L.hijri(h, { day: 'numeric', month: 'long', year: 'numeric' })}`);
    if (p.clock) out.push(el('section', 'w-clock', el('b', '', `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`), date));
    if (p.times) out.push(el('section', 'w-times', p.clock ? null : date, el('h2', '', p.times.next), p.times.fast ? el('p', 'w-fast', p.times.fast) : null, el('ul', '', ...p.times.list.map((x) => el('li', x.state, el('span', '', x.name, mark(x.kind, L)), el('time', '', x.at))))));
    else if (!p.clock && !p.dated) out.push(el('section', '', date));
    if (p.month) {
      const t = p.month.total, bar = el('div', 'w-bar'), seen = ['mosque', 'home', 'prayed', 'madeup', 'missed'].filter((k) => t[k]); for (const k of [...seen, ...(t.none ? ['none'] : [])]) { const i = el('i', k); i.style.flexGrow = t[k]; bar.append(i); }
      out.push(el('section', 'w-month', el('h3', '', L.t('wMonth', { m: L.date(d, { month: 'long' }) }), p.month.streak > 1 ? el('span', '', L.t('wStreak', { n: p.month.streak })) : null), p.month.due ? bar : null,
        el('p', 'w-key', ...['mosque', 'home', 'missed'].map((k) => el('span', k, el('b', '', String(t[k])), L.kind[k])))));
    }
    if (p.azkar) out.push(el('section', 'w-azkar', el('h3', '', L.t('adhkar')), el('p', 'w-key', ...[['morning', p.azkar.morning], ['evening', p.azkar.evening]].map(([k, on]) => el('span', on ? 'on' : '', on ? icon('ok') : el('i', 'ring'), L.t(k === 'morning' ? 'wMorning' : 'wEvening'))), el('span', p.azkar.after >= 5 ? 'on' : '', el('b', '', `${p.azkar.after}/5`), L.t('wAfter')))));
    if (p.days) {
      const a = p.days.ahead, f = p.days.fast, say = f.today ? ['fToday', f.today] : f.tomorrow ? ['fTomorrow', f.tomorrow] : null;
      out.push(el('section', 'w-days', a ? el('h3', '', a.in ? L.t(a.in === 1 ? 'dTomorrow' : 'dIn', { d: L.days[a.key], n: a.in }) : L.t('dToday', { d: L.days[a.key] })) : null, say ? el('p', '', L.t(say[0], { d: L.fast[say[1]] })) : null));
    }
    if (p.note) out.push(el('section', 'w-note', el('b', '', p.note.title), el('span', '', p.note.text)));
    return out;
  }
  return { build, icon, mark };
})();
