'use strict';
// Everything the phone needs to call out prayers and messages by itself while the app is closed: exact times, and every word in the language of the app.
const { PRAYERS, leaveAt, dateKey } = require('../../src/core/times'), ahead = require('../../src/core/ahead');
const DAYS = 60, pad = (n) => String(n).padStart(2, '0'), hhmm = (t) => { const d = new Date(t); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };

const locks = (data, w) => { const s = data.settings, at = leaveAt(w, s); return !!(s.phoneLock && data.auth && s.lockPrayers[w.name] && at >= (data.state.activeFrom || 0) && at >= (data.state.pausedUntil || 0)); };
// o: { L, dhikr: [...], voice(i) -> { file, from, to, gain } or null, page: name of the saved page }
function make(data, now, { L, dhikr, voice, page }) {
  const s = data.settings, T = L.t, span = (m) => L.dur(Math.floor(m / 60), m % 60), name = (w) => L.prayer(w.name, w.friday && s.fridayPrayer);
  const sound = (p) => [p === 'fajr' && s.adhanFajr, s.adhanFile].filter(Boolean).join(',');
  const prayers = ahead.prayers(data, now, DAYS).map((w) => { const title = name(w); return { key: w.key, date: w.date, name: w.name, title, start: w.start, end: w.end, lockAt: leaveAt(w, s), at: hhmm(w.start), day: L.date(w.start, { weekday: 'long' }), call: T('timeT', { p: title }), callText: T('endsAt', { p: title, at: hhmm(w.end) }), adhan: !!s.adhanOn[w.name], sound: sound(w.name), lock: locks(data, w), /* opened with the password counts too: nothing is recorded then, but it is settled */ done: !!(data.log[w.date]?.prayers?.[w.name]?.status || data.state.prayers?.[w.key]?.released) }; });
  const events = ahead.events(data, now, DAYS, dhikr.length, (w) => locks(data, w)).map((e) => {
    const x = { id: e.id, at: e.at, ...(e.until && { until: e.until }) }, say = (title, text = '', tab = 'today', group = e.kind) => ({ ...x, title, text, tab, group });
    switch (e.kind) {
      case 'warn': return say(T('warnT', { p: name(e), t: span(e.minutes) }), T('warnPhone'));
      case 'morning': return say(T('dMorning'), T('azkarL'), 'adhkar');
      case 'evening': return say(T('dEvening'), T('azkarL'), 'adhkar');
      case 'quran': return say(T(s.quranEvery === 1 ? 'qAsk1' : 'qAskN', { n: s.quranEvery }), page ? T('qAskL', page) : '', 'quran');
      case 'suhoor': return say(T('suhoorT', { t: span(e.minutes) }), T('suhoorL', { at: hhmm(e.until) }));
      case 'iftar': return say(T('iftarIn', { t: span(e.minutes) }), T('iftarPhone'));
      case 'fast': return say(T('fTomorrow', { d: L.fast[e.fast] }), T('fastL', { at: hhmm(e.fajr) }));
      case 'kahf1': return say(T('kahfT'), T('kahfL'), 'kahf');
      case 'kahf2': return say(T('kahfT2'), T('kahfL'), 'kahf', 'kahf1');
      case 'week': return say(T('weekT'), T('weekPhone'), 'week');
      case 'task': return say(e.text, T('taskNow'), 'todo', e.id);
      default: { const d = dhikr[e.i], v = s.remindSound && s.remindVoice && voice(e.i); return { ...say(L.code === 'ar' ? d.refAr : d[L.code], '', 'adhkar'), title: d.ar, text: L.code === 'ar' ? d.refAr : d[L.code], awake: true, ...(v && { voice: v }) }; }
    }
  });
  if (data.state.focus?.until > now) events.push({ id: 'focus', at: data.state.focus.until, title: T('fDoneT', { t: L.dur(0, data.state.focus.minutes) }), text: T('fDonePhone'), tab: 'focus', group: 'focus' });
  const w0 = prayers[0], test = { ...w0, key: 'try', title: T('adhanTry'), call: T('adhanTry'), callText: T('adhanTryL'), start: now, lockAt: now, end: now + 365 * 86400000, lock: false, adhan: true, sound: s.adhanFile, done: false };
  const say = Math.floor(now / 1000) % dhikr.length;
  return { made: now, zone: dateKey(new Date(now)), muted: !!s.muted, volume: s.volume, loud: !!s.adhanLoud, snooze: s.snoozeMinutes, countdown: !!s.countdown, words: { chPrayer: T('sTimes'), chRemind: T('chRemind'), chCount: T('chCount'), openMe: T('openApp'), stop: T('qStop'), mosque: T('prayedM'), home: T('prayedH'), later: T('laterN', { n: s.snoozeMinutes }), call: T('phoneCall'), update: T('updN', { v: '{v}' }), updateL: T('updNL') },
    usage: { on: !!s.usageWarn, nudge: s.usageNudge, total: s.usageTotal, limits: s.usageLimits, title: T('uwTitle', { a: '{a}', t: '{t}' }), limit: T('uwLimit', { a: '{a}', t: '{t}' }), all: T('uwAll', { a: '{a}', t: '{t}' }), sat: T('uwSat', { a: '{a}', t: '{t}' }), read: page ? T('qAskL', page) : '', go: T('uwGo'), quiet: T('uwQuiet'), h: L.dur('{h}', '{m}'), m: L.dur(0, '{m}') },
    prayers, events, tryPrayer: test, tryDhikr: { id: 'try', at: 0, title: dhikr[say].ar, text: L.code === 'ar' ? dhikr[say].refAr : dhikr[say][L.code], tab: 'adhkar', group: 'dhikr', ...(voice(say) && { voice: voice(say) }) } };
}
module.exports = { make, locks, hhmm, DAYS, PRAYERS };
