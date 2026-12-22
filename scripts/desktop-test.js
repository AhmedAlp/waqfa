// Windows only: puts the wallpaper on the real desktop, photographs the screen and checks that the picture is there, then that it goes away.
const { _electron } = require('playwright-core'), { execFileSync } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const out = process.argv[2] || os.tmpdir(), wait = (ms) => new Promise((r) => setTimeout(r, ms));
// Saves the screen as a small jpg and returns its average colour in a 16 x 9 grid.
function photo(name) {
  const f = path.join(out, name + '.jpg'), ps = `Add-Type -AssemblyName System.Windows.Forms,System.Drawing; $b=[System.Windows.Forms.Screen]::PrimaryScreen.Bounds; $i=New-Object Drawing.Bitmap $b.Width,$b.Height; $g=[Drawing.Graphics]::FromImage($i); $g.CopyFromScreen($b.Location,[Drawing.Point]::Empty,$b.Size); $s=New-Object Drawing.Bitmap $i,480,([int](480*$b.Height/$b.Width)); $s.Save('${f}',[Drawing.Imaging.ImageFormat]::Jpeg); $t=New-Object Drawing.Bitmap $i,16,9; $o=@(); foreach($y in 0..8){foreach($x in 0..15){$c=$t.GetPixel($x,$y); $o+=$c.R; $o+=$c.G; $o+=$c.B}}; $o -join ','`;
  const px = execFileSync('powershell', ['-NoProfile', '-Command', ps]).toString().trim().split(',').map(Number);
  console.log(`PHOTO ${name} ${fs.readFileSync(f).toString('base64')}`); return px;
}
const differ = (a, b) => a.reduce((n, x, i) => n + Math.abs(x - b[i]), 0) / a.length;
(async () => {
  const app = await _electron.launch({ executablePath: require('electron'), args: ['--enable-unsafe-swiftshader', ...process.argv.slice(3), path.join(__dirname, '..')], env: { ...process.env, WAQFA_DATA: fs.mkdtempSync(path.join(os.tmpdir(), 'waqfa')) } }), home = await app.firstWindow();
  await home.waitForSelector('input[type=password]'); const pw = home.locator('input[type=password]'); await pw.nth(0).fill('walk1'); await pw.nth(1).fill('walk1'); await home.click('button:text-is("Start")'); await home.click('text=I wrote it down');
  execFileSync('powershell', ['-NoProfile', '-Command', '(New-Object -ComObject Shell.Application).MinimizeAll()']); await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].hide()); await wait(2500);
  const before = photo('before'); await home.evaluate(() => waqfa.home('wall', { wall: true, wallScene: 'desert' })); await wait(12000);
  const info = await app.evaluate(() => global.waqfaTest.wall()), s = await home.evaluate(() => waqfa.home('info')); console.log(JSON.stringify(info), JSON.stringify(s.wall)); console.log('gpu', JSON.stringify(await app.evaluate(({ app }) => app.getGPUFeatureStatus())));
  const during = photo('during'); await home.evaluate(() => waqfa.home('wall', { wall: false })); await wait(3000); const after = photo('after');
  console.log('changed', differ(before, during).toFixed(1), 'left over', differ(before, after).toFixed(1));
  await app.evaluate(({ app }) => app.exit(0)).catch(() => {}); assert.ok(info.wins?.[0]?.attached, 'not attached'); assert.ok(differ(before, during) > 15, 'the wallpaper does not show'); assert.ok(differ(before, after) < 4, 'the old wallpaper did not come back'); console.log('desktop passed'); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
