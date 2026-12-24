// Windows only: real Alt+Tab. Switching between two programs must not look like a full-screen app, and must not give the walk notice again.
const { _electron } = require('playwright-core'), { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), kids = [];
const run = (c) => { const p = spawn('powershell', ['-NoProfile', '-Command', c], { stdio: 'ignore' }); kids.push(p); return p; };
const form = (title, full) => run(`Add-Type -AssemblyName System.Windows.Forms; $f=New-Object Windows.Forms.Form; $f.Text='${title}'; $f.BackColor='${full ? 'DarkGreen' : 'Navy'}'; ${full ? "$f.FormBorderStyle='None';" : ''} $f.WindowState='Maximized'; $f.Add_Shown({$f.Activate()}); [Windows.Forms.Application]::Run($f)`);
// Holds Alt, taps Tab, waits as a person does, and lets go.
const swap = (times, gap) => new Promise((done) => run(`Add-Type -Name K -Namespace N -MemberDefinition '[DllImport("user32.dll")] public static extern void keybd_event(byte k, byte s, uint f, UIntPtr e);'; for($i=0;$i -lt ${times};$i++){ [N.K]::keybd_event(0x12,0,0,[UIntPtr]::Zero); Start-Sleep -m 60; [N.K]::keybd_event(9,0,0,[UIntPtr]::Zero); [N.K]::keybd_event(9,0,2,[UIntPtr]::Zero); Start-Sleep -m 900; [N.K]::keybd_event(0x12,0,2,[UIntPtr]::Zero); Start-Sleep -m ${gap} }`).on('exit', done));
(async () => {
  const app = await _electron.launch({ executablePath: require('electron'), args: [path.join(__dirname, '..')], env: { ...process.env, WAQFA_DATA: fs.mkdtempSync(path.join(os.tmpdir(), 'waqfa')) } }), home = await app.firstWindow();
  await home.waitForSelector('input[type=password]'); const pw = home.locator('input[type=password]'); await pw.nth(0).fill('walk1'); await pw.nth(1).fill('walk1'); await home.click('button:text-is("Start")'); await home.click('text=I wrote it down');
  await app.evaluate(({ BrowserWindow }) => { global.waqfaTest.idle(0); global.waqfaTest.data.settings.dhikr = false; global.waqfaTest.to(+new Date('2026-12-23T14:00:00+03:00')); BrowserWindow.getAllWindows()[0].minimize(); });
  const see = () => app.evaluate(() => { const s = global.waqfaTest.sees(), st = global.waqfaTest.data.state; return { full: s.full, lib: s.lib, state: s.win.state, front: s.win.front?.name, mine: s.win.front?.mine, breakAt: st.breakAt, held: !!st.breakHeld, locks: global.waqfaTest.locks }; });
  const watch = async (work) => { let on = true; const seen = []; work.then(() => { on = false; }); while (on) { seen.push({ t: Date.now(), ...(await see()) }); await wait(120); } return seen; };
  const count = (list) => { const m = {}; for (const x of list) { const k = `${x.front} full=${x.full} lib=${x.lib} state=${x.state}`; m[k] = (m[k] || 0) + 1; } return m; };
  form('Editor'); await wait(4000); form('Notes'); await wait(4000);
  const plain = await watch(swap(4, 1500)); console.log('SWITCH two maximised programs', JSON.stringify(count(plain))); assert.ok(new Set(plain.map((x) => x.front)).size, 'nothing seen');
  let run1 = 0, worst = 0, from = 0; for (const x of plain) { if (x.full) { from ||= x.t; run1++; worst = Math.max(worst, x.t - from); } else from = 0; } console.log('SWITCH looked full screen in', run1, 'of', plain.length, 'looks, longest', worst, 'ms'); assert.ok(worst < 4000, 'switching looks like a full-screen app');
  // Now a walk is due while a full-screen program is open, and the person keeps going back and forth.
  form('Game', true); for (let i = 0; i < 40 && !(await see()).full; i++) await wait(500); assert.ok((await see()).full, 'the game is not seen');
  await app.evaluate(() => { global.waqfaTest.data.state.workMs = 90 * 60000; }); await wait(9000); assert.ok((await see()).held && !(await see()).locks, 'the walk does not wait'); const by = await home.evaluate(() => waqfa.home('info')).then((i) => [i.held, i.heldBy]); console.log('SWITCH waits for', by); assert.deepEqual(by, [true, 'Game']);
  const back = await watch(swap(7, 7000)); console.log('SWITCH in and out of a game', JSON.stringify(count(back)), 'notices', JSON.stringify([...new Set(back.map((x) => x.breakAt))]), 'locked', back.at(-1).locks);
  const notices = new Set(back.map((x) => x.breakAt).filter(Boolean)); assert.equal(notices.size, 1, 'the notice came again'); for (const k of kids) k.kill();
  for (let i = 0; i < 60 && !(await see()).locks; i++) await wait(500); assert.ok((await see()).locks, 'the walk never came');
  await app.evaluate(({ app }) => app.exit(0)).catch(() => {}); console.log('desktop passed: switching'); process.exit(0);
})().catch((e) => { console.error(e); for (const k of kids) k.kill(); process.exit(1); });
