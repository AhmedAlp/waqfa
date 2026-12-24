// Drives the page that blocks adult sites. On Windows this is the real thing, for a machine that can be thrown away: it changes the hosts file and
// the rules of the browsers, then looks with Chrome, Edge and Firefox. Elsewhere the app writes to a hosts file of its own. Run: node scripts/e2e-shield.js <screenshot dir>
const { _electron, chromium } = require('playwright-core'), { execFileSync, spawn } = require('child_process'), assert = require('assert'), dns = require('dns').promises, fs = require('fs'), os = require('os'), path = require('path');
const win = process.platform === 'win32', shots = process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), 'shots')), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'waqfa'));
if (!win) { process.env.WAQFA_HOSTS = path.join(dir, 'hosts'); fs.writeFileSync(process.env.WAQFA_HOSTS, '127.0.0.1 localhost\n'); }
const { HOSTS } = require('../src/shield'), C = require('../src/core/shield'), l = C.list(fs.readFileSync(path.join(__dirname, '../src/content/adult.gz')));
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), reg = (...a) => { try { return execFileSync('reg', a, { encoding: 'latin1', stdio: ['ignore', 'pipe', 'ignore'] }); } catch { return ''; } };
const P = 'HKLM\\SOFTWARE\\Policies\\', shut = l.names[0], rare = l.names.slice(l.top).find((d) => /^www\./.test(d) && !l.names.slice(0, l.top).some((t) => d.endsWith(t)) && !/\.(xxx|porn|adult|sex)$/.test(d));

// Every address with what the browser did: '' when the page opened.
async function chrome(channel) {
  const b = await chromium.launch({ channel, headless: true }), out = {};
  const go = async (u) => { const page = await b.newPage(); try { const r = await page.goto(u, { timeout: 30000, waitUntil: 'domcontentloaded' }); return { ok: true, ip: (await r.serverAddr())?.ipAddress, text: await page.locator('body').innerText().catch(() => '') }; } catch (e) { return { ok: false, why: (/net::(\w+)/.exec(e.message) || [])[1] || e.message.slice(0, 120) }; } };
  for (const [k, u] of Object.entries(LOOK)) out[k] = await go(u); await b.close(); return out;
}
async function firefox() {
  const exe = path.join(process.env.GECKOWEBDRIVER || '', 'geckodriver.exe'); if (!fs.existsSync(exe)) { console.log('no geckodriver'); return null; }
  const p = spawn(exe, ['--port', '4455'], { stdio: 'ignore' }); await wait(3000); const call = async (m, u, b) => (await (await fetch(`http://127.0.0.1:4455${u}`, { method: m, headers: { 'Content-Type': 'application/json' }, body: b && JSON.stringify(b) })).json()).value;
  const s = await call('POST', '/session', { capabilities: { alwaysMatch: { 'moz:firefoxOptions': { args: ['-headless'] }, timeouts: { pageLoad: 30000 } } } }), at = `/session/${s.sessionId}`, out = {}; if (!s.sessionId) console.log('firefox', s);
  for (const [k, u] of Object.entries(LOOK)) { const r = await call('POST', `${at}/url`, { url: u }), text = await call('POST', `${at}/execute/sync`, { script: 'return document.body.innerText + " " + document.documentURI', args: [] }).catch(() => ''); out[k] = { ok: !r?.error && !String(text).includes('about:neterror') && !String(text).includes('blockedByPolicy'), why: r?.message?.slice(0, 160), text: String(text) }; }
  await call('DELETE', at); p.kill(); return out;
}
const LOOK = { shut: `https://${shut}/`, under: `https://zz-test.${shut}/`, rare: `https://${rare}/`, ending: 'https://example-of-waqfa.xxx/', free: 'https://example.com/', code: 'https://github.com/', google: 'https://www.google.com/', youtube: 'https://www.youtube.com/check_content_restrictions', bing: 'https://www.bing.com/', duck: 'https://duckduckgo.com/' };
const speed = async () => { const t = []; for (const n of ['example.com', 'github.com', 'nodejs.org', 'pypi.org']) for (let i = 0; i < 5; i++) { const a = performance.now(); await dns.lookup(n); t.push(performance.now() - a); } return t.sort((a, b) => a - b)[t.length >> 1].toFixed(1); };

(async () => {
  if (win) { fs.appendFileSync(HOSTS, '\r\n10.1.2.3 dev.waqfa-test.local\r\n'); execFileSync('reg', ['add', `${P}Google\\Chrome`, '/v', 'ForceYouTubeRestrict', '/t', 'REG_DWORD', '/d', '1', '/f']); execFileSync('reg', ['add', `${P}Google\\Chrome\\URLBlocklist`, '/v', '1', '/d', 'blocked-by-work.example', '/f']); }
  const before = fs.readFileSync(HOSTS, 'latin1'), quick = win && (await speed());
  const app = await _electron.launch({ executablePath: require('electron'), args: ['--no-sandbox', path.join(__dirname, '..')], env: { ...process.env, WAQFA_DATA: dir } }), home = await app.firstWindow(); home.setDefaultTimeout(90000); const errs = []; home.on('pageerror', (e) => errs.push(e.message));
  const pw = home.locator('.form input[type=password]'); await pw.nth(0).fill('walk1'); await pw.nth(1).fill('walk1'); await home.click('.form button.main'); await home.click('.form button.main'); await home.waitForSelector('.arch');
  await app.evaluate(() => { global.waqfaTest.data.state.pausedUntil = Date.now() + 9e8; }); const call = (...a) => home.evaluate((a) => waqfa.home(...a), a), jump = (m) => app.evaluate((_, m) => global.waqfaTest.jump(m * 60000), m), open = async () => { await home.click('[data-tab=settings]'); await home.click('.set>menu button:nth-child(6)'); await home.waitForSelector('#shield h2'); }, shot = async (n) => { await wait(400); await home.screenshot({ path: `${shots}/${n}.png` }); };
  await home.evaluate(() => waqfa.home('language', 'en').then(() => refresh())); await open(); await shot('shield-off'); await home.click('#shOn'); await home.waitForSelector('.sh-top.on'); await shot('shield-on'); assert.equal(await home.textContent('#shMsg'), '');
  const text = fs.readFileSync(HOSTS, 'latin1'), x = C.read(text); assert.ok(text.startsWith(before.trimEnd())); assert.equal(x.id, l.id); console.log('SHIELD on', x);
  // Nothing about it can be undone without the password, the wait and a second click.
  assert.equal(await call('shieldOff'), null); assert.equal(await call('shieldAsk', 'nope'), false); assert.equal(await call('shieldEase', 'nope'), null); assert.equal(await call('shieldOn', 'moderate'), null);
  if (win) {
    console.log('SHIELD median lookup in ms, before and after:', quick, await speed());
    for (const n of ['www.google.com', 'www.youtube.com', shut, 'example.com']) console.log('SHIELD', n, 'v4', await dns.lookup(n, { family: 4, all: true }).catch((e) => e.code), 'v6', await dns.lookup(n, { family: 6, all: true }).catch((e) => e.code));
    assert.match(reg('query', `${P}Google\\Chrome`), /ForceYouTubeRestrict\s+REG_DWORD\s+0x1/, "an employer's rule was changed"); assert.match(reg('query', `${P}Microsoft\\Edge`), /ForceYouTubeRestrict\s+REG_DWORD\s+0x2/);
    const bad = []; for (const [name, run] of [['chrome', () => chrome('chrome')], ['msedge', () => chrome('msedge')], ['firefox', firefox]]) {
      const r = await run(); if (!r) { bad.push(name); continue; } for (const [k, v] of Object.entries(r)) console.log('SHIELD', name, k, v.ok ? 'opened' : 'stopped', v.ip || '', v.why || '', k === 'youtube' ? JSON.stringify(v.text) : '');
      for (const k of ['shut', 'under', 'rare', 'ending']) if (r[k].ok) bad.push(`${name} opened ${k}`); for (const k of ['free', 'code', 'google', 'youtube', 'bing', 'duck']) if (!r[k].ok) bad.push(`${name} stopped ${k}`);
      for (const k of ['under', 'ending']) if (!/ERR_BLOCKED_BY_ADMINISTRATOR|blockedByPolicy/.test(r[k].why)) bad.push(`${name} has no rule of its own for ${k}`); // these names do not exist, so a page that does not open proves nothing
      if (!/DNS restrictions are on\s+Strict/.test(r.youtube.text)) bad.push(`${name} youtube is not strict`);
      if (r.google.ip && r.google.ip !== x.pins.google) bad.push(`${name} google at ${r.google.ip}`);
    }
    // Windows' own antivirus must not take the file for an attack.
    const mp = path.join(process.env.ProgramFiles, 'Windows Defender', 'MpCmdRun.exe'); try { console.log('SHIELD defender', execFileSync(mp, ['-Scan', '-ScanType', '3', '-File', HOSTS, '-DisableRemediation'], { encoding: 'utf8' }).trim()); } catch (e) { console.log('SHIELD defender', e.status, e.stdout, e.stderr); if (/threat/i.test(e.stdout || '')) bad.push('defender'); }
    assert.deepEqual(bad, []);
  }
  // Someone takes it out: the page says so and puts it back.
  fs.writeFileSync(HOSTS, C.strip(text), 'latin1'); await open(); await home.waitForSelector('.sh-top.bad'); await shot('shield-gone'); await home.click('#shFix'); await home.waitForSelector('.sh-top.on');
  await home.click('#sh_moderate'); await home.fill('#askPw', 'walk1'); await home.click('#askYes'); await home.waitForSelector('#sh_moderate[aria-pressed=true]:not([disabled])'); assert.equal(C.read(fs.readFileSync(HOSTS, 'latin1')).youtube, 'moderate'); await home.click('#sh_strict'); await home.waitForSelector('#sh_strict[aria-pressed=true]:not([disabled])');
  await home.click('#shStop'); await home.fill('#askPw', 'walk1'); await home.click('#askYes'); await home.waitForSelector('#shKeep'); await shot('shield-waiting'); assert.equal(await call('shieldOff'), null, 'off before the wait is over');
  await jump(C.WAIT / 60000 - 1); assert.equal(await call('shieldOff'), null); await home.click('#shKeep'); await home.waitForSelector('#shStop'); await home.click('#shStop'); await home.fill('#askPw', 'walk1'); await home.click('#askYes'); await home.waitForSelector('#shKeep');
  for (const c of ['ar', 'tr', 'en']) { await call('language', c); await home.evaluate(() => refresh()); await open(); await home.waitForSelector('#shKeep'); await shot(`shield-${c}`); assert.ok((await home.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0); }
  await jump(C.WAIT / 60000 + 1); await open(); await home.waitForSelector('#shNow'); await home.click('#shNow'); await home.waitForSelector('#shOn:not([disabled])'); assert.equal(fs.readFileSync(HOSTS, 'latin1').trimEnd(), before.trimEnd());
  if (win) { const left = reg('query', `${P}Google\\Chrome`, '/s'); assert.match(left, /ForceYouTubeRestrict\s+REG_DWORD\s+0x1/); assert.match(left, /blocked-by-work/); assert.ok(!/7\d{4}|SafeSearch/.test(left), left); for (const k of [`${P}Microsoft\\Edge`, `${P}Mozilla\\Firefox`, `${P}Vivaldi`, 'HKLM\\SOFTWARE\\Waqfa\\Shield']) assert.equal(reg('query', k, '/s').trim(), '', k); }
  assert.deepEqual(errs, []); await app.evaluate(({ app }) => app.exit(0)).catch(() => {}); console.log('desktop passed: blocking adult sites', shots); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
