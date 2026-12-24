// Windows only: with the lock up, the taskbar stays away and the lock stays still, at each size Windows can draw things.
const { _electron } = require('playwright-core'), { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const other = spawn('powershell', ['-NoProfile', '-Command', "Add-Type -AssemblyName System.Windows.Forms; $f=New-Object Windows.Forms.Form; $f.Text='Editor'; $f.WindowState='Maximized'; [Windows.Forms.Application]::Run($f)"], { stdio: 'ignore' }), bad = [];
  for (const scale of ['1', '1.25', '1.5', '1.75']) {
    const app = await _electron.launch({ executablePath: require('electron'), args: [path.join(__dirname, '..'), `--force-device-scale-factor=${scale}`], env: { ...process.env, WAQFA_DATA: fs.mkdtempSync(path.join(os.tmpdir(), 'waqfa')) } }), home = await app.firstWindow();
    await home.waitForSelector('input[type=password]'); const pw = home.locator('input[type=password]'); await pw.nth(0).fill('walk1'); await pw.nth(1).fill('walk1'); await home.locator('form button.main').click(); await home.locator('.form button.main').click(); await home.waitForSelector('.arch');
    await app.evaluate(() => { global.waqfaTest.idle(0); global.waqfaTest.data.state.activeFrom = 0; global.waqfaTest.to(+new Date('2026-12-23T15:40:00+03:00')); }); await wait(3000); assert.ok(await app.evaluate(() => global.waqfaTest.locks), 'no lock');
    // Looks 50 times a second for 8 seconds, much faster than the lock is checked.
    const r = await app.evaluate(() => new Promise((done) => { const t = global.waqfaTest, first = t.raises, seen = {}; let n = 0; const i = setInterval(() => { const f = t.flaws().join() || 'fine'; seen[f] = (seen[f] || 0) + 1; if (++n >= 400) { clearInterval(i); done({ seen, moves: t.raises - first, before: first, sizes: t.sizes() }); } }, 20); }));
    console.log('CALM', scale, JSON.stringify(r)); if (r.moves || Object.keys(r.seen).some((k) => k !== 'fine')) bad.push(scale); await app.evaluate(({ app }) => app.exit(0)).catch(() => {});
  }
  other.kill(); assert.deepEqual(bad, [], 'the lock is not still'); console.log('desktop passed: calm'); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
