// Renders the small pictures of the 3D scenes shown in the gallery. Run after build-world.js.
process.env.TZ = 'Europe/Istanbul'; const { chromium } = require('playwright-core'), fs = require('fs'), path = require('path'), { dayTimes } = require('../src/core/times'), d = require('../src/core/defaults');
const ui = path.join(__dirname, '../src/ui'), only = process.argv[2]?.split(',');
(async () => {
  fs.mkdirSync(ui + '/world', { recursive: true }); const b = await chromium.launch({ executablePath: process.env.CHROME || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), t = Object.fromEntries(Object.entries(dayTimes(new Date('2026-12-23T12:00'), d)).map(([k, v]) => [k, +v]));
  await Promise.all((only || ['haram', 'bosphorus', 'courtyard', 'quds', 'desert']).map(async (n) => { const p = await b.newPage(); p.on('pageerror', (e) => console.log(n, e.message)); for (const f of ['sky.js', 'world.js']) await p.addScriptTag({ path: `${ui}/${f}` });
    for (const [k, h] of [['day', '14:00'], ['night', '21:00']]) { const u = await p.evaluate(([n, now, t]) => { const c = document.createElement('canvas'); c.width = 1280; c.height = 720; const w = World.attach(c, { still: true }); w.update(n, Sky.state(now, t), { w: 1280, h: 720 }); const o = document.createElement('canvas'); o.width = 640; o.height = 360; const x = o.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, 640, 360); w.stop(); return o.toDataURL('image/jpeg', 0.82); }, [n, +new Date('2026-12-23T' + h), t]); fs.writeFileSync(`${ui}/world/${n}-${k}.jpg`, Buffer.from(u.split(',')[1], 'base64')); } }));
  await b.close();
})();
