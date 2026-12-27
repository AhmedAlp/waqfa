'use strict';
// Human recitations of the dhikr. They are not part of the app: it downloads each one once,
// checks that it is exactly the file that was reviewed, and plays it from this PC from then on.
const { app, net } = require('electron'), fs = require('fs'), path = require('path'), crypto = require('crypto'), { pathToFileURL } = require('url');
const list = require('./content/voices.json'), all = list.dhikr, ok = new Set(), state = { ready: false, failed: false };
const file = (c) => path.join(app.getPath('userData'), 'voices', c.id + '.mp3'), good = (b, c) => crypto.createHash('sha256').update(b).digest('hex') === c.sha256;
let busy = false, tries = 0, again, changed = () => {};
async function get() {
  if (busy || state.ready) return; busy = true; clearTimeout(again); state.failed = false;
  for (const c of all) {
    if (ok.has(c.id)) continue;
    try {
      let b = null; try { b = fs.readFileSync(file(c)); } catch {}
      if (!b || !good(b, c)) {
        const r = await net.fetch(c.url, { signal: AbortSignal.timeout(30000), credentials: 'omit' }); b = Buffer.from(await r.arrayBuffer());
        if (!r.ok || !good(b, c)) throw Error(`${c.id}: ${r.status}`); // never play something else in its place
        fs.mkdirSync(path.dirname(file(c)), { recursive: true }); fs.writeFileSync(file(c) + '.tmp', b); fs.renameSync(file(c) + '.tmp', file(c));
      }
      ok.add(c.id);
    } catch (e) { state.failed = true; state.why = e.message; }
  }
  busy = false; state.ready = ok.size === all.length; if (!state.ready) again = setTimeout(get, tries++ < 3 ? 20000 : 5 * 60000); /* one lost download is often there a moment later */ changed();
}
module.exports = { get, state, index: (id) => list.dhikr.findIndex((c) => c.id === id), start: (fn) => { changed = fn; }, of: (kind, i) => { const c = list[kind][i]; return ok.has(c.id) ? { src: pathToFileURL(file(c)).href, from: c.from || 0, to: c.to || 0, gain: c.gain } : null; } };
