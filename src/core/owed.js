'use strict';
// Prayers and fasts still to be made up, and the log of fasts. Everything the person counts by hand is in data.owed.
const { PRAYERS, dateKey } = require('./times'), days = require('./days');
const KINDS = [...PRAYERS, 'witr'], FASTS = ['ramadan', 'sunnah', 'makeup', 'missed'], DAY = 86400000, MOST = 99999;
const of = (data) => { const o = (data.owed = data.owed || {}); o.left = o.left || {}; o.done = o.done || {}; o.fasts = o.fasts || 0; return o; };
const clamp = (n) => Math.min(MOST, Math.max(0, Math.round(+n) || 0));

function set(data, k, n) { const o = of(data); if (k === 'fasts') o.fasts = Math.min(MOST, Math.max(-MOST, clamp(n) - derived(data))); else if (KINDS.includes(k)) o.left[k] = clamp(n); else return false; return true; }
// One prayer made up (n = 1), or taken back (n = -1).
function pray(data, engine, k, n, now) {
  const o = of(data); if (!KINDS.includes(k) || ![1, -1].includes(n) || (n === 1 ? !(o.left[k] > 0) : !(o.done[k] > 0))) return false;
  const d = engine.day(dateKey(new Date(now))); if (n === -1 && !(d.madeup > 0)) return false;
  o.left[k] = (o.left[k] || 0) - n; o.done[k] = (o.done[k] || 0) + n; d.madeup = (d.madeup || 0) + n; return true;
}
// Fasts of Ramadan that were not kept are owed, and make-up fasts pay them back.
const derived = (data) => Object.values(data.log).reduce((a, l) => a + (l.fast === 'missed') - (l.fast === 'makeup'), 0);
const fastsLeft = (data) => Math.max(0, of(data).fasts + derived(data));
function fast(data, engine, date, kind, now, offset) {
  const t = +new Date(date + 'T12:00'); if (!/^\d{4}-\d\d-\d\d$/.test(date) || !t || date > dateKey(new Date(now)) || (kind !== null && !FASTS.includes(kind))) return false;
  const h = days.hijri(t, offset), ram = h.m === 9; if (kind && ((h.m === 10 && h.d === 1) || (h.m === 12 && h.d >= 10 && h.d <= 13))) return false; // no fasting on the days of Eid
  if (kind && ram !== ['ramadan', 'missed'].includes(kind)) return false;
  const d = engine.day(date); if (kind) d.fast = kind; else delete d.fast; return true;
}
// Is this a day of fasting? In Ramadan yes, unless the day is marked as not fasted.
const fasting = (data, now, offset, mode) => { const f = data.log[dateKey(new Date(now))]?.fast; return f ? f !== 'missed' : mode && days.hijri(now, offset).m === 9; };

function view(data, now, offset) {
  const o = of(data), log = data.log, today = dateKey(new Date(now)), h = days.hijri(now, offset), at = (n) => { const d = new Date(now); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return d; };
  let left = 0, done = 0, month = 0; for (const k of KINDS) { left += o.left[k] || 0; done += o.done[k] || 0; }
  for (let i = 0; i < 30; i++) month += log[dateKey(at(-i))]?.madeup || 0;
  const first = Object.keys(log).filter((d) => log[d].madeup).sort()[0], span = first ? Math.min(30, Math.round((+new Date(today + 'T12:00') - +new Date(first + 'T12:00')) / DAY) + 1) : 0, pace = span ? month / span : 0;
  const next = []; for (let n = 1; n < 60 && next.length < 4; n++) { const k = days.fast(+at(n - 1), offset).tomorrow; if (k) next.push({ date: dateKey(at(n)), kind: k }); }
  // The Ramadan that is running, or the one that has just ended.
  let ramadan = null; if (h.m === 9 || h.m === 10) { const back = h.m === 9 ? h.d - 1 : (() => { let n = h.d; while (days.hijri(+at(-n), offset).d !== 1) n++; return n; })(); ramadan = []; for (let n = -back; days.hijri(+at(n), offset).m === 9; n++) { const d = dateKey(at(n)); ramadan.push({ date: d, state: log[d]?.fast || '', later: d > today, today: d === today }); } }
  const year = { sunnah: 0, makeup: 0 }; for (const [d, l] of Object.entries(log)) if (l.fast in year && days.hijri(+new Date(d + 'T12:00'), offset).y === h.y) year[l.fast]++;
  return { kinds: KINDS.map((k) => ({ k, left: o.left[k] || 0, done: o.done[k] || 0 })), left, done, today: log[today]?.madeup || 0, ends: left && pace ? now + Math.ceil(left / pace) * DAY : 0,
    missed: Object.values(log).reduce((a, l) => a + PRAYERS.filter((p) => l.prayers?.[p]?.status === 'missed').length, 0),
    fast: { today: log[today]?.fast || '', ramadanNow: h.m === 9, why: days.fast(now, offset).today, left: fastsLeft(data), next, ramadan, year } };
}
module.exports = { KINDS, set, pray, fast, fasting, view };
