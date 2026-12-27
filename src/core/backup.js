'use strict';
// The records and choices as a file for a new PC. The password is never in it, nor anything that points to a file on this PC.
const { PRAYERS } = require('./times'), { saved } = require('./mushaf'), { cleanAll } = require('./todo');
const LOCAL = ['soundFile', 'wallOwn'], MOST = 40 * 1024 * 1024, DATE = /^\d{4}-\d\d-\d\d$/;
const obj = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? x : {}), int = (x, hi = 1e9) => (Number.isFinite(x) && x >= 0 ? Math.min(hi, Math.round(x)) : 0);

function pack(data, version, now) {
  const settings = structuredClone(data.settings); for (const k of LOCAL) delete settings[k];
  return JSON.stringify({ app: 'waqfa', kind: 'backup', version, saved: new Date(now).toISOString(), settings, log: data.log, quran: data.quran || {}, owed: data.owed || {}, ...(data.todo && { todo: data.todo }) }, null, 1);
}
function day(l) {
  const x = obj(l), out = { prayers: {}, breaks: { taken: int(obj(x.breaks).taken, 999), skipped: int(obj(x.breaks).skipped, 999) } };
  for (const p of PRAYERS) { const e = obj(obj(x.prayers)[p]), n = {}; if (['prayed', 'madeup', 'missed'].includes(e.status)) n.status = e.status; if (['mosque', 'home'].includes(e.place) && n.status === 'prayed') n.place = e.place; if (int(e.at)) n.at = e.at; if (int(e.snoozes, 99)) n.snoozes = int(e.snoozes, 99); if (e.password === true) n.password = true; if (Object.keys(n).length) out.prayers[p] = n; }
  const a = obj(x.adhkar); if (x.adhkar) { out.adhkar = {}; for (const k of ['morning', 'evening']) if (a[k] === true) out.adhkar[k] = true; if (int(a.after, 5)) out.adhkar.after = int(a.after, 5); }
  for (const [k, hi] of [['quran', 604], ['focus', 1440], ['active', 86400000], ['madeup', 9999]]) if (int(x[k], hi)) out[k] = int(x[k], hi);
  if (['ramadan', 'sunnah', 'makeup', 'missed'].includes(x.fast)) out.fast = x.fast; if (Array.isArray(x.kahf)) out.kahf = x.kahf.filter((n) => Number.isInteger(n) && n >= 293 && n <= 304).slice(0, 12);
  return out;
}
// null when the file is not one of ours. Everything in it is checked, so a damaged file cannot break the app.
function read(text) {
  if (typeof text !== 'string' || text.length > MOST) return null; let x; try { x = JSON.parse(text); } catch { return null; }
  if (obj(x).app !== 'waqfa' || x.kind !== 'backup') return null;
  const log = {}; for (const [d, l] of Object.entries(obj(x.log))) if (DATE.test(d)) log[d] = day(l);
  const q = obj(x.quran), o = obj(x.owed), counts = (c) => Object.fromEntries([...PRAYERS, 'witr'].filter((k) => int(obj(c)[k], 99999)).map((k) => [k, int(obj(c)[k], 99999)])), s = { ...obj(x.settings) }; for (const k of LOCAL) delete s[k];
  return { saved: Number.isNaN(Date.parse(x.saved)) ? 0 : Date.parse(x.saved), days: Object.keys(log).length, settings: s, log, todo: cleanAll(x.todo), quran: { page: Math.min(604, Math.max(1, int(q.page))), done: int(q.done, 9999), ...saved(q) }, owed: { left: counts(o.left), done: counts(o.done), fasts: Number.isFinite(o.fasts) ? Math.max(-99999, Math.min(99999, Math.round(o.fasts))) : 0 } };
}
module.exports = { pack, read };
