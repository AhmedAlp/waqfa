'use strict';
// Makes the pages of the Android app from those of the PC: node scripts/make-android.js. The result goes to android/build-web, which Gradle packs into the app.
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..'), at = (...p) => path.join(root, ...p), out = at('android/build-web/web');
const CSP = "default-src 'none'; script-src 'self' blob: 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; font-src 'self'; connect-src 'self'; media-src 'self' blob:; img-src 'self' data: blob:";
const VIEW = '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover,interactive-widget=resizes-content">';

// The same soft bell as Sounds.play('lock') in src/ui/sound.js, for when the page is not open.
function bell() {
  const hz = 22050, n = Math.round(hz * 3.6), b = Buffer.alloc(44 + n * 2), notes = [392, 523.25, 587.33]; b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(hz, 24); b.writeUInt32LE(hz * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) { let v = 0; notes.forEach((f, k) => { const t = i / hz - k * 0.55; if (t > 0) v += Math.min(1, t / 0.012) * (Math.exp(-t * 2.6) * Math.sin(2 * Math.PI * f * t) + 0.18 * Math.exp(-t * 7) * Math.sin(2 * Math.PI * f * 2.76 * t)); }); b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v * 0.42 * Math.min(1, (n - i) / 2000))) * 32767), 44 + i * 2); }
  return b;
}
function page(name, css, js, first) {
  let h = fs.readFileSync(at('src/ui', name), 'utf8'); const must = (a, b) => { if (!h.includes(a)) throw Error(`${name}: ${a}`); h = h.replace(a, b); };
  h = h.replace(/(http-equiv="Content-Security-Policy" content=")[^"]*/, (_, a) => a + CSP); must('<meta charset="utf-8">', `<meta charset="utf-8">${VIEW}`); must('</head>', `${css.map((c) => `<link rel="stylesheet" href="${c}">`).join('')}</head>`); must(`<script src="${first}">`, `<script src="bridge.js"></script><script src="${first}">`); must('</body>', `${js.map((c) => `<script src="${c}"></script>`).join('')}</body>`);
  fs.writeFileSync(path.join(out, name), h);
}
async function make() {
  fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(path.join(out, 'content'), { recursive: true });
  const skip = /^(card|note|wall|shield|blur|tray|icon)|\.html$/; for (const f of fs.readdirSync(at('src/ui'))) if (!skip.test(f)) fs.cpSync(at('src/ui', f), path.join(out, f), { recursive: true });
  for (const f of ['quran', 'quran-en', 'quran-tr', 'quran-search', 'mushaf']) fs.copyFileSync(at('src/content', `${f}.json`), path.join(out, 'content', `${f}.json`));
  for (const f of ['usage.js', 'phone.js', 'mushaf-phone.js', 'phone.css', 'lock-phone.js', 'lock-phone.css']) fs.copyFileSync(at('android/web', f), path.join(out, f)); fs.writeFileSync(path.join(out, 'bell.wav'), bell());
  page('home.html', ['phone.css'], ['usage.js', 'phone.js', 'mushaf-phone.js'], 'sound.js'); page('lock.html', ['lock-phone.css'], ['lock-phone.js'], 'stage.js'); page('show.html', ['lock-phone.css'], [], 'stage.js');
  const home = path.join(out, 'home.html'); fs.writeFileSync(home, fs.readFileSync(home, 'utf8').replace(/<script src="(blur|shield)\.js"><\/script>/g, ''));
  // The recitation test: the engine, and what it needs. The model itself is fetched by the phone.
  const ear = path.join(out, 'hear'), pkg = (p) => at('node_modules', p); fs.mkdirSync(ear); for (const [from, to] of [['onnxruntime-web/dist/ort-wasm-simd-threaded.wasm', 'ort.wasm'], ['@tilawa/core/assets/ref-v6-45.json', 'ref.json'], ['@tilawa/core/assets/phrases-v1.json', 'phrases.json']]) fs.copyFileSync(pkg(from), path.join(ear, to));
  await require('esbuild').build({ entryPoints: [at('android/web/hear-worker.mjs')], bundle: true, minify: true, target: 'chrome110', format: 'esm', outfile: path.join(ear, 'worker.js'), logLevel: 'warning' });
  await require('esbuild').build({ entryPoints: [at('android/web/bridge.js')], bundle: true, minify: true, target: 'chrome110', format: 'iife', outfile: path.join(out, 'bridge.js'), alias: { zlib: at('android/web/zlib.js') }, inject: [at('android/web/buffer.js')], define: { 'process.env.NODE_ENV': '"production"' }, logLevel: 'warning' });
}
make().catch((e) => { console.error(e); process.exit(1); });
