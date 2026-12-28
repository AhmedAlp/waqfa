'use strict';
// The recitation test: gets the model once, and runs the process that listens while the microphone is on.
const { app, net, utilityProcess } = require('electron'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const models = require('./content/hear.json'), size = models.files.reduce((a, f) => a + f.size, 0);
const place = (f) => path.join(app.getPath('userData'), 'hear', f.name), whole = (f) => { try { return fs.statSync(place(f)).size === f.size; } catch { return false; } };
module.exports = (say) => {
  let child = null, begun = null, getting = null, ending = null, asked = 0; const asks = new Map();
  const have = () => ({ have: models.files.every(whole), mb: Math.round(size / 1e6) });
  async function one(f, before) {
    const r = await net.fetch(models.from + f.path, { credentials: 'omit' }); if (!r.ok) throw Error(`${f.path}: ${r.status}`);
    const parts = [], hash = crypto.createHash('sha256'); let n = 0, told = 0; for await (const b of r.body) { n += b.length; if (n > f.size) break; hash.update(b); parts.push(b); if (Date.now() - told > 200) { told = Date.now(); say('get', (before + n) / size); } }
    if (n !== f.size || hash.digest('hex') !== f.sha256) throw Error(`${f.path}: not the checked file`); const to = place(f); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to + '.tmp', Buffer.concat(parts)); fs.renameSync(to + '.tmp', to);
  }
  const get = () => (getting ??= (async () => { let n = 0; for (const f of models.files) { if (!whole(f)) await one(f, n); n += f.size; } return true; })().catch(() => false).finally(() => { getting = null; }));
  // Where the words of verse n are in this recording of it, or null.
  const words = (n, v, basmala) => new Promise((done) => { if (!child) return done(null); asks.set(++asked, done); child.postMessage({ type: 'places', id: asked, n, v, basmala }); });
  const drop = () => { for (const done of asks.values()) done(null); asks.clear(); };
  function stop() { drop(); begun?.(false); begun = null; const c = child; child = null; clearTimeout(ending); c?.kill(); }
  // True once it really listens: the model takes a moment to load.
  function start(from, to, hint) {
    if (!models.files.every(whole)) return false; stop();
    const c = (child = utilityProcess.fork(path.join(__dirname, 'hear', 'worker.mjs'), models.files.map(place), { serviceName: 'Waqfa recitation' })); c.postMessage({ type: 'start', from, to, hint });
    c.on('message', (m) => { if (c !== child) return; if (m.type === 'started') { begun?.(true); begun = null; return; } if (m.type === 'places') { asks.get(m.v.id)?.(m.v.at); asks.delete(m.v.id); return; } say(m.type, m.v); if (m.type === 'end' || m.type === 'failed') stop(); }); c.on('exit', () => { if (c === child) { child = null; drop(); begun?.(false); begun = null; say('failed', 'exit'); } }); return new Promise((r) => { begun = r; });
  }
  // The last words are still being judged when the microphone closes. If that takes too long, what is known by then stays.
  function end() { if (!child) return; child.postMessage({ type: 'end' }); const c = child; ending = setTimeout(() => { if (c === child) { stop(); say('end', null); } }, 20000); }
  return { have, get, start, sound: (x) => child?.postMessage({ type: 'sound', v: x }), go: () => child?.postMessage({ type: 'go' }), jump: (n) => child?.postMessage({ type: 'jump', n }), end, stop, words, pid: () => child?.pid };
};
