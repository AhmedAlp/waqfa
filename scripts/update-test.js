// Windows only. Installs version 0.0.1, serves 0.0.2 locally, clicks "Restart to update" and checks what is installed.
const { execSync, execFileSync } = require('child_process'), fs = require('fs'), path = require('path'), http = require('http'), assert = require('assert');
const { _electron } = require('playwright-core'), asar = require('@electron/asar');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
for (const v of ['0.0.1', '0.0.2']) {
  const config = { ...require('../electron-builder.json'), extraMetadata: { version: v }, directories: { output: `dist-${v}` }, publish: { provider: 'generic', url: 'http://127.0.0.1:8123' } };
  fs.writeFileSync(`update-test-${v}.json`, JSON.stringify(config));
  execSync(`npx electron-builder --win --x64 --publish never --config update-test-${v}.json`, { stdio: 'inherit' });
}
http.createServer((q, s) => { const f = path.join('dist-0.0.2', path.basename(decodeURIComponent(q.url.split('?')[0]))); console.log('asked for', q.url); if (!fs.existsSync(f)) { s.writeHead(404); return s.end(); }
  const size = fs.statSync(f).size, m = /bytes=(\d+)-(\d*)/.exec(q.headers.range || ''); if (m && !q.headers.range.includes(',')) { const a = +m[1], b = m[2] ? +m[2] : size - 1; s.writeHead(206, { 'Content-Range': `bytes ${a}-${b}/${size}`, 'Content-Length': b - a + 1 }); return fs.createReadStream(f, { start: a, end: b }).pipe(s); }
  s.writeHead(200, { 'Content-Length': size }); fs.createReadStream(f).pipe(s); }).listen(8123);
(async () => {
  execFileSync('dist-0.0.1/Waqfa-Setup-0.0.1.exe', ['/S']);
  const dir = ['waqfa', 'Waqfa'].map((n) => path.join(process.env.LOCALAPPDATA, 'Programs', n)).find((d) => fs.existsSync(path.join(d, 'Waqfa.exe'))); assert.ok(dir, 'installed');
  const version = () => { asar.uncacheAll(); return JSON.parse(asar.extractFile(path.join(dir, 'resources', 'app.asar'), 'package.json')).version; };
  assert.equal(version(), '0.0.1');
  // The first page must come every time. When it does not, what the page said is worth more than the timeout.
  const open = async (args = []) => { const app = await _electron.launch({ executablePath: path.join(dir, 'Waqfa.exe'), args }), p = await app.firstWindow(), said = []; p.on('console', (m) => said.push(m.text())); p.on('pageerror', (e) => said.push(e.stack)); const t = Date.now();
    await p.waitForSelector('.form input[type=password]', { timeout: 30000 }).catch(async () => { await p.reload().catch(() => {}); await wait(3000); throw Error(`no first page: ${JSON.stringify({ said, now: await p.evaluate(() => [document.readyState, document.body.className, document.querySelector('#view')?.innerHTML.slice(0, 200)]).catch((e) => e.message) })}`); }); return { app, p, ms: Date.now() - t }; };
  const took = []; for (let i = 0; i < 15; i++) { const x = await open([`--user-data-dir=${fs.mkdtempSync(path.join(require('os').tmpdir(), 'waqfa'))}`]); took.push(x.ms); await x.app.evaluate(({ app }) => app.exit(0)).catch(() => {}); await x.app.close().catch(() => {}); } console.log('first page after', took.join(' '), 'ms');
  const { p } = await open(); p.setDefaultTimeout(120000);
  const pw = p.locator('input[type=password]'); await pw.nth(0).fill('walk1'); await pw.nth(1).fill('walk1'); await p.click('.form button.main'); await p.click('.form button.main');
  await p.locator('#update button').click(); console.log('clicked update');
  for (let i = 0; i < 90; i++) { await wait(1000); try { if (version() === '0.0.2') { console.log('updated to 0.0.2'); await wait(5000); console.log('running again:', execSync('tasklist').toString().includes('Waqfa.exe')); process.exit(0); } } catch {} }
  throw Error('still ' + version());
})().catch((e) => { console.error(e); process.exit(1); });
