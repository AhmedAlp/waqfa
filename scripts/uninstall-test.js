// Windows only, on a machine that can be thrown away. Installs the app just built, blocks adult sites, updates over it (the blocking stays) and removes the app (the blocking goes).
const { execFileSync, spawnSync } = require('child_process'), fs = require('fs'), path = require('path'), assert = require('assert');
const { HOSTS } = require('../src/shield'), C = require('../src/core/shield'), setup = `dist/Waqfa-Setup-${require('../package.json').version}.exe`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), text = () => fs.readFileSync(HOSTS, 'latin1'), policies = () => { try { return execFileSync('reg', ['query', 'HKLM\\SOFTWARE\\Policies\\Mozilla\\Firefox', '/s'], { encoding: 'latin1', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1 << 26 }).trim(); } catch { return ''; } };
(async () => {
  const before = text(); execFileSync(setup, ['/S']);
  const dir = ['waqfa', 'Waqfa'].map((n) => path.join(process.env.LOCALAPPDATA, 'Programs', n)).find((d) => fs.existsSync(path.join(d, 'Waqfa.exe'))), exe = path.join(dir, 'Waqfa.exe'), run = (a) => spawnSync(exe, [a]).status;
  assert.equal(run('--shield=has'), 1); assert.equal(run(C.word('strict', { google: '216.239.38.120', youtube: '216.239.38.120' })), 0); assert.ok(C.read(text())); assert.equal(run('--shield=has'), 0); assert.ok(policies());
  execFileSync(setup, ['/S', '--updated']); assert.ok(C.read(text()), 'an update took the blocking out');
  const un = fs.readdirSync(dir).find((f) => /^Uninstall.*\.exe$/.test(f)); execFileSync(path.join(dir, un), ['/S']);
  for (let i = 0; i < 90 && (C.read(text()) || fs.existsSync(exe)); i++) await wait(1000);
  assert.equal(text().trimEnd(), before.trimEnd()); assert.equal(policies(), ''); assert.ok(!fs.existsSync(exe), `left behind: ${fs.existsSync(dir) && fs.readdirSync(dir)}`); console.log('uninstalled, and Windows is as it was');
})().catch((e) => { console.error(e); process.exit(1); });
