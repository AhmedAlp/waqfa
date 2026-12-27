'use strict';
// Drives the real app on an emulator that allows adb root: node scripts/e2e-android.js [folder for pictures]. It moves the clock of the device, so never run it with your own phone connected.
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process'), assert = require('node:assert/strict'), { _android } = require('playwright-core');
const PKG = 'app.waqfa.phone', out = process.argv[2] || 'shots', apk = path.join(__dirname, '../android/app/build/outputs/apk/debug/app-debug.apk'), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const adb = (...a) => execFileSync('adb', a, { maxBuffer: 1e8 }), sh = (c) => String(adb('shell', c)), shot = (n) => fs.writeFileSync(path.join(out, `${n}.png`), adb('exec-out', 'screencap', '-p'));
const until = async (what, fn, ms = 30000) => { const end = Date.now() + ms; let e; for (;;) { try { const v = await fn(); if (v) return v; } catch (x) { e = x; } if (Date.now() > end) throw Error(`${what} did not come${e ? `: ${e.message}` : ''}`); await wait(500); } };
// A real day, or the certificates of the servers would not be valid; never a Friday, whose prayer has its own times.
const DAY = new Date(Date.now() + 3 * 3600000 + (new Date(Date.now() + 3 * 3600000).getUTCDay() === 5 ? 86400000 : 0)).toISOString().slice(0, 10); let device; const pages = async (name) => { const v = await device.webView({ pkg: PKG }), p = await v.page(); return (name ? p.context().pages().find((x) => x.url().includes(name)) : p) || null; };
const clock = (ms) => sh(`cmd alarm set-time ${ms}`), notices = () => sh('dumpsys notification --noredact').split('NotificationRecord(').filter((x) => x.includes(`pkg=${PKG}`)).join('\n'), windows = () => sh('dumpsys window windows'), locked = () => /Waqfa lock/.test(windows());

// A press that may take the page itself away, as an answer on the lock does.
const drawn = (name) => { const w = windows(), i = w.indexOf(name); return /isOnScreen=true/.test(w.slice(i, i + 6000)) && /mHasSurface=true/.test(w.slice(i, i + 6000)); };
const press = (p, what) => p.evaluate((w) => { setTimeout(() => document.querySelector(w).click()); }, what);

(async () => {
  assert.match(sh('getprop ro.kernel.qemu') + sh('getprop ro.boot.qemu'), /1/, 'only for an emulator'); fs.mkdirSync(out, { recursive: true }); adb('root'); await wait(3000); adb('wait-for-device');
  sh('wm size 540x1200; wm density 220'); // the emulator draws without a graphics card
  sh('settings put global auto_time 0; settings put global auto_time_zone 0; cmd alarm set-timezone Europe/Istanbul'); try { sh(`pm uninstall ${PKG}`); } catch {} adb('install', '-r', apk);
  [device] = await _android.devices(); device.setDefaultTimeout(20000); clock(Date.parse(`${DAY}T12:30:00+03:00`)); adb('logcat', '-c');

  // ---- the first minutes ----
  sh(`am start -W -n ${PKG}/.MainActivity`); let p = await until('the app page', () => pages('home.html')); await p.waitForSelector('.form .main'); await wait(1500); shot('01-first');
  await p.selectOption('#firstCity', 'Istanbul'); await p.waitForSelector('.dots3 i:nth-child(2).on'); await p.click('.form .main'); await wait(2500); shot('02-permission'); sh(`pm grant ${PKG} android.permission.POST_NOTIFICATIONS`); sh('input keyevent BACK'); await wait(800); sh(`am start -W -n ${PKG}/.MainActivity`);
  await p.waitForFunction(() => document.querySelector('.form .main')?.textContent === L.t('begin')); await p.click('.form .main'); await p.waitForSelector('.vas'); await wait(500); shot('03-adhans'); await p.click('.form .main'); await p.waitForSelector('.arcade'); await wait(5000); shot('04-today');
  const inset = await p.evaluate(() => ['--st', '--sb'].map((k) => parseInt(getComputedStyle(document.documentElement).getPropertyValue(k)))); assert(inset[0] > 10, `room for the status bar: ${inset}`);
  await until('the alarms', () => (sh('dumpsys alarm').match(new RegExp(`${PKG}/.AlarmReceiver|${PKG}.MOMENT`, 'g')) || []).length > 5); console.log('ok: first minutes, alarms');
  await until('the recording of the adhan', () => p.evaluate(() => Phone.has('adhan-ozcan.mp3')), 90000); console.log('ok: adhan downloaded');

  // ---- the prayer is called while the app is closed ----
  const next = await p.evaluate(() => waqfa.home('info').then((i) => i.next)); assert.equal(next.name, 'dhuhr'); sh('input keyevent HOME'); await wait(1000); clock(next.start - 4000);
  await until('the notification of the prayer', () => /channel=prayer/.test(notices())); await until('the adhan', () => new RegExp(`usage=USAGE_ALARM[^\\n]*|${PKG}`).test(sh('dumpsys audio')) && /USAGE_ALARM/.test(sh('dumpsys audio'))); await wait(1500); shot('05-called'); sh('cmd statusbar expand-notifications'); await wait(1500); shot('06-notification'); sh('cmd statusbar collapse'); assert(!locked(), 'no lock while it is off');
  console.log('ok: adhan and notification with the app closed');

  // ---- the lock ----
  sh(`appops set ${PKG} SYSTEM_ALERT_WINDOW allow`); sh(`am start -W -n ${PKG}/.MainActivity`); p = await until('the app page', () => pages('home.html'));
  assert.match(await p.evaluate(() => waqfa.home('lockOn', 'secret')), /^\w{4}-\w{4}-\w{4}$/); await p.evaluate((d) => waqfa.home('mark', d, 'dhuhr', 'home'), DAY); await wait(1500);
  const asr = await p.evaluate(() => waqfa.home('info').then((i) => i.next)); assert.equal(asr.name, 'asr'); sh('am start -a android.intent.action.DIAL'); /* not Settings: Android hides every overlay there */ await wait(1500); clock(asr.start - 4000); await until('the lock', locked, 40000);
  let l = await until('the lock page', () => pages('lock.html')); await l.waitForSelector('#actions button.main'); await until('the lock on the screen', () => drawn('Waqfa lock')); await until('the photo of the lock', () => l.evaluate(() => !document.getElementById('photo').hidden && [...document.querySelectorAll('#photo img')].some((x) => x.complete && x.naturalWidth))); await wait(3000); shot('07-lock'); assert.equal(await l.evaluate(() => Phone.sounding()), true); await l.click('#hushAdhan'); await until('quiet', () => l.evaluate(() => !Phone.sounding())); sh('input keyevent HOME'); await wait(1000); assert(locked(), 'the home button does not take the lock away');
  await l.evaluate(() => { const b = [...document.querySelectorAll('#actions button')].find((x) => x.textContent.startsWith('5 more')); setTimeout(() => b.click()); }); await until('the lock to leave', () => !locked()); await wait(500); const t = Number(sh('date +%s')) * 1000; clock(t + 5 * 60000 - 3000); await until('the lock again', locked, 40000); l = await until('the lock page', () => pages('lock.html')); await l.waitForSelector('#actions button'); console.log('ok: lock, more minutes, back again');
  await press(l, '#actions button.main'); await wait(1500); shot('08-lock-answered'); clock(Number(sh('date +%s')) * 1000 + 11 * 60000); await wait(2500); shot('09-lock-asked'); await press(l, '#actions button.main'); await wait(1500); if (locked()) { shot('10-lock-after'); await press(l, '#adhkar .leave'); } await until('the lock to end', () => !locked());
  sh(`am start -W -n ${PKG}/.MainActivity`); p = await until('the app page', () => pages('home.html')); await until('the record', () => p.evaluate((d) => waqfa.home('log').then((x) => x[d]?.prayers.asr?.status === 'prayed'), DAY)); assert(!/channel=prayer/.test(notices()), 'no notification of a prayer that is recorded'); console.log('ok: recorded from the lock');

  // ---- the lock comes back after the app was killed, and after a restart ----
  const mag = await p.evaluate(() => waqfa.home('info').then((i) => i.next)); sh('input keyevent HOME'); clock(mag.start - 4000); await until('the lock', locked, 40000); sh(`kill -9 $(pidof ${PKG})`); await until('the lock after the app was killed', locked, 60000); console.log('ok: lock comes back');
  l = await until('the lock page', () => pages('lock.html')); await l.waitForSelector('#actions .quiet'); await l.evaluate(() => { waqfa.lock('password', 'secret'); }).catch(() => {}); await until('the password to open it', () => !locked());
  sh(`am start -W -n ${PKG}/.MainActivity`); for (let i = 0; i < 8; i++) { await wait(1000); assert(!locked(), 'the lock stays open after the password, also when the app is opened'); } console.log('ok: opened with the password');

  // ---- the mushaf, with the real downloads ----
  sh(`am start -W -n ${PKG}/.MainActivity`); p = await until('the app page', () => pages('home.html')); await p.waitForSelector('.arcade'); await p.click('#tabs [data-go=quran]'); await until('the mushaf', async () => { if (await p.$('.q-off')) throw Error('it could not be downloaded'); return p.$('.pg .e'); }, 90000); await p.waitForSelector('.book:not(.wait) .pg:not(.wait)', { timeout: 60000 }); await wait(2500); shot('11-quran'); await p.click('#plPlay'); await until('the recitation', () => p.evaluate(() => Play.on && !Play.held && Play.sound?.currentTime > 0.5), 60000); await until('the notification of the recitation', () => /FOREGROUND_SERVICE|flags=.*FOREGROUND/.test(notices())); await p.click('#plStop'); console.log('ok: mushaf and recitation');
  for (const k of ['adhkar', 'todo', 'more']) { await p.click(`#tabs [data-go=${k}]`); await wait(900); shot(`12-${k}`); } sh('input keyevent BACK'); await p.waitForSelector('.arcade'); sh('cmd uimode night yes'); await wait(1500); shot('13-today-dark'); sh('cmd uimode night no');
  const bad = String(adb('logcat', '-d', '-b', 'crash')); assert(!bad.includes(PKG), bad.slice(0, 3000)); console.log('ok: no crash'); await device.close(); process.exit(0);
})().catch((e) => { console.error('FAILED', e.stack); try { shot('99-failed'); fs.writeFileSync(path.join(out, 'logcat.txt'), adb('logcat', '-d')); console.log(String(adb('logcat', '-d')).split('\n').filter((x) => / W Waqfa|chromium.*(CONSOLE|rror)|AndroidRuntime|ANR in|Reason:/.test(x)).slice(-40).join('\n').slice(-9000)); for (const f of sh('ls /data/anr').split(/\s+/).filter(Boolean).slice(-1)) { const t = sh(`cat /data/anr/${f}`), i = t.indexOf('"main"'); console.log(t.slice(i, i + 4000)); } fs.writeFileSync(path.join(out, 'state.txt'), `${notices()}\n${sh('dumpsys activity services ' + PKG)}\n${windows()}`); } catch {} process.exit(1); });
