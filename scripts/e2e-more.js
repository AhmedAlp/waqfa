// The Quran, focus, fasting and care parts of the app, with a moved clock. Run like e2e.js: node scripts/e2e-more.js <screenshot dir>
process.env.TZ = 'Europe/Istanbul';
const { _electron } = require('playwright-core'), assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const shots = process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), 'shots')), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'waqfa')); fs.mkdirSync(shots, { recursive: true });
const start = () => _electron.launch({ executablePath: require('electron'), args: ['--no-sandbox', path.join(__dirname, '..')], env: { ...process.env, WAQFA_DATA: dir } });
const page = async (app, name) => { for (let i = 0; i < 80; i++) { const p = app.windows().find((w) => w.url().includes(name)); if (p) return p; await new Promise((r) => setTimeout(r, 100)); } throw Error('no ' + name); };
const to = (app, t) => app.evaluate((_, t) => global.waqfaTest.to(t), +new Date(t)), jump = (app, m) => app.evaluate((_, m) => global.waqfaTest.jump(m * 60000), m), data = (app) => app.evaluate(() => JSON.parse(JSON.stringify(global.waqfaTest.data)));
(async () => {
  let app = await start(), home = await page(app, 'home.html'); const errs = [], watch = (p) => p.on('pageerror', (e) => errs.push(e.message)); watch(home); home.setDefaultTimeout(8000); app.on('window', watch);
  const shot = async (p, n) => { await p.waitForTimeout(500); await p.screenshot({ path: `${shots}/${n}.png` }); }, tab = (t) => home.click(`[data-tab=${t}]`);
  const size = (w, h) => app.evaluate(({ BrowserWindow }, [w, h]) => BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().includes('home.html')).setContentSize(w, h), [w, h]);
  const over = () => home.evaluate(() => ({ down: document.documentElement.scrollHeight - innerHeight, side: document.documentElement.scrollWidth - innerWidth, nav: document.querySelector('nav').scrollHeight - innerHeight }));
  await app.evaluate(() => { global.waqfaTest.idle(0); global.waqfaTest.to(+new Date('2026-12-22T14:00:00+03:00')); });
  const pw = home.locator('input[type=password]'); await pw.nth(0).fill('walk1'); await pw.nth(1).fill('walk1'); await home.click('button:text-is("Start")'); await home.click('text=I wrote it down'); await home.waitForSelector('.arch');
  await size(1200, 810);
  // ---- Quran ----
  await tab('quran'); await home.waitForSelector('.q-sheet'); await shot(home, 'quran-1'); assert.match(await home.textContent('.q-count'), /0 of 5 pages/);
  for (let i = 2; i <= 4; i++) { await home.click('#qRead'); await home.waitForSelector(`text=page ${i} of 604`); }
  await home.waitForFunction(() => document.querySelector('.q-count').textContent.includes('3 of 5')); await home.click('text=Next page'); await home.waitForSelector('text=page 5 of 604'); await home.click('#qHere'); await home.waitForSelector('text=page 4 of 604');
  await home.selectOption('#qGo', '18'); await home.waitForSelector('text=page 293 of 604'); await home.waitForSelector('h1:has-text("Al-Kahf")'); await shot(home, 'quran-kahf'); await home.click('#qTr'); await home.waitForSelector('.q-tr'); await shot(home, 'quran-en'); await home.click('#qTr');
  await home.evaluate(() => { qShown = 604; quran(); }); await home.waitForSelector('text=page 604 of 604'); await shot(home, 'quran-last'); assert.equal((await data(app)).quran.page, 4, 'looking around keeps the place');
  await home.click('.q-goal [aria-label=More]').catch(() => home.click('.q-goal .step button:last-child')); await home.waitForFunction(() => document.querySelector('.q-count').textContent.includes('3 of 10'));
  for (const [w, h] of [[1200, 700], [1000, 640], [780, 560]]) { await size(w, h); await home.waitForTimeout(300); for (const t of ['quran', 'focus']) { await tab(t); await home.waitForTimeout(400); const o = await over(); console.log(w, h, t, o); await shot(home, `${t}-${w}`); assert.ok(o.side <= 0 && o.nav <= 0, `${t} ${w}`); if (t === 'quran') assert.ok(o.down <= 0, `quran scrolls inside ${w}`); } }
  await size(1200, 810);
  // A card after the prayer opens the page.
  await to(app, '2026-12-22T15:26:00+03:00'); const lock = await page(app, 'lock.html'); await lock.waitForSelector('button'); await app.evaluate(() => { const T = global.waqfaTest, e = T.data.state; e.session.marked = false; }); await jump(app, 6); await lock.click('text=I prayed at home');
  await lock.waitForSelector('.dhikr, .d-ar'); await lock.evaluate(() => waqfa.lock('endAdhkar', false)).catch(() => {}); const card = await page(app, 'card.html'); await card.waitForSelector('#go:not([hidden])'); await card.waitForTimeout(900); await shot(card, 'card-quran'); assert.match(await card.textContent('#t'), /2 pages/);
  await tab('today'); await card.click('#go'); await home.waitForSelector('.q-sheet');
  // ---- Focus ----
  await to(app, '2026-12-22T15:45:00+03:00'); await tab('focus'); await home.waitForSelector('#fStart'); await shot(home, 'focus-idle'); await home.click('text="25 min"'); await home.waitForFunction(() => document.querySelector('#fStart').textContent.includes('25')); await home.click('text="50 min"'); await home.waitForFunction(() => document.querySelector('#fStart').textContent.includes('50'));
  await home.click('#fStart'); await home.waitForSelector('.f-left'); await jump(app, 12); await home.waitForFunction(() => /^3[678]:/.test(document.querySelector('.f-left')?.textContent)); await shot(home, 'focus-on'); assert.ok(!(await app.evaluate(() => global.waqfaTest.card())), 'no card in focus');
  await tab('today'); await home.waitForSelector('text=In focus until'); await jump(app, 39); await home.waitForTimeout(1500); const c2 = await page(app, 'card.html'); await c2.waitForSelector('text=50 min of focus done'); await shot(c2, 'card-focus'); await jump(app, 1.1); await page(app, 'lock.html'); assert.equal((await data(app)).state.session.kind, 'break'); await jump(app, 10); assert.equal((await data(app)).log['2026-12-22'].focus, 50);
  for (const c of ['tr', 'ar']) { await home.evaluate((c) => waqfa.home('language', c), c); for (const t of ['focus', 'quran']) { await tab(t); await home.waitForFunction((c) => document.documentElement.lang === c, c); await shot(home, `${t}-${c}`); assert.ok((await over()).side <= 0); } }
  await home.evaluate(() => waqfa.home('language', 'en')); await home.emulateMedia({ colorScheme: 'dark' }); for (const t of ['focus', 'quran']) { await tab(t); await shot(home, `${t}-dark`); }
  await tab('calendar'); await home.waitForSelector('text=Quran pages read: 3'); await home.waitForSelector('text=Focus: 50 min');
  await app.close(); app = await start(); home = await page(app, 'home.html'); await home.waitForSelector('nav:not([hidden])'); assert.equal((await data(app)).quran.page, 4, 'the place is saved');
  assert.deepEqual(errs, []); console.log('new parts ok'); await app.evaluate(({ app }) => app.exit(0)).catch(() => {});
})().catch((e) => { console.error(e); process.exit(1); });
