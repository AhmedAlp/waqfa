// The process that hears the recitation. It runs only while the microphone is on, apart from the windows of the app, so that they stay smooth.
import fs from 'node:fs'; import os from 'node:os'; import { fileURLToPath } from 'node:url';
const port = process.parentPort, inside = (p) => fileURLToPath(new URL(`../../node_modules/${p}`, import.meta.url)), json = (f) => JSON.parse(fs.readFileSync(f, 'utf8')), say = (type, v) => port.postMessage({ type, v });
try { os.setPriority(os.constants.priority.PRIORITY_BELOW_NORMAL); } catch {}
// One thing after another. The words of a recording are looked for only while no sound of the microphone waits, one small piece at a time.
let session = null, waiting = 0, busy = false; const now = [], later = [], pause = () => new Promise((r) => setImmediate(r));
async function run() { if (busy) return; busy = true; for (let fn; (fn = now.shift() || later.shift()); ) { try { await fn(); } catch (e) { say('failed', String(e?.message || e)); } await pause(); } busy = false; }
const next = (fn) => { now.push(fn); run(); }, idle = (fn) => { later.push(fn); run(); };
let engine; next(async () => { const { load } = await import('./engine.mjs'), [model] = process.argv.slice(2); engine = await load({ model: new Uint8Array(fs.readFileSync(model)), wasm: fs.readFileSync(inside('onnxruntime-web/dist/ort-wasm-simd-threaded.wasm')), reference: json(inside('@tilawa/core/assets/ref-v6-45.json')), phrases: json(inside('@tilawa/core/assets/phrases-v1.json')) }); say('ready', process.memoryUsage().rss); });
port.on('message', ({ data: m }) => {
  if (m.type === 'start') next(async () => { await session?.end(); session = engine.start(m.from, m.to, m.hint, (v) => say('marks', v)); say('started'); });
  else if (m.type === 'go') next(() => session?.go());
  else if (m.type === 'jump') next(() => session?.jump(m.n));
  else if (m.type === 'places') next(() => { engine.places(m.v, m.n, m.basmala, (fn) => new Promise((yes, no) => idle(() => fn().then(yes, no)))).catch(() => null).then((at) => say('places', { id: m.id, at })); });
  // On a PC that cannot keep up, sound older than half a minute would only make the marks later and later.
  else if (m.type === 'sound') { if (++waiting > 750) { waiting--; return; } next(async () => { waiting--; await session?.push(m.v); }); }
  else if (m.type === 'end') next(async () => { const s = session; session = null; say('end', s ? { marks: await s.end(), rss: process.memoryUsage().rss, cpu: process.cpuUsage() } : null); });
});
