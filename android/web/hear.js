'use strict';
// The phone's version of src/hear.js: gets the model once, and runs the worker that listens while the microphone is on.
const { names, read, keep, sum, get } = require('./store'), models = require('../../src/content/hear.json'), size = models.files.reduce((a, f) => a + f.size, 0), PIECE = 1 << 20;
const place = (f) => `hear/${f.name}`, own = async (p, how) => { const r = await fetch(`hear/${p}`); if (!r.ok) throw Error(p); return r[how](); };
// A part that runs beside the page is handed over as text: Android's web view does not promise to ask the app for such files.
const script = async (p) => { const r = await fetch(p); if (!r.ok) throw Error(p); return URL.createObjectURL(new Blob([await r.text()], { type: 'text/javascript' })); };
if (globalThis.AudioWorklet) { const was = AudioWorklet.prototype.addModule; AudioWorklet.prototype.addModule = async function (p) { const u = await script(p); try { return await was.call(this, u); } finally { URL.revokeObjectURL(u); } }; }
module.exports = (say) => {
  let worker = null, getting = null, ending = null, resting = null, live = false, asked = 0, turn = 0; const asks = new Map();
  const whole = async () => { const k = await names(); return models.files.every((f) => k.has(place(f))); };
  async function one(f, before) {
    const b = new Uint8Array(f.size); for (let at = 0; at < f.size; at += PIECE) { const p = await get(models.from + f.path, 60000, `bytes=${at}-${Math.min(f.size, at + PIECE) - 1}`); if (p.length !== Math.min(PIECE, f.size - at)) throw Error(`${f.path}: ${p.length}`); b.set(p, at); say('get', (before + at + p.length) / size); }
    if ((await sum(b)) !== f.sha256) throw Error(`${f.path}: not the checked file`); await keep(place(f), b);
  }
  const fetchAll = () => (getting ??= (async () => { const k = await names(); let n = 0; for (const f of models.files) { if (!k.has(place(f))) await one(f, n); n += f.size; } return whole(); })().catch((e) => { console.warn(`hear: ${e.message}`); return false; }).finally(() => { getting = null; }));
  const drop = () => { for (const done of asks.values()) done(null); asks.clear(); };
  function stop() { turn++; live = false; drop(); const w = worker; worker = null; clearTimeout(ending); clearTimeout(resting); w?.terminate(); }
  // The worker is made ready before it is needed, and stays a little while after, because a phone takes seconds to load the model. Nothing is heard before it is ready.
  function warm() {
    clearTimeout(resting); if (worker) return worker.ready; const w = (worker = { post: [], postMessage(...a) { this.post.push(a); }, terminate() {} }); // stands in until the real one is there
    w.ready = (async () => {
      if (!(await whole())) { if (worker === w) worker = null; return false; }
      const [code, model, wasm, reference, phrases] = await Promise.all([script('hear/worker.js'), read(place(models.files[0])), own('ort.wasm', 'arrayBuffer'), own('ref.json', 'json'), own('phrases.json', 'json')]); if (worker !== w || !model) { if (worker === w) worker = null; return false; }
      const real = new Worker(code, { type: 'module' }); let done; const up = new Promise((r) => { done = r; }); w.terminate = () => { real.terminate(); done(false); }; w.postMessage = (...a) => real.postMessage(...a);
      real.onmessage = ({ data: m }) => { if (w !== worker) return; if (m.type === 'ready') return done(true); if (m.type === 'places') { asks.get(m.v.id)?.(m.v.at); asks.delete(m.v.id); return; } if (m.type === 'failed') { console.warn(`hear: ${m.v}`); stop(); } if (m.type === 'end') { clearTimeout(ending); live = false; rest(); } say(m.type, m.v); };
      real.onerror = (e) => { if (w !== worker) return; console.warn(`hear: ${e.message}`); stop(); say('failed', 'worker'); };
      const bytes = new Uint8Array(model); real.postMessage({ type: 'load', files: { model: bytes, wasm: new Uint8Array(wasm), reference, phrases, quick: 20 } }, [bytes.buffer, wasm]); for (const a of w.post) real.postMessage(...a); return up;
    })().catch((e) => { console.warn(`hear: ${e.message}`); if (worker === w) worker = null; return false; }); return w.ready;
  }
  const rest = () => { clearTimeout(resting); resting = setTimeout(cold, 90000); }, cold = () => { if (!live) stop(); };
  async function start(from, to, hint) { clearTimeout(ending); const me = ++turn; if (!(await warm()) || me !== turn || !worker) return false; live = true; clearTimeout(resting); worker.postMessage({ type: 'start', from, to, hint }); return true; }
  // The last words are still being judged when the microphone closes. If that takes too long, what is known by then stays.
  function end() { if (!worker) return; worker.postMessage({ type: 'end' }); const w = worker; ending = setTimeout(() => { if (w === worker) { stop(); say('end', null); } }, 20000); }
  // Where the words of a recording are is worked out once and kept, so that the next time costs nothing.
  const words = async (n, v, basmala) => { const f = `hear/cuts/${n}-${v.length}`, had = await read(f).catch(() => null); if (had) try { return JSON.parse(new TextDecoder().decode(had)); } catch { /* worked out again */ } const at = await measure(n, v, basmala); if (at) keep(f, new TextEncoder().encode(JSON.stringify(at))).catch(() => {}); return at; };
  const measure = (n, v, basmala) => new Promise((done) => { if (!worker) return done(null); asks.set(++asked, done); worker.postMessage({ type: 'places', id: asked, n, v, basmala }); });
  return { have: async () => ({ have: await whole(), mb: Math.round(size / 1e6) }), get: fetchAll, start, warm: async () => { if (await warm()) rest(); }, cold, sound: (x) => worker?.postMessage({ type: 'sound', v: x, t: Date.now() }), go: () => worker?.postMessage({ type: 'go' }), jump: (n) => worker?.postMessage({ type: 'jump', n }), end, stop, words };
};
