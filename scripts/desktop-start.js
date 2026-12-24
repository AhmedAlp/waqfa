// Windows only: the lock covers the taskbar even when the taskbar comes forward, and the wallpaper appears when the desktop starts after the app.
const { _electron } = require('playwright-core'), { execFileSync, spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'waqfa')), ps = (c) => execFileSync('powershell', ['-NoProfile', '-Command', c]).toString().trim();
const API = `Add-Type -AssemblyName System.Windows.Forms; Add-Type @'
using System; using System.Text; using System.Runtime.InteropServices;
public static class W { public struct P { public int X, Y; }
[DllImport("user32.dll")] public static extern IntPtr WindowFromPoint(P p); [DllImport("user32.dll")] public static extern IntPtr GetAncestor(IntPtr h, uint f); [DllImport("user32.dll")] public static extern int GetClassName(IntPtr h, StringBuilder s, int n);
[DllImport("user32.dll")] public static extern IntPtr FindWindow(string c, string t); [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr a, int x, int y, int w, int e, uint f); [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
public static string At(int x, int y) { var s = new StringBuilder(99); GetClassName(GetAncestor(WindowFromPoint(new P { X = x, Y = y }), 2), s, 99); return s.ToString(); } }
'@; $b=[System.Windows.Forms.Screen]::PrimaryScreen.Bounds; `;
const bottom = "[W]::At($b.Width/2, $b.Height-6) + ' ' + [W]::At(20, $b.Height-6) + ' ' + [W]::At($b.Width-20, $b.Height-6) + ' middle ' + [W]::At($b.Width/2, $b.Height/2)";
const photo = (n) => { const f = path.join(dir, n + '.jpg'); ps(`Add-Type -AssemblyName System.Windows.Forms,System.Drawing; $b=[System.Windows.Forms.Screen]::PrimaryScreen.Bounds; $i=New-Object Drawing.Bitmap $b.Width,$b.Height; $g=[Drawing.Graphics]::FromImage($i); $g.CopyFromScreen($b.Location,[Drawing.Point]::Empty,$b.Size); $i.Save('${f}',[Drawing.Imaging.ImageFormat]::Jpeg)`); console.log(`PHOTO ${n} ${fs.readFileSync(f).toString('base64')}`); };
const launch = (...args) => _electron.launch({ executablePath: require('electron'), args: [path.join(__dirname, '..'), ...args], env: { ...process.env, WAQFA_DATA: dir } });
(async () => {
  let app = await launch(); const home = await app.firstWindow();
  await home.waitForSelector('input[type=password]'); const pw = home.locator('input[type=password]'); await pw.nth(0).fill('walk1'); await pw.nth(1).fill('walk1'); await home.click('button:text-is("Start")'); await home.click('text=I wrote it down');
  await app.evaluate(() => { global.waqfaTest.idle(0); global.waqfaTest.to(+new Date('2026-12-23T14:30:00+03:00')); }); console.log('TASKBAR before:', ps(API + bottom));
  // Someone is typing in another program when the lock comes.
  const other = spawn('powershell', ['-NoProfile', '-Command', "Add-Type -AssemblyName System.Windows.Forms; $f=New-Object Windows.Forms.Form; $f.Text='Editor'; $f.Add_Shown({$f.Activate()}); [Windows.Forms.Application]::Run($f)"], { stdio: 'ignore' }); await wait(6000);
  await app.evaluate(() => { global.waqfaTest.data.state.activeFrom = 0; global.waqfaTest.to(+new Date('2026-12-23T15:40:00+03:00')); }); await wait(4000); assert.ok(await app.evaluate(() => global.waqfaTest.locks), 'no lock'); photo('lock');
  const bad = [], look = (what, c = '') => { const r = ps(API + c + bottom); console.log('TASKBAR', what, r); if (/Tray/.test(r)) bad.push(what); };
  look('with a lock'); look('raised', "$t=[W]::FindWindow('Shell_TrayWnd',$null); [void][W]::SetWindowPos($t,[IntPtr](-1),0,0,0,0,3); Start-Sleep -m 900; "); look('made active', "$t=[W]::FindWindow('Shell_TrayWnd',$null); [void][W]::SetForegroundWindow($t); Start-Sleep -m 900; ");
  look('after the Windows key', "[System.Windows.Forms.SendKeys]::SendWait('^{ESC}'); Start-Sleep -m 2500; "); console.log('FRONT', JSON.stringify(await app.evaluate(() => global.waqfaTest.sees().win.front))); photo('lock-after'); look('a moment later'); assert.ok(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().some((w) => w.webContents.getURL().includes('lock.html') && w.isFocused())), 'the lock is not in front');
  await app.evaluate(({ app }) => { global.waqfaTest.data.settings.wall = true; global.waqfaTest.data.settings.lockPrayers = {}; global.waqfaTest.data.state.session = null; global.waqfaTest.to(Date.now()); }); await app.evaluate(({ app }) => app.quit()).catch(() => {}); await wait(3000); other.kill();
  // The app starts before the desktop does.
  ps("Set-ItemProperty 'HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Winlogon' AutoRestartShell 0; taskkill /f /im explorer.exe | Out-Null"); await wait(2000);
  app = await launch('--hidden'); await wait(25000); console.log('WALL with no desktop', JSON.stringify(await app.evaluate(() => global.waqfaTest.wall()))); spawn('explorer.exe', { detached: true, stdio: 'ignore' }).unref();
  let ok = false; for (let i = 0; i < 90 && !ok; i++) { await wait(1000); const s = await app.evaluate(() => global.waqfaTest.wall()); ok = !!s.wins?.[0]?.attached; if (ok) console.log('WALL attached after', i + 1, 's'); } await wait(5000); photo('late-desktop');
  await app.evaluate(({ app }) => app.exit(0)).catch(() => {}); assert.deepEqual(bad, [], 'the taskbar shows over the lock'); assert.ok(ok, 'no wallpaper'); console.log('desktop passed: start'); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
