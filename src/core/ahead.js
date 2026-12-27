'use strict';
// The messages of the coming days with their exact times, for a phone, where the app is not running when they are due. Only facts: the words are added where the language is known.
const { windows, dateKey, dayTimes, leaveAt } = require('./times'), days = require('./days'), todo = require('./todo'), { kahfLeft } = require('./moments'), owed = require('./owed');
const MIN = 60000, DAY = [8 * 60, 22 * 60], NEAR = 20 * MIN;

// Every prayer from 'now' on, for 'count' days, the one whose time runs included.
function prayers(data, now, count) {
  const seen = new Map(); for (let n = 0; n < count; n += 2) { const d = new Date(now); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); for (const w of windows(d, data.settings)) if (w.end > now) seen.set(w.key, w); }
  return [...seen.values()].sort((a, b) => a.start - b.start);
}
// locks(w) says whether this prayer will close the phone: only then it is announced before.
function events(data, now, count, dhikrs, locks = () => false) {
  const s = data.settings, out = [], today = dateKey(new Date(now)), fasting = (t) => owed.fasting(data, t, s.hijriOffset, s.ramadanMode), add = (id, at, x) => { if (at > now) out.push({ id, at, ...x }); };
  for (const w of prayers(data, now, count)) if (s.warnMinutes && locks(w)) add(`warn ${w.key}`, leaveAt(w, s) - s.warnMinutes * MIN, { kind: 'warn', name: w.name, friday: w.friday, minutes: Math.round((w.start - leaveAt(w, s)) / MIN) + s.warnMinutes, until: leaveAt(w, s) });
  for (let n = 0; n < count; n++) {
    const date = todo.plus(today, n), noon = todo.timeOf(date, 720), t = dayTimes(new Date(noon), s), log = data.log[date] || {}, w = new Date(noon).getDay(), fast = fasting(noon);
    if (s.adhkarRemind) { if (!log.adhkar?.morning) add(`morning ${date}`, +t.sunrise + 10 * MIN, { kind: 'morning', until: +t.dhuhr }); if (!log.adhkar?.evening) add(`evening ${date}`, +t.asr + 30 * MIN, { kind: 'evening', until: +t.isha }); }
    if (s.quranRemind && s.quranEvery && (log.quran || 0) < s.quranEvery * 5) add(`quran ${date}`, +t.isha + 45 * MIN, { kind: 'quran', until: todo.timeOf(todo.plus(date, 1), 0) + 2 * 60 * MIN });
    if (fast) { add(`suhoor ${date}`, +t.fajr - 30 * MIN, { kind: 'suhoor', until: +t.fajr, minutes: 30 }); add(`iftar ${date}`, +t.maghrib - 15 * MIN, { kind: 'iftar', until: +t.maghrib, minutes: 15 }); }
    const next = days.fast(noon, s.hijriOffset).tomorrow; if (s.fastRemind && next) add(`fast ${date}`, +t.isha + 10 * MIN, { kind: 'fast', fast: next, fajr: +dayTimes(new Date(todo.timeOf(todo.plus(date, 1), 720)), s).fajr });
    if (s.kahf && w === 5 && (n || kahfLeft(data, now))) { add(`kahf1 ${date}`, todo.timeOf(date, 540), { kind: 'kahf1', until: +t.dhuhr }); add(`kahf2 ${date}`, +t.asr + 25 * MIN, { kind: 'kahf2', until: +t.maghrib }); }
    if (s.weekly && w === 1) add(`week ${date}`, todo.timeOf(date, 540), { kind: 'week' });
    for (const x of todo.list(data)) if (x.at && todo.dueOn(x, date, '') && !todo.isDone(x, date)) { const [h, m] = x.at.split(':'); add(`todo ${x.id} ${date}`, todo.timeOf(date, h * 60 + +m), { kind: 'task', text: x.text }); }
    // Short azkar while the phone is used. Not close to a prayer, and only for the next days: a longer list would not be seen.
    if (s.dhikr && n < 5) for (let m = DAY[0], i = 0; m <= DAY[1]; m += s.remindEvery, i++) { const at = todo.timeOf(date, m); if (!Object.entries(t).some(([k, x]) => k !== 'sunrise' && at > +x - NEAR && at < +x + NEAR)) add(`dhikr ${date} ${m}`, at, { kind: 'dhikr', i: (Math.floor(noon / 86400000) * 7 + i) % dhikrs, until: at + 30 * MIN }); }
  }
  return out.sort((a, b) => a.at - b.at);
}
module.exports = { prayers, events };
