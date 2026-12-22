// Windows only: checks that the wallpaper keeps moving whatever the app's own window does. Reads the real screen, not the page.
const { _electron } = require('playwright-core'), { execFileSync, spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), ps = (c) => execFileSync('powershell', ['-NoProfile', '-Command', c]).toString().trim();
// Takes pictures of a strip in the middle left of the desktop over some seconds and counts how many differ from the one before.
const strip = () => +ps(`Add-Type -AssemblyName System.Drawing; Add-Type -AssemblyName System.Windows.Forms; $h=[Security.Cryptography.MD5]::Create(); $p=''; $n=0; $b=[System.Windows.Forms.Screen]::PrimaryScreen.Bounds; foreach($k in 1..9){ $i=New-Object Drawing.Bitmap 100,110; $g=[Drawing.Graphics]::FromImage($i); $g.CopyFromScreen(110,($b.Height-190),0,0,$i.Size); $m=New-Object IO.MemoryStream; $i.Save($m,[Drawing.Imaging.ImageFormat]::Bmp); $x=[BitConverter]::ToString($h.ComputeHash($m.ToArray())); if($p -and $x -ne $p){$n++}; $p=$x; Start-Sleep -Milliseconds 350 }; $n`);
const win = (id, cmd) => ps(`Add-Type 'using System;using System.Runtime.InteropServices;public class W{[DllImport("user32.dll")]public static extern bool ShowWindow(IntPtr h,int c);[DllImport("user32.dll")]public static extern bool SetForegroundWindow(IntPtr h);[DllImport("user32.dll")]public static extern bool MoveWindow(IntPtr h,int x,int y,int w,int t,bool r);}'; $h=(Get-Process -Id ${id}).MainWindowHandle; ${cmd}`);
(async () => {
  const app = await _electron.launch({ executablePath: require('electron'), args: [...process.argv.slice(2), path.join(__dirname, '..')], env: { ...process.env, WAQFA_DATA: fs.mkdtempSync(path.join(os.tmpdir(), 'waqfa')) } }), home = await app.firstWindow(), bad = [];
  await home.waitForSelector('input[type=password]'); const pw = home.locator('input[type=password]'); await pw.nth(0).fill('walk1'); await pw.nth(1).fill('walk1'); await home.click('button:text-is("Start")'); await home.click('text=I wrote it down');
  const own = (f) => app.evaluate(({ BrowserWindow }, f) => { const w = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().includes('home.html')); w.setBounds({ x: 230, y: 0, width: 780, height: 560 }); f === 'show' ? (w.show(), w.focus()) : f === 'hide' ? w.hide() : w.minimize(); }, f);
  ps('(New-Object -ComObject Shell.Application).MinimizeAll()'); await home.evaluate(() => waqfa.home('wall', { wall: true, wallScene: 'quds' })); await wait(6000);
  const wall = app.windows().find((w) => w.url().includes('wall.html'));
  const look = async (name) => { await wait(3000); const n = strip(), s = await app.evaluate(() => global.waqfaTest.wall()), p = await Promise.race([wall.evaluate(() => `${document.visibilityState} paused=${v.paused} motion=${v.motion} ${document.getAnimations().map((a) => a.playState)}`), wait(4000).then(() => 'no answer')]); console.log(`MOTION ${name}: ${n} of 8 changed, seen ${JSON.stringify(s.seen?.map((x) => x.slice(1)))}, page ${p}`); if (n < 4) bad.push(name); };
  await own('show'); await look('app in front');
  const note = spawn('notepad.exe', { stdio: 'ignore' }); await wait(3000); const id = +ps('(Get-Process notepad | Where-Object MainWindowHandle -ne 0 | Select-Object -First 1).Id') || note.pid;
  win(id, '[W]::MoveWindow($h,600,60,350,300,$true); [W]::SetForegroundWindow($h)'); await look('another app in front');
  await own('minimize'); await look('app minimised'); await own('show'); await own('hide'); win(id, '[W]::SetForegroundWindow($h)'); await look('app closed to the tray');
  win(id, '[W]::ShowWindow($h,3); [W]::SetForegroundWindow($h)'); await wait(4000); console.log('MOTION under a maximised window:', JSON.stringify((await app.evaluate(() => global.waqfaTest.wall())).seen));
  win(id, '[W]::ShowWindow($h,6)'); await look('back from a maximised window');
  ps(`Stop-Process -Id ${id} -Force`); await wait(1000); await look('only the desktop');
  await app.evaluate(({ app }) => app.exit(0)).catch(() => {}); if (bad.length) { console.log('MOTION stopped in:', bad.join(', ')); process.exit(1); } console.log('desktop passed: motion'); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
