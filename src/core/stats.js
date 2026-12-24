'use strict';
// Counts what the calendar holds. A prayer is due once its time has started; days before the first record are left out.
const { PRAYERS, dateKey } = require('./times');
const KINDS = ['mosque', 'home', 'prayed', 'madeup', 'missed', 'none']; // 'prayed': marked before the app asked where
const kind = (e) => (e?.status === 'prayed' ? e.place || 'prayed' : e?.status || 'none');
const empty = () => Object.fromEntries(KINDS.map((k) => [k, 0]));
const next = (key, n = 1) => { const d = new Date(key + 'T12:00'); d.setDate(d.getDate() + n); return dateKey(d); };

// The first day with something recorded by the person.
const start = (log, today) => Object.keys(log).filter((d) => Object.keys(log[d].prayers || {}).length || log[d].breaks?.taken || log[d].breaks?.skipped).sort()[0] || today;
// dueToday: the prayers of today whose time has started.
function month(log, ym, today, dueToday) {
  const first = start(log, today), out = { month: ym, due: 0, total: empty(), by: Object.fromEntries(PRAYERS.map((p) => [p, empty()])), walks: 0, adhkar: 0 };
  for (let d = `${ym}-01`; d.startsWith(ym) && d <= today; d = next(d)) {
    if (d < first) continue; const l = log[d]; out.walks += l?.breaks?.taken || 0; if (l?.adhkar && (l.adhkar.morning || l.adhkar.evening || l.adhkar.after)) out.adhkar++;
    for (const p of d === today ? dueToday : PRAYERS) { const k = kind(l?.prayers?.[p]); out.due++; out.total[k]++; out.by[p][k]++; }
  }
  return out;
}
const full = (l) => PRAYERS.every((p) => ['prayed', 'madeup'].includes(l?.prayers?.[p]?.status));
// Days in a row with all five. Today counts once it is complete, and never breaks the row before it ends.
function streak(log, today) { let n = full(log[today]) ? 1 : 0; for (let d = next(today, -1); full(log[d]); d = next(d, -1)) n++; return n; }
const back = (ym, n) => { const d = new Date(+ym.slice(0, 4), +ym.slice(5) - 1 - n, 1); return dateKey(d).slice(0, 7); };
// Seven days from a Monday, and their sums. Days still to come are left empty.
const monday = (key) => next(key, -((new Date(key + 'T12:00').getDay() + 6) % 7));
const SUMS = ['due', 'prayed', 'mosque', 'walks', 'active', 'focus', 'quran'];
function week(log, from, today, dueToday) {
  const out = { from, to: next(from, 6), days: [], sum: Object.fromEntries(SUMS.map((k) => [k, 0])), first: start(log, today) };
  for (let i = 0; i < 7; i++) {
    const d = next(from, i), l = log[d], x = { date: d, later: d > today }; for (const k of SUMS) x[k] = 0;
    if (d <= today && d >= out.first) { for (const p of d === today ? dueToday : PRAYERS) { const k = kind(l?.prayers?.[p]); x.due++; if (k !== 'missed' && k !== 'none') x.prayed++; if (k === 'mosque') x.mosque++; } x.walks = l?.breaks?.taken || 0; x.active = Math.round((l?.active || 0) / 60000); x.focus = l?.focus || 0; x.quran = l?.quran || 0; }
    for (const k of SUMS) out.sum[k] += x[k]; out.days.push(x);
  }
  return out;
}
module.exports = { week, monday, next, KINDS, kind, month, streak, back };
