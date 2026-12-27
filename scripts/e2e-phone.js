'use strict';
// Walks through the phone's pages in a browser of a phone's size, with a stand-in for the native side: node scripts/make-android.js && node scripts/e2e-phone.js [folder for pictures] [folder with the mushaf fonts]
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process'), assert = require('node:assert/strict');
const root = path.join(__dirname, '../android/build-web/web'), shots = process.argv[2], fonts = process.argv[3], { chromium } = require(process.env.PLAYWRIGHT || 'playwright-core');
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', svg: 'image/svg+xml', jpg: 'image/jpeg', png: 'image/png', woff2: 'font/woff2', mp3: 'audio/mpeg', wav: 'audio/wav' };
const HOME = 'https://waqfa.invalid/', bad = [], saw = [];

// The native side, kept in localStorage so that the app page and the lock page share it.
const stub = ({ lang, allow }) => {
  const S = localStorage, key = 'phone.', get = (k, d) => S.getItem(key + k) ?? d, put = (k, v) => S.setItem(key + k, v), files = () => JSON.parse(get('files', '[]')); globalThis.calls = []; const call = (...a) => { calls.push(a); };
  const P = {
    load: () => `${get('rev', '0')}\n${get('data', '')}`, rev: () => get('rev', '0'), save: (t, r) => { if (r !== get('rev', '0')) return ''; put('data', t); put('rev', String(+r + 1)); put('inbox', '[]'); return String(+r + 1); }, inbox: () => get('inbox', '[]'),
    hash: (t) => `h:${t}`, check: (t, h) => h === `h:${t}`, has: (f) => files().includes(f), keep: (f) => { put('files', JSON.stringify([...files(), f])); return true; }, system: () => lang, quiet: () => false, plan: (t) => { put('plan', t); return true; },
    awake: (...a) => call('awake', ...a), bars: (...a) => call('bars', ...a), copy: (...a) => call('copy', ...a), tryCall: (...a) => call('tryCall', ...a), reciting: (...a) => call('reciting', ...a), pick: (...a) => call('pick', ...a), saveAs: (n, t) => { call('saveAs', n, t); setTimeout(() => phoneEvent('picked', 'saved\nok')); },
    allowed: () => JSON.stringify({ notify: get('notify', allow ? '1' : '') === '1', exact: allow, battery: allow, overlay: get('overlay', '') === '1', silenced: false, version: '0.1.0' }),
    ask: (w) => { call('ask', w); setTimeout(() => { if (w === 'place') return phoneEvent('place', '41.0,29.0'); put(w, '1'); phoneEvent('changed', ''); }, 30); },
  };
  if (location.pathname.endsWith('lock.html') && !location.search.includes('preview')) Object.assign(P, { sounding: () => get('sounding', '') === '1', hushAdhan: () => { call('hush'); put('sounding', ''); setTimeout(() => phoneEvent('hush', '')); }, open: (k, u) => { put('opened', `${k} ${u}`); } }); else P.ready = () => '';
  globalThis.Phone = P; addEventListener('DOMContentLoaded', () => { document.documentElement.style.setProperty('--st', '28px'); document.documentElement.style.setProperty('--sb', '20px'); });
};
async function phone(browser, { lang = 'en', dark = false, allow = true, at = '2026-12-27T13:30:00+03:00', data, w = 393, h = 852 } = {}) {
  const c = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: shots ? 2 : 1, isMobile: true, hasTouch: true, colorScheme: dark ? 'dark' : 'light', timezoneId: 'Europe/Istanbul', locale: lang }), p = await c.newPage(); p.setDefaultTimeout(8000);
  p.on('pageerror', (e) => bad.push(`${lang}: ${e.message} ${e.stack}`)); p.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load/.test(m.text())) bad.push(`${lang}: ${m.text()}`); });
  await p.clock.install({ time: new Date(at) }); await p.addInitScript(stub, { lang, allow }); if (data) await p.addInitScript((d) => { if (!localStorage['phone.data']) { localStorage['phone.data'] = JSON.stringify(d); localStorage['phone.rev'] = '1'; } }, data);
  await c.route('**/*', async (r) => {
    const u = new URL(r.request().url()); if (u.protocol === 'data:' || u.protocol === 'blob:') return r.continue(); if (u.origin !== HOME.slice(0, -1)) { bad.push(`outside: ${u}`); return r.abort(); } const f = path.join(root, decodeURIComponent(u.pathname));
    if (u.pathname === '/net') { const t = u.searchParams.get('u'); saw.push(t); if (fonts && /woff2$/.test(t)) { const x = path.join(fonts, path.basename(t)); if (fs.existsSync(x)) return r.fulfill({ body: fs.readFileSync(x), contentType: 'font/woff2' }); } if (process.env.NET) try { const g = r.request().headers().range; return r.fulfill({ body: execFileSync('curl', ['-sfL', '-m', '40', ...(g ? ['-H', `Range: ${g}`] : []), t], { maxBuffer: 5e7 }), status: g ? 206 : 200 }); } catch {} return r.fulfill({ status: 502 }); }
    return fs.existsSync(f) && fs.statSync(f).isFile() ? r.fulfill({ body: fs.readFileSync(f), contentType: TYPES[f.split('.').pop()] || 'application/octet-stream' }) : r.fulfill({ status: 404 });
  });
  p.shot = async (n) => { await p.waitForTimeout(350); const wide = await p.evaluate((w) => Math.max(document.documentElement.scrollWidth, innerWidth) - w, w); if (wide > 1) bad.push(`${lang} ${n}: ${wide}px wider than the phone`); if (shots) await p.screenshot({ path: path.join(shots, `${n}.png`) }); };
  p.data = () => p.evaluate(() => JSON.parse(localStorage['phone.data'])); p.go = async (k) => { await p.click(`#tabs [data-go=${k}]`); await p.waitForTimeout(150); }; p.ctx = c; return p;
}
const day = (n) => new Date(Date.parse('2026-12-27T12:00') - n * 864e5).toISOString().slice(0, 10), kinds = ['mosque', 'home', 'home', 'mosque', 'missed', 'home', 'madeup'];
const settings = { started: true, city: 'Istanbul', method: 'Turkey', scene: 'suleymaniye' };
const full = () => ({ settings: { ...settings }, log: Object.fromEntries([...Array(40)].map((_, n) => [day(n + 1), { prayers: Object.fromEntries(['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'].map((p, i) => [p, { status: ['mosque', 'home'].includes(kinds[(n + i) % 7]) ? 'prayed' : kinds[(n + i) % 7], ...(['mosque', 'home'].includes(kinds[(n + i) % 7]) && { place: kinds[(n + i) % 7] }) }])) }])), quran: { page: 5 } });

const steps = {
  async first(b) {
    const p = await phone(b, { allow: false }); await p.goto(HOME + 'home.html'); await p.waitForSelector('.form'); await p.shot('01-first');
    await p.click('.form .main'); await p.waitForSelector('.dots3 i:nth-child(2).on'); await p.shot('02-first-notify'); await p.click('.form .main'); await p.waitForFunction(() => document.querySelector('.form .main')?.textContent === L.t('begin')); await p.click('.form .main'); await p.waitForSelector('.vas'); await p.shot('03-first-adhan'); await p.click('.form .main'); await p.waitForSelector('.arcade');
    const d = await p.data(); assert.equal(d.settings.city, 'Custom'); assert.equal(d.settings.lat, 41); assert.equal(d.settings.started, true); await p.waitForFunction(() => localStorage['phone.plan']); const plan = JSON.parse(await p.evaluate(() => localStorage['phone.plan'])); assert(plan.prayers.length > 250 && plan.events.length > 60); await p.ctx.close();
  },
  async today(b) {
    const p = await phone(b, { data: full() }); await p.goto(HOME + 'home.html'); await p.waitForSelector('.arcade'); await p.shot('04-today'); assert.match(await p.textContent('.left'), /^\d+:\d\d:\d\d$/);
    await p.click('.ask [data-s=mosque]'); await p.waitForSelector('.arch.mosque'); assert.equal((await p.data()).log['2026-12-27'].prayers.dhuhr.place, 'mosque'); await p.click('.arch[data-p=fajr]'); await p.click('.ask [data-s=home]'); await p.waitForSelector('.arch.home'); await p.evaluate(() => scrollTo(0, 9999)); await p.shot('05-today-below');
    await p.go('todo'); await p.click('#addTask'); await p.fill('.sheet input[type=text]', 'Call the dentist'); await p.click('.sheet .chips button[value="45"]'); await p.shot('06-task'); await p.click('.sheet .main'); await p.waitForSelector('.li.task'); await p.click('#addTask'); await p.fill('.sheet input[type=text]', 'Prepare the meeting'); await p.click('.sheet .chips button[value=at]'); await p.fill('.sheet input[type=time]', '16:30'); await p.click('.sheet .main'); await p.waitForFunction(() => document.querySelectorAll('.li.task').length === 2); await p.shot('07-todo');
    assert.equal((await p.data()).todo.list.length, 2); await p.click('.li.task .tick'); await p.waitForSelector('.li.task.done');
    for (const [k, n] of [['calendar', 8], ['stats', 9], ['owed', 10], ['focus', 11], ['scenes', 12]]) { await p.go('more'); if (n === 8) await p.shot('08-more'); await p.click(`.way[data-go=${k}]`); await p.waitForSelector('.sub'); await p.waitForTimeout(300); await p.shot(`09-${k}`); assert.equal(await p.evaluate(() => phoneBack()), true); await p.waitForSelector('.list1'); }
    await p.go('adhkar'); await p.waitForSelector('.d-tap'); await p.shot('10-azkar'); await p.evaluate(() => phoneBack()); await p.waitForSelector('.arcade'); assert.equal(await p.evaluate(() => phoneBack()), false); await p.ctx.close();
  },
  async settings(b) {
    const p = await phone(b, { data: full() }); await p.goto(HOME + 'home.html'); await p.waitForSelector('.arcade'); await p.go('more'); await p.click('.way[data-go=settings]'); await p.waitForSelector('[data-part]'); await p.shot('11-settings');
    for (const k of ['adhan', 'times', 'remind', 'worship', 'general']) { await p.click(`[data-part=${k}]`); await p.waitForSelector('.set1'); await p.shot(`12-${k}`); await p.evaluate(() => phoneBack()); await p.waitForSelector(`[data-part=${k}]`); }
    await p.click('[data-part=adhan]'); await p.click('#s_countdown'); await p.waitForFunction(() => JSON.parse(localStorage['phone.data']).settings.countdown); await p.click('.set1>.wide'); await p.waitForFunction(() => calls.some((x) => x[0] === 'tryCall' && x[1] === 'adhan')); await p.evaluate(() => phoneBack());
    await p.click('[data-part=lock]'); await p.shot('13-lock-off'); await p.click('.set1 .main'); await p.fill('.sheet label:nth-of-type(1) input', 'secret'); await p.fill('.sheet label:nth-of-type(2) input', 'secret'); await p.click('.sheet .main'); await p.waitForSelector('.sheet .code'); await p.shot('14-lock-code'); await p.click('.sheet .main'); await p.waitForFunction(() => document.querySelector('.sheet .main')?.textContent === L.t('plockGo')); await p.click('.sheet .main'); await p.waitForSelector('.set1 .card:not(.warn)'); await p.shot('15-lock-on');
    assert.equal((await p.data()).settings.phoneLock, true); const pick = '.set1 .checks label:nth-child(1)'; await p.click(pick); await p.waitForSelector('#ask[open]'); await p.fill('#askPw', 'wrong'); await p.click('#askYes'); await p.waitForTimeout(200); assert.equal((await p.data()).settings.lockPrayers.fajr, true); await p.fill('#askPw', 'secret'); await p.click('#askYes'); await p.waitForFunction(() => !JSON.parse(localStorage['phone.data']).settings.lockPrayers.fajr); await p.ctx.close();
  },
  async lock(b) {
    const d = full(); d.settings = { ...d.settings, phoneLock: true }; d.auth = { password: 'h:secret', recovery: 'h:CODE' }; d.state = { activeFrom: Date.parse('2026-12-27T12:00:00+03:00') };
    const p = await phone(b, { data: d, at: '2026-12-27T13:14:30+03:00' }); await p.goto(HOME + 'home.html'); await p.waitForSelector('.arcade'); await p.evaluate(() => localStorage['phone.sounding'] = '1'); await p.goto(HOME + 'lock.html?main=1'); await p.waitForSelector('#actions button'); await p.shot('16-lock'); assert.equal(await p.isVisible('#hushAdhan'), true); await p.click('#hushAdhan'); await p.waitForFunction(() => document.getElementById('hushAdhan').hidden);
    await p.click('#actions .quiet'); await p.waitForTimeout(300); await p.shot('17-lock-password'); const go = await p.$$('#actions button.main'); await go[0].click(); await p.clock.runFor(2000); await p.shot('18-lock-next'); await p.ctx.close();
    const q = await phone(b, { data: d }); await q.goto(HOME + 'lock.html?main=1&preview=1'); await q.waitForSelector('#actions button'); await q.shot('19-preview'); await q.click('#actions .main'); await q.waitForSelector('.arcade'); await q.goto(HOME + 'show.html?n=kaaba'); await q.waitForTimeout(900); await q.shot('20-show'); await q.ctx.close();
  },
  async quran(b) {
    const p = await phone(b, { data: full() }); await p.goto(HOME + 'home.html'); await p.waitForSelector('.arcade'); await p.go('quran'); await p.waitForSelector('.mu'); if (fonts) await p.waitForSelector('.pg .e', { timeout: 30000 }).catch(() => bad.push('quran: no page')); await p.waitForTimeout(1500); await p.shot('21-quran');
    const turned = await p.evaluate(async () => { const at = () => Q.pages[0].page, n = at(), b = document.querySelector('.book'), t = (x) => new Touch({ identifier: 1, target: b, clientX: x, clientY: 400 }); b.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [t(80)], changedTouches: [t(80)] })); b.dispatchEvent(new TouchEvent('touchend', { bubbles: true, touches: [], changedTouches: [t(260)] })); await new Promise((r) => setTimeout(r, 1500)); return [n, at()]; }); assert.equal(turned[1], turned[0] + 1);
    if (fonts) { await p.click('.pg .w >> nth=5'); await p.waitForSelector('.v-acts'); await p.shot('22-verse'); await p.evaluate(() => phoneBack()); assert.equal(await p.isVisible('.v-acts'), false); } await p.fill('#qFind', 'mercy'); await p.waitForSelector('.it.hit'); await p.shot('23-find'); await p.evaluate(() => phoneBack()); await p.click('#plMore'); await p.waitForTimeout(200); await p.shot('24-recite'); await p.ctx.close();
  },
  async others(b) {
    for (const [lang, dark, w, h] of [['ar', true, 360, 640], ['tr', false, 360, 740], ['ar', false, 412, 915], ['tr', true, 393, 852]]) { const p = await phone(b, { lang, dark, w, h, data: full() }), t = `${lang}-${dark ? 'dark' : 'light'}`; await p.goto(HOME + 'home.html'); await p.waitForSelector('.arcade'); await p.shot(`30-${t}-today`); for (const k of ['todo', 'adhkar', 'quran', 'more']) { await p.go(k); await p.waitForTimeout(400); await p.shot(`31-${t}-${k}`); } for (const k of ['calendar', 'stats', 'owed', 'focus', 'scenes', 'settings']) { await p.go('more'); await p.click(`.way[data-go=${k}]`); await p.waitForTimeout(400); await p.shot(`32-${t}-${k}`); } for (const k of ['adhan', 'times', 'lock']) { await p.click(`[data-part=${k}]`); await p.shot(`33-${t}-${k}`); await p.evaluate(() => phoneBack()); } await p.goto(HOME + 'lock.html?main=1&preview=1'); await p.waitForSelector('#actions button'); await p.shot(`34-${t}-lock`); await p.ctx.close(); }
  },
};
(async () => {
  if (shots) fs.mkdirSync(shots, { recursive: true }); const b = await chromium.launch({ executablePath: process.env.CHROME || undefined }), only = process.env.ONLY?.split(',') || Object.keys(steps); let failed = 0;
  await Promise.all(only.map(async (k) => { try { await steps[k](b); console.log('ok', k); } catch (e) { failed++; console.log('FAILED', k, e.message.slice(0, 900)); } })); await b.close(); for (const x of new Set(bad)) console.log('!', x.slice(0, 500)); process.exit(failed || bad.length ? 1 : 0);
})();
