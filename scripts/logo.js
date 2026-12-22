// Draws the logo: a prayer-niche arch parted down the middle, so it is also a pause sign.
const fs = require('fs'), path = require('path'), { chromium } = require('playwright-core');
const ui = path.join(__dirname, '../src/ui'), b = path.join(__dirname, '../brand');
const half = (bar, gap, top, spring, bottom, c = 512) => { const o = c - gap / 2 - bar, i = c - gap / 2, r = 34;
  const left = `M${i} ${top} C${i - bar * 0.2} ${top + (spring - top) * 0.42} ${o} ${top + (spring - top) * 0.5} ${o} ${spring} V${bottom - r} Q${o} ${bottom} ${o + r} ${bottom} H${i - r} Q${i} ${bottom} ${i} ${bottom - r} Z`;
  return `<path d="${left}"/><path transform="matrix(-1 0 0 1 ${2 * c} 0)" d="${left}"/>`; };
const mark = half(190, 92, 214, 470, 800);
const sky = '<linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1f2a66"/><stop offset=".62" stop-color="#7d4a68"/><stop offset="1" stop-color="#d9764a"/></linearGradient>';
const icon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024"><defs>${sky}</defs><rect x="32" y="32" width="960" height="960" rx="220" fill="url(#s)"/><g fill="#fff3d6">${mark}</g></svg>`;
const small = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024"><defs>${sky}</defs><rect width="1024" height="1024" rx="200" fill="url(#s)"/><g fill="#fff3d6">${half(250, 124, 130, 450, 890)}</g></svg>`;
const mono = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="260 180 504 654"><g fill="currentColor">${mark}</g></svg>`;
(async () => {
  fs.writeFileSync(b + '/waqfa-icon.svg', icon); fs.writeFileSync(b + '/waqfa-mark.svg', mono); fs.writeFileSync(ui + '/mark.svg', mono.replace('currentColor', '#fff'));
  const br = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' }), p = await br.newPage();
  const png = async (svg, n, out) => { await p.setViewportSize({ width: n, height: n }); await p.setContent(`<style>*{margin:0}svg{display:block;width:${n}px}</style>${svg}`); await p.screenshot({ path: out, omitBackground: true }); };
  for (const n of [16, 24, 32, 48, 64, 128, 256]) await png(n < 64 ? small : icon, n, `/tmp/ico-${n}.png`);
  await png(icon, 1024, b + '/waqfa-icon.png'); await png(icon, 512, ui + '/icon.png'); await png(small, 32, ui + '/tray.png'); await png(small, 64, ui + '/tray@2x.png');
  const f = (x) => `data:font/woff2;base64,${fs.readFileSync(ui + '/readex-' + x + '.woff2').toString('base64')}`;
  await p.setViewportSize({ width: 1600, height: 900 });
  const lock = (bg, ink) => `<div style="background:${bg};color:${ink}"><i style="width:150px">${mono}</i><span><b>Waqfa</b><b dir="rtl" lang="ar">وقفة</b></span></div>`;
  await p.setContent(`<style>@font-face{font-family:R;src:url(${f('latin')});font-weight:160 700;unicode-range:U+0-FF}@font-face{font-family:R;src:url(${f('arabic')});font-weight:160 700;unicode-range:U+600-6FF}*{margin:0}body{font-family:R;height:900px;display:grid;grid-template-rows:1fr 1fr}div{display:flex;align-items:center;justify-content:center;gap:56px}i svg{display:block}span{display:flex;gap:44px;align-items:baseline}b{font-size:150px;font-weight:600;letter-spacing:-.03em;line-height:1.3}b[lang]{letter-spacing:0;font-weight:500}</style>${lock('#f3f6fa', '#1f2a66')}${lock('linear-gradient(#1f2a66,#7d4a68 70%,#d9764a)', '#fff3d6')}`);
  await p.waitForTimeout(300); await p.screenshot({ path: b + '/waqfa-wordmark.png' });
  await p.setViewportSize({ width: 900, height: 340 }); const d = (f) => `data:image/png;base64,${fs.readFileSync(f).toString('base64')}`;
  await p.setContent(`<body style="margin:0;background:#dfe5ee;display:flex;gap:30px;align-items:center;padding:20px"><img width=256 src="${d('/tmp/ico-256.png')}">${[64, 48, 32, 24, 16].map((n) => `<img width=${n} src="${d(`/tmp/ico-${n}.png`)}">`).join('')}<img width=160 style="image-rendering:pixelated" src="${d('/tmp/ico-16.png')}">`); await p.screenshot({ path: '/tmp/shots/icons.png' });
  await br.close();
})();
