// The mushaf: pages, verses, search, bookmarks and recitation, in the real app. Run like e2e.js: node scripts/e2e-quran.js <screenshot dir>
// It downloads the page fonts and a few recitations, as the app does. WAQFA_FONTS can name a folder that already has the fonts.
process.env.TZ = 'Europe/Istanbul';
const { _electron } = require('playwright-core'), assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const shots = process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), 'shots')), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'waqfa')); fs.mkdirSync(shots, { recursive: true });
let last;
(async () => {
  const app = await _electron.launch({ executablePath: require('electron'), args: ['--no-sandbox', path.join(__dirname, '..')], env: { ...process.env, WAQFA_DATA: dir } });
  const page = async (name) => { for (let i = 0; i < 100; i++) { const p = app.windows().find((w) => w.url().includes(name)); if (p) return p; await new Promise((r) => setTimeout(r, 100)); } throw Error('no ' + name); };
  const home = await page('home.html'), errs = []; last = home; home.on('pageerror', (e) => errs.push(e.message)); home.setDefaultTimeout(20000);
  const shot = async (n) => { await home.waitForTimeout(400); await home.screenshot({ path: `${shots}/mushaf-${n}.png` }); }, data = () => app.evaluate(() => JSON.parse(JSON.stringify(global.waqfaTest.data.quran)));
  const size = (w, h) => app.evaluate(({ BrowserWindow }, [w, h]) => BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().includes('home.html')).setContentSize(w, h), [w, h]), offline = (on) => app.evaluate(({ session }, on) => session.defaultSession.webRequest.onBeforeRequest(...(on ? [{ urls: ['https://*/*'] }, (_, done) => done({ cancel: true })] : [null])), on);
  const until = async (fn, why, arg) => home.waitForFunction(fn, arg).catch(() => { throw Error(why); }), sel = () => home.evaluate(() => Q.sel), at = (s, a) => home.evaluate(([s, a]) => Q.index.surahs[s - 1].first + a - 1, [s, a]);
  await app.evaluate(() => { global.waqfaTest.idle(0); global.waqfaTest.to(+new Date('2026-12-22T14:00:00+03:00')); });
  const pw = home.locator('input[type=password]'); await pw.nth(0).fill('walk1'); await pw.nth(1).fill('walk1'); await home.click('button:text-is("Start")'); await home.click('text=I wrote it down'); await home.waitForSelector('.arch'); await size(1200, 810);

  // Without the internet the text stands in, and the pages come as soon as they can be downloaded.
  await offline(true); await home.click('[data-tab=quran]'); await home.waitForSelector('#qRetry'); assert.match(await home.textContent('.q-sheet'), /ٱلْعَـٰلَمِينَ|ٱلْعَٰلَمِينَ/); await shot('offline'); await offline(false);
  if (process.env.WAQFA_FONTS) fs.cpSync(process.env.WAQFA_FONTS, path.join(dir, 'mushaf'), { recursive: true });
  await home.click('#qRetry'); await home.waitForSelector('.pg'); await until(() => !document.querySelector('.book.wait') && document.fonts.check('20px QM1'), 'the first page was not drawn'); await shot('first');

  // Every page: 15 lines that fit the frame, each verse once, in order.
  const seen = await home.evaluate(async () => { const all = []; for (let p = 1; p < 605; p += 2) for (const x of await waqfa.home('mushaf', [p, p + 1])) all.push([x.from, x.to, x.lines.length, x.lines.flat().filter((r) => r[2] && r[0] !== 'b').map((r) => r[0])]); return all; });
  assert.equal(seen.length, 604); assert.deepEqual(seen.flatMap((x) => x[3]), Array.from({ length: 6236 }, (_, i) => i)); assert.ok(seen.every((x, i) => x[2] === (i < 2 ? 8 : 15) && x[3][0] === x[0] && x[3].at(-1) === x[1]));
  for (const p of [3, 42, 255, 577, 604]) {
    await home.evaluate((p) => goPage(p), p); await until((p) => document.querySelector('.pg footer')?.textContent === arNum(p) && !document.querySelector('.book.wait') && document.fonts.check(`20px QM${Q.pages[0].font}`), `page ${p}`, p);
    const f = await home.evaluate(() => { const g = document.querySelector('.pg').getBoundingClientRect(), b = document.querySelector('.book-in'); return { full: [...document.querySelectorAll('.ln')].filter((l, i) => Q.pages[0].widths[i] > 15000).map((l) => { const a = l.querySelector('[data-n]').getBoundingClientRect(), z = [...l.querySelectorAll('[data-n]')].at(-1).getBoundingClientRect(); return [(g.right - a.right) / g.width, (z.left - g.left) / g.width]; }), over: b.scrollHeight - b.clientHeight }; });
    assert.ok(f.over <= 0, `page ${p} fits`); for (const [a, b] of f.full) assert.ok(a > 0.05 && a < 0.09 && b > 0.05 && b < 0.09, `page ${p}: a line reaches ${a} and ${b}`);
  }

  // Go to a verse, step through the verses over a page, and to a surah.
  await home.fill('#qFind', '2:255'); await home.waitForSelector('#qHits .it'); await home.press('#qFind', 'Enter'); await home.waitForSelector('.v-head h2:has-text("2:255")'); await home.waitForSelector('.v-tr:has-text("Ever-Living")'); assert.equal(await sel(), await at(2, 255)); await shot('verse');
  await home.locator('#qFind').blur(); await home.keyboard.press('ArrowDown'); await home.keyboard.press('ArrowDown'); await home.waitForSelector('.v-head h2:has-text("2:257")'); assert.equal(await home.evaluate(() => Q.pages[0].page), 43); await home.keyboard.press('ArrowUp'); await home.waitForSelector('.v-head h2:has-text("2:256")'); assert.equal(await home.evaluate(() => Q.pages[0].page), 42);
  await home.fill('#qFind', 'yasin'); await home.waitForSelector('#qHits .it:has-text("Ya-Sin"), #qHits .it:has-text("Yasin")'); await home.click('#qHits .it'); await home.waitForSelector('text=page 440 of 604');
  // Search by words: the same words are marked on the page.
  await home.fill('#qFind', 'يا أيها الذين آمنوا'); await home.waitForSelector('.v-head h2:has-text("89 verses")'); await home.click('.it.hit >> nth=0'); await home.waitForSelector('.v-head h2:has-text("2:104")'); assert.equal(await home.locator('.book .hit').count(), 3); await shot('found');
  await home.fill('#qFind', 'patience'); await home.waitForSelector('.hit-tr'); await home.press('#qFind', 'Escape'); await home.waitForSelector('#q_mine, .v-head');

  // Bookmarks and notes are kept, and come back with a backup.
  await home.evaluate(() => goVerse(Q.index.surahs[17].first + 9)); await home.waitForSelector('.v-head h2:has-text("18:10")'); await home.click('.mk-green'); await until(() => document.querySelectorAll('.book [data-c=green]').length > 5, 'the bookmark shows on the page'); await home.fill('#qNote', 'The cave'); await home.locator('#qNote').blur(); await home.waitForTimeout(300);
  assert.deepEqual((await data()).marks, { '18:10': 'green' }); assert.deepEqual((await data()).notes, { '18:10': 'The cave' }); await home.click('#qShut'); await home.click('#q_marks'); await home.waitForSelector('#qMarks .it:has-text("The cave")'); await home.evaluate(() => goPage(1)); await home.click('#qMarks .it'); await home.waitForSelector('.v-head h2:has-text("18:10")');
  await home.click('#qCopy'); await home.waitForSelector('#qCopy.done'); assert.match(await app.evaluate(({ clipboard }) => clipboard.readText()), /18:10$/);
  // Tafsir
  if (!(await home.evaluate(() => $('qTaf').open))) await home.click('#qTaf summary'); await until(() => document.querySelector('.taf').textContent.length > 60, 'no tafsir');

  // Hidden verses appear one by one.
  await home.evaluate(() => goPage(300)); await home.click('#qHide'); assert.equal(await home.locator('.book .known').count(), 0); await home.keyboard.press('ArrowDown'); await until(() => document.querySelectorAll('.book .known').length > 0, 'nothing appeared'); await shot('hidden'); await home.click('#qHide');
  // Two pages, and the whole screen.
  await home.click('#qTwo'); await until(() => document.querySelectorAll('.pg').length === 2, 'two pages'); assert.deepEqual(await home.evaluate(() => Q.pages.map((p) => p.page)), [299, 300]); assert.ok(await home.evaluate(() => { const [a, b] = [...document.querySelectorAll('.pg')].map((x) => x.getBoundingClientRect().left); return a > b; }), 'the first page is on the right'); await shot('two'); await home.keyboard.press('Escape'); await home.keyboard.press('ArrowLeft'); await until(() => Q.pages[0].page === 301, 'the left arrow goes on');
  await home.click('#qFull'); await until(() => document.body.classList.contains('full'), 'full screen'); await shot('full'); await home.keyboard.press('Escape'); await home.keyboard.press('Escape'); await until(() => !document.body.classList.contains('full'), 'Esc leaves the full screen'); await size(1200, 810); await home.click('#qTwo'); await until(() => document.querySelectorAll('.pg').length === 1, 'one page');

  // Recitation: each verse twice, a passage of two verses, then it stops by itself. The page follows.
  await home.evaluate(() => { localStorage.qr_part = 'own'; Play.own = { s: 112, a: 1, b: 2 }; localStorage.qr_each = '2'; localStorage.qr_speed = '1.5'; window.said = []; const say = Play.say; Play.say = (n) => { said.push(n); return say(n); }; });
  await home.evaluate(() => goVerse(Q.index.surahs[111].first)); await home.click('#qPlay'); await until(() => Play.sound && !Play.sound.paused && Play.sound.currentTime > 0.2, 'no sound'); assert.ok(await home.locator('.book .on').count()); await shot('listen');
  await home.waitForFunction(() => !Play.on, null, { timeout: 60000 }); const first = await at(112, 1); assert.deepEqual(await home.evaluate(() => said), [first, first, first + 1, first + 1]);
  await home.evaluate(() => { localStorage.qr_part = 'on'; localStorage.qr_each = '1'; }); await home.evaluate(() => Play.start(Q.index.surahs[0].first + 6)); await until(() => Q.pages[0].page === 2 && Play.n === 7, 'the page turns with the recitation');
  // A lock stops it.
  await app.evaluate(() => global.waqfaTest.jump(90 * 60000)); await page('lock.html'); await until(() => Play.held && (!Play.sound || Play.sound.paused), 'the recitation stops when the lock opens');
  assert.ok(fs.readdirSync(path.join(dir, 'mushaf')).filter((f) => f.endsWith('.woff2')).length > 2); console.log('fonts on this PC:', fs.readdirSync(path.join(dir, 'mushaf')).length);
  assert.deepEqual(errs, []); console.log('mushaf ok'); await app.evaluate(({ app }) => app.exit(0)).catch(() => {});
})().catch(async (e) => { console.error(e); await last?.screenshot({ path: `${shots}/mushaf-failed.png` }).catch(() => {}); process.exit(1); });
