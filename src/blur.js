'use strict';
// The app's side of the blur in the browser. The extension lies in a folder of its own in the user's data, so a browser finds it in the same place
// after every update. The app tells it what to do through state.json in that folder, and hears from it on a port that is open only while the blur is on.
const fs = require('fs'), path = require('path'), http = require('http'), crypto = require('crypto');
const FROM = path.join(__dirname, 'extension'), LENT = { 'adult.gz': 'content/adult.gz', 'photo.jpg': 'ui/photos/stars.jpg', 'fonts.css': 'ui/fonts.css', ...Object.fromEntries(['readex-latin', 'readex-latin-ext', 'readex-arabic', 'amiri-quran'].map((n) => [`${n}.woff2`, `ui/${n}.woff2`])) } /* for the page that takes the place of a blocked one */, { version } = require('./extension/manifest.json');
let folder = '', server = null, token = '', want = { on: false }, closed = {}; const seen = new Map();
// Host names only, however they were typed.
const sites = (text) => [...new Set(String(text).toLowerCase().split(/[\s,;،]+/).map((x) => x.replace(/^[a-z]+:\/\//, '').replace(/^(www|\*)\./, '').replace(/[/:?#].*$/, '')).filter((x) => x.length < 254 && /^[a-z0-9-]+(\.[a-z0-9-]+)*$/.test(x)))].slice(0, 100);
function copy(from, to) { fs.mkdirSync(to, { recursive: true }); for (const n of fs.readdirSync(from, { withFileTypes: true })) { const a = path.join(from, n.name), b = path.join(to, n.name); if (n.isDirectory()) copy(a, b); else fs.writeFileSync(b, fs.readFileSync(a)); } } // file by file, because the originals lie inside the app's archive
function write() { if (!folder) return; const f = path.join(folder, 'state.json'); try { fs.writeFileSync(f + '.tmp', JSON.stringify(want)); fs.renameSync(f + '.tmp', f); } catch (e) { console.error('blur', e); } }
function start(dir) {
  folder = dir; let there = ''; try { there = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8')).version; } catch {}
  try { if (there !== version) copy(FROM, dir); fs.mkdirSync(path.join(dir, 'closed'), { recursive: true }); for (const [n, from] of Object.entries(LENT)) { const a = path.join(__dirname, from), b = path.join(dir, 'closed', n); if (there !== version || !fs.existsSync(b) || fs.statSync(b).size !== fs.statSync(a).size) fs.writeFileSync(b, fs.readFileSync(a)); } } catch (e) { console.error('blur', e); } if (!fs.existsSync(path.join(dir, 'state.json'))) write();
}
function hear(q, s) {
  const end = (code) => { s.writeHead(code); s.end(); }; if (q.method !== 'POST' || !/^chrome-extension:\/\//.test(q.headers.origin || '')) return end(403); let text = '';
  q.on('data', (d) => { text += d; if (text.length > 2000) q.destroy(); }); q.on('end', () => { let x; try { x = JSON.parse(text); } catch { return end(400); } if (x?.token !== token) return end(403);
    const num = (v) => (Number.isFinite(v) && v >= 0 ? v : 0); seen.set(String(x.browser).slice(0, 30), { at: Date.now(), n: num(x.n), ms: num(x.ms), hid: num(x.hid), since: num(x.since), broken: x.broken === true }); s.writeHead(204, { 'Access-Control-Allow-Origin': q.headers.origin }); s.end(); });
}
function set(s) {
  const next = { on: !!s.blur, level: s.blurLevel, hide: s.blurHide, cover: s.blurCover, video: s.blurVideo, skip: ['localhost', '127.0.0.1', ...sites(s.blurSkip)], version, closed };
  if (!next.on) { server?.close(); server = null; seen.clear(); want = next; return write(); }
  if (server) { want = { ...next, port: want.port, token }; return write(); }
  token = crypto.randomBytes(16).toString('hex'); want = next; write(); server = http.createServer(hear); const mine = server;
  server.on('error', (e) => console.error('blur', e)); server.listen(0, '127.0.0.1', () => { if (server !== mine) return; want = { ...want, port: mine.address().port, token }; write(); });
}
// Whether adult sites are blocked, and the language of the page that the extension then shows in place of the browser's own.
function close(on, lang) { if (closed.on === on && closed.lang === lang) return; closed = { on, lang }; want = { ...want, closed }; write(); }
const view = () => ({ folder, browsers: [...seen].filter(([, x]) => Date.now() - x.at < 150000).map(([name, x]) => ({ name, broken: x.broken, n: x.n, hid: x.hid, each: x.n ? Math.round(x.ms / x.n) : 0, share: x.since ? Math.round((x.ms / Math.max(1, x.at - x.since)) * 1000) / 10 : 0 })) });
module.exports = { start, set, close, view, sites };
