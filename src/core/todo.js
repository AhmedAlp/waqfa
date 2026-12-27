'use strict';
// The list of the day: worship puts itself on it, the person adds the rest, and each task without a time gets one between the prayers.
const { PRAYERS, dateKey, dayTimes, windows, leaveAt } = require('./times'), { kahfLeft } = require('./moments');
const MIN = 60000, EVERY = ['', 'day', 'work', 'week'], LONG = [5, 480], MOST = 300, WAKE = 7 * 60, SLEEP = 22 * 60 + 30, AFTER = 10; // AFTER: minutes left free behind a prayer for its azkar
const DATE = /^\d{4}-\d\d-\d\d$/, TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const at = (date, minutes) => +new Date(+date.slice(0, 4), date.slice(5, 7) - 1, +date.slice(8), 0, minutes), noon = (date) => new Date(at(date, 720));
const plus = (date, n) => { const d = noon(date); d.setDate(d.getDate() + n); return dateKey(d); };
const list = (data) => { data.todo ??= {}; return (data.todo.list ??= []); };

// A task as it is kept, or null when there is nothing in it. 'date' is the first day it is for, '' is any day.
function clean(x) {
  const text = typeof x?.text === 'string' ? x.text.trim().slice(0, 200) : ''; if (!text) return null;
  const every = EVERY.includes(x.every) ? x.every : '', date = DATE.test(x.date) && dateKey(noon(x.date)) === x.date ? x.date : '', time = TIME.test(x.at) ? x.at : '';
  const out = { id: /^[a-z0-9]{1,24}$/.test(x.id) ? x.id : '', text, minutes: Math.min(LONG[1], Math.max(LONG[0], Math.round(+x.minutes) || 30)), date, at: time, every, made: Number.isFinite(x.made) ? x.made : 0 };
  if (every) out.days = Object.fromEntries(Object.keys(x.days || {}).filter((d) => DATE.test(d)).sort().slice(-60).map((d) => [d, 1])); else if (DATE.test(x.done)) out.done = x.done;
  return out;
}
const cleanAll = (todo) => { const seen = new Set(); return { list: (Array.isArray(todo?.list) ? todo.list : []).slice(0, MOST).map(clean).filter((x) => x && x.id && !seen.has(x.id) && seen.add(x.id)) }; };

// Adds a task, or changes the one with the same id.
function put(data, x, now) {
  const all = list(data), i = all.findIndex((t) => t.id === x?.id), old = all[i], today = dateKey(new Date(now)), n = clean({ ...old, ...x }); if (!n || (!old && all.length >= MOST)) return null;
  if ((n.every || n.at) && !n.date) n.date = today; // a time or a rhythm needs a first day
  if (old) all[i] = n; else { n.id = now.toString(36) + Math.floor(Math.random() * 1296).toString(36); n.made = now; all.push(n); }
  return n.id;
}
const remove = (data, id) => { const all = list(data), i = all.findIndex((t) => t.id === id); return i >= 0 && !!all.splice(i, 1); };
const isDone = (t, date) => (t.every ? !!t.days?.[date] : !!t.done);
function done(data, id, on, now) {
  const t = list(data).find((x) => x.id === id), today = dateKey(new Date(now)); if (!t) return false;
  if (t.every) { t.days ??= {}; if (on) t.days[today] = 1; else delete t.days[today]; } else if (on) t.done = today; else delete t.done; return true;
}
// Is the task for this day? One that was not done stays on the list on the days after.
function dueOn(t, date, today = date) {
  if (t.every) { const w = noon(date).getDay(); return date >= (t.date || date) && (t.every === 'day' || (t.every === 'work' ? w > 0 && w < 6 : w === noon(t.date || date).getDay())); }
  if (t.done) return t.done === date; return date === today ? !t.date || t.date <= date : t.date === date;
}

const up = (t) => Math.ceil(t / (5 * MIN)) * 5 * MIN;
// Everything of today in the order of the day. 'from' is when to do it; 0 means the day has no room left for it.
function day(data, now) {
  const s = data.settings, today = dateKey(new Date(now)), log = data.log[today] || {}, t = dayTimes(new Date(now), s), all = windows(new Date(now), s).filter((w) => w.date === today), out = [], busy = [], free = (from, until) => busy.push([from, until]);
  const length = (w) => (w.friday && s.fridayPrayer ? s.fridayMinutes : s.prayMinutes) * MIN;
  for (const w of all) { out.push({ kind: 'prayer', id: w.name, name: w.name, friday: w.friday, from: w.start, until: w.end, done: ['prayed', 'madeup'].includes(log.prayers?.[w.name]?.status), missed: log.prayers?.[w.name]?.status === 'missed' }); free(leaveAt(w, s), w.start + length(w) + AFTER * MIN); }
  const [fajr, dhuhr, asr, , isha] = PRAYERS.map((p) => all.find((w) => w.name === p));
  out.push({ kind: 'adhkar', id: 'morning', from: fajr.start + length(fajr), until: dhuhr.start, done: !!log.adhkar?.morning }, { kind: 'adhkar', id: 'evening', from: asr.start + length(asr), until: isha.start, done: !!log.adhkar?.evening });
  // A few pages after each prayer. What is still missing is put after the prayer that comes next, or now when the last one has been.
  if (s.quranEvery) { const have = log.quran || 0, goal = s.quranEvery * 5, near = all.find((w) => w.start + length(w) + AFTER * MIN > now); out.push({ kind: 'quran', id: 'quran', have, goal, from: have >= goal || !near ? now : near.start + length(near), done: have >= goal }); }
  if (s.kahf && new Date(now).getDay() === 5) out.push({ kind: 'kahf', id: 'kahf', page: kahfLeft(data, now), from: dhuhr.start + length(dhuhr) + AFTER * MIN, until: +t.maghrib, done: !kahfLeft(data, now) });
  const mine = list(data).filter((x) => dueOn(x, today)).map((x) => ({ kind: 'task', id: x.id, text: x.text, minutes: x.minutes, date: x.date, at: x.at, every: x.every, late: !x.every && !!x.date && x.date < today, done: isDone(x, today), made: x.made, from: 0 }));
  for (const x of mine) if (x.at && !x.late) { const [h, m] = x.at.split(':'); x.from = at(today, h * 60 + +m); if (!x.done) free(x.from, x.from + x.minutes * MIN); }
  // The rest goes into the gaps, first what is for a certain day, then what has waited longest.
  let t0 = Math.max(up(now), at(today, WAKE)); const night = Math.max(at(today, SLEEP), 0);
  for (const x of mine.filter((y) => !y.from && !y.done).sort((a, b) => !!b.date - !!a.date || (a.date > b.date) - (a.date < b.date) || a.made - b.made)) {
    let from = t0; const long = x.minutes * MIN;
    for (let moved = true; moved; ) { moved = false; for (const [a, b] of busy) if (from < b && from + long > a) { from = up(b); moved = true; } }
    if (from + long <= night) { x.from = from; x.fit = true; free(from, from + long); }
  }
  out.push(...mine);
  return out.sort((a, b) => (a.from || Infinity) - (b.from || Infinity) || (a.kind === 'prayer' ? -1 : 1));
}
// What to do now, or what comes next. A prayer whose time runs comes before everything else.
function next(items, now) {
  const open = items.filter((x) => !x.done && !x.missed && x.from && !(x.until <= now)), prayer = open.find((x) => x.kind === 'prayer' && x.from <= now);
  return prayer || open.filter((x) => x.kind !== 'prayer' && x.from <= now).sort((a, b) => (b.kind === 'task' && !!b.at) - (a.kind === 'task' && !!a.at) || a.from - b.from)[0] || open.find((x) => x.from > now) || null;
}
module.exports = { EVERY, clean, cleanAll, put, remove, done, dueOn, isDone, day, next, plus, list, timeOf: at };
