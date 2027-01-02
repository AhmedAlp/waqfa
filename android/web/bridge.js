'use strict';
// The phone's version of src/main.js: keeps the records, answers the pages, and tells the phone what to call out and when.
// The app page and the lock page each have one. They share the file through the phone, which refuses a save that began from an older version.
require('./words');
const { Engine } = require('../../src/core/engine'), { PRAYERS, CITIES, METHODS, dateKey, dayTimes } = require('../../src/core/times');
const stats = require('../../src/core/stats'), days = require('../../src/core/days'), quran = require('../../src/core/quran'), focus = require('../../src/core/focus'), owed = require('../../src/core/owed'), moments = require('../../src/core/moments'), backup = require('../../src/core/backup'), todo = require('../../src/core/todo'), use = require('../../src/core/usage'), { Mushaf, COLOURS } = require('../../src/core/mushaf');
const base = require('../../src/core/defaults'), own = require('./defaults'), books = require('./books'), { read, sum, get, once } = require('./store'), { make, hhmm } = require('./plan'), ADHANS = require('./adhans.json');
const adhkar = require('../../src/content/adhkar.json'), dhikr = require('../../src/content/reminders.json'), verses = require('../../src/content/verses.json'), IFTAR = require('../../src/content/iftar.json'), VOICES = require('../../src/content/voices.json').dhikr;
const { S, lang } = globalThis.I18N, Scenes = globalThis.Scenes, Phone = globalThis.Phone, onLock = /lock\.html$/.test(location.pathname), preview = new URLSearchParams(location.search).get('preview') === '1';

const now = () => Date.now(), today = () => dateKey(new Date(now())), num = (v, lo, hi, d) => (Number.isFinite(+v) ? Math.min(hi, Math.max(lo, +v)) : d);
const system = Phone.system(), L = () => lang(data.settings.language || (S[system] ? system : 'en'));
const ears = {}, tell = (name, v) => (ears[name] || []).forEach((fn) => fn(v));
const label = (w) => L().prayer(w.name, w.friday && data.settings.fridayPrayer), span = (ms) => { const m = Math.max(0, Math.ceil(ms / 60000)); return L().dur(Math.floor(m / 60), m % 60); };
const fastingAt = (t) => owed.fasting(data, t, data.settings.hijriOffset, data.settings.ramadanMode);

// ---- records ----
let data, engine, rev = '', saved = '';
function take() {
  const t = Phone.load(), i = t.indexOf('\n'); rev = t.slice(0, i); saved = t.slice(i + 1); let d = {}; try { d = JSON.parse(saved); } catch {}
  const fresh = { ...structuredClone(base), ...structuredClone(own) };
  data = { settings: { ...fresh, ...d.settings }, state: d.state || {}, log: d.log || {}, quran: d.quran || {}, owed: d.owed || {}, todo: todo.cleanAll(d.todo), auth: d.auth || null, usageAuth: d.usageAuth || null };
  const s = data.settings; if (s.scene !== 'auto' && !Scenes.ALL.includes(s.scene)) s.scene = 'auto'; if (!METHODS.includes(s.method)) s.method = base.method; s.breakEnabled = false; s.fixedLocks = [];
  engine = new Engine(data); data.state = engine.state; engine.fasting = fastingAt;
}
// Answers given on a notification while no page was open.
function inbox() {
  let list = []; try { list = JSON.parse(Phone.inbox()); } catch {}
  for (const x of list) { const [d, p] = String(x.key).split(':'); if (PRAYERS.includes(p) && ['mosque', 'home'].includes(x.do) && engine.mark(d, p, x.do, x.at)) { const e = engine.prayerState(x.key); e.released = true; if (engine.state.session?.key === x.key) engine.state.session = null; } }
  return list.length;
}
const fresh = () => { if (Phone.rev() !== rev) take(); };
// Runs a change and saves it. When the other page has saved in between, it runs again on what is there now.
function change(fn) {
  for (let n = 0; n < 6; n++) {
    fresh(); const letters = inbox(), out = fn(), text = JSON.stringify(data); if (text === saved && !letters) return out;
    const r = Phone.save(text, rev, letters); if (r) { rev = r; saved = text; if (!onLock) publish(); return out; } take();
  }
  throw Error('not saved');
}
let soon = 0; const publish = () => { clearTimeout(soon); soon = setTimeout(sendPlan, 250); };
const voiceOf = (i) => { const v = VOICES[i]; return v && Phone.has(`${v.id}.mp3`) ? { file: `${v.id}.mp3`, from: v.from || 0, to: v.to || 0, gain: v.gain } : null; };
const clip = (i) => { const v = voiceOf(i); return v && { src: `own/${v.file}`, from: v.from, to: v.to, gain: v.gain }; };
async function sendPlan() {
  clearTimeout(soon); if (onLock || !data.settings.started) return; const L0 = L(), q = quran.status(data, now(), data.settings.quranEvery), m = await book();
  Phone.plan(JSON.stringify(make(data, now(), { L: L0, dhikr, voice: voiceOf, page: { s: surahOf(m, q.page), n: q.page } })));
}

// ---- what is read from the app's own files, when it is first needed ----
const json = {}; const file = (name) => (json[name] ??= fetch(`content/${name}.json`).then((r) => r.json()).catch((e) => { delete json[name]; throw e; }));
const book = () => file('quran'), surahOf = (b, page) => L().t('surah', { s: b.surahs[b.pages[page - 1][0][0] - 1][L().code] });
let finder; const quranFinder = () => (finder ??= Promise.all([book(), file('mushaf'), file('quran-search')]).then((x) => new Mushaf(...x)).catch((e) => { finder = null; throw e; }));
const meaning = () => { const c = L().code; return c === 'ar' ? null : file(`quran-${c}`); };
const verseView = (m, n, tr) => { const [s, a] = m.keys[n]; return { n, s, a, page: m.page[n], juz: m.juz(n), ar: m.text(n), tr: tr?.[n], count: m.book.surahs[s - 1].count, sajda: m.mushaf.sajda.includes(n) }; };

// ---- recordings: the azkar and the adhan are files of the phone itself, because it plays them while the app is closed ----
const b64 = (b) => { let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s); };
const voices = { ready: VOICES.every((v) => Phone.has(`${v.id}.mp3`)), failed: false }, adhanState = { busy: '', failed: '' };
let again = 0;
async function getVoices() {
  if (voices.ready || voices.busy) return; voices.busy = true; voices.failed = false; clearTimeout(again);
  for (const v of VOICES) if (!Phone.has(`${v.id}.mp3`)) try { const b = await get(v.url, 30000); if ((await sum(b)) !== v.sha256) throw Error(v.id); Phone.keep(`${v.id}.mp3`, b64(b)); } catch { voices.failed = true; }
  voices.busy = false; voices.ready = VOICES.every((v) => Phone.has(`${v.id}.mp3`)); if (!voices.ready) again = setTimeout(getVoices, 5 * 60000); publish(); tell('changed', 'voices');
}
const needVoices = () => { const s = data.settings; if (s.started && ((s.remindSound && s.remindVoice) || (s.phoneLock && s.calmMinutes))) getVoices(); };
const getAdhan = (id) => { const a = ADHANS.find((x) => x.id === id); if (!a) return false; const f = `adhan-${id}.mp3`; if (Phone.has(f)) return true;
  adhanState.busy = id; adhanState.failed = ''; return once(f, async () => { const b = await get(a.url, 120000); if ((await sum(b)) !== a.sha256) throw Error(a.url); if (!Phone.keep(f, b64(b))) throw Error(f); return true; }).then((ok) => { if (adhanState.busy === id) adhanState.busy = ''; if (!ok) adhanState.failed = id; else publish(); tell('adhan'); return !!ok; }); };
const chosenAdhan = () => ADHANS.find((a) => `adhan-${a.id}.mp3` === data.settings.adhanFile);

// ---- views ----
const skyTimes = () => Object.fromEntries(Object.entries(dayTimes(new Date(now()), data.settings)).map(([k, t]) => [k, +t]));
const ownUrl = () => (data.settings.wallOwn && Phone.has(data.settings.wallOwn) ? `own/${data.settings.wallOwn}` : '');
const lockScene = () => { const n = Scenes.pickLock(data.settings.scene, engine.current(now())?.name, now()); return n === 'own' && !ownUrl() ? 'kaaba' : n; };
const monthView = (ym) => { const t = now(), times = skyTimes(); return stats.month(data.log, ym, today(), PRAYERS.filter((p) => times[p] <= t)); };
const loud = (v) => (data.settings.muted || Phone.quiet() ? 0 : v);
function fastLine(t, at) {
  const T = L().t, on = fastingAt(t); if (on && t >= at.fajr && t < at.maghrib) return T('iftarIn', { t: span(at.maghrib - t) }); if (on && t < at.fajr) return T('suhoorIn', { t: span(at.fajr - t) });
  const d = new Date(t), next = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 12); return t >= at.maghrib && data.settings.ramadanMode && days.hijri(+next, data.settings.hijriOffset).m === 9 ? T('suhoorIn', { t: span(dayTimes(next, data.settings).fajr - t) }) : '';
}
const daysView = () => ({ ahead: days.ahead(now(), data.settings.hijriOffset), fast: days.fast(now(), data.settings.hijriOffset) });
const panel = () => ({ hijri: data.settings.hijriOffset, clock: false, note: null, times: null, azkar: null, month: { ...monthView(today().slice(0, 7)), streak: stats.streak(data.log, today()) }, days: daysView() });
const words = () => { const c = L().code; return dhikr.map((x, k) => ({ voice: clip(k), ar: x.ar, text: c === 'ar' ? '' : x[c], ref: { ar: x.refAr, tr: x.refTr, en: x.ref }[c] })); };
const focusFit = () => focus.fit(now(), engine.next(now()), data.settings.focusMinutes, data.settings);
const allowed = () => { try { return JSON.parse(Phone.allowed()); } catch { return {}; } };

function clean(s) {
  const o = structuredClone(data.settings), range = { warnMinutes: [0, 60], prayMinutes: [1, 60], fridayMinutes: [5, 120], fridayTravel: [0, 60], quranEvery: [0, 10], snoozeMinutes: [1, 30], maxSnoozes: [0, 5], passwordDelaySeconds: [0, 60], remindEvery: [15, 240], volume: [0, 100], calmMinutes: [0, 5], usageNudge: [0, 240], usageTotal: [0, 1440], hijriOffset: [-2, 2], lat: [-65, 65], lon: [-180, 180] };
  for (const k in range) if (k in s) o[k] = num(s[k], ...range[k], o[k]);
  for (const k of ['hanafiAsr', 'fridayPrayer', 'ramadanMode', 'fastRemind', 'kahf', 'weekly', 'adhkarAfter', 'dhikr', 'remindSound', 'remindVoice', 'sceneSound', 'sound', 'phoneLock', 'countdown', 'adhanLoud', 'adhkarRemind', 'quranRemind', 'usageWarn']) if (k in s) o[k] = !!s[k];
  if (s.usageLimits) o.usageLimits = use.limits(s.usageLimits);
  if (s.scene === 'auto' || Scenes.ALL.includes(s.scene)) o.scene = s.scene; if (s.city === 'Custom' || CITIES[s.city]) o.city = s.city; if (S[s.language]) o.language = s.language; if (METHODS.includes(s.method)) o.method = s.method;
  for (const k of ['adhanFile', 'adhanFajr']) if (s[k] === '' || /^adhan(fajr)?-[a-z0-9]{1,30}\.(mp3|audio)$/.test(s[k])) o[k] = s[k]; for (const k of ['adhanName', 'adhanFajrName']) if (typeof s[k] === 'string') o[k] = s[k].slice(0, 120);
  for (const p of PRAYERS) { for (const k of ['lockPrayers', 'adhanOn']) if (s[k] && p in s[k]) o[k][p] = !!s[k][p]; if (s.offsets && p in s.offsets) o.offsets[p] = num(s.offsets[p], -30, 30, 0); }
  return o;
}
const passwordOk = (t) => !!data.auth && (Phone.check(String(t), data.auth.password) || Phone.check(String(t).trim().toUpperCase(), data.auth.recovery));
// Phone time has a password of its own. Nothing is counted less while it is shut, only the pages get no answer.
let opened = false;
const shut = () => (fresh(), !!data.usageAuth && !opened), USE = ['usageWarn', 'usageNudge', 'usageTotal', 'usageLimits'], sealed = (s) => (shut() ? Object.fromEntries(Object.entries(s).filter(([k]) => !USE.includes(k))) : s);
const newAuth = (password) => { if (typeof password !== 'string' || password.length < 4) return null; const code = [...crypto.getRandomValues(new Uint8Array(6))].map((x) => x.toString(16).padStart(2, '0')).join('').toUpperCase().match(/.{4}/g).join('-'); return { code, auth: { password: Phone.hash(password), recovery: Phone.hash(code) } }; };
const free = (p) => !data.auth || !data.settings.phoneLock || passwordOk(p); // without the lock there is nothing a password would protect

// With the lock on, only what makes the lock weaker needs the password.
const guarded = (s) => { const o = data.settings, n = clean(s); return ['snoozeMinutes', 'maxSnoozes', 'passwordDelaySeconds', 'prayMinutes', 'fridayMinutes', 'phoneLock', 'lockPrayers'].some((k) => JSON.stringify(o[k]) !== JSON.stringify(n[k])); };

// ---- answers from the phone ----
const waiting = {}; const answer = (what, fn) => new Promise((yes) => { waiting[what]?.(null); waiting[what] = yes; fn(); });
const settle = (what, v) => { const f = waiting[what]; delete waiting[what]; f?.(v); };
let full = false, reciting = false;
globalThis.phoneEvent = (what, value) => {
  if (what === 'pause') { opened = false; hear.cold(); }
  if (what === 'place') return settle('place', value ? value.split(',').map(Number) : null);
  if (what === 'picked') { const i = value.indexOf('\n'); return settle(value.slice(0, i), value.slice(i + 1)); }
  if (what === 'changed' || what === 'resume') { if (data.settings.started) { change(() => {}); publish(); if (what === 'resume') { needVoices(); if (chosenAdhan()) getAdhan(chosenAdhan().id); } } return tell('changed', what); }
  if (what === 'update') return tell('changed', 'update'); if (what === 'tab') return tell('ask', `tab:${value}`); if (what === 'recite') return tell('hush', { stop: true }); tell(what, value);
};

const hear = require('./hear')((type, v) => { if (type === 'end' || type === 'failed') Phone.awake(false); tell('hear', { type, v }); });
const home = {
  calling: () => !!Phone.calling?.(),
  hushAdhan: () => Phone.hushAdhan?.(),
  info() {
    const t = now(); if (engine.state.focus && t >= engine.state.focus.until) change(() => engine.endFocus(now())); const s = data.settings, at = skyTimes(), cur = engine.current(t), next = engine.next(t), phone = { ...allowed(), locked: !!data.auth && s.phoneLock, pw: !!data.auth, adhans: ADHANS.map((a) => ({ id: a.id, name: a[L().code], file: `adhan-${a.id}.mp3`, here: Phone.has(`adhan-${a.id}.mp3`) })), adhan: { ...adhanState }, place: s.city === 'Custom' };
    if (!s.started) return { setup: true, now: t, today: today(), times: at, lang: L().code, cities: Object.keys(CITIES), methods: METHODS, settings: s, phone, lockScene: lockScene() };
    return { muteKey: '', own: ownUrl(), voices, wall: { name: 'suleymaniye' }, scene: s.scene, lockScene: lockScene(), panel: panel(), update: JSON.parse(Phone.updates()), version: phone.version, lang: L().code, now: t, today: today(), settings: s, cities: Object.keys(CITIES), methods: METHODS, pausedUntil: engine.state.pausedUntil, phone,
      current: cur && { name: cur.name, date: cur.date, end: cur.end, title: label(cur) }, next: next && { name: next.name, title: label(next), start: next.start, at: hhmm(next.start) }, times: Object.fromEntries(Object.entries(at).map(([k, v]) => [k, { at: hhmm(v), ms: v }])),
      fast: { line: fastLine(t, at), today: data.log[today()]?.fast || '', ramadan: days.hijri(t, s.hijriOffset).m === 9, why: days.fast(t, s.hijriOffset).today, on: fastingAt(t) }, every: 0, work: 0, held: false, heldBy: '',
      focus: { on: engine.state.focus, fit: focusFit(), plan: focus.plan(engine.state.focus ? engine.state.focus.until : t, s, s.focusMinutes, !!engine.state.focus), today: data.log[today()]?.focus || 0 }, todo: todo.day(data, t), days: daysView() };
  },
  log: () => data.log,
  setup: (s) => change(() => { Object.assign(data.settings, clean(s), { started: true }); engine.state.activeFrom = now(); return true; }) && (home.wake(), true),
  wake() { needVoices(); const a = chosenAdhan(); if (a) getAdhan(a.id); publish(); },
  place: () => answer('place', () => Phone.ask('place')),
  allow: (what) => Phone.ask(what),
  settings: (password, s) => { fresh(); if (guarded(s) && !free(password)) return 'password'; change(() => { const was = data.settings.phoneLock; Object.assign(data.settings, clean(sealed(s))); if (!data.auth) data.settings.phoneLock = false; if (was && !data.settings.phoneLock) { engine.state.session = null; engine.state.pausedUntil = 0; } if (data.settings.phoneLock && !was) engine.state.activeFrom = now(); engine.state.warned = {}; }); home.wake(); return true; },
  // The lock is switched on with a new password. The code that opens it without one is shown once. The password stays when only the notification is chosen, so going back takes one tap.
  lockOn: (password) => { fresh(); const made = data.auth && data.settings.phoneLock ? null : newAuth(password); if (!made) return null; const { code, auth } = made; change(() => { data.auth = auth; data.settings.phoneLock = true; engine.state.activeFrom = now(); }); home.wake(); return code; },
  password: (old, next) => { fresh(); if (!passwordOk(old) || typeof next !== 'string' || next.length < 4) return false; const h = Phone.hash(next); change(() => { data.auth.password = h; }); return true; },
  pause: (password, hours) => { fresh(); if (!free(password)) return false; const t = new Date(now()); change(() => { engine.state.pausedUntil = hours === 'today' ? +new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1) : Math.max(0, +t + Math.min(24, +hours || 0) * 3600000); }); return true; },
  preview: () => { location.href = 'lock.html?main=1&preview=1'; }, play: (n) => { location.href = `show.html?n=${n}`; },
  scene: (n) => change(() => { if (n === 'auto' || (n === 'own' ? ownUrl() : Scenes.ALL.includes(n))) data.settings.scene = n; return data.settings.scene; }),
  async ownPhoto() { const r = await answer('photo', () => Phone.pick('photo')), f = r && r !== '!' && r.split('\n')[0]; if (!f) return false; change(() => { data.settings.wallOwn = f; data.settings.scene = 'own'; }); return true; },
  async adhanPick(which) { const k = which === 'fajr' ? 'adhanFajr' : 'adhanFile', r = await answer(k === 'adhanFajr' ? 'adhanfajr' : 'adhan', () => Phone.pick(k === 'adhanFajr' ? 'adhanfajr' : 'adhan')), [f, name] = (r && r !== '!' ? r : '').split('\n'); return f ? { file: f, name: name || f } : null; },
  adhanGet: (id) => getAdhan(id), adhanUrl: (f) => (Phone.has(f) ? `own/${f}` : ''),
  async tryAdhan() { await sendPlan(); Phone.tryCall('adhan'); }, async remind() { await sendPlan(); Phone.tryCall('dhikr'); return null; },
  mute: () => change(() => (data.settings.muted = !data.settings.muted)),
  mark: (d, p, s) => change(() => { const ok = typeof d === 'string' && PRAYERS.includes(p) && engine.mark(d, p, s, now()); if (ok && s) { engine.prayerState(`${d}:${p}`).released = true; if (engine.state.session?.key === `${d}:${p}`) engine.state.session = null; } return ok; }),
  markAll: (d, place) => change(() => { if (typeof d === 'string') for (const p of PRAYERS) if (!data.log[d]?.prayers[p]?.status) engine.mark(d, p, ['mosque', 'home'].includes(place) ? place : 'prayed', now()); }),
  theme: (v) => ['system', 'light', 'dark'].includes(v) && change(() => { data.settings.theme = v; return true; }),
  language: (l) => !!S[l] && change(() => { data.settings.language = l; return true; }),
  stats: (ym) => (/^\d{4}-\d\d$/.test(ym) ? { months: [5, 4, 3, 2, 1, 0].map((n) => monthView(stats.back(ym, n))), streak: stats.streak(data.log, today()) } : null),
  week(n) { if (!Number.isInteger(n) || n < 0 || n > 520) return null; const t = now(), times = skyTimes(), due = PRAYERS.filter((p) => times[p] <= t), from = stats.next(stats.monday(today()), -7 * n); return { now: stats.week(data.log, from, today(), due), before: stats.week(data.log, stats.next(from, -7), today(), due) }; },
  async backup() { const r = await answer('saved', () => Phone.saveAs(`waqfa-backup-${today()}.json`, backup.pack(data, Phone.version?.() || '', now()))); return r ? { ok: r === 'ok', file: `waqfa-backup-${today()}.json` } : null; },
  async backupPick() { const r = await answer('backup', () => Phone.pick('backup')); if (!r) return null; chosen = backup.read(r); return chosen ? { ok: true, days: chosen.days, saved: chosen.saved } : { ok: false }; },
  backupUse(password) { if (!chosen || !free(password)) return false; const b = chosen; chosen = null; change(() => { const lock = data.settings.phoneLock; for (const k of ['adhanFile', 'adhanFajr', 'adhanName', 'adhanFajrName']) delete b.settings[k]; Object.assign(data.settings, clean(sealed(b.settings)), { phoneLock: lock, muted: !!b.settings.muted }); data.log = engine.log = b.log; data.quran = b.quran; data.owed = b.owed; data.todo = todo.cleanAll(b.todo); }); home.wake(); return true; },
  adhkar: () => adhkar, adhkarDone: (set) => change(() => { if (['morning', 'evening'].includes(set)) engine.adhkarDone(today(), set); }),
  // ---- to do ----
  todoPut: (x) => change(() => todo.put(data, x, now())), todoDone: (id, on) => change(() => todo.done(data, id, !!on, now())), todoRemove: (id) => change(() => todo.remove(data, id)), todoAll: () => todo.list(data),
  todoLater: (id) => change(() => todo.put(data, { id, date: todo.plus(today(), 1) }, now())),
  // ---- Quran ----
  async quran(page) {
    const b = await book(), c = L().code, tr = await meaning(), q = quran.status(data, now(), data.settings.quranEvery), n = Number.isInteger(page) && page >= 1 && page <= quran.PAGES ? page : q.page, cum = []; let k = 0; for (const s of b.surahs) { cum.push(k); k += s.count; }
    return { ...q, read: quran.marked(data, now()), shown: n, kahf: data.settings.kahf && new Date(now()).getDay() === 5 ? { next: moments.kahfLeft(data, now()), read: (data.log[today()]?.kahf || []).length } : null, bas: b.pages[0][0][2], juz: b.juz[n - 1], every: data.settings.quranEvery, surahs: b.surahs.map((s) => ({ name: s[c], ar: s.ar, page: s.page })), ayahs: b.pages[n - 1].map(([s, a, ar]) => ({ s, a, ar, tr: tr?.[cum[s - 1] + a - 1] })) };
  },
  async mushaf(list) { const m = await quranFinder(); return (Array.isArray(list) ? list : []).filter((p) => Number.isInteger(p) && p >= 1 && p <= quran.PAGES).slice(0, 2).map((p) => { const from = m.page.indexOf(p); return { page: p, font: m.mushaf.font[p - 1], lines: m.mushaf.pages[p - 1], widths: m.mushaf.widths[p - 1], juz: m.book.juz[p - 1], hizb: m.mushaf.hizb.findLastIndex((x) => x <= from) + 1, quarters: m.mushaf.hizb.flatMap((n, i) => (m.page[n] === p ? [[n, i]] : [])), sajda: m.mushaf.sajda.filter((n) => m.page[n] === p), from, to: m.page.lastIndexOf(p) }; }); },
  async mushafFont(n, inks) { const b = await books.font(n); return b && Array.isArray(inks) && inks.every((c) => c === null || /^#[0-9a-f]{6}$/.test(c)) ? require('../../src/core/palette').tint(b, inks) : b; },
  mushafAll(colour) { if (filling === !!colour) return; filling = !!colour; books.all((p) => tell('mushaf', p), filling).finally(() => { if (filling === !!colour) filling = null; }); },
  async mushafIndex(colour) { const m = await quranFinder(), c = L().code; await (looked ??= books.look()); return { surahs: m.book.surahs.map((s, i) => ({ name: s[c], ar: s.ar, page: s.page, count: s.count, first: m.first[i] })), juz: m.mushaf.juz.map((n) => ({ n, page: m.page[n], s: m.keys[n][0], a: m.keys[n][1] })), reciters: books.reciters.map((r) => ({ id: r.id, name: r[c], ar: r.ar, at: r.at, style: r.style, photo: r.photo, basmala: r.basmala })), tafsir: books.TAFSIR, fonts: books.progress(colour), tajweed: { first: books.tajweed.first, skip: books.tajweed.skip, lack: books.tajweed.lack, widths: books.tajweed.widths } }; },
  async verse(n) { const m = await quranFinder(); return m.ok(n) ? verseView(m, n, await meaning()) : null; },
  async verseCopy(n) { const m = await quranFinder(); if (!m.ok(n)) return false; const v = verseView(m, n, await meaning()), s = m.book.surahs[v.s - 1]; Phone.copy([v.ar, v.tr, `${L().code === 'ar' ? s.ar : s[L().code]} ${v.s}:${v.a}`].filter(Boolean).join('\n')); return true; },
  async tafsir(n, id) { const m = await quranFinder(); if (!m.ok(n)) return null; const v = verseView(m, n); return books.tafsir(v.s, v.a, v.count, id); },
  async recite(n, id) { const m = await quranFinder(); return m.ok(n) ? books.recite(n, id, m.keys[n], m.book.surahs[m.keys[n][0] - 1].count) : null; },
  // The recitation from memory. The screen stays on while the microphone is open, and nothing that is heard is kept or sent.
  hearHave: () => hear.have(),
  hearGet: () => hear.get(),
  async hearStart(from, to, hint) { const m = await quranFinder(); if (!m.ok(from) || !m.ok(to) || from > to || to - from > 400 || (hint != null && !m.ok(hint)) || Phone.quiet()) return false; const on = await hear.start(from, to, hint); if (on) Phone.awake(true); return on; },
  hearSound: (x) => { hear.sound(x); },
  async hearWords(n, x, basmala) { return (await quranFinder()).ok(n) && x.length <= 16000 * 600 ? hear.words(n, x, !!basmala) : null; },
  hearGap: () => { hear.go(); },
  hearJump: (n) => { hear.jump(n); },
  hearEnd: () => { hear.end(); },
  hearWarm: () => { hear.warm(); },
  hearStop: () => { hear.stop(); Phone.awake(false); },
  reciting(on) { reciting = !!on; Phone.reciting(reciting, L().t('reciteN'), L().t('stopNow')); return reciting; },
  async quranFind(q) { if (typeof q !== 'string') return null; const m = await quranFinder(), tr = await meaning(), r = m.find(q, tr); return { go: m.go(q).map((x) => ({ ...x, key: m.keys[x.at] })), total: r.total, hits: r.hits.map((h) => ({ ...h, ...verseView(m, h.n, tr) })) }; },
  async quranMarks() { const m = await quranFinder(), tr = await meaning(), all = { ...data.quran.marks, ...data.quran.notes }; return Object.keys(all).map((k) => { const n = m.at(...k.split(':').map(Number)); return n < 0 ? null : { ...verseView(m, n, tr), colour: data.quran.marks?.[k] || '', note: data.quran.notes?.[k] || '' }; }).filter(Boolean).sort((a, b) => a.n - b.n); },
  async quranMark(n, colour) { const m = await quranFinder(); if (!m.ok(n)) return false; const k = m.keys[n].join(':'); return change(() => { if (COLOURS.includes(colour)) kept('marks')[k] = colour; else delete kept('marks')[k]; return true; }); },
  pageMarks: () => Object.keys(data.quran.pages || {}).map(Number).sort((a, b) => a - b),
  pageMark: (p) => Number.isInteger(p) && p >= 1 && p <= quran.PAGES && change(() => { if (kept('pages')[p]) delete kept('pages')[p]; else kept('pages')[p] = 1; return !!data.quran.pages[p]; }),
  async quranNote(n, text) { const m = await quranFinder(); if (!m.ok(n) || typeof text !== 'string') return false; const k = m.keys[n].join(':'); return change(() => { if (text.trim()) kept('notes')[k] = text.slice(0, 2000); else delete kept('notes')[k]; return true; }); },
  fullScreen(on) { full = !!on; Phone.bars(!dark(), full); tell('changed', 'full'); }, isFull: () => full,
  quranRead: (page) => change(() => quran.read(data, engine, page, now())), quranDone: (page) => change(() => quran.mark(data, engine, page, now())), quranMove: (page) => change(() => quran.move(data, page)), quranEvery: (n) => { if (Number.isInteger(n) && n >= 0 && n <= 10) change(() => { data.settings.quranEvery = n; }); },
  // ---- make-up, fasts, focus ----
  owed: () => owed.view(data, now(), data.settings.hijriOffset), owedSet: (k, n) => change(() => owed.set(data, k, n)), owedDone: (k, n) => change(() => owed.pray(data, engine, k, n, now())),
  fast: (d, kind) => change(() => typeof d === 'string' && owed.fast(data, engine, d, kind, now(), data.settings.hijriOffset)),
  focusLen: (n) => { if ([25, 50, 90].includes(n)) change(() => { data.settings.focusMinutes = n; }); }, focusStart: () => change(() => !engine.state.focus && engine.startFocus(now(), focusFit())), focusStop: () => change(() => { engine.endFocus(now()); }),
  // The time on the phone. The numbers come from Android, the history is in a file of its own and never in a backup.
  usage(kind, back) {
    if (shut()) return { locked: true }; const lock = !!data.usageAuth, r = JSON.parse(Phone.usage()); if (!r.allowed) return { allowed: false, lock }; kind = use.SPAN[kind] ? kind : 'day'; back = Math.max(0, Math.min(400, Math.floor(+back) || 0)); const t = today(), dates = use.dates(kind, t, back), ago = Object.fromEntries(use.dates('month', t, 0).map((d, i, a) => [d, a.length - 1 - i]));
    return { allowed: true, lock, sitesOn: r.sites, names: r.names, dates, ago: dates.map((d) => ago[d] ?? Math.round((Date.parse(t) - Date.parse(d)) / 864e5)), first: use.first(r.days), each: Object.fromEntries(dates.map((d) => [d, use.total(r.days[d])])), change: use.change(r.days, kind, t, back), ...use.sum(r.days, dates) };
  },
  usageApp: (id) => shut() ? [] : use.line(JSON.parse(Phone.usage()).days || {}, today(), String(id)),
  usageForget: () => { if (shut()) return false; Phone.usageForget(); return true; },
  usageOpen: (password) => { fresh(); const a = data.usageAuth, w = String(password); return (opened = !a || Phone.check(w, a.password) || Phone.check(w.trim().toUpperCase(), a.recovery)); },
  usageShut: () => { opened = false; },
  usageLock: (password) => { if (shut()) return null; const made = newAuth(password); if (!made) return null; change(() => { data.usageAuth = made.auth; }); opened = true; return made.code; },
  usageUnlock: () => { if (shut()) return false; change(() => { data.usageAuth = null; }); return true; },
  update: () => Phone.update(), wall: () => data.settings,
};
let chosen = null, filling = null, looked = null; const kept = (field) => (data.quran[field] ??= {}), dark = () => matchMedia('(prefers-color-scheme: dark)').matches;

// ---- the lock page ----
let verse = null; const pick = (list) => list[Math.floor(Math.random() * list.length)], turn = Math.floor(Math.random() * dhikr.length);
// Opens the session of this prayer, as the clock of the PC does, and lets the phone go when it is over.
function beat() {
  const before = engine.state.session?.key; change(() => { engine.tick(now()); }); const x = engine.state.session;
  if (x) { verse ??= pick(verses.prayer); return true; }
  const w = engine.lockWindow(now()), key = before || w?.key || '', until = engine.state.prayers[key]?.until || 0; leave(key, until > now() ? until : 0); return false;
}
let left = false; function leave(key, until) { if (left) return; left = true; Phone.open?.(key, String(until)); }
function lockView() {
  if (preview) { const n = engine.next(now()), s = data.settings; return { ...common(), preview: true, kind: 'prayer', key: 'preview', name: n.name, title: label(n), stage: 'ask', start: n.start, now: n.start, endsAt: hhmm(n.end), verse: verses.prayer[0], snoozesLeft: s.maxSnoozes, snoozeMinutes: s.snoozeMinutes, passwordDelay: 0, blocked: false, can: { goPray: true, snooze: s.maxSnoozes > 0 } }; }
  if (left || !beat()) return null; const v = engine.view(now()), iftar = v.name === 'maghrib' && fastingAt(now());
  return { ...common(), ...v, now: now(), fasting: false, iftar, note: engine.state.note, adhkar: v.stage === 'adhkar' ? adhkar.after : null, title: label(v), verse: iftar ? IFTAR : verse, ...(iftar ? { calm: 0 } : {}), endsAt: hhmm(v.end) };
}
const common = () => { const s = data.settings, hear = Phone.sounding?.() ? 0 : loud(s.volume); return { times: skyTimes(), lang: L().code, scene: lockScene(), own: ownUrl(), panel: null, calm: s.calmMinutes, azkar: dhikr.map((_, i) => { const k = (i + turn) % dhikr.length; return { ...dhikr[k], voice: clip(k) }; }), sceneSound: s.sceneSound, sound: s.sound, volume: hear, adhan: '', sounding: !!Phone.sounding?.() }; };
const lock = {
  view: lockView,
  prayed: (place) => act(() => engine.prayed(now(), place)), endAdhkar: (done) => act(() => engine.endAdhkar(now(), !!done)),
  password: (t) => { fresh(); return passwordOk(t) && act(() => engine.openWithPassword(now())); },
  note: (t) => change(() => { engine.state.note = String(t).slice(0, 300); }),
};
for (const a of ['goPray', 'notYet', 'snooze']) lock[a] = () => act(() => engine[a](now()));
function act(fn) { Phone.hushAdhan?.(); const r = change(fn); const v = lockView(); if (v) tell('lock', v); return r; }

const show = { view: () => ({ name: new URLSearchParams(location.search).get('n') || 'kaaba', lang: L().code, now: now(), times: skyTimes(), volume: loud(data.settings.volume), next: (() => { const n = engine.next(now()); return n && L().t('nextAt', { p: label(n), at: hhmm(n.start) }); })(), words: words(), hear: voices.ready, nature: true, own: ownUrl() }), close: () => { location.href = 'home.html'; } };

take(); if (!preview) change(() => {});
const loaded = new Promise((r) => (document.readyState === 'loading' ? addEventListener('DOMContentLoaded', r, { once: true }) : r()));
const call = (all) => async (name, ...a) => { await loaded; if (!Object.hasOwn(all, name)) return undefined; fresh(); return all[name](...a); };
globalThis.waqfa = { home: call(home), lock: preview ? async (name) => { await loaded; if (name === 'view') return lockView(); location.href = 'home.html'; return true; } : call(lock), show: call(show), card: async () => null, wall: async () => null, note: async () => null, on: (name, fn) => { (ears[name] ??= []).push(fn); } };
if (onLock && !preview) setInterval(() => { if (!left && engine.state.session) { const s = engine.state.session.stage; if (beat() && engine.state.session.stage !== s) tell('lock', lockView()); } }, 1000);
if (!onLock && data.settings.started) loaded.then(() => home.wake());
