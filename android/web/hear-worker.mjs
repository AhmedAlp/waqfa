// Hears the recitation on the phone, beside the page, so that the page stays smooth. It lives only while the microphone is on.
// The phone's version of src/hear/worker.mjs: the same engine, its files handed over by the page. Nothing here can reach the internet.
import { load } from '../../src/hear/engine.mjs';
const say = (type, v) => postMessage({ type, v });
let session = null, engine, late = 0, worked = 0, heard = 0; const lags = [];
// What the microphone brings comes first. The recordings of the reciter are measured only while no sound waits, or the marks would come seconds late.
const first = [], spare = [], bell = new MessageChannel(); let busy = false;
const next = (fn) => { first.push(fn); wake(); }, later = (fn) => { spare.push(fn); wake(); }, wake = () => { if (!busy) { busy = true; bell.port2.postMessage(0); } };
bell.port1.onmessage = async () => { const fn = first.shift() || spare.shift(); try { await fn?.(); } catch (e) { say('failed', String(e?.message || e)); } if (first.length || spare.length) bell.port2.postMessage(0); else busy = false; }; // new messages are taken in between two pieces of work
const timed = async (fn) => { const t = performance.now(); try { return await fn(); } finally { worked += performance.now() - t; } };
// How long the sounds waited until they were understood, in milliseconds beyond the quickest: the middle one, one in ten, and the worst.
const lag = () => { const x = lags.sort((a, b) => a - b); return x.length ? [0.5, 0.9, 1].map((p) => x[Math.min(x.length - 1, Math.floor(p * x.length))] - x[0]) : null; };
onmessage = ({ data: m }) => {
  if (m.type === 'load') next(async () => { engine = await load(m.files); say('ready'); });
  else if (m.type === 'start') next(() => { lags.length = 0; worked = heard = 0; session = engine.start(m.from, m.to, m.hint, (v) => say('marks', v)); say('started'); });
  else if (m.type === 'go') next(() => session?.go());
  else if (m.type === 'jump') next(() => session?.jump(m.n));
  // The words of a recording. It is done in pieces between the sounds of the microphone.
  else if (m.type === 'places') later(() => { engine.places(m.v, m.n, m.basmala, (fn) => new Promise((yes, no) => later(() => fn().then(yes, no)))).catch(() => null).then((at) => say('places', { id: m.id, at })); });
  // On a phone that cannot keep up, sound older than half a minute would only make the marks later and later.
  else if (m.type === 'sound') { if (late > 750) return; late++; next(async () => { late--; heard += m.v.length / 16; await timed(async () => session?.push(m.v)); lags.push(Date.now() - m.t); }); }
  else if (m.type === 'end') next(async () => { const s = session; session = null; say('end', s ? { marks: await s.end(), pace: heard ? worked / heard : 0, lag: lag() } : null); });
};
