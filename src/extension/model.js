'use strict';
// Checks one picture after another, on the processor and with one thread, so it never takes more than one core. Closes itself after a minute without work.
const SIZE = 224, known = new Map(), waiting = []; let ready, busy = false, stop, n = 0, ms = 0, hid = 0, broken = false; const since = Date.now();
const canvas = new OffscreenCanvas(SIZE, SIZE), pen = canvas.getContext('2d', { willReadFrequently: true });
const load = () => (ready ??= (async () => { tf.env().set('WASM_HAS_MULTITHREAD_SUPPORT', false); tf.wasm.setWasmPaths(chrome.runtime.getURL('lib/')); if (!(await tf.setBackend('wasm'))) throw Error('no wasm'); const m = await tf.loadLayersModel('lib/model/model.json'); tf.tidy(() => m.predict(tf.zeros([1, SIZE, SIZE, 3])).dataSync()); return m; })().catch((e) => { broken = true; ready = null; throw e; }));
async function numbers(url) {
  const r = await fetch(url, { cache: 'force-cache', credentials: 'include', signal: AbortSignal.timeout(8000) }); if (!r.ok) throw Error(r.status);
  const blob = await r.blob(); let bmp; try { bmp = await createImageBitmap(blob, { resizeWidth: SIZE, resizeHeight: SIZE, resizeQuality: 'medium' }); } catch (e) { if (!/svg/.test(blob.type)) throw e; return [1, 0, 0, 0, 0]; }
  const m = await load(), from = performance.now(); pen.clearRect(0, 0, SIZE, SIZE); pen.drawImage(bmp, 0, 0); bmp.close();
  const y = tf.tidy(() => m.predict(tf.browser.fromPixels(canvas).toFloat().div(255).expandDims(0))), p = Array.from(y.dataSync()); y.dispose(); ms += performance.now() - from; n++; return p;
}
async function next() {
  if (busy) return; busy = true; clearTimeout(stop);
  while (waiting.length) { const { url, key, level, done } = waiting.pop(); // the newest first: that is what is on the screen now
    try { const p = known.get(key) || (await numbers(url)); if (key) { known.delete(key); known.set(key, p); if (known.size > 4000) known.delete(known.keys().next().value); } const b = bad(p, level); if (b) hid++; done({ bad: b }); } catch (e) { console.error(e); done(null); } await new Promise((r) => setTimeout(r)); }
  busy = false; stop = setTimeout(() => chrome.runtime.sendMessage({ to: 'worker', idle: true }), 60000);
}
chrome.runtime.onMessage.addListener((m, from, answer) => {
  if (m.to !== 'model') return; if (m.ask === 'count') return void answer({ n, ms: Math.round(ms), hid, since, broken });
  const { url, level } = m.check; waiting.push({ url, level, key: url.startsWith('data:') ? '' : url, done: answer }); if (waiting.length > 400) waiting.shift().done(null); next(); return true;
});
