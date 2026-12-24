// Drives the real app with a moved clock. Run: xvfb-run -s "-screen 0 1920x1080x24" node scripts/e2e.js <screenshot dir> [desk]
// With 'desk' it drives only the desktop wallpaper and the 3D backgrounds. Both parts can run at the same time.
process.env.TZ = 'Europe/Istanbul';
const { _electron } = require('playwright-core'), assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const desk = process.argv[3] === 'desk', shots = process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), 'shots')), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'waqfa')); if (process.env.WAQFA_VOICES) fs.cpSync(process.env.WAQFA_VOICES, path.join(dir, 'voices'), { recursive: true }); // recordings already on this machine
const start = () => _electron.launch({ executablePath: require('electron'), args: ['--no-sandbox', '--enable-unsafe-swiftshader', path.join(__dirname, '..')], env: { ...process.env, WAQFA_DATA: dir } });
const page = async (app, name) => { for (let i = 0; i < 60; i++) { const p = app.windows().find((w) => w.url().includes(name)); if (p) return p; await new Promise((r) => setTimeout(r, 100)); } throw Error('no ' + name); };
const gone = async (app, name) => { for (let i = 0; i < 60; i++) { if (!app.windows().some((w) => w.url().includes(name))) return; await new Promise((r) => setTimeout(r, 100)); } throw Error('still open ' + name); };
const to = (app, t) => app.evaluate((_, t) => global.waqfaTest.to(t), +new Date(t)), jump = (app, m) => app.evaluate((_, m) => global.waqfaTest.jump(m * 60000), m);
const data = (app) => app.evaluate(() => JSON.parse(JSON.stringify(global.waqfaTest.data)));
(async () => {
  let app = await start(), home = await page(app, 'home.html'); const errs = []; const watch = (p) => p.on('pageerror', (e) => errs.push(e.message)); watch(home); home.setDefaultTimeout(8000); app.on('window', watch);
  const shot = async (p, n) => { await p.waitForTimeout(500); await p.screenshot({ path: `${shots}/${n}.png` }); };
  await shot(home, '1-setup');
  await app.evaluate(() => { global.waqfaTest.idle(0); global.waqfaTest.to(+new Date('2026-12-23T14:00:00+03:00')); }); // a build machine looks idle
  const pw = home.locator('input[type=password]'); await pw.nth(0).fill('walk1'); await pw.nth(1).fill('walk1'); await home.click('button:text-is("Start")');
  const code = await home.locator('.code').textContent(); await home.click('text=I wrote it down'); await home.waitForSelector('.row');
  const fits = () => home.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  const size0 = (h) => app.evaluate(({ BrowserWindow }, h) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('home.html')).setContentSize(1120, h), h), tall0 = await home.evaluate(() => innerHeight);
  if (!desk) {
  for (const [d, a] of [['2026-12-21', ['prayed', 'prayed', 'madeup', 'prayed', 'prayed']], ['2026-12-22', ['missed', 'prayed', 'prayed', 'prayed', 'prayed']], ['2026-12-23', ['prayed', 'prayed']]])
    for (const [i, s] of a.entries()) await home.evaluate(([d, p, s]) => waqfa.home('mark', d, p, s), [d, ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'][i], s]);
  await shot(home, '2-today'); await home.click('text=Calendar'); await shot(home, '3-calendar');
  await home.click('nav >> text=Settings'); await shot(home, '4-settings'); assert.ok(await home.locator('#bar').isHidden());
  await home.click('text=Prayer lock'); await home.click('text=Preview the lock'); const pre = await page(app, 'lock.html'); await pre.waitForSelector('text=This is a preview'); assert.equal(await app.evaluate(() => global.waqfaTest.locks), 0); await shot(pre, '4c-preview'); await pre.click("text=I'm going to pray").catch(() => {}); await gone(app, 'lock.html');
  await home.locator('.step button').nth(3).click(); await shot(home, '4b-settings'); await home.click('#save'); await home.fill('#askPw', 'nope'); await home.click('#askYes'); await home.waitForSelector('text=That did not work'); await home.fill('#askPw', 'walk1'); await home.click('#askYes'); await home.waitForSelector('text=Settings saved.'); assert.equal((await data(app)).settings.prayMinutes, 11); await home.evaluate(async () => { const i = await waqfa.home('info'); await waqfa.home('settings', 'walk1', { ...i.settings, prayMinutes: 10 }); });

  // Today must fit without scrolling, at the normal size and on a small laptop.
  const size = (h) => app.evaluate(({ BrowserWindow }, h) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('home.html')).setContentSize(1120, h), h);
  await home.click('[data-tab=today]'); await home.waitForSelector('.row'); const tall = await home.evaluate(() => innerHeight); console.log('window', tall, 'overflow', await fits()); assert.ok((await fits()) <= 0, 'today scrolls');
  await size(680); await home.waitForFunction(() => innerHeight < 700); assert.ok((await fits()) <= 0, 'today scrolls when small'); await shot(home, '2b-today-small'); await size(tall);
  for (const [i, c] of ['en', 'tr', 'ar', 'en'].entries()) {
    await home.evaluate((c) => waqfa.home('language', c), c); await home.click('[data-tab=settings]'); await home.waitForFunction((c) => document.documentElement.lang === c, c); await home.click('.set>menu button:nth-child(2)'); if (i < 3) await shot(home, `reminders-${c}`); assert.ok((await fits()) <= 0, 'reminders scroll');
    await home.click('.fx button'); const card = await page(app, 'card.html'); await card.waitForFunction(() => document.getElementById('ref').textContent && innerHeight !== 200); await shot(card, `card-${i}-${c}`); assert.ok(!/undefined|\{\w+\}/.test(await card.evaluate(() => document.body.innerText)));
    assert.equal(await card.evaluate(() => document.documentElement.scrollHeight - innerHeight), 0); await card.click('#x').catch(() => {}); await gone(app, 'card.html');
  }
  const seen = (await data(app)).state.reminded; await app.evaluate(() => { global.waqfaTest.data.state.remindMs = 61 * 60000; global.waqfaTest.jump(1000); }); const auto = await page(app, 'card.html'); assert.equal((await data(app)).state.reminded, seen + 1); await auto.waitForSelector('#set'); await auto.click('#set').catch(() => {}); await gone(app, 'card.html'); await home.waitForSelector('text=Show one now');
  }
  const looks = async (p) => (await p.screenshot()).toString('base64'), moves = async (p, ms = 1500) => { const a = await looks(p); await p.waitForTimeout(ms); return a !== (await looks(p)); };
  // Backgrounds: choose one, play it full screen with sound, and check that it moves.
  assert.equal((await home.evaluate(() => waqfa.home('info'))).scene, 'pattern'); await home.click('[data-tab=scenes]'); await home.waitForSelector('.gallery img'); await shot(home, 'desk-off'); assert.ok((await fits()) <= 0, 'desktop tab scrolls');
  if (desk) {
  // The desktop wallpaper: choose a 3D scene, stop its motion, change it with the prayer, switch it off.
  await home.click('[data-s=quds] figcaption button'); let wall = await page(app, 'wall.html'); await wall.waitForSelector('#words.in'); await home.waitForSelector('[data-s=quds].on'); await shot(home, 'desk-on'); assert.ok((await fits()) <= 0, 'desktop choices scroll');
  const about = () => wall.evaluate(() => ({ name: v.name, photo: stage.loaded, panel: $('panel').className, rows: $('times').children.length, still, sound: !!v.sound, words: $('words').className, h: innerHeight })); await shot(wall, 'wall-quds'); let a = await about(); console.log(a, await app.evaluate(() => global.waqfaTest.wall())); assert.ok(a.name === 'quds' && a.photo && a.panel && a.rows === 5 && !a.still && !a.sound && a.words); assert.ok(await moves(wall), 'wallpaper stands still');
  for (const [n, t] of [['lake', '06:55'], ['madinah', '17:40'], ['suleymaniye', '20:00'], ['kaaba', '14:00']]) { await to(app, `2026-12-23T${t}:00+03:00`); await home.evaluate((n) => waqfa.home('wall', { wallScene: n }), n); await wall.waitForFunction((n) => v.name === n && stage.loaded, n); await wall.waitForTimeout(3000); await shot(wall, `wall-${n}`); }
  await app.evaluate(() => global.waqfaTest.notice('Asr in 10 min', 'Finish your thought and save your work.')); await wall.waitForSelector('#note:not([hidden])'); await shot(wall, 'wall-note');
  await app.evaluate(({ dialog }, f) => { dialog.showOpenDialog = async () => ({ filePaths: [f] }); }, path.join(__dirname, '../src/ui/photos/small/lake.jpg')); await home.evaluate(() => scenes()); await home.click('[data-s=own] .view'); await wall.waitForFunction(() => v.name === 'own' && stage.loaded); await home.waitForSelector('[data-s=own].on img'); await shot(home, 'desk-own'); await home.click('[data-s=quds] figcaption button'); await wall.waitForFunction(() => v.name === 'quds' && stage.loaded);
  await home.click('#wallPanel'); await wall.waitForFunction(() => $('panel').className === ''); await home.click('#wallMotion'); await wall.waitForFunction(() => still); await home.click('#wallWords'); await wall.waitForFunction(() => $('words').className === ''); await wall.waitForTimeout(4000); assert.ok(!(await moves(wall)), 'still wallpaper moves'); 
  // Sound: a recitation with its words, quiet time, the next one, and silence at once during a call.
  await wall.evaluate(() => { MIN = 1000; }); await home.click('#wallSound'); await home.waitForSelector('#wallPlay'); await wall.waitForFunction(() => v.hear, null, { timeout: 120000 }); await wall.waitForFunction(() => reader.on && reader.at > 0.3); assert.equal(await wall.evaluate(() => !!amb.playing), false, 'nature sound under a recitation');
  await home.waitForSelector('text=Read by Ali'); await shot(home, 'desk-sound'); const said = await wall.evaluate(() => item.ref + item.text); await wall.waitForFunction(() => !reader.on && quietFrom, null, { timeout: 40000 }); assert.equal(await wall.evaluate(() => item.ref + item.text), said); const rest = Date.now(); await wall.waitForFunction((s) => reader.on && item.ref + item.text !== s, said, { timeout: 15000 }); console.log('quiet for', Date.now() - rest); assert.ok(Date.now() - rest > 4500, 'no quiet time');
  await app.evaluate(() => global.waqfaTest.call(true)); await wall.waitForFunction(() => !reader.on && !v.hear); await app.evaluate(() => global.waqfaTest.call(false)); await wall.waitForFunction(() => v.hear); assert.equal(await wall.evaluate(() => reader.on), false); await wall.waitForFunction(() => reader.on, null, { timeout: 15000 });
  await home.selectOption('#wallGap', '15'); await wall.waitForFunction(() => v.gap === 15); await home.selectOption('#wallPlay', 'both'); await wall.waitForFunction(() => v.sound && v.hear && amb.playing); await home.selectOption('#wallPlay', 'nature'); await wall.waitForFunction(() => v.sound && !v.hear && !reader.on && amb.context); await home.selectOption('#wallPlay', 'voice'); await wall.waitForFunction(() => v.hear && !v.sound);
  for (const c of ['tr', 'ar', 'en']) { await home.evaluate((c) => waqfa.home('language', c), c); await home.evaluate(() => refresh()); await home.waitForFunction((c) => document.documentElement.lang === c && document.querySelector('.hear'), c); await shot(home, `desk-sound-${c}`); assert.ok((await fits()) <= 0, 'sound choices scroll'); }
  await home.click('#wallWords'); await wall.waitForFunction(() => $('words').className === 'in'); await shot(wall, 'wall-voice'); await home.click('#wallWords');
 
  await home.click('#mix'); await wall.waitForFunction(() => Scenes.PHOTOS.includes(v.name)); const first = await wall.evaluate(() => v.name); await jump(app, 11); await wall.waitForFunction((n) => v.name !== n && stage.loaded, first); await to(app, '2026-12-23T14:00:00+03:00'); await home.click('[data-s=lake] .view'); await wall.waitForFunction(() => v.name === 'lake'); assert.equal(app.windows().some((w) => w.url().includes('show.html')), false); await home.click('#auto'); await wall.waitForFunction(() => v.name === 'kaaba'); assert.equal((await data(app)).settings.wallScene, 'auto'); await home.click('#wallMotion'); await home.click('#wallWords'); await home.click('#wallSound'); await home.click('#wall'); await gone(app, 'wall.html'); assert.equal((await data(app)).settings.wall, false);
  }
  await home.click('#placeApp'); await home.waitForSelector('.gallery figure'); await shot(home, 'scenes'); assert.ok((await fits()) <= 0, 'backgrounds scroll');
  await home.click('[data-s=mosque] figcaption button'); await home.waitForSelector('[data-s=mosque].on'); assert.equal((await data(app)).settings.scene, 'mosque');
  const list = desk ? ['kaaba', 'madinah', 'quds', 'sultanahmet', 'suleymaniye', 'istanbul', 'lake'] : ['sky', 'mosque', 'sea', 'lanterns', 'rain', 'pattern'];
  if (desk) await home.click('#placeDesk'); await home.evaluate(() => waqfa.home('wall', { wallPlay: 'nature' }));
  for (const n of list) {
    if (n === list[0]) { if (desk) await home.evaluate((n) => waqfa.home('play', n), n); else await home.click(`[data-s=${n}] .view`); } const show = await page(app, 'show.html'); if (n === list[0]) { await show.waitForSelector('#words.in'); } else await show.click('#fwd');
    const before = await looks(show), r = await show.evaluate(async () => { const x = amb.context.createAnalyser(); amb.out.connect(x); await new Promise((r) => setTimeout(r, 1500)); const d = new Float32Array(2048); let peak = 0; for (let i = 0; i < 20; i++) { x.getFloatTimeDomainData(d); peak = Math.max(peak, ...d.map(Math.abs)); await new Promise((r) => setTimeout(r, 50)); } return { name, photo: stage.photo && stage.loaded, peak: +peak.toFixed(3) }; }); r.moves = before !== (await looks(show)); console.log(r); assert.equal(r.photo, desk); assert.equal(r.name, n); assert.ok(r.moves || n === 'sky'); assert.ok(r.peak > 0.002 && r.peak < 0.9, 'sound'); await shot(show, `show-${n}`);
    if (n === list.at(-1)) { await show.click('#snd'); await show.waitForSelector('text=Turn sound on'); await show.keyboard.press('Escape').catch(() => {}); await gone(app, 'show.html'); }
  }

  if (desk) { // the full-screen player recites too
    await home.evaluate(() => waqfa.home('wall', { wallPlay: 'voice' })); await home.evaluate(() => waqfa.home('play', 'kaaba')); const s = await page(app, 'show.html'); await s.waitForFunction(() => reader.on && reader.at > 0.3); assert.equal(await s.evaluate(() => amb.playing), ''); await s.click('#snd'); await s.waitForFunction(() => !reader.on); await s.keyboard.press('Escape').catch(() => {}); await gone(app, 'show.html');
    assert.deepEqual(errs, []); await app.close(); return console.log('e2e passed: desk'); }
  // Al-Ma'thurat: every page fits, the place is kept, and the short version is shorter.
  await home.click('[data-tab=adhkar]'); await home.waitForSelector('text=1 of 39'); await home.click('.d-tap'); await home.waitForSelector('text=2 of 39'); const place = () => home.textContent('.d-place');
  for (const h of [680, tall0]) { await home.evaluate(() => { localStorage.place = ''; }); await size0(h); for (const c of ['en', 'tr', 'ar']) { await home.evaluate((c) => waqfa.home('language', c), c); await home.evaluate(() => { localStorage.place = ''; return refresh(); }); await home.waitForFunction((c) => document.documentElement.lang === c, c); await home.waitForTimeout(400);
    const r = await home.evaluate(async () => { const all = await waqfa.home('adhkar'), out = []; let worst = 0; for (const d of [...all.morning, ...all.evening.slice(-2)]) for (let n = 0; n < (d.parts.length > 1 ? d.parts.length : 1); n++) { Adhkar.run(document.getElementById('dbox'), [d], L, () => {}, { at: [0, n], save() {} }); const o = document.documentElement.scrollHeight - innerHeight; if (o > 0) out.push([d.ref, n, o]); } return out; }); console.log('mathurat', h, c, JSON.stringify(r)); assert.deepEqual(r, [], 'adhkar scroll'); }
    }
  await home.evaluate((c) => waqfa.home('language', c), 'en'); for (const [k, at] of [['1', [2, 0]], ['2', [3, 0]], ['3', [4, 2]], ['4', [10, 2]], ['5', [19, 1]], ['6', [38, 1]]]) { await home.evaluate((at) => { localStorage.place = `${info.today} ${dset} false|${JSON.stringify(at)}`; return refresh(); }, at); await home.waitForTimeout(200); await shot(home, `mathurat-${k}`); }
  assert.match(await place(), /^39 of 39/); await home.click('.d-back'); await home.click('#brief'); await home.waitForSelector('text=1 of 24'); await shot(home, 'mathurat-short'); await home.click('#brief'); await home.waitForFunction(() => /of 39/.test(document.querySelector('.d-place').textContent));
  await home.emulateMedia({ colorScheme: 'dark' }); await home.click('[data-tab=settings]'); await home.click('text=Prayer times'); await shot(home, 'dark-settings'); await home.click('text=Calendar'); await shot(home, 'dark-calendar'); await home.click('text=Today'); await shot(home, 'dark-today'); await home.emulateMedia({ colorScheme: 'light' });
  await to(app, '2026-12-23T15:26:30+03:00'); let lock = await page(app, 'lock.html'); await lock.waitForSelector("text=I'm going to pray"); await shot(lock, '5-lock');
  assert.equal(await lock.locator('text=Yes, I prayed').count(), 0);
  for (const [c, dir] of [['ar', 'rtl'], ['tr', 'ltr'], ['en', 'ltr']]) {
    await home.evaluate((c) => waqfa.home('language', c), c); await lock.waitForFunction((c) => document.documentElement.lang === c, c); assert.equal(await lock.evaluate(() => document.documentElement.dir), dir); if (c !== 'en') await shot(lock, `lock-${c}`);
    await home.evaluate((c) => { document.querySelector('[data-tab=calendar]').click(); }, c); await home.waitForTimeout(300); if (c !== 'en') { await shot(home, `calendar-${c}`); await home.click('[data-tab=today]'); await shot(home, `today-${c}`); await home.click('[data-tab=adhkar]'); await home.waitForSelector('.d-tap'); await shot(home, `adhkar-${c}`); await home.click('[data-tab=scenes]'); await home.waitForSelector('.gallery figure'); await shot(home, `scenes-${c}`); await home.click('[data-tab=settings]'); await shot(home, `settings-${c}`); }
    for (const p of [lock, home]) assert.ok(!/undefined|\{\w+\}/.test(await p.evaluate(() => document.body.innerText)), c);
  }
  for (let i = 0; i < 2; i++) { lock = await page(app, 'lock.html'); await lock.click('text=5 more minutes', { timeout: 5000 }).catch(() => {}); await gone(app, 'lock.html'); await jump(app, 5.1); }
  lock = await page(app, 'lock.html'); await lock.waitForSelector('text=is waiting'); assert.equal(await lock.locator('text=more minutes').count(), 0); await shot(lock, '6-blocked');

  await app.evaluate(({ app }) => app.exit(0)); app = await start(); app.on('window', watch); await to(app, '2026-12-23T15:40:00+03:00'); for (let i = 0; ; i++) try { lock = await page(app, 'lock.html'); await lock.waitForSelector('text=is waiting'); break; } catch (e) { if (i > 2 || !/closed/.test(e.message)) throw e; } // still locked after a restart; a lock for the real time of day may show first and close
  await lock.click('text=Use password'); assert.ok(await lock.locator('#pw').isDisabled()); await lock.waitForFunction(() => !document.getElementById('pw').disabled, null, { timeout: 15000 });
  await lock.fill('#pw', 'wrong'); await lock.click('text=Open the PC'); await lock.waitForSelector('text=not right'); await lock.fill('#pw', code); await lock.click('text=Open the PC'); await gone(app, 'lock.html');
  assert.ok((await data(app)).log['2026-12-23'].prayers.asr.password);

  await to(app, '2026-12-23T17:47:30+03:00'); lock = await page(app, 'lock.html'); await lock.fill('#note', 'fixing the login test'); await lock.click('text=5 more minutes', { timeout: 5000 }).catch(() => {}); await gone(app, 'lock.html'); assert.equal(await app.evaluate(() => global.waqfaTest.notes()), false);
  await jump(app, 5.1); lock = await page(app, 'lock.html'); await lock.waitForFunction(() => document.getElementById('note').value === 'fixing the login test');
  await lock.click("text=I'm going to pray"); await lock.waitForSelector('#count:visible'); await shot(lock, '7-praying');
  const home2 = await page(app, 'home.html'); for (const n of ['sea', 'lanterns', 'rain', 'pattern', 'mosque']) { await home2.evaluate((n) => waqfa.home('scene', n), n); await lock.evaluate(() => waqfa.lock('view').then(take)); await shot(lock, `7-praying-${n}`); }
  await jump(app, 10.1); await lock.waitForSelector('text=Did you pray Maghrib?'); await shot(lock, '8-ask'); await lock.click('text=Yes, I prayed');
  await lock.waitForSelector('.d-tap'); await shot(lock, '8b-adhkar'); for (let i = 0; i < 3; i++) await lock.click('.d-tap'); await lock.waitForSelector('text=2 of 4');
  await lock.click('.d-next:not(.d-back)'); await lock.waitForSelector('text=3 of 4'); await lock.click('.d-next:not(.d-back)'); await lock.waitForSelector('text=4 of 4'); await lock.click('.d-tap').catch(() => {}); await gone(app, 'lock.html');
  assert.equal((await data(app)).log['2026-12-23'].adhkar.after, 1);
  const note = await page(app, 'note.html'); await note.waitForSelector('text=fixing the login test'); await shot(note, '8c-note'); await note.click('#ok').catch(() => {}); await gone(app, 'note.html'); assert.equal((await data(app)).state.note, '');
  assert.equal((await data(app)).log['2026-12-23'].prayers.maghrib.status, 'prayed');

  await app.evaluate(() => { const d = global.waqfaTest.data; d.state.workMs = 91 * 60000; global.waqfaTest.jump(1000); }); lock = await page(app, 'lock.html'); await shot(lock, '9-break');
  const alt = await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('lock.html')); w.close(); return { open: !w.isDestroyed(), top: w.isAlwaysOnTop(), b: w.getBounds() }; }); assert.ok(alt.open && alt.top); console.log(alt.b);
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('lock.html')).webContents.forcefullyCrashRenderer());
  await new Promise((r) => setTimeout(r, 1500)); console.log('after a crash, lock windows:', await app.evaluate(() => global.waqfaTest.locks));
  await jump(app, 10.1); await gone(app, 'lock.html'); assert.equal((await data(app)).log['2026-12-23'].breaks.taken, 1); await (await page(app, 'card.html')).waitForSelector('text=Your break is over'); await shot(await page(app, 'card.html'), '10-break-over');
  assert.deepEqual(errs, []); await app.evaluate(({ app }) => app.exit(0)); console.log('e2e passed'); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
