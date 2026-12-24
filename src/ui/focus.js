'use strict';
// Focus sessions, and the rest of the day drawn as a line with the prayers standing on it.
let fClock = 0;
function focus() {
  clearInterval(fClock); const f = info.focus, s = info.settings, on = f.on, next = info.next, first = f.plan.find((x) => x.kind === 'focus'), skew = info.now - Date.now();
  const lens = el('div', { className: 'seg', role: 'group', 'aria-label': L.t('fLen') }, ...[25, 50, 90].map((n) => { const b = el('button', { onclick: async () => { await waqfa.home('focusLen', n); refresh(); } }, L.dur(0, n)); b.setAttribute('aria-pressed', n === s.focusMinutes); return b; }));
  let top;
  if (on) {
    const left = el('p', { className: 'f-left', role: 'timer' }), bar = el('i'), tick = () => { const ms = Math.max(0, on.until - Date.now() - skew), m = Math.ceil(ms / 1000); left.textContent = `${pad(Math.floor(m / 60))}:${pad(m % 60)}`; bar.style.width = `${100 - (ms / (on.until - on.from)) * 100}%`; if (!ms) { clearInterval(fClock); setTimeout(refresh, 1200); } };
    tick(); fClock = setInterval(() => (left.isConnected ? tick() : clearInterval(fClock)), 1000);
    top = el('section', { className: 'f-now on' }, el('div', {}, left, el('div', { className: 'f-bar' }, bar)), el('div', {}, el('h2', {}, L.t('fUntil', { at: clock(on.until) })), el('p', {}, L.t('fHold')), el('button', { id: 'fStop', onclick: async () => { await waqfa.home('focusStop'); refresh(); } }, L.t('fStop'))));
  } else {
    const say = f.fit ? L.t('fEnds', { at: clock(info.now + f.fit * 60000), p: next.title, b: next.at }) : first ? L.t('fNo', { p: next.title, at: clock(first.from) }) : L.t('fNoMore', { p: next.title });
    top = el('section', { className: 'f-now' }, el('div', { className: 'f-pick' }, el('span', { className: 'soft' }, L.t('fLen')), lens), el('div', {}, el('button', { className: 'main', id: 'fStart', disabled: !f.fit, onclick: async () => { await waqfa.home('focusStart'); refresh(); } }, L.t('fStartN', { t: L.dur(0, f.fit || s.focusMinutes) })), el('p', { className: 'soft' }, say)));
  }
  const kids = [top, f.today ? el('p', { className: 'f-today' }, L.t('fSum', { t: dur(f.today) })) : null], from = info.now, last = f.plan.at(-1);
  if (last?.kind === 'prayer') {
    const all = on ? [{ kind: 'focus now', from: info.now, until: on.until, minutes: Math.ceil((on.until - info.now) / 60000) }, ...f.plan] : f.plan, end = last.from + 1200000, at = (t) => `${((t - from) / (end - from)) * 100}%`;
    const line = el('div', { className: 'f-line' }, ...all.map((x) => {
      const n = el('div', { className: `f-${x.kind.replace(' ', ' f-')}` }); n.style.insetInlineStart = at(x.from);
      if (x.kind === 'prayer') { n.append(el('b', {}, x.friday && s.fridayPrayer ? NAME.friday : NAME[x.name]), el('time', {}, clock(x.from)), el('i')); if (parseFloat(at(x.from)) > 93) n.classList.add('end'); if (parseFloat(at(x.from)) < 5) n.classList.add('first'); }
      else { n.style.width = at(from + x.until - x.from); n.dataset.tip = `${clock(x.from)}–${clock(x.until)}, ${x.kind === 'walk' ? L.t('fWalk') : L.t('fBlock', { t: L.dur(0, x.minutes) })}`; if (x.kind !== 'walk') n.append(el('span', {}, clock(x.from))); }
      return n; }));
    kids.push(el('section', { className: 'f-rest' }, el('h2', {}, L.t('fRest')), line, el('div', { className: 'key soft' }, el('span', {}, el('i', { className: 'f-k' }), L.t('focus')), el('span', {}, el('i', { className: 'f-k walk' }), L.t('fWalk')))));
  }
  $('view').replaceChildren(head(L.t('focus'), L.t('fSub')), ...kids.filter(Boolean), el('div', { id: 'tip', hidden: true }));
}
