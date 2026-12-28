// Hears the recitation on the phone, beside the page, so that the page stays smooth. It lives only while the microphone is on.
// The phone's version of src/hear/worker.mjs: the same engine, its files handed over by the page. Nothing here can reach the internet.
import { load } from '../../src/hear/engine.mjs';
const say = (type, v) => postMessage({ type, v });
let session = null, queue = Promise.resolve(), engine, late = 0, worked = 0, heard = 0; const next = (fn) => (queue = queue.then(fn).catch((e) => say('failed', String(e?.message || e))));
const timed = async (fn) => { const t = performance.now(); try { return await fn(); } finally { worked += performance.now() - t; } };
onmessage = ({ data: m }) => {
  if (m.type === 'load') next(async () => { engine = await load(m.files); say('ready'); });
  else if (m.type === 'start') next(() => { session = engine.start(m.from, m.to, m.hint, (v) => say('marks', v)); say('started'); });
  else if (m.type === 'go') next(() => session?.go());
  else if (m.type === 'jump') next(() => session?.jump(m.n));
  // The words of a recording. It is done in pieces between the sounds of the microphone.
  else if (m.type === 'places') next(() => { engine.places(m.v, m.n, m.basmala, (fn) => new Promise((yes, no) => next(() => fn().then(yes, no)))).catch(() => null).then((at) => say('places', { id: m.id, at })); });
  // On a phone that cannot keep up, sound older than half a minute would only make the marks later and later.
  else if (m.type === 'sound') { if (late > 150) return; late++; next(async () => { late--; heard += m.v.length / 16; await timed(async () => session?.push(m.v)); }); }
  else if (m.type === 'end') next(async () => { const s = session; session = null; say('end', s ? { marks: await s.end(), pace: heard ? worked / heard : 0 } : null); });
};
