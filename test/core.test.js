'use strict';
process.env.TZ = 'Europe/Istanbul';
const test = require('node:test'), assert = require('node:assert');
const { Engine } = require('../src/core/engine'), { dayTimes, windows, PRAYERS } = require('../src/core/times');
const defaults = require('../src/core/defaults'), pw = require('../src/core/password');
const M = 60000, at = (s) => +new Date(s);
const make = (over = {}, state, log) => build({ adhkarAfter: false, ...over }, state, log), build = (over = {}, state = {}, log = {}) => new Engine({ settings: { ...structuredClone(defaults), ...over }, state, log });
const asr = (e) => e.windows(at('2026-12-22T12:00')).find((w) => w.key === '2026-12-22:asr').start;

test('Istanbul times stay within a minute of the published Diyanet timetable', () => {
  // diyanethaber.com.tr, Istanbul, read 2026-12-22
  const table = { '2026-12-07': '06:37 08:08 13:00 15:22 17:43 19:09', '2026-12-15': '06:42 08:15 13:04 15:23 17:43 19:10',
    '2026-12-22': '06:47 08:19 13:07 15:26 17:46 19:13', '2026-12-31': '06:50 08:22 13:12 15:31 17:52 19:18', '2027-01-07': '06:51 08:22 13:15 15:37 17:58 19:24' };
  for (const [d, row] of Object.entries(table)) {
    const t = dayTimes(new Date(d + 'T12:00'), defaults);
    row.split(' ').forEach((x, i) => { const k = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'][i];
      assert.ok(Math.abs(t[k] - at(`${d}T${x}`)) <= M, `${d} ${k} ${t[k]} vs ${x}`); });
  }
});
test('locks at the adhan, allows two extra times, then only the password opens it', () => {
  const e = make({}, { activeFrom: at('2026-12-22T14:00') }); let t = asr(e); // Dhuhr is not part of this test
  e.tick(t - 1000); assert.equal(e.state.session, null);
  e.tick(t); assert.equal(e.view(t).name, 'asr'); assert.equal(e.view(t).can.prayed, false, 'too early to have prayed');
  for (const left of [2, 1]) {
    assert.equal(e.view(t).snoozesLeft, left); assert.ok(e.snooze(t)); assert.equal(e.view(t), null);
    e.tick(t + 4 * M); assert.equal(e.view(t), null); t += 5 * M; e.tick(t); assert.ok(e.view(t));
  }
  assert.ok(e.view(t).blocked); assert.equal(e.snooze(t), false);
  assert.ok(e.prayed(t)); assert.ok(e.view(t).marked, 'recorded, still locked');
  assert.ok(e.openWithPassword(t)); e.tick(t + M); assert.equal(e.view(t), null);
  assert.equal(e.log['2026-12-22'].prayers.asr.status, 'prayed'); assert.equal(e.log['2026-12-22'].prayers.asr.password, undefined);
});
test('praying: waits, asks, "not yet" goes back, "yes" opens and stays open', () => {
  const e = make(), t = asr(e); e.tick(t); assert.ok(e.goPray(t)); assert.equal(e.prayed(t + M), false);
  e.tick(t + 10 * M); assert.equal(e.view(t + 10 * M).stage, 'confirm'); assert.ok(e.notYet(t + 10 * M)); assert.equal(e.view(t + 10 * M).stage, 'ask');
  e.goPray(t + 11 * M); e.tick(t + 21 * M); assert.ok(e.prayed(t + 21 * M)); e.tick(t + 22 * M); assert.equal(e.view(t), null);
});
test('password opens early and is recorded; the next prayer starts fresh', () => {
  const e = make(), t = asr(e); e.tick(t); e.openWithPassword(t); assert.ok(e.log['2026-12-22'].prayers.asr.password);
  const n = e.next(t); e.tick(n.start); assert.equal(e.view(n.start).name, 'maghrib'); assert.equal(e.view(n.start).snoozesLeft, 2);
});
test('a lock ends with its prayer time, and Isha runs past midnight', () => {
  const e = make({ breakEnabled: false }), f = e.windows(at('2026-12-22T12:00')).find((w) => w.key === '2026-12-22:fajr');
  e.tick(f.start); assert.ok(e.view(f.start)); e.tick(f.end); assert.equal(e.view(f.end), null);
  assert.equal(e.current(at('2026-12-23T01:00')).key, '2026-12-22:isha');
});
test('restart keeps the lock; prayers before setup and paused days do not lock', () => {
  const e = make(), t = asr(e); e.tick(t); e.snooze(t); e.tick(t + 5 * M);
  const r = make({}, JSON.parse(JSON.stringify(e.state)), e.log); assert.equal(r.view(t + 5 * M).snoozesLeft, 1);
  const f = make({}, { activeFrom: t + M }); f.tick(t + 2 * M); assert.equal(f.view(t), null);
  const p = make({}, { pausedUntil: t + 60 * M }); p.tick(t); assert.equal(p.view(t), null);
});
test('breaks: active work only, ends by itself, gives way to a close prayer', () => {
  const e = make({ breakEvery: 30 }); let t = at('2026-12-22T09:00');
  for (let i = 0; i < 29; i++) e.tick(t += M, { activeMs: M }); assert.equal(e.view(t), null);
  e.tick(t += M, { activeMs: M }); assert.equal(e.view(t).kind, 'break'); e.tick(t + 10 * M); assert.equal(e.view(t), null);
  assert.equal(e.log['2026-12-22'].breaks.taken, 1);
  const i = make({ breakEvery: 30 }); t = at('2026-12-22T09:00');
  for (let k = 0; k < 60; k++) i.tick(t += M, { activeMs: M, idleMs: k === 25 ? 11 * M : 0 }); 
  assert.equal(i.log['2026-12-22'].breaks.taken, 1); // time away counts as a walk
  const q = make({ breakEvery: 30 }, { workMs: 31 * M, activeFrom: at('2026-12-22T14:00') }), a = asr(q); q.tick(a - 5 * M, { activeMs: M }); assert.equal(q.view(a), null);
});
test('fixed-time lock runs once', () => {
  const e = make({ breakEnabled: false, fixedLocks: [{ time: '10:00', label: 'Walk', minutes: 10 }] }), t = at('2026-12-22T10:00');
  e.tick(t); assert.equal(e.view(t).label, 'Walk'); e.openWithPassword(t); e.tick(t + M); assert.equal(e.view(t), null);
});
test('warns once, and earlier for a prayer that is usually postponed', () => {
  const log = {}; for (const d of ['19', '20', '21']) log[`2026-12-${d}`] = { prayers: { asr: { status: 'prayed', snoozes: 2 } }, breaks: { taken: 0, skipped: 0 } };
  const e = make({}, {}, log), t = asr(e); assert.equal(e.tick(t - 19 * M).length, 1); assert.equal(e.tick(t - 18 * M).length, 0);
  const n = make(); assert.equal(n.tick(t - 19 * M).length, 0); assert.equal(n.tick(t - 10 * M).length, 1);
});
test('calendar marks past prayers only', () => {
  const e = make(), now = at('2026-12-22T16:00'); assert.ok(e.mark('2026-12-22', 'fajr', 'madeup', now)); assert.equal(e.mark('2026-12-22', 'isha', 'prayed', now), false);
  assert.ok(e.mark('2026-12-22', 'fajr', null, now)); assert.equal(e.log['2026-12-22'].prayers.fajr.status, undefined);
});
test('password hashing', () => { const h = pw.hash('abc1'); assert.ok(pw.check('abc1', h)); assert.ok(!pw.check('abc2', h)); assert.ok(!pw.check('', '')); });
test('verses match the source marks the bundled font can draw', () => {
  for (const list of Object.values(require('../src/content/verses.json'))) for (const v of list) { assert.ok(v.ar && v.en && v.ref); assert.ok(!/[\u0656\u0657\u065e]/.test(v.ar), v.ref); }
});
test('all three languages have every string', () => {
  const { S, lang } = require('../src/ui/i18n'), flat = (o, p = '') => Object.entries(o).flatMap(([k, v]) => (k === 'city' ? [] : v && typeof v === 'object' ? flat(v, p + k + '.') : [p + k + (typeof v === 'string' ? ':' + (v.match(/\{\w+\}/g) || []).sort().join('') : '')])).sort();
  assert.deepEqual(flat(S.tr), flat(S.en)); assert.equal(lang('ar').dir, 'rtl');
  const N = require('../src/ui/scenes'); for (const n of N.ALL) assert.ok(S.en['s_' + n], n); assert.ok(S.en.s_own); for (const p of [undefined, ...PRAYERS]) assert.ok(N.PHOTOS.includes(N.pickWall('auto', p))); for (const n of N.PHOTOS) for (const f of [`${n}.jpg`, `small/${n}.jpg`]) assert.ok(require('fs').existsSync(`${__dirname}/../src/ui/photos/${f}`), f);
  const noQ = (l) => flat(S[l]); assert.deepEqual(noQ('ar'), noQ('en'));
  for (const f of ['home.js', 'lock.js', 'card.js', 'show.js']) for (const m of require('fs').readFileSync(__dirname + '/../src/ui/' + f, 'utf8').matchAll(/L\.t\('(\w+)'[,)]/g)) assert.ok(S.en[m[1]], m[1]);
});

test('adhkar after prayer: offered, leaving early opens the PC, finishing is recorded', () => {
  for (const finish of [true, false]) {
    const e = build(), t = asr(e); e.tick(t); assert.ok(e.prayed(t + 6 * M)); const v = e.view(t + 6 * M); assert.equal(v.stage, 'adhkar'); assert.ok(!v.can.prayed && !v.can.snooze && !v.can.goPray);
    assert.ok(e.endAdhkar(t + 7 * M, finish)); e.tick(t + 8 * M); assert.equal(e.view(t), null); assert.equal(e.log['2026-12-22'].adhkar?.after, finish ? 1 : undefined);
  }
});
test('a call holds the lock, says so once, and never for more than an hour', () => {
  const e = make({}, { activeFrom: at('2026-12-22T14:00') }), t = asr(e); assert.equal(e.tick(t, { busy: true }).filter((x) => x.held).length, 1); assert.equal(e.view(t), null);
  assert.equal(e.tick(t + M, { busy: true }).length, 0); e.tick(t + 20 * M); assert.ok(e.view(t + 20 * M), 'locks when the call ends');
  const f = make({}, { activeFrom: at('2026-12-22T14:00') }); f.tick(t + 59 * M, { busy: true }); assert.equal(f.view(t), null); f.tick(t + 60 * M, { busy: true }); assert.ok(f.view(t + 60 * M));
  const off = make({ waitForCalls: false }); off.tick(t, { busy: true }); assert.ok(off.view(t));
  const g = make({ breakEnabled: false, fixedLocks: [{ time: '10:00', label: 'Walk', minutes: 10 }] }), k = at('2026-12-22T10:00'); g.tick(k, { busy: true }); g.tick(k + 30 * M); assert.equal(g.view(k)?.label, 'Walk');
});
test('a break waits for a game or full-screen app to close, then gives one minute', () => {
  const T = at('2026-12-22T10:00'), full = () => true, mk = (o, st) => make({ dhikr: false, ...o }, { activeFrom: at('2026-12-22T09:00'), ...st });
  const e = mk({ breakEnabled: false, fixedLocks: [{ time: '10:00', label: 'Walk', minutes: 10 }] }); e.tick(T, { full }); e.tick(T + 90 * M, { full }); assert.equal(e.view(T + 90 * M), null);
  assert.deepEqual(e.tick(T + 91 * M), [{ soon: true, label: 'Walk' }]); assert.equal(e.view(T), null); assert.equal(e.tick(T + 91 * M + 1000).length, 0); e.tick(T + 92 * M); assert.equal(e.view(T + 92 * M).label, 'Walk');
  const b = mk({}, { workMs: 90 * M }); b.tick(T, { full }); b.tick(T + M, { full }); assert.equal(b.view(T), null); assert.equal(b.tick(T + 2 * M).length, 1); b.tick(T + 3 * M); assert.equal(b.view(T + 3 * M).kind, 'break');
  const p = make({}, { activeFrom: at('2026-12-22T14:00') }), t = asr(p); p.tick(t, { full }); assert.equal(p.view(t), null, 'a prayer waits for a game too');
});
test('any break counts as a walk and starts the walk timer again', () => {
  const T = at('2026-12-22T10:00'), day = '2026-12-22', mk = (o, st) => make({ dhikr: false, breakMinutes: 10, ...o }, { activeFrom: at('2026-12-22T09:00'), workMs: 60 * M, ...st }), taken = (e) => e.log[day]?.breaks.taken || 0;
  const a = mk(); a.tick(T, { idleMs: 4 * M }); assert.equal(a.state.workMs, 60 * M, 'a short pause changes nothing'); a.tick(T + M, { idleMs: 5 * M }); a.tick(T + 2 * M, { idleMs: 6 * M }); assert.equal(a.state.workMs, 0); assert.equal(taken(a), 1, 'counted once');
  const c = mk(); c.tick(T, { idleMs: 6 * M, busy: true }); assert.equal(c.state.workMs, 60 * M, 'a call is not a break'); c.tick(T, { idleMs: 6 * M, full: () => true }); assert.equal(c.state.workMs, 60 * M, 'neither is a film');
  const w = mk({}, { waitingBreak: { label: '', minutes: 10, snoozes: 1, at: T + 5 * M } }); w.tick(T + 6 * M, { idleMs: 6 * M }); assert.equal(w.view(T + 6 * M), null, 'a postponed walk is not owed after a break'); assert.equal(taken(w), 1);
  const p = mk({}, { activeFrom: at('2026-12-22T14:00') }), t = asr(p); p.tick(t); p.prayed(t + 6 * M, 'mosque'); assert.equal(taken(p), 1); p.endAdhkar(t + 7 * M); p.tick(t + 8 * M, { activeMs: 1000 }); assert.ok(p.state.workMs <= 1000);
});
test('switching between programs gives one walk notice, and the minute keeps running', () => {
  const T = at('2026-12-22T10:00'), S = 1000, full = () => true, mk = () => make({ dhikr: false }, { activeFrom: at('2026-12-22T09:00'), workMs: 90 * M });
  // A game and another program, changed every 7 seconds.
  const e = mk(); let notices = 0, locked = 0; e.tick(T, { full }); e.tick(T + 10 * S, { full });
  for (let i = 11; i < 200 && !locked; i++) { const now = T + i * S, game = Math.floor(i / 7) % 2 === 1; notices += e.tick(now, game ? { full } : {}).filter((x) => x.soon).length; if (e.view(now)) { locked = i; assert.ok(!game, 'locked over the game'); } }
  assert.equal(notices, 1); assert.ok(locked >= 71 && locked < 95, `locked after ${locked} s`);
  // Alt+Tab looks like a full-screen window for a moment: no notice, no waiting.
  const b = mk(); b.tick(T, { full }); assert.equal(b.tick(T + S).length, 0); assert.equal(b.view(T + S), null, 'not in the first seconds'); assert.equal(b.tick(T + 5 * S).length, 0); assert.equal(b.view(T + 5 * S).kind, 'break');
  // Back in the game for long: a new notice, never a lock without one.
  const g = mk(); g.tick(T, { full }); g.tick(T + 10 * S, { full }); assert.equal(g.tick(T + 11 * S).length, 1); g.tick(T + 20 * S, { full }); g.tick(T + 40 * M, { full });
  assert.equal(g.tick(T + 41 * M).length, 1); assert.equal(g.view(T + 41 * M), null); g.tick(T + 42 * M); assert.ok(g.view(T + 42 * M));
});
test('a full-screen app is a window without a title bar that fills the screen', () => {
  const { isFull } = require('../src/fullscreen'), w = { name: 'UnityWndClass', style: 0x94000000 | 0, left: 0, top: 0, right: 1920, bottom: 1080 }, is = (o) => isFull({ ...w, ...o }, 1920, 1080);
  assert.ok(is()); assert.ok(is({ style: 0x14cf0000 }), 'a game that keeps the style of a title bar'); assert.ok(!is({ style: 0x17cf0000, left: -8, top: -8, right: 1928, bottom: 1088 }), 'only maximised'); assert.ok(!is({ bottom: 1040 })); assert.ok(!is({ ex: 0x80020 }), 'an overlay that clicks pass through'); assert.ok(!is({ ex: 0x80 }), 'a tool window'); assert.ok(is({ ex: 8 }), 'a game kept on top'); assert.ok(!is({ name: 'WorkerW' })); assert.ok(!is({ name: 'Progman' }));
});
test('statistics count each prayer once, by where it was prayed', () => {
  const S = require('../src/core/stats'), day = (o) => ({ prayers: Object.fromEntries(Object.entries(o).map(([p, k]) => [p, ['mosque', 'home'].includes(k) ? { status: 'prayed', place: k } : { status: k }])), breaks: { taken: 2, skipped: 0 } }), all = (k) => day(Object.fromEntries(PRAYERS.map((p) => [p, k])));
  const log = { '2026-12-20': all('mosque'), '2026-12-21': all('home'), '2026-12-22': { ...day({ fajr: 'missed', dhuhr: 'madeup', asr: 'prayed' }), adhkar: { morning: true } } }, m = S.month(log, '2026-12', '2026-12-23', ['fajr']);
  assert.equal(m.due, 16); assert.deepEqual(m.total, { mosque: 5, home: 5, prayed: 1, madeup: 1, missed: 1, none: 3 }); assert.equal(m.by.fajr.missed, 1); assert.equal(m.walks, 6); assert.equal(m.adhkar, 1);
  assert.equal(S.streak(log, '2026-12-21'), 2); assert.equal(S.streak(log, '2026-12-22'), 2); assert.equal(S.streak(log, '2026-12-23'), 0); assert.equal(S.back('2026-01', 2), '2025-11'); assert.equal(S.month(log, '2026-11', '2026-12-23', []).due, 0);
  const e = make({}, { activeFrom: at('2026-12-22T14:00') }), t = asr(e); e.tick(t); e.goPray(t); e.tick(t + 11 * M); assert.ok(e.prayed(t + 11 * M, 'mosque')); assert.equal(e.log['2026-12-22'].prayers.asr.place, 'mosque');
  e.mark('2026-12-22', 'asr', 'home', t + 12 * M); assert.equal(S.kind(e.log['2026-12-22'].prayers.asr), 'home'); e.mark('2026-12-22', 'asr', 'missed', t + 12 * M); assert.equal(e.log['2026-12-22'].prayers.asr.place, undefined); assert.equal(e.mark('2026-12-22', 'asr', 'work', t + 12 * M), false);
});
test('Islamic days and Sunnah fasts follow the Hijri calendar', () => {
  const D = require('../src/core/days'), x = (s, o = 0) => [D.ahead(at(s + 'T12:00'), o), D.fast(at(s + 'T12:00'), o)];
  assert.deepEqual(D.hijri(at('2026-02-18T12:00')), { d: 1, m: 9, y: 1447 }); assert.deepEqual(x('2026-02-18')[0], { key: 'ramadan', in: 0 }); assert.deepEqual(x('2026-02-18')[1], { today: null, tomorrow: null }, 'no extra fasts in Ramadan');
  assert.equal(x('2026-02-17', 0)[0].in, 1); assert.equal(x('2026-02-17', 1)[0].in, 0); assert.equal(x('2026-05-27')[0].key, 'adha'); assert.equal(x('2026-05-27')[1].tomorrow, null, 'Thursday, but a day of Tashreeq'); assert.equal(x('2026-12-06')[1].tomorrow, 'monday');
});
test('reads microphone use from the Windows registry output', () => {
  const { inUse } = require('../src/meeting'), row = (v) => `HKEY_CURRENT_USER\\Software\\x\\NonPackaged\\C:#zoom.exe\r\n    LastUsedTimeStop    REG_QWORD    ${v}\r\n\r\nEnd of search: 1 match(es) found.\r\n`;
  assert.ok(inUse(row('0x0'))); assert.ok(!inUse(row('0x1db54a0f3c1d2e0'))); assert.ok(!inUse(''));
});

test('reminders come after active time, and never idle, in extra time or just before a lock', () => {
  const T = at('2026-12-22T10:00'), run = (e, t, o) => e.tick(t, o).filter((x) => x.remind).length, mk = (o = {}) => make({ breakEnabled: false, ...o }, { activeFrom: at('2026-12-22T09:00'), remindMs: 60 * M });
  const e = mk(); assert.equal(run(e, T), 1); assert.equal(run(e, T + M), 0, 'starts counting again');
  for (let i = 0; i < 59; i++) assert.equal(run(e, T + i * M, { activeMs: M }), 0); assert.equal(run(e, T + 60 * M, { activeMs: M }), 1);
  assert.equal(run(mk(), T, { idleMs: 5 * M }), 0); assert.equal(run(mk(), T, { busy: true }), 1, 'silent in a call, but shown'); assert.equal(run(mk({ dhikr: false }), T), 0);
  const noon = e.windows(T).find((w) => w.key === '2026-12-22:dhuhr').start; assert.equal(run(mk(), noon - 5 * M), 0); assert.equal(run(mk(), noon), 0, 'locked');
  const x = mk(); x.tick(noon); x.snooze(noon); assert.equal(run(x, noon + M), 0, 'extra time');
});
test('azkar and care cards share one rhythm, so they never come close to each other', () => {
  const T = at('2026-12-22T09:00'), day = (o, n = 180) => { const e = make({ breakEnabled: false, ...o }, { activeFrom: T }), got = []; for (let i = 1; i <= n; i++) for (const x of e.tick(T + i * M, { activeMs: M })) if (x.remind || x.care) got.push([i, x.remind ? 'dhikr' : 'care']); return got; };
  for (const [remindEvery, careEvery, beat] of [[15, 30, 15], [30, 30, 30], [60, 30, 30], [15, 20, 15], [30, 45, 30]]) { const g = day({ remindEvery, careEvery }); for (let i = 1; i < g.length; i++) assert.ok(g[i][0] - g[i - 1][0] >= beat, `${remindEvery}/${careEvery}: ${g}`); for (const k of ['dhikr', 'care']) assert.ok(g.some((x) => x[1] === k), `${remindEvery}/${careEvery} has no ${k}`); }
  assert.deepEqual(day({ remindEvery: 15, careEvery: 30 }, 90).map((x) => x[0]), [15, 30, 45, 60, 75, 90], 'exactly at the chosen time');
  assert.deepEqual(day({ remindEvery: 30, eyes: false, water: false, stretch: false }, 90), [[30, 'dhikr'], [60, 'dhikr'], [90, 'dhikr']]);
  const e = make({ breakEnabled: false }, { activeFrom: T, remindMs: 60 * M }); e.noticed(); let n = 0; while (!e.tick(T + ++n * M, { activeMs: M }).length); assert.equal(n, 10, 'some time after another notification');
});
test('a ping is not something being played, and a short silence does not end it', () => {
  const { Listen } = require('../src/core/listen'), l = new Listen(), hear = (...x) => x.map(([t, s]) => l.hear(t * 1000, s));
  assert.deepEqual(hear([1, true], [2, false], [3, false]), [false, false, false]); assert.deepEqual(hear([4, true], [5, true], [6, false], [19, false], [20, false]), [false, true, true, true, false]);
  assert.deepEqual(hear([30, true], [31, true], [40, false], [41, true], [50, false], [57, false]), [false, true, true, true, true, false]);
});
test('every reminder has its text, translations and source', () => {
  for (const d of require('../src/content/reminders.json')) for (const k of ['ar', 'en', 'tr', 'ref', 'refAr', 'refTr']) assert.ok(d[k], d.en + ' ' + k);
});
test('every dhikr has its own checked recording, and none is a Quran verse', () => {
  const v = require('../src/content/voices.json'), all = v.dhikr;
  assert.equal(v.dhikr.length, require('../src/content/reminders.json').length); assert.ok(!v.verses && all.every((c) => c.id.startsWith('dhikr-')) && ['dhikr-22', 'dhikr-91', 'dhikr-96', 'dhikr-97', 'dhikr-98'].every((id) => all.some((c) => c.id === id)));
  assert.equal(new Set(all.map((c) => c.sha256)).size, all.length); for (const c of all) { assert.match(c.sha256, /^[0-9a-f]{64}$/); assert.match(c.url, /^https:/); assert.ok(c.gain > 0 && c.gain <= 1 && (!c.to || c.to > (c.from || 0))); }
});
test("Al-Ma'thurat is complete, with its counts, its short version and the sunset wird in the evening", () => {
  const a = require('../src/content/adhkar.json'), count = (l) => l.map((d) => d.count).join(' '), text = (l) => l.flatMap((d) => d.parts).map((p) => p.ar).join(' ');
  assert.equal(count(a.morning), '1 1 1 1 1 1 1 7 1 1 1 1 1 1 1 1 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 10 100 10 3 1'); assert.equal(count(a.evening), count(a.morning) + ' 1 1');
  assert.equal(a.morning.filter((d) => d.short).length, 24); assert.ok(a.evening.slice(-2).every((d) => d.rabita && !d.short)); assert.ok(a.morning.every((d) => !d.rabita));
  assert.ok(text(a.morning).includes('أَصْبَحْنَا') && !text(a.morning).includes('أَمْسَيْنَا')); assert.ok(text(a.evening).includes('أَمْسَيْنَا') && !text(a.evening).includes('أَصْبَحْنَا'));
  for (const d of [...a.morning, ...a.evening]) { assert.ok(d.parts.length === 1 || d.count === 1); assert.ok(!d.quran || d.refAr); for (const p of d.parts) for (const k of ['ar', 'en', 'tr']) assert.ok(p[k] && !/[|[\]]{2}/.test(p[k]), d.ref + k); }
});
test('the microphone of the app itself is not a call', () => {
  const { inUse } = require('../src/meeting'), row = (exe, v) => `HKEY_CURRENT_USER\\Software\\x\\NonPackaged\\${exe}\r\n    LastUsedTimeStop    REG_QWORD    ${v}\r\n\r\n`, own = 'C:\\Users\\a b\\Waqfa\\Waqfa.exe', me = 'C:#Users#a b#Waqfa#Waqfa.exe';
  assert.equal(inUse(row(me, '0x0'), own), false); assert.equal(inUse(row(me, '0x0')), true); assert.equal(inUse(row(me, '0x0') + row('C:#zoom.exe', '0x0'), own), true); assert.equal(inUse(row('C:#zoom.exe', '0x1d') + row(me, '0x0'), own), false);
});
// A small text of five verses, and a voice that says it: every sound is clear for three moments, then nothing for one. After a mistake nothing is heard until resume().
const TEXT = [['kaba', 'rima', 'sudu'], ['fila', 'nuru'], ['hasa', 'tika', 'lumi'], ['kaba', 'dufa'], ['misa', 'taru', 'nabi']], TOKENS = 'abdfhiklmnrstu', all = TEXT.flat();
const follow = (starts = [[0, 0]]) => { const { Follow } = require('../src/hear/follow'), f = new Follow(TOKENS, TEXT.flatMap((v) => v.map((w, i) => ({ forms: [w], first: !i })))); f.begin(starts); let t = 0; return { f, say: (s, quiet = 0) => { const out = [], one = (i) => { if (out.at(-1)?.type === 'mistake') return; const lp = new Float32Array(TOKENS.length + 1).fill(-14); lp[i] = -0.001; out.push(...f.hear(lp, (t += 0.04))); }; for (const c of s) { for (let k = 0; k < 3; k++) one(TOKENS.indexOf(c) + 1); one(0); } for (let k = 0; k < quiet; k++) one(0); return out; } }; };
const told = (l) => l.map((e) => (e.type === 'mistake' ? `${e.kind} ${e.word}${e.kind === 'skip' ? `>${e.to}` : ''}` : e.type === 'word' ? e.word : `${e.type} ${e.word}`)).join(' ');
test('a recitation is followed word by word, and no word counts before it was said', () => {
  let x = follow(); assert.equal(told(x.say(all.join(''), 30)), 'found 0 0 1 2 3 4 5 6 7 8 9 10 11 12');
  x = follow(); const seen = []; all.forEach((w, i) => { for (const c of w) for (const e of x.say(c)) if (e.type === 'word') { assert.ok(e.word < i || (e.word === i && c === w.at(-1)), `${e.word} while ${i} is said`); seen.push(e.word); } }); assert.ok(seen.length >= 11);
  x = follow(); assert.match(told(x.say(all.slice(0, 12).join('') + 'muhu', 30)), / 11 wrong 12$/, 'the last word, said wrong, is never taken for right'); assert.match(told(follow().say(all.slice(0, 12).join('') + 'dulu', 30)), / 11 wrong 12$/, 'nor for a step back');
});
test('a wrong word, words left out and a verse left out are told apart, and it waits at the right place', () => {
  const upto = (n) => all.slice(0, n).join(''); let x = follow(); assert.match(told(x.say(`${upto(6)}dulufa${all[7]}${all[8]}`, 12)), / 5 wrong 6/); x.f.resume(); assert.equal(told(x.say(all.slice(6).join(''), 30)), '6 7 8 9 10 11 12');
  x = follow(); assert.match(told(x.say(upto(5) + all.slice(10).join(''), 12)), / 4 skip 5>10$/); x.f.resume(); assert.equal(told(x.say(all.slice(5).join(''), 30)), '5 6 7 8 9 10 11 12');
  x = follow(); x.say(upto(3) + all.slice(5, 8).join(''), 12); x.f.resume(); assert.equal(told(x.say(`dulufa${all.slice(6).join('')}`, 30)).replace(/^\d+ (?=6)/, ''), '6 7 8 9 10 11 12', 'the middle of a word further on, after the reciter spoke, is no mistake');
  x = follow(); assert.match(told(x.say(upto(3) + all.slice(4, 8).join(''), 12)), /^found 0 0 1 2 skip 3>4$/);
  x = follow(); assert.ok(!/wrong|skip/.test(told(x.say(`${upto(7)}`, 30)) + told(x.say(all.slice(5).join(''), 30))), 'to take a verse up again is no mistake');
  for (const [n, from] of [[8, 5], [8, 3], [7, 3], [10, 8]]) { x = follow(); assert.match(told(x.say(upto(n) + all.slice(from).join(''), 12)), new RegExp(` ${n - 1} wrong ${n}$`), `a verse before, said again at word ${n}`); x.f.resume(); assert.equal(told(x.say(all.slice(n).join(''), 30)), all.map((_, i) => i).slice(n).join(' ')); }
  x = follow(); assert.equal(told(x.say(upto(8) + all.slice(7).join(''), 30)).replace('back 7 7 ', ''), 'found 0 0 1 2 3 4 5 6 7 8 9 10 11 12', 'the last word once more, to join the verses');
  x = follow(); x.say(upto(5), 30); assert.equal(x.f.wrong({ kind: 'odd', w: 4 })[0].word, 5, 'a word that was right stays right, and the next one is wrong'); x.f.resume(); assert.equal(x.f.wrong({ kind: 'odd', w: 12 })[0].word, 5, 'nor does the place slip far ahead after a correction');
  x = follow(); x.say(upto(6), 30); assert.deepEqual((({ kind, word, to }) => [kind, word, to])(x.f.wrong({ kind: 'skip', w: 5, to: 8 })[0]), ['skip', 5, 8], 'a verse left out is named, also when the next one begins alike');
  x = follow(); x.f.jump(5); assert.match(told(x.say(all.slice(3).join(''), 12)), /^wrong 5$/, 'after a click only that verse is right');
});
test('a click before a word that begins with a hamza is no mistake', () => {
  const { Follow } = require('../src/hear/follow'), T = 'abikruء', f = new Follow(T, ['kabu', 'riku', 'ءabaku', 'bari'].map((w, i) => ({ forms: [w], first: !i || i === 2 }))), out = []; f.begin([[0, 0]]); let t = 0; for (const c of 'kaburikurabakubari') for (let k = 0; k < 4; k++) { const lp = new Float32Array(T.length + 1).fill(-14); lp[k ? 0 : T.indexOf(c) + 1] = -0.001; out.push(...f.hear(lp, (t += 0.04))); }
  assert.match(told(out), /^found 0 0 1 2/);
});
test('a recitation may begin at any word', () => {
  const starts = all.map((_, i) => [i, 1]); assert.match(told(follow(starts).say(all.slice(5).join(''), 30)), /^found 5 5 6 7 8/); assert.equal(told(follow([[0, 0], [1, 1]]).say(all.slice(8, 12).join(''), 30)), '', 'what is not there is not found');
});
test('marks say what was right, wrong and left out in each verse', () => {
  const { Marks } = require('../src/hear/marks'), run = (...l) => { const m = new Marks([3, 2, 3, 2, 3]); for (const e of l) m.event(typeof e === 'number' ? { type: 'word', word: e } : { type: 'mistake', ...e }); return m.view(); }, marks = (v) => [0, 1, 2, 3, 4].map((n) => v.verses[n]?.mark?.[0] || '-').join('');
  let v = run(0, 1, 2, 3); assert.equal(marks(v), 'g----'); assert.deepEqual(v.here, [1, 2]); assert.equal(run(...all.keys()).done, true);
  v = run(0, 1, 2, 3, 4, { kind: 'skip', word: 5, to: 8 }); assert.equal(marks(v), 'ggb--'); assert.ok(v.verses[2].skipped); assert.deepEqual(v.here, [2, 1]); assert.deepEqual(v.fix, { id: 1, n: 2, a: 1, b: 3, kind: 'verse', other: null });
  v = run(0, 1, { kind: 'wrong', word: 2 }, 2, 3, 4); assert.equal(marks(v), 'bg---'); assert.deepEqual([v.verses[0].wrong, v.fix.a, v.fix.b, v.fix.kind], [[3], 3, 3, 'wrong']); v = run(0, 1, { kind: 'wrong', word: 2 }, 4); assert.equal(marks(v), 'bg---', 'what was said along with the reciter is no mistake'); assert.deepEqual(v.verses[1].free, [1]);
  assert.equal(run(0, { kind: 'wrong', word: 5 }).fix.b, 3); assert.deepEqual(run(0, 1, 2, { kind: 'wrong', word: 3, place: 10 }).fix, { id: 1, n: 1, a: 1, b: 2, kind: 'other', other: 4 });
});
test('a click on a verse moves the test there, forward or back', () => {
  const { Marks } = require('../src/hear/marks'), m = new Marks([3, 2, 3, 2, 3]), say = (...l) => l.forEach((w) => m.event({ type: 'word', word: w })), marks = () => [0, 1, 2, 3, 4].map((n) => m.view().verses[n]?.mark?.[0] || '-').join('');
  say(0, 1, 2); m.event({ type: 'mistake', kind: 'wrong', word: 3 }); m.jump(3); assert.deepEqual([m.view().here, m.view().fix, m.view().jumps], [[3, 1], null, 1]); say(8, 9); assert.equal(marks(), 'gb-g-', 'what was jumped over is not judged'); m.jump(1); assert.equal(marks(), 'g----', 'it starts over there');
  const x = follow(); x.say(all.slice(0, 4).join('')); x.f.jump(10); assert.equal(told(x.say(all.slice(10).join(''), 30)), '10 11 12'); x.f.jump(3); assert.equal(told(x.say(all.slice(3, 8).join(''), 30)), '3 4 5 6 7');
});
test('sounds are found where they are in the text, and only if that is one place', () => {
  const { Places } = require('../src/hear/place'), p = new Places(all); assert.equal(p.find('hasatikalumi').word, 5); assert.equal(p.find('hasatukalumi').word, 5, 'one sound may differ'); assert.equal(p.find('gugugugugugu'), null); assert.equal(new Places([...all, ...all]).find('hasatikalumi'), null);
});
test('meetings are recognised by their window title, and other windows are not', () => {
  const { isMeeting } = require('../src/meeting');
  for (const t of ['Meet – abc-defg-hij - Google Chrome', 'Meet - Weekly sync', 'Zoom Meeting', 'Zoom Webinar', 'Weekly | Microsoft Teams meeting']) assert.ok(isMeeting(t), t);
  for (const t of ['Google Meet - Google Chrome', 'Zoom Workplace', 'Meeting notes - Notepad', 'Meet the team - Chrome', 'Chat | Microsoft Teams', 'Discord', '']) assert.ok(!isMeeting(t), t);
});
test('the Quran is complete: 6236 verses on 604 pages, and every verse has its translations', () => {
  const b = require('../src/content/quran.json'), all = b.pages.flat(); assert.equal(b.pages.length, 604); assert.equal(all.length, 6236);
  let i = 0; b.surahs.forEach((s, n) => { for (let a = 1; a <= s.count; a++, i++) assert.deepEqual(all[i].slice(0, 2), [n + 1, a]); assert.equal(b.pages.findIndex((p) => p.some((x) => x[0] === n + 1)) + 1, s.page); });
  assert.equal(i, 6236); assert.ok(all.every((x) => x[2].trim() && !x[2].includes('\ufeff'))); assert.equal(all.filter((x) => x[2].startsWith(all[0][2])).length, 1, 'only Al-Fatihah opens with it as a verse');
  for (const l of ['en', 'tr']) { const t = require(`../src/content/quran-${l}.json`); assert.equal(t.length, 6236); assert.ok(t.every((x) => x.trim())); }
});
test('the printed mushaf has every verse once, on the page the book says, and its words match the search text', () => {
  const m = require('../src/content/mushaf.json'), b = require('../src/content/quran.json'), plain = require('../src/content/quran-search.json'), f = require('../src/content/mushaf-fonts.json'); assert.equal(m.pages.length, 604); assert.equal(plain.length, 6236); assert.equal(f.files.length, 48); assert.ok(f.files.every((x) => /^[0-9a-f]{64}$/.test(x.sha256)));
  const words = Array(6236).fill(0), ends = [], surahs = []; let i = 0;
  m.pages.forEach((p, n) => { assert.equal(p.length, n < 2 ? 8 : 15); const on = new Set(); for (const l of p) for (const [v, w, end] of l) { if (v === 'h') surahs.push(w); if (typeof v === 'string') continue; on.add(v); words[v] += w.split(' ').filter((x) => x && x[0] !== '#').length; if (end) ends.push(v); } assert.deepEqual([...on], b.pages[n].map(() => i++)); });
  assert.deepEqual(ends, Array.from({ length: 6236 }, (_, k) => k)); assert.deepEqual(surahs, Array.from({ length: 114 }, (_, k) => k + 1)); plain.forEach((t, k) => assert.equal(t.split(' ').length, words[k], `verse ${k}`));
});
test('a verse, page, juz or surah is found by number or name, and verses by their words', () => {
  const { Mushaf, saved } = require('../src/core/mushaf'), c = (n) => require(`../src/content/${n}.json`), m = new Mushaf(c('quran'), c('mushaf'), c('quran-search')), go = (q) => m.go(q).map((x) => `${x.kind} ${m.keys[x.at].join(':')} ${x.page}`), key = (r) => r.hits.map((h) => m.keys[h.n].join(':'));
  for (const q of ['2:255', '٢:٢٥٥', '2 255', 'baqarah 255', 'البقرة ٢٥٥', 'Bakara 255']) assert.deepEqual(go(q), ['verse 2:255 42'], q);
  for (const q of ['page 50', 'sayfa 50', 'صفحة ٥٠']) assert.deepEqual(go(q), ['page 3:1 50'], q); for (const q of ['juz 30', 'cüz 30', 'الجزء ٣٠']) assert.deepEqual(go(q), ['juz 78:1 582'], q);
  for (const q of ['yasin', 'Ya-Sin', 'Yâsîn', 'يس', 'surah yasin']) assert.equal(go(q)[0], 'surah 36:1 440', q); assert.equal(go('ص')[0], 'surah 38:1 453'); assert.deepEqual(go('18'), ['page 2:113 18', 'surah 18:1 293', 'juz 23:1 342']); for (const q of ['', '700', '3:999', '0', '115:1', 'zzzz']) assert.deepEqual(go(q), [], q);
  for (const q of ['الحي القيوم', 'الحيّ القيّوم']) assert.deepEqual(key(m.find(q)), ['2:255', '3:2'].concat(key(m.find(q)).slice(2))); for (const q of ['يا أيها الذين آمنوا', 'ياأيها الذين امنوا']) { const r = m.find(q); assert.equal(r.total, 89); assert.deepEqual(r.hits[0].words, [0, 1, 2]); }
  assert.ok(key(m.find('Ever-Living', c('quran-en'))).includes('2:255')); assert.ok(m.find('SABIR', c('quran-tr')).total > 5); assert.deepEqual(m.find('.*').hits, []); assert.equal(m.find('الله', null, 5).hits.length, 5); assert.equal(m.juz(m.at(2, 142)), 2); assert.equal(m.juz(m.at(2, 141)), 1);
  assert.deepEqual(saved({ marks: { '2:255': 'gold', '1:1': 'pink', x: 'gold' }, notes: { '2:3': 'a', '2:4': 5, '2:5': ' ' } }), { marks: { '2:255': 'gold' }, notes: { '2:3': 'a' } }); assert.deepEqual(saved({}), {}); assert.deepEqual(saved({ pages: { 77: 1, 605: 1, x: 1 } }), { pages: { 77: 1 } });
  const B = require('../src/core/backup'), q = { page: 9, done: 0, pages: { 77: 1 }, marks: { '2:255': 'red' }, notes: { '18:10': 'x' } }; assert.deepEqual(B.read(B.pack({ settings: {}, log: {}, quran: q }, '1', 1)).quran, q);
});
test('the reading goal keeps the place, counts the day and names a finish date', () => {
  const Q = require('../src/core/quran'), e = make(), d = { log: e.log }, t = at('2026-12-22T10:00');
  assert.deepEqual(Q.status(d, t, 1), { page: 1, done: 0, today: 0, goal: 5, ends: t + 120 * 1440 * M }); for (let p = 1; p <= 5; p++) Q.read(d, e, p, t);
  const s = Q.status(d, t, 1); assert.equal(s.page, 6); assert.equal(s.today, 5); assert.equal(s.ends, t + 120 * 1440 * M); assert.equal(Q.status(d, t, 0).ends, 0);
  assert.equal(Q.read(d, e, 605, t), null); assert.deepEqual(Q.read(d, e, 604, t), { finished: false, moved: false }); assert.equal(d.quran.page, 6, 'reading elsewhere keeps the place'); assert.ok(Q.move(d, 604)); assert.deepEqual(Q.read(d, e, 604, t), { finished: true, moved: true }); assert.equal(d.quran.page, 1); assert.equal(d.quran.done, 1);
});
test('a page marked as read sets where the next pages start, and the mark can be taken back', () => {
  const Q = require('../src/core/quran'), t = at('2026-12-22T10:00'), fresh = (page, done = 0) => { const e = make(); return [{ log: e.log, ...(page && { quran: { page, done } }) }, e]; };
  let [d, e] = fresh(); assert.deepEqual(Q.mark(d, e, 77, t), { on: true, finished: false, moved: true }, 'without a place yet, the mark sets it'); assert.equal(d.quran.page, 78); assert.deepEqual(Q.marked(d, t), [77]); assert.equal(Q.status(d, t, 1).today, 1);
  assert.deepEqual(Q.mark(d, e, 79, t), { on: true, finished: false, moved: true }); assert.equal(d.quran.page, 80, 'a page just ahead takes the place along');
  assert.deepEqual(Q.mark(d, e, 79, t), { on: false, finished: false, moved: true }); assert.equal(d.quran.page, 79); assert.equal(Q.status(d, t, 1).today, 1); Q.mark(d, e, 77, t); assert.equal(d.quran.page, 79); assert.equal(Q.status(d, t, 1).today, 0);
  assert.equal(Q.mark(d, e, 300, t).moved, false); assert.equal(d.quran.page, 79, 'a page far away does not'); assert.ok(Q.move(d, 300)); assert.deepEqual(Q.marked(d, t), [], 'reading on from there, it is to be read again');
  [d, e] = fresh(10); Q.mark(d, e, 11, t); assert.equal(d.quran.page, 12); d.quran.page = 10; Q.mark(d, e, 10, t); assert.equal(d.quran.page, 12, 'pages already read are passed');
  [d, e] = fresh(603); assert.equal(Q.mark(d, e, 604, t).finished, false); assert.equal(d.quran.page, 603); assert.equal(Q.mark(d, e, 603, t).finished, true); assert.deepEqual(d.quran, { page: 1, done: 1 });
  [d, e] = fresh(); const f = at('2026-12-25T10:00'); Q.mark(d, e, 293, f); assert.equal(d.quran.page, 1); assert.deepEqual(d.log['2026-12-25'].kahf, [293]); assert.deepEqual(Q.marked(d, f + 7 * 1440 * M), [], 'Al-Kahf is read anew each Friday'); Q.mark(d, e, 293, f); assert.deepEqual(d.log['2026-12-25'].kahf, []);
  for (const p of [0, 605, 1.5, '3']) assert.equal(Q.mark(d, e, p, t), null);
  assert.deepEqual(require('../src/core/mushaf').saved({ read: { 5: '2026-12-22', 700: '2026-12-22', 6: 'x', x: '2026-12-22' } }), { read: { 5: '2026-12-22' } });
});
test('a focus session ends before the prayer, keeps walks and reminders waiting, then gives the walk', () => {
  const F = require('../src/core/focus'), T = at('2026-12-22T10:00'), noon = make().windows(T).find((w) => w.key === '2026-12-22:dhuhr');
  assert.equal(F.fit(T, noon, 50), 50); assert.equal(F.fit(noon.start - 40 * M, noon, 50), 35); assert.equal(F.fit(noon.start - 15 * M, noon, 50), 0); assert.equal(F.fit(noon.start - 60 * M, noon, 50), 55, 'no scrap of time left over');
  const e = make({ breakEvery: 90 }, { activeFrom: T - M, workMs: 80 * M, remindMs: 59 * M }), plan = F.plan(T, e.settings, 50); for (let i = 1; i < plan.length; i++) assert.ok(plan[i].from >= (plan[i - 1].until || plan[i - 1].from));
  for (const [i, x] of plan.entries()) if (x.kind === 'prayer' && i) assert.ok(plan[i - 1].kind === 'prayer' || plan[i - 1].until <= x.from - (plan[i - 1].kind === 'focus' ? 5 : 0) * M); assert.equal(plan.filter((x) => x.kind === 'prayer').length, 4);
  assert.ok(e.startFocus(T, 50)); for (let i = 1; i < 50; i++) assert.deepEqual(e.tick(T + i * M, { activeMs: M }), []); assert.equal(e.state.session, null);
  assert.deepEqual(e.tick(T + 50 * M, { activeMs: M }), [{ soon: true, label: '', focus: 50 }]); assert.equal(e.day('2026-12-22').focus, 50); assert.equal(e.state.session, null);
  e.tick(T + 51 * M, { activeMs: M }); assert.equal(e.state.session.kind, 'break'); assert.equal(e.day('2026-12-22').active, 51 * M);
  const x = make({ breakEnabled: false }, { activeFrom: T - M }); x.startFocus(T, 50); assert.deepEqual(x.tick(T + 50 * M, { activeMs: M }), [{ focusDone: 50 }]);
  const y = make({}, { activeFrom: T - M }); y.startFocus(noon.start - 30 * M, 50); y.tick(noon.start); assert.equal(y.state.session.kind, 'prayer'); assert.equal(y.state.focus, null); assert.equal(y.day('2026-12-22').focus, 30);
});
test('make-up prayers and fasts are counted, taken back and never go below zero', () => {
  const O = require('../src/core/owed'), t = at('2026-12-22T10:00'), e = make({}, {}, { '2026-12-01': { prayers: { fajr: { status: 'missed' } }, breaks: { taken: 0, skipped: 0 } } }), d = { log: e.log }, v = () => O.view(d, t, 0);
  assert.equal(O.pray(d, e, 'fajr', 1, t), false); assert.ok(O.set(d, 'fajr', 10)); assert.ok(O.set(d, 'witr', 2)); assert.equal(O.set(d, 'x', 1), false); O.pray(d, e, 'fajr', 1, t); O.pray(d, e, 'fajr', 1, t); O.pray(d, e, 'fajr', -1, t);
  let x = v(); assert.equal(x.left, 11); assert.equal(x.done, 1); assert.equal(x.today, 1); assert.equal(x.missed, 1); assert.equal(x.ends, t + 11 * 1440 * M); assert.equal(O.pray(d, e, 'dhuhr', -1, t), false);
  O.set(d, 'fasts', 3); assert.equal(O.fast(d, e, '2026-12-21', 'ramadan', t, 0), false, 'not Ramadan'); assert.ok(O.fast(d, e, '2026-12-21', 'makeup', t, 0)); assert.equal(v().fast.left, 2); assert.ok(O.fast(d, e, '2026-12-21', null, t, 0)); assert.equal(v().fast.left, 3); assert.equal(O.fast(d, e, '2026-12-23', 'sunnah', t, 0), false, 'tomorrow');
  const r = at('2027-02-20T12:00'); assert.ok(O.fasting(d, r, 0, true)); assert.ok(!O.fasting(d, r, 0, false)); assert.ok(O.fast(d, e, '2027-02-20', 'missed', r, 0)); assert.ok(!O.fasting(d, r, 0, true)); assert.equal(O.view(d, r, 0).fast.left, 4); assert.ok([29, 30].includes(O.view(d, r, 0).fast.ramadan.length));
  assert.equal(O.fast(d, e, '2026-05-27', 'sunnah', t, 0), false, 'Eid'); assert.deepEqual(v().fast.next[0], { date: '2026-12-23', kind: 'white' });
});
test("on Fridays the lock comes early enough to reach the mosque, and fasting eases walks and gives time for iftar", () => {
  const e = make({ breakEnabled: false }, { activeFrom: at('2026-12-25T09:00') }), n = e.windows(at('2026-12-25T12:00')).find((w) => w.key === '2026-12-25:dhuhr').start;
  const w = e.tick(n - 30 * M); assert.equal(w.length, 1); assert.equal(w[0].minutes, 30); e.tick(n - 16 * M); assert.equal(e.state.session, null); e.tick(n - 15 * M); assert.equal(e.state.session.name, 'dhuhr'); e.tick(n - 14 * M); assert.ok(e.state.session, 'stays before the adhan');
  assert.equal(e.view(n - 5 * M).can.prayed, false); e.goPray(n - 14 * M); assert.equal(e.state.session.until, n + 45 * M); e.tick(n + 45 * M); assert.equal(e.view(n + 45 * M).can.prayed, true);
  const f = make({ breakEvery: 90 }, { activeFrom: at('2026-12-22T09:00'), workMs: 91 * M }); f.fasting = () => true; f.tick(at('2026-12-22T10:00'), { activeMs: M }); assert.equal(f.state.session, null); f.state.workMs = 180 * M; f.tick(at('2026-12-22T10:01')); assert.equal(f.state.session.kind, 'break');
  const m = f.windows(at('2026-12-22T12:00')).find((x) => x.key === '2026-12-22:maghrib').start; f.state.session = null; f.tick(m); f.goPray(m); assert.equal(f.state.session.until, m + 25 * M);
});
test('messages of the day come once, at their time', () => {
  const D = require('../src/core/moments'), run = (d, s, fasting) => D.due(d, at(s), fasting).map((x) => x.id), d = { settings: structuredClone(defaults), state: {}, log: {} };
  assert.deepEqual(run(d, '2026-12-25T08:30'), []); assert.deepEqual(run(d, '2026-12-25T09:30'), ['kahf1']); assert.deepEqual(run(d, '2026-12-25T09:31'), []); assert.deepEqual(run(d, '2026-12-25T16:10'), ['kahf2']);
  d.log['2027-01-01'] = { kahf: Array.from({ length: 12 }, (_, i) => 293 + i) }; assert.deepEqual(run(d, '2027-01-01T09:30'), []); assert.deepEqual(run(d, '2026-12-27T19:40'), ['fast']); assert.deepEqual(run(d, '2026-12-27T21:00'), []);
  assert.deepEqual(run(d, '2027-02-20T05:50', true), ['suhoor']); assert.deepEqual(run(d, '2027-02-20T04:00', true), []);
});
test('eye, water and stretch cards take turns, wait for the walk and leave water out while fasting', () => {
  const T = at('2026-12-22T09:00'), e = make({ dhikr: false, breakEvery: 480 }, { activeFrom: T }), got = []; for (let i = 1; i <= 120; i++) for (const x of e.tick(T + i * M, { activeMs: M })) if (x.care) got.push([i, x.care]);
  assert.deepEqual(got, [[30, 'eyes'], [60, 'water'], [90, 'stretch'], [120, 'eyes']]);
  const f = make({ dhikr: false, breakEnabled: false }, { activeFrom: T }); f.fasting = () => true; const g = []; for (let i = 1; i <= 90; i++) for (const x of f.tick(T + i * M, { activeMs: M })) if (x.care) g.push(x.care); assert.deepEqual(g, ['eyes', 'stretch', 'eyes']);
  const n = make({ dhikr: false, breakEvery: 90 }, { activeFrom: T, workMs: 86 * M, careMs: 30 * M }); assert.deepEqual(n.tick(T + M, { activeMs: M }), [], 'the walk is near');
  const c = make({ dhikr: true }, { activeFrom: T, careMs: 30 * M, remindMs: 60 * M }); assert.deepEqual(c.tick(T + M, { activeMs: M }), [{ remind: true }], 'not beside a dhikr'); assert.equal(c.tick(T + 2 * M, { activeMs: M }).length, 0);
});
test('a week is counted from Monday, and the look back comes once on Monday', () => {
  const St = require('../src/core/stats'), D = require('../src/core/moments'), day = (n, a) => ({ prayers: Object.fromEntries(PRAYERS.slice(0, n).map((p) => [p, { status: 'prayed', place: 'mosque' }])), breaks: { taken: 2, skipped: 0 }, active: a * 60 * M });
  const log = { '2026-12-14': day(5, 6), '2026-12-15': day(4, 7), '2026-12-20': day(3, 1), '2026-12-21': day(2, 3) }; assert.equal(St.monday('2026-12-20'), '2026-12-14'); assert.equal(St.monday('2026-12-21'), '2026-12-21');
  const w = St.week(log, '2026-12-14', '2026-12-21', []); assert.deepEqual([w.sum.due, w.sum.prayed, w.sum.walks, w.sum.active], [35, 12, 6, 14 * 60]); assert.equal(St.week(log, '2026-12-21', '2026-12-21', ['fajr', 'dhuhr']).sum.due, 2);
  const d = { settings: structuredClone(defaults), state: {}, log }, run = (s) => D.due(d, at(s), false).map((x) => x.id); assert.deepEqual(run('2026-12-21T08:00'), []); assert.deepEqual(run('2026-12-21T09:05'), ['week']); assert.deepEqual(run('2026-12-21T09:06'), []); assert.deepEqual(run('2026-12-22T09:05'), []);
});
test('a backup has no password in it, comes back whole, and a damaged one is refused or cleaned', () => {
  const B = require('../src/core/backup'), log = { '2026-12-21': { prayers: { fajr: { status: 'prayed', place: 'mosque', at: 5, snoozes: 1 }, asr: { status: 'missed', at: 6 } }, breaks: { taken: 2, skipped: 1 }, adhkar: { morning: true, after: 3 }, quran: 4, focus: 50, active: 3600000, fast: 'sunnah', kahf: [293, 294], madeup: 2 } };
  const data = { settings: { ...structuredClone(defaults), soundFile: 'C:\\a.mp3' }, log, quran: { page: 77, done: 1 }, owed: { left: { fajr: 10 }, done: { fajr: 2 }, fasts: 3 }, auth: { password: 'secret-hash', recovery: 'x' }, state: {} };
  const text = B.pack(data, '0.15.0', at('2026-12-22T10:00')), r = B.read(text); assert.ok(!/secret|auth|a\.mp3/.test(text)); assert.deepEqual(r.log, log); assert.deepEqual(r.quran, data.quran); assert.deepEqual(r.owed, data.owed); assert.equal(r.days, 1); assert.equal(r.settings.city, 'Istanbul');
  for (const x of ['', '{', '[]', 'null', '{"app":"other","kind":"backup"}']) assert.equal(B.read(x), null);
  const bad = B.read(JSON.stringify({ app: 'waqfa', kind: 'backup', settings: [], log: { __proto__x: 1, '2026-12-20': { prayers: { fajr: { status: '<b>' }, x: 1 }, quran: -4, kahf: ['a', 300] }, '2026-12-19': null }, quran: { page: 9999 }, owed: 7 }));
  assert.deepEqual(bad.log['2026-12-20'], { prayers: {}, breaks: { taken: 0, skipped: 0 }, kahf: [300] }); assert.equal(bad.days, 2); assert.equal(bad.quran.page, 604); assert.equal(bad.owed.fasts, 0);
});
test('a card is hidden only by the full-screen app in front, and uses a free monitor', () => {
  const { choose } = require('../src/fullscreen'), A = { id: 1, primary: true, x: 0, y: 0, w: 1920, h: 1080 }, B = { id: 2, x: 1920, y: 0, w: 1920, h: 1080 }, W = (l, t, r, b, o) => ({ name: 'Chrome_WidgetWin_1', style: 0, ex: 0, left: l, top: t, right: r, bottom: b, ...o });
  const video = W(0, 0, 1920, 1080), small = W(100, 100, 700, 500, { style: 0xc00000 }), over = W(1920, 0, 3840, 1080), side = W(2000, 100, 2700, 700, { style: 0xc00000 }), desk = { ...W(0, 0, 3840, 1080), name: 'Progman' }, at = (a, b) => (m) => (m.id === 1 ? a : b);
  assert.equal(choose([A], small, at(small))?.id, 1); assert.equal(choose([A], video, at(video)), null); assert.equal(choose([A], small, at(video))?.id, 1, 'working over the video'); assert.equal(choose([A], { ...video, mine: true }, at(video))?.id, 1);
  assert.equal(choose([A, B], video, at(video, desk))?.id, 2, 'the other monitor is free'); assert.equal(choose([A, B], side, at(video, side))?.id, 2, 'where the person works'); assert.equal(choose([A, B], over, at(desk, over))?.id, 1); assert.equal(choose([A, B], over, at(video, over)), null); assert.equal(choose([A], { ...desk, name: 'Shell_TrayWnd', top: 1040 }, at(video)), null);
});
test('a prayer lock waits for a full-screen game, announces the prayer, and comes once the game is closed', () => {
  const e = make({ breakEnabled: false, dhikr: false }, { activeFrom: at('2026-12-22T09:00') }), t = asr(e), on = { full: () => true }, ok = (l) => l.filter((x) => x.full);
  assert.deepEqual(ok(e.tick(t, on)).map((x) => x.name), ['asr']); assert.equal(e.state.session, null); assert.equal(ok(e.tick(t + M, on)).length, 0); assert.equal(ok(e.tick(t + 15 * M, on)).length, 1, 'said again');
  e.tick(t + 15 * M + 2000); assert.equal(e.state.session, null, 'only passing by'); e.tick(t + 15 * M + 3000, on); e.tick(t + 15 * M + 7000); assert.equal(e.state.session, null); e.tick(t + 15 * M + 8000); assert.equal(e.state.session.name, 'asr');
  e.snooze(t + 20 * M); e.tick(t + 26 * M, on); assert.equal(e.state.session, null, 'after extra time too');
  const f = make({}, { activeFrom: at('2026-12-22T09:00'), workMs: 60 * M }); f.tick(at('2026-12-22T10:00'), on); f.state.workMs = 90 * M; f.tick(at('2026-12-22T10:00') + 1000); assert.equal(f.state.session, null, 'a walk due just as the game loses the screen for a second');
});

test("Sayyid Qutb's tafsir: only the words about the verse are taken from its page", () => {
  const { read, address } = require('../src/core/qutb'), page = (body, a = 31) => `<body><div>menu</div><div class="nass" id="div_qotb"><div><span class="aya_text">{verse} (${a}) </span></div><hr><div style="padding:10px 0">${body}</div></div><div>other verses</div>`;
  assert.equal(address(2, 31), 'https://quran-tafsir.net/qotb/sura2-aya31.html');
  assert.equal(read(page('<p><span id="p1"></span>30<a href="#p1" class="btn_tag btn"><span class="fa"></span></a></p><p><span class="nc2">( one ,  two )</span> .  . <a href="#p2" class="btn_tag btn">x</a></p><div><p>three&nbsp;&quot;four&quot; .</p></div>'), 2, 31), '(one, two)..\n\nthree "four".'.replace(', two', ', two'));
  assert.equal(read(page(''), 2, 31), ''); assert.equal(read(page('<p>x</p>', 32), 2, 31), null, 'another verse'); assert.equal(read('<html>error</html>', 2, 31), null);
});

test('verses are joined without a hole: a steady voice stays steady across the join, silence at the edges goes', () => {
  const P = require('../src/ui/pcm'), sec = P.RATE, tone = (before, long, after) => { const x = new Float32Array(Math.round((before + long + after) * sec)); for (let i = Math.round(before * sec); i < Math.round((before + long) * sec); i++) x[i] = 0.3 * Math.sin(i / 9); return x; };
  const level = (x, from) => Math.sqrt(x.slice(from, from + 220).reduce((a, v) => a + v * v, 0) / 220), one = P.trim(tone(0, 1, 0), tone(0, 1, 0)), two = P.trim(tone(1.5, 1, 2), tone(1.5, 1, 2));
  assert.equal(one.size, sec); assert.ok(two.size < 1.15 * sec && two.size > sec, `${two.size / sec} s`);
  const [a] = P.part(one, 0, one.size - P.OVER, null), [b] = P.part(one, 0, one.size, P.tail(one)), all = [...a, ...b], full = level(all, sec / 2); assert.equal(all.length, 2 * sec - P.OVER);
  for (let i = 1000; i < all.length - P.OVER - 300; i += 220) assert.ok(level(all, i) > full * 0.3, `quiet at ${i / sec} s`); assert.ok(Math.abs(all.at(-1)) < 50, 'the end fades');
  const [c, d] = [P.part(two, 0, 5000, P.tail(one))[0], P.part(two, 5000, two.size, null)[0]]; assert.equal(c.length + d.length, two.size); // a long verse goes out in pieces
});
test('the blocking: it goes into the hosts file and comes out again, and leaves what others wrote alone', () => {
  const C = require('../src/core/shield'), l = C.list(require('fs').readFileSync(require('path').join(__dirname, '../src/content/adult.gz'))), pins = { google: '216.239.38.120', youtube: '216.239.38.120' };
  assert.equal(l.names.length, l.count); assert.ok(l.count > 100000 && l.top > 900); assert.equal(new Set(l.names).size, l.count); assert.ok(l.names.every((d) => /^[a-z0-9_-]+(\.[a-z0-9_-]+)*\.[a-z][a-z0-9-]+$/.test(d)));
  for (const d of ['google.com', 'www.google.com', 'youtube.com', 'reddit.com', 'github.com', 'mail.ru', 'vk.com', 'www.kinopoisk.ru', 'xxx.lanl.gov', 'localhost', 'islamweb.net', '1337x.to']) assert.ok(!l.names.includes(d), d);
  for (const old of ['', '# caf\xe9\r\n127.0.0.1 localhost\r\n10.0.0.5 dev.local', '127.0.0.1 a\n\n\n']) {
    const one = C.write(old, l, 'strict', pins), x = C.read(one); assert.ok(one.startsWith(old.replace(/\n+$/, ''))); assert.equal(x.id, l.id); assert.equal(x.youtube, 'strict'); assert.equal(x.names, Math.ceil(l.count / 9));
    assert.equal(C.write(one, l, 'strict', pins), one, 'twice is the same as once'); assert.equal(C.read(C.write(one, l, 'moderate', pins)).youtube, 'moderate');
    const back = C.strip(one); assert.equal(back.trimEnd(), old.trimEnd()); assert.ok(!back.includes('Waqfa')); const more = C.strip(`${one}1.2.3.4 later\r\n`); assert.ok(more.includes('1.2.3.4 later') && !more.includes('0.0.0.0')); if (old) assert.match(more, /\n1\.2\.3\.4 later/);
  }
  assert.ok(C.write('', l, 'strict', pins).split('\r\n').every((x) => x.startsWith('#') || x.split(' ').length <= 10));
  assert.equal(C.read('127.0.0.1 localhost'), null); assert.equal(C.read('# BEGIN Waqfa {"id":"x"}\r\n0.0.0.0 a.com'), null); assert.equal(C.strip('1 a\r\n\r\n# BEGIN Waqfa {}\r\n0.0.0.0 b.com'), '1 a\r\n');
  // Only what the app itself would ask for is accepted by the part that runs as administrator.
  assert.deepEqual(C.parse(C.word('moderate', pins)), { act: 'on', level: 'moderate', pins }); assert.deepEqual(C.parse('--shield=off'), { act: 'off' });
  for (const bad of ['--shield=on,strict', '--shield=on,loose,google:1.1.1.1,youtube:1.1.1.1', '--shield=on,strict,google:127.0.0.1,youtube:1.1.1.1', '--shield=on,strict,google:1.1.1.1,youtube:1.1.1.1,bank:1.1.1.1', '--shield=x']) assert.equal(C.parse(bad), null, bad);
  const r = C.rules(l, 'moderate'); assert.ok(r.lists.every((x) => x.values.length <= 1000)); assert.ok(r.single.filter((x) => x.name === 'ForceYouTubeRestrict').every((x) => x.value === 1));
  const s = { on: true, offAt: 100 }; assert.deepEqual([99, 100, 100 + C.OPEN].map((t) => C.state(s, t)), ['waiting', 'open', 'on']); assert.equal(C.state({ on: false, offAt: 0 }, 5), 'off');
});
test('the basmala before a surah joins the verse and leaves out what is said before it', () => {
  const Pcm = require('../src/ui/pcm.js'), tone = (parts) => { const o = new Int16Array(parts.reduce((a, [s]) => a + Math.round(s * Pcm.RATE), 0)); let k = 0; for (const [s, on] of parts) for (let i = 0; i < Math.round(s * Pcm.RATE); i++, k++) o[k] = on ? Math.round(9000 * Math.sin(k / 9)) : 0; return { l: o, r: o, size: o.length }; };
  const two = tone([[3, 1], [1.5, 0], [2, 1]]), one = tone([[2, 1], [0.6, 0], [1, 1]]); assert.ok(Math.abs(Pcm.last(two).size / Pcm.RATE - 2) < 0.05); assert.equal(Pcm.last(one), one);
  assert.ok(Math.abs(Pcm.tight(two).size / Pcm.RATE - 5.7) < 0.05); assert.equal(Pcm.tight(one).size, one.size);
  const j = Pcm.join(one, two); assert.equal(j.size, one.size + two.size - Pcm.OVER); assert.equal(j.l.length, j.size); assert.equal(j.l[1000], one.l[1000]); assert.equal(j.l[j.size - 1000], two.l[two.size - 1000]);
});
test('every reciter has a source and an own name', () => {
  const { reciters, source } = require('../src/mushaf.js'); assert.equal(new Set(reciters.map((r) => r.id)).size, reciters.length); for (const r of reciters) { assert.ok(r.en && r.tr && r.ar && !!r.folder !== !!r.rate, r.id); if (r.read) { assert.match(r.folder, /^[a-z-]+\/r\d$/); continue; } assert.match(source(r, 261, [2, 255]), r.folder ? /^https:\/\/everyayah\.com\/data\/[\w.-]+\/002255\.mp3$/ : /^https:\/\/cdn\.islamic\.network\/quran\/audio\/\d+\/ar\.\w+\/262\.mp3$/); }
});

test('a verse is cut out of the recording of a whole surah', () => {
  const S = require('../src/core/surahs.js'), one = (k) => { const b = Buffer.alloc(k % 2 ? 418 : 417); b.set([0xff, 0xfb, k % 2 ? 0x92 : 0x90, 0]); b.writeUInt16BE(k, 10); return b; }, song = Buffer.concat(Array.from({ length: 2000 }, (_, k) => one(k))), id3 = Buffer.from([0x49, 0x44, 0x33, 3, 0, 0, 0, 0, 2, 4]), file = Buffer.concat([id3, Buffer.alloc(260), song]);
  assert.equal(S.tag(file), 270); assert.equal(S.tag(song), 0); const s = S.shape(file.subarray(270, 12000), 270); assert.deepEqual(s, { at: 270, rate: 128, hz: 44100, count: 1152 });
  const [i, j] = S.range(s, 20, 24), c = S.cut(s, file.subarray(i, j + 1), i, 20, 24), k = c.bytes.readUInt16BE(10); assert.ok(Math.abs((k * 1152) / 44100 + c.from - 20) < 0.03, `${k} ${c.from}`); assert.equal(c.length, 4); assert.ok(c.bytes.length > 64000);
  const low = Buffer.from([0xff, 0xf3, 0xa0, 0xc4]); assert.deepEqual(S.frame(low, 0), { size: 313, rate: 96, hz: 22050, count: 576 }); assert.equal(S.frame(Buffer.from([0xff, 0xff, 0xff, 0xff]), 0), null);
  const t = (...x) => x.map(([a, b], ayah) => ({ ayah, start_time: a, end_time: b })); assert.deepEqual(S.times(t([0, 900], [1000, 4000], [4000, 7000], [7500, 9000], [15000, 16000]), 4), [[1, 4.03], [4, 7.53], [7.5, 9.3], [15, 16.3]]); assert.equal(S.times(t([0, 900], [1000, 4000]), 2), null); assert.equal(S.times({}, 1), null);
});
test('a verse that runs on into the next one joins without a mark', () => {
  const Pcm = require('../src/ui/pcm.js'), x = Int16Array.from({ length: 44100 }, (_, i) => 9000 * Math.sin(i / 9)), v = (a, b) => ({ l: x.slice(a, b), r: x.slice(a, b), size: b - a, flow: true }), a = v(0, 20000), b = v(20000 - Pcm.OVER, 44100);
  const one = Pcm.part(a, 0, a.size - Pcm.OVER, null)[0], two = Pcm.part(b, 0, b.size, Pcm.tail(a))[0]; for (let i = 0; i < 9000; i++) assert.ok(Math.abs(two[i] - x[one.length + i]) <= 1, String(i));
});
test('the blur: each level is stricter than the one before, and sites are read however they are typed', () => {
  const { bad } = require('../src/extension/level.js'), { sites } = require('../src/blur.js'), all = [[0, 0, 0.95, 0.03, 0.02], [0, 0.02, 0.2, 0.08, 0.7], [0, 0.1, 0.2, 0.5, 0.2], [0, 0, 0.05, 0.9, 0.05]];
  assert.deepEqual(['light', 'normal', 'strict'].map((l) => all.map((p) => bad(p, l))), [[false, false, false, true], [false, false, true, true], [false, true, true, true]]); assert.equal(bad(all[3], 'unknown'), true);
  assert.deepEqual(sites('https://www.GitHub.com/a?b, docs.example.org;  *.site.co.uk\nlocalhost:3000 <x> github.com'), ['github.com', 'docs.example.org', 'site.co.uk', 'localhost']); assert.deepEqual(sites(''), []);
});
test('the colours of a page font are written into both kinds of file, and nothing else changes', () => {
  const zlib = require('zlib'), { tint } = require('../src/core/palette'), other = Buffer.from('glyphs that stay as they are'), pal = Buffer.alloc(16 + 16); [0, 2, 2, 4].forEach((v, i) => pal.writeUInt16BE(v, i * 2)); pal.writeUInt32BE(16, 8); pal.writeUInt16BE(2, 14); pal.fill(9, 16);
  const want = Buffer.from([0x33, 0x22, 0x11, 255, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), inks = ['#112233', null];
  const body = zlib.brotliCompressSync(Buffer.concat([other, pal])), head = Buffer.alloc(48); head.write('wOF2'); head.writeUInt16BE(2, 12); head.writeUInt32BE(body.length, 20); const dir = Buffer.from([0, other.length, 35, pal.length]);
  const two = tint(Buffer.concat([head, dir, body]), inks), data = zlib.brotliDecompressSync(two.subarray(52, 52 + two.readUInt32BE(20))); assert.equal(two.readUInt32BE(8), two.length); assert.deepEqual(data.subarray(0, other.length), other); assert.deepEqual(data.subarray(-16), want);
  const h = Buffer.alloc(64); h.write('wOFF'); h.writeUInt16BE(1, 12); h.write('CPAL', 44); const packed = zlib.deflateSync(pal); [64, packed.length, pal.length].forEach((v, i) => h.writeUInt32BE(v, 48 + i * 4));
  const one = tint(Buffer.concat([h, packed]), inks), at = one.readUInt32BE(48); assert.equal(one.readUInt32BE(8), one.length); assert.deepEqual(one.subarray(at + 16, at + 32), want); assert.throws(() => tint(one, ['#112233']));
});
const todo = require('../src/core/todo'), ahead = require('../src/core/ahead');
const person = (over = {}, log = {}) => ({ settings: { ...structuredClone(defaults), adhkarRemind: true, quranRemind: true, ...over }, log, state: {}, quran: {}, owed: {} });
test('to-do: worship puts itself on the list, tasks fill the gaps between the prayers and never cross one', () => {
  const d = person(), now = at('2026-12-22T12:00'), a = todo.put(d, { text: ' Report ', minutes: 60 }, now), b = todo.put(d, { text: 'Call', minutes: 15, date: '2026-12-22', at: '14:00' }, now + 1), c = todo.put(d, { text: 'Bill', date: '2026-12-21' }, now + 2);
  assert.equal(todo.put(d, { text: '  ' }, now), null); assert.ok(a && b && c); const list = todo.day(d, now), by = Object.fromEntries(list.map((x) => [x.id, x]));
  assert.equal(by[b].from, at('2026-12-22T14:00')); assert.ok(by[c].late); assert.ok(by[c].from < by[a].from, 'what is late comes first');
  const wins = windows(new Date(now), d.settings).filter((w) => w.date === '2026-12-22'); for (const x of [by[a], by[c]]) for (const w of wins) assert.ok(x.from + x.minutes * M <= w.start || x.from >= w.start + 20 * M, `${x.text} and ${w.name}`);
  assert.ok(by[a].from + 60 * M <= by[b].from || by[a].from >= by[b].from + 15 * M); assert.equal(list.filter((x) => x.kind === 'prayer').length, 5); assert.ok(by.quran && by.morning && by.evening);
  todo.done(d, a, true, now); assert.ok(todo.day(d, now).find((x) => x.id === a).done); assert.equal(todo.day(d, now + 86400000).find((x) => x.id === a), undefined, 'gone the day after'); assert.ok(todo.day(d, now + 86400000).find((x) => x.id === b).late);
});
test('to-do: repeating tasks are per day, and a full evening leaves the rest without a time', () => {
  const d = person(), fri = at('2026-12-25T10:00'), w = todo.put(d, { text: 'Work', every: 'work' }, fri), k = todo.put(d, { text: 'Weekly', every: 'week' }, fri), has = (t, id) => todo.day(d, t).some((x) => x.id === id);
  assert.ok(has(fri, w) && has(fri, k)); assert.ok(!has(fri + 86400000, w)); assert.ok(has(fri + 7 * 86400000, k)); assert.ok(!has(fri + 6 * 86400000, k)); todo.done(d, w, true, fri); assert.ok(!todo.day(d, fri + 3 * 86400000).find((x) => x.id === w).done);
  assert.equal(todo.day(d, at('2026-12-25T22:20')).find((x) => x.id === k).from, 0); assert.ok(todo.day(d, fri).some((x) => x.kind === 'kahf'));
  assert.equal(todo.next(todo.day(d, at('2026-12-25T14:00')), at('2026-12-25T14:00')).name, 'dhuhr'); assert.equal(todo.next(todo.day(d, at('2026-12-25T10:30')), at('2026-12-25T10:30')).id, 'morning');
  assert.deepEqual(todo.cleanAll({ list: [{ id: 'a1', text: 'x', at: '25:00', minutes: 9999, every: 'z' }, { id: '../', text: 'y' }, null] }).list.map((x) => [x.id, x.at, x.minutes, x.every]), [['a1', '', 480, '']]);
});
test('messages ahead: nothing for what is done, suhoor and iftar on fasting days, dhikr never beside a prayer', () => {
  const now = at('2026-12-24T12:00'), d = person({ dhikr: true, remindEvery: 60, kahf: true }, { '2026-12-24': { prayers: {}, breaks: {}, fast: 'sunnah', adhkar: { evening: true } } }); todo.put(d, { text: 'Tea', at: '16:30', every: 'day' }, now);
  const all = ahead.events(d, now, 8, 14, (w) => w.name === 'isha'), ids = all.map((x) => x.id); assert.equal(new Set(ids).size, ids.length); assert.ok(all.every((x) => x.at > now));
  assert.ok(!ids.includes('evening 2026-12-24') && ids.includes('evening 2026-12-25')); assert.ok(ids.includes('iftar 2026-12-24') && !ids.includes('iftar 2026-12-25')); assert.ok(ids.includes('kahf1 2026-12-25')); assert.ok(ids.includes('week 2026-12-28')); assert.equal(all.filter((x) => x.kind === 'task').length, 8);
  assert.ok(all.filter((x) => x.kind === 'warn').every((x) => x.name === 'isha')); const pr = ahead.prayers(d, now, 8); assert.equal(new Set(pr.map((x) => x.key)).size, pr.length); assert.ok(pr.length >= 38);
  for (const x of all.filter((y) => y.kind === 'dhikr')) for (const w of pr) assert.ok(Math.abs(x.at - w.start) >= 20 * M, x.id);
});

test('phone: every question the pages ask has an answer in the bridge', () => {
  const fs = require('fs'), path = require('path'), at = (...p) => path.join(__dirname, '..', ...p), /* the recitation test is not on the phone yet: phone.js hides it */ pc = new Set(['quit', 'breakNow', 'hearHave', 'hearGet', 'hearStart', 'hearSound', 'hearEnd', 'hearStop', 'hearWords', 'hearGap', 'hearJump']), bridge = fs.readFileSync(at('android/web/bridge.js'), 'utf8'), asked = new Set();
  for (const f of ['home', 'quran', 'test', 'pick', 'focus', 'owed', 'week']) for (const m of fs.readFileSync(at('src/ui', `${f}.js`), 'utf8').matchAll(/waqfa\.home\('(\w+)'/g)) asked.add(m[1]); for (const m of fs.readFileSync(at('android/web/phone.js'), 'utf8').matchAll(/waqfa\.home\('(\w+)'/g)) asked.add(m[1]);
  const lacks = [...asked].filter((n) => !new RegExp(`(^|[ ,{])(async )?${n}(:| ?\\()`, 'm').test(bridge)); assert.deepEqual(lacks.filter((n) => !pc.has(n)), []);
});
