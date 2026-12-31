'use strict';
// Started by Windows as administrator to write or remove the blocking of adult sites: nothing else of the app may run then.
{ const x = process.argv.find((a) => a.startsWith('--shield=')); if (x) process.exit(require('./shield-admin').run(x)); }
const { app, BrowserWindow, Tray, Menu, globalShortcut, ipcMain, screen, powerMonitor, nativeImage, nativeTheme, dialog, clipboard } = require('electron');
const fs = require('fs'), path = require('path'), { pathToFileURL } = require('url');
const { Engine } = require('./core/engine');
const { PRAYERS, CITIES, METHODS, dateKey, dayTimes } = require('./core/times');
const wallpaper = require('./wallpaper'), updater = require('./updater'), voices = require('./voices'), meeting = require('./meeting'), audio = require('./audio'), { Listen } = require('./core/listen'), screenState = require('./fullscreen'), adhkar = require('./content/adhkar.json');
const stats = require('./core/stats'), days = require('./core/days'), quran = require('./core/quran'), focus = require('./core/focus'), owed = require('./core/owed'), moments = require('./core/moments'), backup = require('./core/backup'), { Mushaf, COLOURS } = require('./core/mushaf'), mushaf = require('./mushaf'), shield = require('./shield'), Shield = require('./core/shield'), blur = require('./blur'), defaults = require('./core/defaults'), pw = require('./core/password');
const verses = require('./content/verses.json'), dhikr = require('./content/reminders.json'), { S, lang } = require('./ui/i18n'), Scenes = require('./ui/scenes');

const dev = !app.isPackaged;
if (dev && process.env.WAQFA_DATA) app.setPath('userData', process.env.WAQFA_DATA);
if (!app.requestSingleInstanceLock()) app.quit();
app.setAppUserModelId('app.waqfa.desktop');
// The wallpaper is never the active window, so Chromium must not slow it down for that.
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion'); for (const s of ['disable-backgrounding-occluded-windows', 'disable-renderer-backgrounding', 'disable-background-timer-throttling']) app.commandLine.appendSwitch(s);

const fastingAt = (t) => owed.fasting(data, t, data.settings.hijriOffset, data.settings.ramadanMode);
let shift = dev && process.env.WAQFA_NOW ? process.env.WAQFA_NOW - Date.now() : 0; // tests move the clock with this; it stays 0 in the packaged app
const now = () => Date.now() + shift;
const L = () => lang(data.settings.language || (S[app.getLocale().slice(0, 2)] ? app.getLocale().slice(0, 2) : 'en'));
const cum = []; let book; // the Quran is read from disk only when it is needed
const quranBook = () => { if (!book) { book = require('./content/quran.json'); let n = 0; for (const s of book.surahs) { cum.push(n); n += s.count; } } return book; };
const surahOf = (page) => { const b = quranBook(); return L().t('surah', { s: b.surahs[b.pages[page - 1][0][0] - 1][L().code] }); };
const label = (w) => L().prayer(w.name, w.friday && data.settings.fridayPrayer);
const span = (ms) => { const m = Math.max(0, Math.ceil(ms / 60000)); return L().dur(Math.floor(m / 60), m % 60); };
const hhmm = (t) => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

// ---- storage: one JSON file on this PC ----
const file = () => path.join(app.getPath('userData'), 'waqfa.json');
let data, engine, saved = '';
function load() {
  let d = {};
  try { d = JSON.parse(fs.readFileSync(file(), 'utf8')); }
  catch (e) { if (e.code !== 'ENOENT') try { fs.renameSync(file(), `${file()}.broken-${Date.now()}`); } catch {} }
  data = { settings: { ...structuredClone(defaults), ...d.settings }, state: d.state || {}, log: d.log || {}, quran: d.quran || {}, owed: d.owed || {}, shield: { on: false, youtube: 'strict', offAt: 0, ...d.shield }, auth: d.auth || null };
  if (!['auto', 'mix'].includes(data.settings.wallScene) && !Scenes.WALLS.includes(data.settings.wallScene)) data.settings.wallScene = 'auto'; // some pictures of older versions are gone
  if (data.settings.scene !== 'auto' && !Scenes.ALL.includes(data.settings.scene)) data.settings.scene = 'auto'; if (!METHODS.includes(data.settings.method)) data.settings.method = defaults.method;
  nativeTheme.themeSource = ['light', 'dark'].includes(data.settings.theme) ? data.settings.theme : 'system';
  engine = new Engine(data); data.state = engine.state; engine.fasting = fastingAt;
}
function save() {
  const text = JSON.stringify(data); if (text === saved) return;
  fs.mkdirSync(path.dirname(file()), { recursive: true });
  fs.writeFileSync(file() + '.tmp', text); fs.renameSync(file() + '.tmp', file()); saved = text;
}
const passwordOk = (t) => !!data.auth && (pw.check(t, data.auth.password) || pw.check(String(t).trim().toUpperCase(), data.auth.recovery));

// ---- lock windows: one per monitor ----
let locks = [], lockKey = null, verse = null, failures = 0;
let builtFor = ''; const monitors = () => JSON.stringify(screen.getAllDisplays().map((d) => [d.id, d.bounds, d.scaleFactor]));
function openLocks() {
  stopReciting();
  builtFor = monitors();
  // Not 'resizable: false': Windows then limits the window to less than the screen, and the taskbar stays up.
  const main = screen.getPrimaryDisplay().id;
  locks = screen.getAllDisplays().map((d) => {
    const w = new BrowserWindow({ ...d.bounds, frame: false, thickFrame: false, movable: false, minimizable: false, closable: false, skipTaskbar: true,
      show: false, backgroundColor: '#0f2230', fullscreen: true, alwaysOnTop: true, webPreferences: { preload: path.join(__dirname, 'preload.js'), spellcheck: false } });
    w.isMain = d.id === main;
    w.setAlwaysOnTop(true, 'screen-saver');
    w.on('close', (e) => { if (locks.includes(w)) e.preventDefault(); });
    w.on('blur', () => setTimeout(() => { if (locks.length && !locks.some((l) => !l.isDestroyed() && l.isFocused())) locks.find((l) => l.isMain)?.focus(); }, 150));
    // A screen that cannot draw its buttons must never hold the PC.
    const failed = () => { if (locks.includes(w)) { failures++; closeLocks(); } };
    w.webContents.on('render-process-gone', failed);
    w.webContents.on('did-fail-load', failed);
    w.webContents.on('unresponsive', failed);
    w.once('ready-to-show', () => { w.show(); if (w.isMain) w.focus(); w.setAlwaysOnTop(true, 'screen-saver'); screenState.cover(w); raiseLocks(); });
    w.loadFile(path.join(__dirname, 'ui/lock.html'), { query: { main: w.isMain ? '1' : '0' } });
    return w;
  });
}
// The taskbar is an always-on-top window too, and can come back over a lock that is not the active window. The lock is moved
// only when something is wrong with it: moving it all the time made the taskbar blink. If a move does not help, the next ones come less often.
let signedOut = false; // Windows' own lock screen is up: leave it alone
let raises = 0, tries = 0, rest = 0;
function raiseLocks() {
  if (signedOut || !locks.length) { tries = rest = 0; return; }
  if (rest > 0) { rest--; return; }
  let moved = false;
  for (const w of locks) if (!w.isDestroyed() && w.isVisible() && screenState.flaw(w)) { screenState.cover(w); raises++; moved = true; }
  if (!moved) tries = 0; else if (++tries > 4) rest = 10; // 3 seconds
  const main = locks.find((l) => l.isMain && !l.isDestroyed() && l.isVisible()); if (main && (!screenState.toFront(main) || !locks.some((l) => !l.isDestroyed() && l.isFocused()))) main.focus();
}
function closeLocks() { const old = locks; locks = []; for (const w of old) if (!w.isDestroyed()) w.destroy(); }
const pick = (list) => list[Math.floor(Math.random() * list.length)];

const skyTimes = () => Object.fromEntries(Object.entries(dayTimes(new Date(now()), data.settings)).map(([k, t]) => [k, +t]));
const sceneNow = () => Scenes.pick(data.settings.scene, engine.current(now())?.name), lockScene = () => { const n = Scenes.pickLock(data.settings.scene, engine.current(now())?.name, now()); return n === 'own' && !ownUrl() ? 'kaaba' : n; };
// The azkar a lock opens with: another one first each time, so the same few are not always heard.
let calmFrom = 0;
const calm = () => ({ calm: data.settings.calmMinutes, azkar: dhikr.map((x, i) => ({ ...x, voice: voices.of('dhikr', i) })).map((_, i, l) => l[(i + calmFrom) % l.length]) });
const IFTAR = require('./content/iftar.json'); // said when the fast is broken
function lockView() {
  const v = engine.view(now()); if (!v) return null;
  const next = engine.next(now());
  const iftar = v.name === 'maghrib' && v.kind === 'prayer' && fastingAt(now());
  return { ...v, fasting: v.kind === 'break' && fastingAt(now()), iftar, note: engine.state.note, adhkar: v.stage === 'adhkar' ? adhkar.after : null, times: skyTimes(), lang: L().code, now: now(), title: v.kind === 'prayer' ? label(v) : v.label, verse: iftar ? IFTAR : verse, scene: lockScene(), own: ownUrl(), panel: panelView({ wallPanel: true, wallMonth: true, wallDays: true }), ...calm(), ...(iftar ? { calm: 0 } : {}), sceneSound: data.settings.sceneSound, sound: data.settings.sound, volume: loud(data.settings.volume), endsAt: v.end && hhmm(v.end),
    adhan: v.kind === 'prayer' && now() >= v.start - 5000 && data.settings.soundFile ? pathToFileURL(data.settings.soundFile).href : '',
    next: next && { name: label(next), at: hhmm(next.start) } };
}
// The note written on the lock screen, shown in the corner once the PC is really open again.
let noteWin;
const snoozing = () => { const w = engine.current(now()), p = w && engine.state.prayers[w.key]; return !!p && !p.released && p.until > now(); };
const BARE = { frame: false, resizable: false, minimizable: false, maximizable: false, skipTaskbar: true, alwaysOnTop: true, show: false, transparent: true, backgroundColor: '#00000000', hasShadow: false, webPreferences: { preload: path.join(__dirname, 'preload.js'), spellcheck: false, backgroundThrottling: false } };
function showNote() {
  if (noteWin && !noteWin.isDestroyed()) return;
  noteWin = new BrowserWindow({ ...BARE, width: 600, height: 160 }); noteWin.loadFile(path.join(__dirname, 'ui/note.html'));
}
// Bottom centre of the main screen, just above the taskbar. A card stands on top of the note when both are open.
function place(w, size, id) {
  const main = screen.getPrimaryDisplay(), d = screen.getAllDisplays().find((x) => x.id === id) || main, a = d.workArea, width = Math.ceil(Math.min(a.width, Math.max(200, size.w))), height = Math.ceil(Math.min(a.height, Math.max(80, size.h)));
  const floor = d.id === main.id && w !== noteWin && noteWin && !noteWin.isDestroyed() && noteWin.isVisible() ? noteWin.getBounds().y + 22 : a.y + a.height; // 22: the room for the shadow
  w.setBounds({ width, height, x: Math.round(a.x + (a.width - width) / 2), y: Math.max(a.y, floor - height) });
}
const sized = (z) => Number.isFinite(z?.w) && Number.isFinite(z?.h);
// ---- when to be quiet, and when not to show anything ----
// In a call a card comes without sound. Over a full-screen app or game the sound comes without the card.
let quranOn = false; // the Quran is being recited in the app: nothing speaks over it
const quiet = () => data.settings.muted || onCall || meetingOpen || quranOn, loud = (v) => (quiet() ? 0 : v), full = () => testFull ?? screenState.fullscreen();
// Another program is playing something: cards and the desktop stay silent. Only a prayer announced over a full-screen app keeps its sound, because its card cannot be seen.
const ears = new Listen(); let playing = false, testSound = null;
function listenAround(t) { const was = playing; playing = ears.hear(t, testSound ?? audio.others(() => app.getAppMetrics().map((m) => m.pid))); if (was !== playing) hush(); }
const cardLoud = (v, must) => (playing && !must ? 0 : loud(v));
// The monitor for a card, or null while the person watches something in full screen. Locks use full(), which is stricter.
const cardSpot = () => { const list = screen.getAllDisplays().map((d) => { const r = process.platform === 'win32' ? screen.dipToScreenRect(null, d.bounds) : d.bounds; return { id: d.id, primary: d.id === screen.getPrimaryDisplay().id, x: r.x, y: r.y, w: r.width, h: r.height }; }); return testFull ? null : testFull === false ? list.find((m) => m.primary) : screenState.spot(list); };
const MUTE_KEY = 'Ctrl+Alt+Shift+M'; let muteKey = false;
function setMuted(on) {
  data.settings.muted = !!on; save(); hush(); updateTray(); if (home && !home.isDestroyed()) home.webContents.send('changed', 'mute');
}
function hush() { const q = { quiet: !!quiet(), muted: data.settings.muted }; wallpaper.push(); for (const w of [show, preview, ...locks]) if (w && !w.isDestroyed()) w.webContents.send('hush', q); if (cardUp()) card.webContents.send('hush', { ...q, quiet: q.quiet || (playing && !cardView.must) }); if (onCall || meetingOpen) stopReciting(); }
function stopReciting() { if (!quranOn) return; quranOn = false; if (home && !home.isDestroyed()) home.webContents.send('hush', { stop: true }); }
function muteByKey() { setMuted(!data.settings.muted); if (!engine.state.session) openCard({ sound: 'remind', bell: true, title: L().t(data.settings.muted ? 'mutedT' : 'unmutedT'), text: L().t('muteHint', { k: MUTE_KEY }) }); }

// Every notification is this one small card: dhikr, prayer warnings and the end of a break. It never takes the keyboard.
let card, cardView, cardId, cardAt = 0, missed = [], line = []; // line: cards that wait for their turn, so none takes the place of another
const cardUp = () => !!card && !card.isDestroyed(), rank = (x) => (x.until ? 0 : x.v.ar ? 2 : 1); // a prayer first, dhikr last
const reciting = () => cardUp() && !!cardView?.voice && !!cardView.volume;
const closeCard = () => { const was = reciting(); if (card && !card.isDestroyed()) card.destroy(); card = null; if (was) wallpaper.push(); }; // the desktop may recite again
// Every notification sounds with a recited dhikr, never verses: about a prayer always the same one, otherwise a short one in turn.
const SHORT = ['dhikr-91', 'dhikr-96', 'dhikr-97', 'dhikr-98']; let shortTurn = 0;
const noticeVoice = (prayer) => voices.of('dhikr', voices.index(prayer ? 'dhikr-22' : SHORT[shortTurn++ % SHORT.length]));
function openCard(v, until = 0) {
  if (!v.small) engine.noticed();
  const item = { v, until }, same = (x) => (rank(x) === 1 ? x.v.title === v.title : rank(x) === rank(item));
  // A prayer warning is kept through a lock. Pressing 'Show one now' twice shows the next dhikr at once.
  if (engine.state.session ? until : cardUp() && !(rank(item) === 2 && cardView.ar)) { line = [...line.filter((x) => rank(x) !== rank(item) || !same(x)), item].sort((a, b) => rank(a) - rank(b)); return; }
  if (engine.state.session) return; closeCard();
  const at = cardSpot(), unseen = !at, s = data.settings, wall = s.wall ? Scenes.pickWall(s.wallScene, engine.current(now())?.name, now()) : Scenes.pickWall('auto', engine.current(now())?.name, now());
  if (unseen) { if (until || (rank(item) === 1 && !v.stay)) missed = [...missed.filter((x) => x.v.title !== v.title), { ...item, seenBy: now() + 30 * 60000 }].slice(-3); if (!cardLoud(v.volume ?? s.volume, until || v.prayer)) return; }
  const must = unseen && !!(until || v.prayer), volume = cardLoud(v.volume ?? s.volume, must), voice = !volume || !s.remindVoice || v.bell ? null : v.voice || (v.ar ? null : noticeVoice(until || v.prayer));
  cardView = { ...v, must, voice, unseen, muted: s.muted, lang: L().code, volume, pic: wall === 'own' && ownUrl() ? ownUrl() : `photos/small/${wall === 'own' ? 'kaaba' : wall}.jpg` };
  cardId = at?.id; cardAt = Date.now(); card = new BrowserWindow({ ...BARE, width: 740, height: 260 }); card.webContents.on('render-process-gone', () => setImmediate(closeCard)); card.setAlwaysOnTop(true, 'screen-saver'); card.loadFile(path.join(__dirname, 'ui/card.html'));
  if (reciting()) wallpaper.push(); // never two readings at once
}
// Every second: the next card in line, once the one before it has gone.
function nextCard(t) {
  if (engine.state.session) { line = line.filter((x) => x.until); return; }
  if (cardUp()) { if (Date.now() - cardAt > 180000) closeCard(); return; }
  if (missed.length && cardSpot()) { line = [...missed.map((x) => ({ ...x, v: { ...x.v, volume: 0 } })), ...line]; missed = []; } // the full-screen app has closed
  line = line.filter((x) => !x.until || x.until > t); missed = missed.filter((x) => (x.until || x.seenBy) > t);
  const x = line.shift(); if (x) openCard(x.v, x.until);
}
// Eyes, water, stretching: a card that asks for a few seconds at the desk.
let careTurn = 0;
function showCare(k) { const s = data.settings, T = L().t, list = T(k + 'L').split('|'); openCard({ small: true, sound: 'remind', volume: s.remindSound ? s.volume * 0.5 : 0, title: T(k + 'T'), text: list[careTurn++ % list.length], stay: 20000 }); }
function showCard(kind) {
  if (engine.state.session) return; const s = data.settings, c = L().code, t = L().t;
  if (kind === 'break') return tell(t('breakDoneT'), t('breakDoneL')), openCard({ sound: 'done', title: t('breakDoneT'), text: t('breakDoneL'), volume: s.remindSound ? s.volume : 0 });
  const i = engine.state.reminded++ % dhikr.length, x = dhikr[i];
  openCard({ small: true, sound: 'remind', voice: voices.of('dhikr', i), volume: s.remindSound ? s.volume : 0, ar: x.ar, text: c === 'ar' ? '' : x[c], ref: { ar: x.refAr, tr: x.refTr, en: x.ref }[c] });
}
// Once a prayer is recorded and the PC is open, the pages that go with it.
function askQuran() {
  const s = data.settings, q = quran.status(data, now(), s.quranEvery); if (!s.quranEvery || q.today >= q.goal) return;
  openCard({ sound: 'remind', title: L().t(s.quranEvery === 1 ? 'qAsk1' : 'qAskN', { n: s.quranEvery }), text: L().t('qAskL', { s: surahOf(q.page), n: q.page }), act: 'quran', actText: L().t('qNow') });
}
ipcMain.handle('card:act', (e) => { if (from(e, [card]) && cardView.act) { const a = cardView.act; setImmediate(closeCard); openHome('tab:' + a); } });
ipcMain.handle('card:view', (e) => (from(e, [card]) ? cardView : null));
ipcMain.handle('card:size', (e, z) => { if (!from(e, [card]) || !sized(z) || cardView.unseen) return; place(card, z, cardId); card.showInactive(); });
ipcMain.handle('card:mute', (e) => { if (from(e, [card])) setMuted(!data.settings.muted); });
ipcMain.handle('card:close', (e) => { if (from(e, [card])) setImmediate(closeCard); });
ipcMain.handle('card:settings', (e) => { if (from(e, [card])) { setImmediate(closeCard); openHome('reminders'); } });
// A background played full screen, with dhikr passing over it.
let show, showName = 'sky';
const closeShow = () => { if (show && !show.isDestroyed()) show.destroy(); show = null; wallpaper.push(); };
function openShow(name) {
  if (engine.state.session || !Scenes.ALL.includes(name)) return;
  showName = name; closeShow();
  show = new BrowserWindow({ ...screen.getDisplayMatching(home.getBounds()).bounds, fullscreen: true, frame: false, icon: icon(), backgroundColor: '#0b1230', webPreferences: { preload: path.join(__dirname, 'preload.js'), spellcheck: false } });
  show.loadFile(path.join(__dirname, 'ui/show.html')); show.on('closed', () => { show = null; wallpaper.push(); }); wallpaper.push(); needVoices();
}
// A dhikr, then a verse, until every verse has had its turn.
const words = () => { const c = L().code; return dhikr.map((x, k) => ({ voice: voices.of('dhikr', k), ar: x.ar, text: c === 'ar' ? '' : x[c], ref: { ar: x.refAr, tr: x.refTr, en: x.ref }[c] })); };
// The user's own picture is copied next to the settings, so moving the original does not break the wallpaper.
const ownFile = () => { const n = data.settings.wallOwn, f = n && path.join(app.getPath('userData'), path.basename(n)); return f && fs.existsSync(f) ? f : ''; }, ownUrl = () => (ownFile() ? pathToFileURL(ownFile()).href : '');
// The last notice also stays on the wallpaper for a while, for someone who was away from the screen.
let notice = null;
const tell = (title, text) => { notice = { title, text, until: now() + 15 * 60000 }; wallpaper.push(); };
// The widgets on the desktop and on the lock screen. 's' says which ones; the notice needs one of them to stand under.
const monthView = (ym) => { const t = now(), times = skyTimes(); return stats.month(data.log, ym, dateKey(new Date(t)), PRAYERS.filter((p) => times[p] <= t)); };
// 'Iftar in 2 h' while fasting, and in Ramadan 'Suhoor ends in 5 h' after it.
function fastLine(t, at = skyTimes()) {
  const T = L().t, today = fastingAt(t); if (today && t >= at.fajr && t < at.maghrib) return T('iftarIn', { t: span(at.maghrib - t) }); if (today && t < at.fajr) return T('suhoorIn', { t: span(at.fajr - t) });
  const d = new Date(t), next = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 12); return t >= at.maghrib && data.settings.ramadanMode && days.hijri(+next, data.settings.hijriOffset).m === 9 ? T('suhoorIn', { t: span(dayTimes(next, data.settings).fajr - t) }) : '';
}
function panelView(s = data.settings) {
  const t = now(), n = engine.next(t), cur = engine.current(t), at = skyTimes(), today = dateKey(new Date(t)), log = data.log[today] || {}, off = data.settings.hijriOffset; if (notice && t > notice.until) notice = null;
  if (!s.wallPanel && !s.wallMonth && !s.wallAzkar && !s.wallDays && !s.wallClock) return null;
  return { hijri: off, clock: !!s.wallClock, note: s === data.settings && notice && { title: notice.title, text: notice.text },
    times: s.wallPanel ? { fast: fastLine(t, at), next: n ? L().t('inTime', { p: label(n), t: span(n.start - t) }) : '', list: PRAYERS.map((p) => ({ name: L().prayer(p), at: hhmm(at[p]), kind: stats.kind(log.prayers?.[p]), state: cur?.name === p && at[p] <= t ? 'now' : at[p] < t ? 'past' : '' })) } : null,
    month: s.wallMonth ? { ...monthView(today.slice(0, 7)), streak: stats.streak(data.log, today) } : null, azkar: s.wallAzkar ? { morning: !!log.adhkar?.morning, evening: !!log.adhkar?.evening, after: log.adhkar?.after || 0 } : null,
    days: s.wallDays ? { ahead: days.ahead(t, off), fast: days.fast(t, off) } : null };
}
// The desktop recites no more often than the azkar cards come. A card that is read starts its quiet time again, so during work only the cards are heard.
const wallView = () => { const s = data.settings, free = s.wallSound && !quiet() && !playing && !engine.state.session && !show && !reciting(), wants = s.wallSound && s.wallPlay !== 'nature' && voices.state.ready; return { wants, hear: wants && free, gap: Math.max(s.wallGap, s.dhikr ? s.remindEvery : 0), voiceVolume: s.volume, name: Scenes.pickWall(s.wallScene, engine.current(now())?.name, now()), motion: s.wallMotion, sound: free && s.wallPlay !== 'voice', showWords: s.wallWords, words: words(), volume: s.volume * 0.7, lang: L().code, now: now(), times: skyTimes(), panel: panelView(), own: ownUrl() }; };
const needVoices = () => { if (data.settings.wallPlay !== 'nature' && ((data.settings.wall && data.settings.wallSound) || show)) voices.get(); if (data.settings.calmMinutes) voices.get(); if (data.settings.remindSound && data.settings.remindVoice) voices.get(); };
const WALL = ['wall', 'wallMotion', 'wallSound', 'wallWords', 'wallPanel', 'wallMonth', 'wallAzkar', 'wallDays', 'wallClock'];
function setWall(p) {
  const s = data.settings; for (const k of WALL) if (typeof p[k] === 'boolean') s[k] = p[k];
  if (['auto', 'mix'].includes(p.wallScene) || (Scenes.PHOTOS.includes(p.wallScene) || (p.wallScene === 'own' && ownUrl()))) s.wallScene = p.wallScene;
  if (['voice', 'nature', 'both'].includes(p.wallPlay)) s.wallPlay = p.wallPlay; if ([2, 5, 10, 15, 30, 60].includes(p.wallGap)) s.wallGap = p.wallGap;
  needVoices(); wallpaper.set(s.wall); updateTray(); save(); if (home && !home.isDestroyed()) home.webContents.send('changed', 'wall');
}
ipcMain.handle('wall:view', (e) => wallpaper.view(e.sender));
ipcMain.handle('show:view', (e) => {
  if (!from(e, [show])) return null; const n = engine.next(now()), c = L().code;
  return { name: showName, lang: c, now: now(), times: skyTimes(), volume: loud(data.settings.volume), next: n && L().t('nextAt', { p: label(n), at: hhmm(n.start) }),
    words: words(), hear: data.settings.wallPlay !== 'nature' && voices.state.ready, nature: data.settings.wallPlay !== 'voice', own: ownUrl() };
});
ipcMain.handle('show:close', (e) => { if (from(e, [show])) setImmediate(closeShow); });
function sync() {
  const x = engine.state.session, key = x ? x.key : null;
  if (key !== lockKey) {
    const [d, p] = (lockKey || '').split(':'), prayed = !x && data.log[d]?.prayers?.[p]?.status;
    closeLocks(); lockKey = key; failures = 0; if (prayed) setImmediate(askQuran);
    if (!x && engine.state.note && !engine.state.waitingBreak && !snoozing()) showNote();
    if (x) { closeCard(); closeShow(); }
    if (x && preview && !preview.isDestroyed()) preview.close();
    if (x) calmFrom += 3;
    if (x) verse = pick(x.kind === 'break' ? verses.break : verses.prayer);
  }
  if (x && !locks.length && failures < 3) openLocks();
  const v = lockView();
  if (v) for (const w of locks) if (!w.isDestroyed()) w.webContents.send('lock', v);
  if (home && !home.isDestroyed()) home.webContents.send('changed');
  wallpaper.push(); updateTray(); save();
}

// ---- the clock ----
let last = 0, onCall = false, meetingOpen = false, testIdle = null, testFull = null, testCall = null;
async function watchCalls() {
  const was = !!quiet(), a = testCall ?? (await meeting.busy()), b = testCall ?? (a || (await meeting.open())); // a test may have changed testCall meanwhile
  onCall = testCall ?? a; meetingOpen = testCall ?? b; if (was !== !!quiet()) hush(); setTimeout(watchCalls, 5000);
}
function beat() {
  if (!data.auth) return;
  const t = now(), gap = last ? t - last : 0; last = t; listenAround(Date.now());
  const idleMs = testIdle ?? powerMonitor.getSystemIdleTime() * 1000;
  const before = engine.state.session?.key + (engine.state.session?.stage || ''), wasBreak = engine.state.session?.kind === 'break';
  // A long gap means the PC slept, which counts as time away.
  const warnings = engine.tick(t, { busy: onCall, full, ...(gap > 60000 ? { idleMs: gap } : { activeMs: Math.max(0, gap), idleMs }) });
  if (wasBreak && !engine.state.session) showCard('break'); // before any dhikr of the same second
  for (const w of warnings) if (w.remind) showCard(); else if (w.care) showCare(w.care); else if (w.focusDone) notify(L().t('fDoneT', { t: L().dur(0, w.focusDone) }), L().t('fDoneL')); else if (w.soon) notify(w.focus ? L().t('fDoneT', { t: L().dur(0, w.focus) }) : L().t('soonT', { p: w.label || L().t('breakT') }), L().t(w.focus ? 'fWalkN' : 'soonL')); else if (w.held) notify(L().t('timeT', { p: label(w) }), w.full ? L().t('heldFull', { at: hhmm(w.end) }) : L().t('heldL'), 0, true); else if (w.name === 'maghrib' && fastingAt(t)) notify(L().t('iftarIn', { t: span(w.minutes * 60000) }), L().t('iftarL'), t + Math.max(1, w.minutes - 1) * 60000); else notify(L().t('warnT', { p: label(w), t: span(w.minutes * 60000) }), L().t(w.usual ? 'warnUsual' : 'warnL'), t + Math.max(1, w.minutes - 1) * 60000);
  if (!engine.state.session && t >= engine.state.pausedUntil && idleMs < 60000) for (const m of moments.due(data, t, fastingAt(t))) {
    const T = L().t; if (m.id === 'suhoor') notify(T('suhoorT', { t: span(m.until - t) }), T('suhoorL', { at: hhmm(m.until) }), m.until);
    else if (m.id === 'fast') notify(T('fTomorrow', { d: L().fast[m.kind] }), T('fastL', { at: hhmm(m.fajr) }));
    else if (m.id === 'week') { const w = m.week.sum; openCard({ sound: 'remind', title: T('weekT'), text: T(w.active ? 'weekL' : 'weekL0', { a: w.prayed, b: w.due, w: w.walks, h: L().dur(Math.floor(w.active / 60), w.active % 60) }), act: 'week', actText: T('weekGo') }); }
    else openCard({ sound: 'remind', title: T(m.id === 'kahf1' ? 'kahfT' : 'kahfT2'), text: T('kahfL'), act: 'kahf', actText: T('qNow') });
  }
  nextCard(t);
  if (before !== engine.state.session?.key + (engine.state.session?.stage || '') || t % 30000 < 1000) sync();
}
function notify(title, text, until, prayer) { tell(title, text); openCard({ sound: 'remind', title, text, prayer }, until); }

// ---- tray and main window ----
let tray, home, quitting = false;
const trayIcon = () => nativeImage.createFromPath(path.join(__dirname, 'ui/tray.png'));
const icon = () => nativeImage.createFromPath(path.join(__dirname, 'ui/icon.png'));
function updateTray() {
  if (!tray || !data.auth) return;
  const n = engine.next(now()); if (!n) return;
  const t = L().t, line = `${t('nextAt', { p: label(n), at: hhmm(n.start) })} (${span(n.start - now())})`;
  tray.setToolTip(line);
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: line, enabled: false }, { type: 'separator' },
    { label: t('openApp'), click: () => openHome() },
    ...(updater.state.status === 'ready' ? [{ label: t('updReady', { v: updater.state.version }), click: installUpdate }] : []),
    { label: t('breakNow'), click: breakNow }, engine.state.focus ? { label: t('fStop'), click: stopFocus } : { label: t('fStartN', { t: L().dur(0, focusFit() || data.settings.focusMinutes) }), enabled: !!focusFit(), click: startFocus },
    { label: t('wallOn'), type: 'checkbox', checked: data.settings.wall, click: () => setWall({ wall: !data.settings.wall }) },
    ...(data.settings.wall ? [{ label: t('wallSound'), type: 'checkbox', checked: data.settings.wallSound, click: () => setWall({ wallSound: !data.settings.wallSound }) }] : []), { type: 'separator' },
    { label: t('muteAll') + (muteKey ? `\t${MUTE_KEY}` : ''), type: 'checkbox', checked: data.settings.muted, click: () => setMuted(!data.settings.muted) },
    { label: t('pauseMenu'), click: () => openHome('pause') }, { type: 'separator' },
    { label: t('quitMenu'), click: () => openHome('quit') },
  ]));
}
function openHome(ask) {
  if (!home || home.isDestroyed()) {
    // Large, with some desktop around it; a small screen gives nearly all it has. The size the person gives it is kept for the next time.
    const area = screen.getPrimaryDisplay().workArea, kept = data.settings.homeSize, w = Math.round(Math.min(area.width - 24, kept?.w || Math.min(1760, Math.max(1200, area.width * 0.88)))), h = Math.round(Math.min(area.height - 1, kept?.h || Math.min(1100, Math.max(830, area.height * 0.92))));
    home = new BrowserWindow({ width: w, height: h, center: true, minWidth: 780, minHeight: 560, title: 'Waqfa', icon: icon(), autoHideMenuBar: true, backgroundColor: nativeTheme.shouldUseDarkColors ? '#0d1529' : '#ffffff', webPreferences: { preload: path.join(__dirname, 'preload.js'), spellcheck: false } });
    if (kept?.max) home.maximize(); const sized = () => { if (home.isDestroyed() || home.isMinimized() || home.isFullScreen()) return; const b = home.getNormalBounds(); data.settings.homeSize = { w: b.width, h: b.height, max: home.isMaximized() }; save(); }; for (const e of ['resized', 'maximize', 'unmaximize']) home.on(e, sized);
    home.on('closed', () => { quranOn = false; hear.stop(); }); for (const e of ['enter-full-screen', 'leave-full-screen']) home.on(e, () => home.webContents.send('changed', 'full'));
    home.loadFile(path.join(__dirname, 'ui/home.html'));
    if (ask) home.webContents.once('did-finish-load', () => home.webContents.send('ask', ask));
  } else { home.show(); home.focus(); if (ask) home.webContents.send('ask', ask); }
}

// ---- requests from the screens ----
const from = (e, wins) => wins.some((w) => w && !w.isDestroyed() && w.webContents === e.sender);
let preview; // a harmless copy of the lock screen: any button closes it
function previewView() {
  const n = engine.next(now()), s = data.settings;
  return { preview: true, kind: 'prayer', key: 'preview', name: n.name, title: label(n), stage: 'ask', start: n.start, now: n.start, endsAt: hhmm(n.end), times: skyTimes(), lang: L().code, verse: verses.prayer[0], scene: lockScene(), own: ownUrl(), panel: panelView({ wallPanel: true, wallMonth: true, wallDays: true }), ...calm(), sceneSound: s.sceneSound, sound: s.sound, volume: loud(s.volume), adhan: '', snoozesLeft: s.maxSnoozes, snoozeMinutes: s.snoozeMinutes, passwordDelay: 0, blocked: false, can: { goPray: true, snooze: s.maxSnoozes > 0 } };
}
const onLock = (name, fn) => ipcMain.handle('lock:' + name, (e, ...a) => {
  if (from(e, [preview])) { if (name === 'view') return previewView(); setImmediate(() => preview && !preview.isDestroyed() && preview.close()); return true; }
  if (!from(e, locks)) return; const r = fn(...a); sync(); return r; });
const onHome = (name, fn) => ipcMain.handle('home:' + name, (e, ...a) => (from(e, [home]) ? fn(...a) : undefined));
onLock('view', () => lockView());
for (const a of ['goPray', 'notYet', 'snooze']) onLock(a, () => engine[a](now()));
onLock('prayed', (place) => {
  const ok = engine.prayed(now(), place);
  if (ok && !engine.state.session) { const v = pick(dhikr), c = L().code, voice = voices.of('dhikr', dhikr.indexOf(v)); tell(L().t('welcome'), c === 'ar' ? v.ar : v[c]); openCard({ sound: 'remind', voice, title: L().t('welcome'), ar: v.ar, text: c === 'ar' ? '' : v[c], ref: { ar: v.refAr, tr: v.refTr, en: v.ref }[c] }); }
  return ok;
});
onLock('endAdhkar', (finished) => engine.endAdhkar(now(), !!finished));
ipcMain.handle('lock:note', (e, t) => { if (from(e, locks)) { engine.state.note = String(t).slice(0, 300); save(); } }); // no redraw while typing
ipcMain.handle('note:view', (e) => (from(e, [noteWin]) ? { text: engine.state.note, lang: L().code } : null));
ipcMain.handle('note:size', (e, z) => { if (from(e, [noteWin]) && sized(z)) { place(noteWin, z); noteWin.showInactive(); } });
ipcMain.handle('note:done', (e) => { if (from(e, [noteWin])) { engine.state.note = ''; save(); noteWin.close(); } });
onLock('password', (t) => passwordOk(t) && engine.openWithPassword(now()));

const sceneOk = (n) => n === 'auto' || Scenes.NAMES.includes(n) || Scenes.PHOTOS.includes(n) || (n === 'own' && !!ownUrl());
function clean(s) {
  const o = structuredClone(data.settings), num = (v, lo, hi, d) => (Number.isFinite(+v) ? Math.min(hi, Math.max(lo, +v)) : d);
  const range = { warnMinutes: [0, 60], prayMinutes: [1, 60], fridayMinutes: [5, 120], fridayTravel: [0, 60], careEvery: [15, 120], quranEvery: [0, 10], snoozeMinutes: [1, 30], maxSnoozes: [0, 5], passwordDelaySeconds: [0, 60], breakEvery: [15, 480], breakMinutes: [1, 60], remindEvery: [15, 240], volume: [0, 100], calmMinutes: [0, 5], hijriOffset: [-2, 2], lat: [-65, 65], lon: [-180, 180] };
  for (const k in range) if (k in s) o[k] = num(s[k], ...range[k], o[k]);
  for (const k of ['blur', 'blurHide', 'blurCover', 'blurVideo', 'hanafiAsr', 'fridayPrayer', 'ramadanMode', 'fastRemind', 'kahf', 'eyes', 'water', 'stretch', 'weekly', 'breakEnabled', 'adhkarAfter', 'waitForCalls', 'dhikr', 'remindSound', 'remindVoice', 'sceneSound', 'sound', 'startWithWindows']) if (k in s) o[k] = !!s[k];
  if (sceneOk(s.scene)) o.scene = s.scene;
  if (s.city === 'Custom' || CITIES[s.city]) o.city = s.city;
  if (['light', 'normal', 'strict'].includes(s.blurLevel)) o.blurLevel = s.blurLevel; if (typeof s.blurSkip === 'string') o.blurSkip = blur.sites(s.blurSkip).join(', ');
  if (S[s.language]) o.language = s.language;
  if (METHODS.includes(s.method)) o.method = s.method;
  for (const p of PRAYERS) { if (s.lockPrayers && p in s.lockPrayers) o.lockPrayers[p] = !!s.lockPrayers[p]; if (s.offsets && p in s.offsets) o.offsets[p] = num(s.offsets[p], -30, 30, 0); }
  if (Array.isArray(s.fixedLocks)) o.fixedLocks = s.fixedLocks.filter((f) => /^([01]\d|2[0-3]):[0-5]\d$/.test(f.time)).slice(0, 12).map((f) => ({ time: f.time, label: String(f.label || '').slice(0, 60), minutes: num(f.minutes, 1, 60, 10) }));
  if (s.soundFile === '') o.soundFile = '';
  return o;
}
// Never restarts over a lock. The lock state is saved, so a restart cannot be used to skip one either.
function installUpdate() { if (engine.state.session) return false; save(); return updater.install(); }
function startup() { if (app.isPackaged) app.setLoginItemSettings({ openAtLogin: data.settings.startWithWindows, args: ['--hidden'] }); }
function apply(s) {
  Object.assign(data.settings, s); engine.settings = data.settings;
  startup(); if (data.auth) { needVoices(); blur.set(data.settings); }
}
onHome('info', () => {
  if (!data.auth) return { setup: true, now: now(), times: skyTimes(), lang: L().code, cities: Object.keys(CITIES), settings: data.settings };
  const t = now(), cur = engine.current(t), next = engine.next(t), times = dayTimes(new Date(t), data.settings);
  return { muteKey: muteKey ? MUTE_KEY : '', own: ownUrl(), voices: voices.state, wall: { ...wallpaper.state, name: Scenes.pickWall(data.settings.wallScene, cur?.name, now()) }, scene: sceneNow(), lockScene: lockScene(), panel: panelView({ wallMonth: true, wallDays: true }), update: updater.state, version: app.getVersion(), lang: L().code, now: t, today: dateKey(new Date(t)), settings: data.settings, cities: Object.keys(CITIES), methods: METHODS, pausedUntil: engine.state.pausedUntil,
    current: cur && { name: cur.name, date: cur.date }, next: next && { name: next.name, title: label(next), start: next.start, at: hhmm(next.start) },
    times: Object.fromEntries(Object.entries(times).map(([k, v]) => [k, { at: hhmm(v), ms: +v }])), fast: { line: fastLine(t), today: data.log[dateKey(new Date(t))]?.fast || '', ramadan: days.hijri(t, data.settings.hijriOffset).m === 9, why: days.fast(t, data.settings.hijriOffset).today, on: fastingAt(t) }, every: engine.every(t), work: Math.floor(engine.state.workMs / 60000), focus: { on: engine.state.focus, fit: focusFit(), plan: focus.plan(engine.state.focus ? engine.state.focus.until : t, data.settings, data.settings.focusMinutes, !!engine.state.focus), today: data.log[dateKey(new Date(t))]?.focus || 0 }, held: !!engine.state.breakHeld && !engine.state.session && !engine.state.focus, heldBy: engine.state.breakHeld && full() ? screenState.app() : '' };
});
const breakNow = () => { if (!engine.state.session) { engine.startBreak(now(), { label: '', minutes: data.settings.breakMinutes, snoozes: 0 }); sync(); } };
onHome('breakNow', breakNow);
onHome('preview', () => {
  if (preview && !preview.isDestroyed()) return preview.focus();
  preview = new BrowserWindow({ fullscreen: true, frame: false, backgroundColor: '#0f2230', webPreferences: { preload: path.join(__dirname, 'preload.js'), spellcheck: false } });
  preview.webContents.on('before-input-event', (_, i) => { if (i.type === 'keyDown' && i.key === 'Escape') preview.close(); });
  preview.loadFile(path.join(__dirname, 'ui/lock.html'), { query: { main: '1' } });
});
onHome('scene', (n) => { if (sceneOk(n)) { data.settings.scene = n; save(); } return data.settings.scene; });
onHome('wall', (p) => { setWall(p || {}); return data.settings; });
onHome('ownPhoto', async () => {
  const r = await dialog.showOpenDialog(home, { properties: ['openFile'], filters: [{ name: L().t('s_own'), extensions: ['jpg', 'jpeg', 'png', 'webp', 'avif'] }] }), from = r.filePaths[0]; if (r.canceled || !from) return false;
  const old = ownFile(), name = `wallpaper-${Date.now()}${path.extname(from).toLowerCase()}`; try { fs.copyFileSync(from, path.join(app.getPath('userData'), name)); } catch { return false; }
  data.settings.wallOwn = name; if (old) fs.rmSync(old, { force: true }); setWall({ wall: true, wallScene: 'own' }); return true;
});
onHome('play', (n) => openShow(n));
onHome('remind', () => { showCard(); return cardUp() && cardView.unseen ? { by: screenState.hiddenBy() } : null; });
onHome('mute', () => { setMuted(!data.settings.muted); return data.settings.muted; });
onHome('markAll', (d, place) => { if (typeof d !== 'string') return; for (const p of PRAYERS) if (!data.log[d]?.prayers[p]?.status) engine.mark(d, p, ['mosque', 'home'].includes(place) ? place : 'prayed', now()); sync(); });
onHome('update', () => (updater.state.status === 'ready' ? installUpdate() : updater.check()));
onHome('theme', (v) => { if (!['system', 'light', 'dark'].includes(v)) return false; data.settings.theme = v; nativeTheme.themeSource = v; save(); return true; });
onHome('language', (l) => { if (!S[l]) return false; data.settings.language = l; if (data.auth) { sync(); shieldView(); } return true; });
onHome('log', () => data.log);
// The chosen month and the five before it.
onHome('stats', (ym) => { if (!/^\d{4}-\d\d$/.test(ym)) return null; return { months: [5, 4, 3, 2, 1, 0].map((n) => monthView(stats.back(ym, n))), streak: stats.streak(data.log, dateKey(new Date(now()))) }; });
// A week and the one before it. 'n' weeks back from this one.
onHome('week', (n) => {
  if (!Number.isInteger(n) || n < 0 || n > 520) return null; const t = now(), today = dateKey(new Date(t)), times = skyTimes(), due = PRAYERS.filter((p) => times[p] <= t), from = stats.next(stats.monday(today), -7 * n);
  return { now: stats.week(data.log, from, today, due), before: stats.week(data.log, stats.next(from, -7), today, due) };
});
// ---- blocking adult sites, for the whole PC (src/shield.js) ----
// Making it stricter is free. Switching it off takes the password, then a wait, and then a second click.
const handleOf = () => (home && !home.isDestroyed() && process.platform === 'win32' ? home.getNativeWindowHandle().readBigUInt64LE() : 0), stage = () => Shield.state(data.shield, now());
function shieldView() {
  const s = data.shield, up = shield.look(); if (up && !s.on) { s.on = true; s.youtube = up.youtube; save(); } // the settings were lost, the blocking was not
  if (s.offAt && stage() === 'on') { s.offAt = 0; save(); }
  blur.close(!!up, L().code); return { stage: stage(), up: !!up, old: shield.old(), youtube: s.youtube, offAt: s.offAt, sites: shield.sites(), wait: Shield.WAIT / 60000 };
}
async function shieldOn(level) {
  const why = await shield.on(level, handleOf()); if (!why || why === 'part') { Object.assign(data.shield, { on: true, youtube: level }); save(); } return { why, view: shieldView() };
}
onHome('shield', shieldView);
onHome('blur', () => blur.view());
onHome('blurCopy', (what) => { const x = { folder: blur.view().folder, chrome: 'chrome://extensions', edge: 'edge://extensions' }[what]; if (x) clipboard.writeText(x); return !!x; });
onHome('shieldOn', (level) => (Shield.LEVELS.includes(level) && (level === 'strict' || stage() === 'off') ? shieldOn(level) : null));
onHome('shieldEase', (password) => (passwordOk(password) ? shieldOn('moderate') : null));
onHome('shieldFix', () => (data.shield.on ? shieldOn(data.shield.youtube) : null));
onHome('shieldAsk', (password) => { if (!passwordOk(password) || stage() !== 'on') return false; data.shield.offAt = now() + Shield.WAIT; save(); return true; });
onHome('shieldKeep', () => { data.shield.offAt = 0; save(); return shieldView(); });
onHome('shieldOff', async () => {
  if (stage() !== 'open') return null; const why = await shield.off(handleOf()); if (!shield.look()) { Object.assign(data.shield, { on: false, offAt: 0 }); save(); } return { why, view: shieldView() };
});
// Another program, or an update of the list, can leave the PC without the full blocking. The app says so once each time it happens.
let shieldTold = '';
async function watchShield() {
  if (data.auth) { shieldView(); if (data.shield.on) { await shield.check(); const v = shieldView(), lack = !v.up ? 'gone' : v.old ? 'old' : ''; if (lack && lack !== shieldTold) openCard({ sound: 'remind', title: L().t(v.up ? 'shOldT' : 'shGoneT'), text: L().t(v.up ? 'shOldL' : 'shGoneL'), act: 'shield', actText: L().t('shOpen') }); shieldTold = lack; } }
  setTimeout(watchShield, 10 * 60000);
}
// ---- backup: chosen first, put in place only with the password ----
let chosen = null;
onHome('backup', async () => {
  const r = await dialog.showSaveDialog(home, { title: L().t('bkSave'), defaultPath: path.join(app.getPath('documents'), `waqfa-backup-${dateKey(new Date(now()))}.json`), filters: [{ name: 'Waqfa', extensions: ['json'] }] });
  if (r.canceled || !r.filePath) return null; try { fs.writeFileSync(r.filePath, backup.pack(data, app.getVersion(), now())); return { ok: true, file: path.basename(r.filePath) }; } catch { return { ok: false }; }
});
onHome('backupPick', async () => {
  chosen = null; const r = await dialog.showOpenDialog(home, { title: L().t('bkRestore'), properties: ['openFile'], filters: [{ name: 'Waqfa', extensions: ['json'] }] }); if (r.canceled || !r.filePaths[0]) return null;
  try { chosen = backup.read(fs.readFileSync(r.filePaths[0], 'utf8')); } catch {} return chosen ? { ok: true, days: chosen.days, saved: chosen.saved } : { ok: false };
});
onHome('backupUse', (password) => {
  if (!chosen || !passwordOk(password)) return false; const b = chosen; chosen = null;
  save(); try { fs.copyFileSync(file(), file() + '.before-restore'); } catch {}
  apply(clean(b.settings)); setWall(b.settings); data.settings.muted = !!b.settings.muted;
  data.log = engine.log = b.log; data.quran = b.quran; data.owed = b.owed; hush(); sync(); return true;
});
onHome('adhkar', () => adhkar);
onHome('quran', (page) => {
  const q = quran.status(data, now(), data.settings.quranEvery), b = quranBook(), n = Number.isInteger(page) && page >= 1 && page <= quran.PAGES ? page : q.page, c = L().code, tr = c === 'ar' ? null : require(`./content/quran-${c}.json`);
  return { ...q, read: quran.marked(data, now()), shown: n, kahf: data.settings.kahf && new Date(now()).getDay() === 5 ? { next: moments.kahfLeft(data, now()), read: (data.log[dateKey(new Date(now()))]?.kahf || []).length } : null, bas: b.pages[0][0][2], juz: b.juz[n - 1], every: data.settings.quranEvery, surahs: b.surahs.map((s) => ({ name: s[c], ar: s.ar, page: s.page })), ayahs: b.pages[n - 1].map(([s, a, ar]) => ({ s, a, ar, tr: tr?.[cum[s - 1] + a - 1] })) };
});
// ---- the mushaf ----
let finder; const quranFinder = () => (finder ??= new Mushaf(quranBook(), require('./content/mushaf.json'), require('./content/quran-search.json')));
const meaning = () => { const c = L().code; return c === 'ar' ? null : require(`./content/quran-${c}.json`); };
const verseView = (n) => { const m = quranFinder(), [s, a] = m.keys[n]; return { n, s, a, page: m.page[n], juz: m.juz(n), ar: m.text(n), tr: meaning()?.[n], count: m.book.surahs[s - 1].count, sajda: m.mushaf.sajda.includes(n) }; };
onHome('mushaf', (list) => { const m = quranFinder(); return (Array.isArray(list) ? list : []).filter((p) => Number.isInteger(p) && p >= 1 && p <= quran.PAGES).slice(0, 2).map((p) => { const from = m.page.indexOf(p); return { page: p, font: m.mushaf.font[p - 1], lines: m.mushaf.pages[p - 1], widths: m.mushaf.widths[p - 1], juz: m.book.juz[p - 1], hizb: m.mushaf.hizb.findLastIndex((x) => x <= from) + 1, quarters: m.mushaf.hizb.flatMap((n, i) => (m.page[n] === p ? [[n, i]] : [])), sajda: m.mushaf.sajda.filter((n) => m.page[n] === p), from, to: m.page.lastIndexOf(p) }; }); });
onHome('mushafFont', async (n, inks) => { const b = await mushaf.font(n); return b && Array.isArray(inks) && inks.every((c) => c === null || /^#[0-9a-f]{6}$/.test(c)) ? require('./core/palette').tint(b, inks) : b; }); // the bytes: a page may not open files outside the app
let filling = null; // the kind of page that is being fetched
onHome('mushafAll', (colour) => { if (filling === !!colour) return; filling = !!colour; mushaf.all((p) => { if (home && !home.isDestroyed()) home.webContents.send('mushaf', p); }, filling).finally(() => { if (filling === !!colour) filling = null; }); });
onHome('mushafIndex', (colour) => { const m = quranFinder(), c = L().code; return { surahs: m.book.surahs.map((s, i) => ({ name: s[c], ar: s.ar, page: s.page, count: s.count, first: m.first[i] })), juz: m.mushaf.juz.map((n) => ({ n, page: m.page[n], s: m.keys[n][0], a: m.keys[n][1] })), reciters: mushaf.reciters.map((r) => ({ id: r.id, name: r[c], ar: r.ar, at: r.at, style: r.style, photo: r.photo, basmala: r.basmala })), tafsir: mushaf.TAFSIR, fonts: mushaf.progress(colour), tajweed: { first: mushaf.tajweed.first, skip: mushaf.tajweed.skip, lack: mushaf.tajweed.lack, widths: mushaf.tajweed.widths } }; });
onHome('verse', (n) => (quranFinder().ok(n) ? verseView(n) : null));
onHome('verseCopy', (n) => { if (!quranFinder().ok(n)) return false; const v = verseView(n), s = quranFinder().book.surahs[v.s - 1]; clipboard.writeText([v.ar, v.tr, `${L().code === 'ar' ? s.ar : s[L().code]} ${v.s}:${v.a}`].filter(Boolean).join('\n')); return true; });
onHome('tafsir', (n, id) => { if (!quranFinder().ok(n)) return null; const v = verseView(n); return mushaf.tafsir(v.s, v.a, v.count, id); });
onHome('recite', (n, id) => (quranFinder().ok(n) ? mushaf.recite(n, id, quranFinder().keys[n], quranFinder().book.surahs[quranFinder().keys[n][0] - 1].count) : null));
onHome('reciting', (on) => { if (quranOn === !!on) return; quranOn = !!on && !engine.state.session; hush(); return quranOn; });
// ---- a recitation from memory, heard on this PC ----
const hear = require('./hear')((type, v) => { if (home && !home.isDestroyed()) home.webContents.send('hear', { type, v }); });
onHome('hearHave', () => hear.have());
onHome('hearGet', () => hear.get());
onHome('hearStart', (from, to, hint) => { const ok = (n) => quranFinder().ok(n); return ok(from) && ok(to) && from <= to && to - from < 400 && (hint == null || ok(hint)) && !engine.state.session && !onCall && hear.start(from, to, hint); });
onHome('hearSound', (x) => { if (x instanceof Float32Array && x.length <= 16000) hear.sound(x); });
onHome('hearWords', (n, x, basmala) => (quranFinder().ok(n) && x instanceof Float32Array && x.length <= 16000 * 600 ? hear.words(n, x, !!basmala) : null));
onHome('hearGap', () => hear.go());
onHome('hearJump', (n) => { if (quranFinder().ok(n)) hear.jump(n); });
onHome('hearEnd', () => hear.end());
onHome('hearStop', () => hear.stop());
onHome('quranFind', (q) => { if (typeof q !== 'string') return null; const m = quranFinder(), r = m.find(q, meaning()); return { go: m.go(q).map((x) => ({ ...x, key: m.keys[x.at] })), total: r.total, hits: r.hits.map((h) => ({ ...h, ...verseView(h.n) })) }; });
const kept = (field) => (data.quran[field] ??= {});
onHome('quranMarks', () => { const m = quranFinder(), all = { ...data.quran.marks, ...data.quran.notes }; return Object.keys(all).map((k) => { const [s, a] = k.split(':').map(Number), n = m.at(s, a); return n < 0 ? null : { ...verseView(n), colour: data.quran.marks?.[k] || '', note: data.quran.notes?.[k] || '' }; }).filter(Boolean).sort((a, b) => a.n - b.n); });
onHome('quranMark', (n, colour) => { if (!quranFinder().ok(n)) return false; const k = quranFinder().keys[n].join(':'); if (COLOURS.includes(colour)) kept('marks')[k] = colour; else delete kept('marks')[k]; save(); return true; });
onHome('pageMarks', () => Object.keys(data.quran.pages || {}).map(Number).sort((a, b) => a - b));
onHome('pageMark', (p) => { if (!Number.isInteger(p) || p < 1 || p > quran.PAGES) return false; if (kept('pages')[p]) delete kept('pages')[p]; else kept('pages')[p] = 1; save(); return !!data.quran.pages[p]; });
onHome('quranNote', (n, text) => { if (!quranFinder().ok(n) || typeof text !== 'string') return false; const k = quranFinder().keys[n].join(':'); if (text.trim()) kept('notes')[k] = text.slice(0, 2000); else delete kept('notes')[k]; save(); return true; });
onHome('fullScreen', (on) => { home.setFullScreen(!!on); });
onHome('isFull', () => home.isFullScreen());
onHome('quranRead', (page) => { const r = quran.read(data, engine, page, now()); if (r) sync(); return r; });
onHome('quranDone', (page) => { const r = quran.mark(data, engine, page, now()); if (r) sync(); return r; });
onHome('quranMove', (page) => { const ok = quran.move(data, page); if (ok) sync(); return ok; });
onHome('owed', () => owed.view(data, now(), data.settings.hijriOffset));
onHome('owedSet', (k, n) => { const ok = owed.set(data, k, n); if (ok) sync(); return ok; });
onHome('owedDone', (k, n) => { const ok = owed.pray(data, engine, k, n, now()); if (ok) sync(); return ok; });
onHome('fast', (d, kind) => { const ok = typeof d === 'string' && owed.fast(data, engine, d, kind, now(), data.settings.hijriOffset); if (ok) sync(); return ok; });
onHome('quranEvery', (n) => { if (Number.isInteger(n) && n >= 0 && n <= 10) { data.settings.quranEvery = n; save(); } });
onHome('focusLen', (n) => { if ([25, 50, 90].includes(n)) { data.settings.focusMinutes = n; sync(); } });
const focusFit = () => focus.fit(now(), engine.next(now()), data.settings.focusMinutes, data.settings);
const startFocus = () => { const ok = !engine.state.focus && engine.startFocus(now(), focusFit()); if (ok) { closeCard(); sync(); } return ok; }, stopFocus = () => { engine.endFocus(now()); sync(); };
onHome('focusStart', startFocus); onHome('focusStop', stopFocus);
onHome('adhkarDone', (set) => { if (['morning', 'evening'].includes(set)) { engine.adhkarDone(dateKey(new Date(now())), set); sync(); } });
onHome('mark', (d, p, s) => { const ok = typeof d === 'string' && PRAYERS.includes(p) && engine.mark(d, p, s, now()); if (ok) sync(); return ok; });
onHome('setup', (s) => {
  if (data.auth || typeof s?.password !== 'string' || s.password.length < 4) return null;
  const code = pw.recoveryCode();
  data.auth = { password: pw.hash(s.password), recovery: pw.hash(code) };
  apply(clean(s)); engine.state.activeFrom = now(); sync(); return code;
});
onHome('settings', (password, s) => { if (!passwordOk(password)) return false; apply(clean(s)); engine.state.warned = {}; sync(); return true; });
onHome('password', (old, next) => { if (!passwordOk(old) || typeof next !== 'string' || next.length < 4) return false; data.auth.password = pw.hash(next); save(); return true; });
onHome('pause', (password, hours) => {
  if (!passwordOk(password)) return false;
  const t = new Date(now());
  engine.state.pausedUntil = hours === 'today' ? +new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1) : Math.max(0, +t + Math.min(24, +hours || 0) * 3600000);
  sync(); return true;
});
onHome('quit', (password) => { if (!passwordOk(password)) return false; quitting = true; app.quit(); return true; });
onHome('sound', async () => {
  const r = await dialog.showOpenDialog(home, { title: L().t('chooseAdhan'), filters: [{ name: L().t('audio'), extensions: ['mp3', 'wav', 'ogg', 'm4a'] }], properties: ['openFile'] });
  if (r.canceled) return data.settings.soundFile;
  data.settings.soundFile = r.filePaths[0]; save(); return data.settings.soundFile;
});

app.on('second-instance', () => openHome());
app.on('window-all-closed', () => { if (quitting) app.quit(); }); // stays in the tray
app.on('before-quit', () => { quitting = true; closeLocks(); if (data) save(); });
app.on('web-contents-created', (_, c) => { c.setWindowOpenHandler(() => ({ action: 'deny' })); c.on('will-navigate', (e) => e.preventDefault()); });
app.whenReady().then(() => {
  load();
  try { tray = new Tray(trayIcon()); tray.on('click', () => openHome()); } catch {}
  // Only for a real change of monitors. The taskbar coming or going also reports a change, and must not build the lock again.
  const rebuild = () => { if (locks.length && builtFor !== monitors()) { closeLocks(); sync(); } };
  screen.on('display-added', rebuild); screen.on('display-removed', rebuild); screen.on('display-metrics-changed', rebuild);
  if (!data.auth || !process.argv.includes('--hidden')) openHome();
  blur.start(path.join(app.getPath('userData'), 'browser-extension')); if (data.auth) { startup(); blur.set(data.settings); }
  updater.start(() => { updateTray(); if (home && !home.isDestroyed()) home.webContents.send('changed', 'update'); });
  voices.start(() => { wallpaper.push(); if (show && !show.isDestroyed()) show.webContents.send('wall'); if (home && !home.isDestroyed()) home.webContents.send('changed', 'voices'); }); if (data.auth) needVoices();
  muteKey = globalShortcut.register(MUTE_KEY, muteByKey);
  watchCalls(); wallpaper.start(wallView); if (data.auth && data.settings.wall) wallpaper.set(true);
  updateTray(); beat(); if (data.auth) sync();
  powerMonitor.on('lock-screen', () => { signedOut = true; }); powerMonitor.on('unlock-screen', () => { signedOut = false; raiseLocks(); });
  setTimeout(watchShield, 20000); setInterval(beat, 1000); setInterval(raiseLocks, 300);
});
if (dev) global.waqfaTest = { jump: (ms) => { shift += ms; last = 0; beat(); sync(); }, to: (t) => { shift = t - Date.now(); last = 0; beat(); sync(); }, card: () => !!card && !card.isDestroyed(), idle: (ms) => { testIdle = ms; }, wall: () => wallpaper.info(), notice: tell, call: (on) => { testCall = on; onCall = meetingOpen = !!on; hush(); }, full: (on) => { testFull = on; }, sound: (on) => { testSound = on; }, sees: () => ({ full: full(), spot: cardSpot()?.id ?? null, by: screenState.hiddenBy(), win: screenState.info(), call: onCall, meeting: meetingOpen, quiet: !!quiet(), playing, muteKey }), muteKey: muteByKey, voices: () => voices.state, notes: () => !!noteWin && !noteWin.isDestroyed(), get data() { return data; }, get locks() { return locks.length; }, get raises() { return raises; }, flaws: () => locks.map((w) => screenState.flaw(w)), sizes: () => locks.map((w) => ({ win: w.getBounds(), screen: screen.getDisplayMatching(w.getBounds()).bounds, scale: screen.getPrimaryDisplay().scaleFactor })) };
