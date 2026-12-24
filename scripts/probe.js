// A temporary look at a crash that only Windows shows.
process.env.TZ = 'Europe/Istanbul'; const { _electron } = require('playwright-core'), fs = require('fs'), os = require('os'), path = require('path'); const keep = path.join(os.tmpdir(), 'probe-fonts');
const pick = (list) => ({ js: `const was = inks; inks = () => { was(); const s = $('tajInk'); s.textContent = s.textContent.replace(/override-colors:([^}]*)/g, (_, x) => 'override-colors:' + x.split(',').filter((c) => [${list}].includes(parseInt(c))).join(',')); }` });
const V = { n2: pick([6, 9]), n4: pick([3, 6, 8, 9]), n8: pick([1, 2, 3, 4, 5, 6, 7, 8]), no0: pick([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]), hi: pick([8, 9, 10, 11, 12, 13, 14, 15]), only0: pick([0]), low4: pick([0, 1, 2, 3]),
  fixed: { js: "const was = inks; let done; inks = () => { if (done) return; was(); const s = $('tajInk'); s.textContent = s.textContent.replace(/font-family:[^;]*/g, 'font-family:' + Array.from({ length: 604 }, (_, i) => 'QT' + (i + 1)).join(',')); done = 1; }" },
  noOverride: { js: 'inks = () => {}' }, builtin: { js: "const was = inks; inks = () => { was(); const s = $('tajInk'); s.textContent = s.textContent.replace(/override-colors:[^}]*/g, 'base-palette:2'); }" }, one: pick([6]), base: {} };
const one = async (name, v) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'w')); if (fs.existsSync(keep)) fs.cpSync(keep, path.join(dir, 'mushaf'), { recursive: true });
  const app = await _electron.launch({ executablePath: require('electron'), args: ['--no-sandbox', ...(v.args || []), path.join(__dirname, '..')], env: { ...process.env, WAQFA_DATA: dir } }); let h, at = 'start'; for (let i = 0; i < 100 && !(h = app.windows().find((w) => w.url().includes('home.html'))); i++) await new Promise((r) => setTimeout(r, 100));
  await app.evaluate(({ app }) => { global.gone = null; app.on('render-process-gone', (_, w, d) => { global.gone = d; }); global.waqfaTest.idle(0); global.waqfaTest.to(+new Date('2026-12-22T14:00:00+03:00')); }); h.setDefaultTimeout(15000); await h.waitForTimeout(1500); h.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log(name, 'console', m.text().slice(0, 200)));
  try {
    const pw = h.locator('input[type=password]'); await pw.nth(0).fill('walk1'); await pw.nth(1).fill('walk1'); await h.click('button:text-is("Start")'); await h.click('text=I wrote it down'); await h.waitForSelector('.arch'); if (v.js) await h.evaluate(`${v.js.startsWith('const') ? `{${v.js}}` : v.js};0`);
    at = 'open'; await h.click('[data-tab=quran]'); await h.waitForSelector('.pg'); await h.waitForFunction(() => !document.querySelector('.book.wait')); at = 'first page drawn'; await h.waitForTimeout(700);
    for (const p of [3, 42, 60, 255, 307, 577, 604, 1, 77, 120, 340, 500, 21, 200, 410, 90, 560]) { at = `going to ${p}`; await h.evaluate((p) => goPage(p), p); await h.waitForFunction((p) => Q.pages[0].page === p && !document.querySelector('.book.wait'), p); at = `on ${p}`; await h.waitForTimeout(900); }
    at = 'all'; console.log(name, 'ok');
  } catch (e) { console.log(name, 'FAILED', at, e.message.split('\n')[0]); if (at === 'start') console.log(await h.evaluate(() => document.body.innerText.slice(0, 200) + location.href).catch((x) => x.message)); }
  console.log(name, JSON.stringify(await app.evaluate(() => global.gone).catch((e) => e.message.slice(0, 80)))); if (!fs.existsSync(keep) && fs.existsSync(path.join(dir, 'mushaf'))) fs.cpSync(path.join(dir, 'mushaf'), keep, { recursive: true }); await app.evaluate(({ app }) => app.exit(0)).catch(() => {});
};
(async () => { for (const [n, v] of Object.entries(V).filter((_, i) => i % 4 === +(process.argv[2] ?? i % 4))) await one(n, v); })();
