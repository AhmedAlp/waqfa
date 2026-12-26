'use strict';
// The only part of the app that runs as administrator, for a second or two after Windows has asked the person. It writes the hosts file and
// the browsers' rules, or takes them out again, and touches nothing that others put there. No window, no settings, nothing from the user's folders.
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const C = require('./core/shield');
const root = process.env.SystemRoot || 'C:\\Windows', win = process.platform === 'win32';
const HOSTS = (!win && process.env.WAQFA_HOSTS) || path.join(root, 'System32\\drivers\\etc\\hosts'), tool = (n) => path.join(root, 'System32', n);
const LIST = path.join(__dirname, 'content/adult.gz');

function writeHosts(change) {
  let old = ''; try { old = fs.readFileSync(HOSTS, 'latin1'); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  const text = change(old); if (text === old) return; const spare = `${HOSTS}.waqfa-old`;
  if (old) { try { fs.chmodSync(HOSTS, 0o666); } catch {} fs.writeFileSync(spare, old, 'latin1'); }
  // Written in place, so the file keeps its permissions. Windows and antivirus programs read it after every change and can hold it for a few seconds, so this keeps trying for twenty.
  for (let i = 0; ; i++) try { fs.writeFileSync(HOSTS, text, 'latin1'); break; } catch (e) { if (i > 65) { if (old) try { fs.writeFileSync(HOSTS, old, 'latin1'); fs.rmSync(spare, { force: true }); } catch {} throw e; } Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 300); }
  fs.rmSync(spare, { force: true });
}

// ---- registry, through the tools that come with Windows ----
const reg = (...a) => execFileSync(tool('reg.exe'), a, { encoding: 'latin1', stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true, maxBuffer: 1 << 26 });
function values(key) {
  let out; try { out = reg('query', key); } catch { return null; } const v = {}; let keys = 0;
  for (const l of out.split(/\r?\n/)) { const m = /^ {4}(.+?) {4}(REG_\w+) {4}(.*)$/.exec(l); if (m) v[m[1]] = m[2] === 'REG_DWORD' ? parseInt(m[3], 16) : m[3]; else if (/^HKEY_/.test(l) && l.length > key.length + 14) keys++; }
  return { v, keys };
}
const long = (key) => key.replace(/^HKLM/, 'HKEY_LOCAL_MACHINE'), quote = (s) => `"${String(s).replace(/[\\"]/g, '\\$&')}"`;
function put(lines) {
  const f = path.join(root, 'Temp', `waqfa-${require('crypto').randomBytes(8).toString('hex')}.reg`);
  fs.writeFileSync(f, `\ufeffWindows Registry Editor Version 5.00\r\n\r\n${lines.join('\r\n')}\r\n`, { encoding: 'utf16le', flag: 'wx' }); try { reg('import', f); } finally { fs.rmSync(f, { force: true }); }
}
const ours = (n) => /^\d+$/.test(n) && +n >= C.FIRST && +n < C.FIRST + 1000;
function clearRules() {
  const { lists } = C.rules({ names: [], top: 0 }, 'strict'), out = [], mine = values(C.OWN)?.v || {}, keys = new Set();
  for (const { key } of lists) { const x = values(key); if (!x) continue; keys.add(key); out.push(`[${long(key)}]`, ...Object.keys(x.v).filter(ours).map((n) => `${quote(n)}=-`)); }
  for (const [id, v] of Object.entries(mine)) { const at = id.lastIndexOf('|'); if (at < 0) continue; const key = C.POLICIES + id.slice(0, at), name = id.slice(at + 1); if (values(key)?.v[name] === v) { keys.add(key); out.push(`[${long(key)}]`, `${quote(name)}=-`); } }
  out.push(`[-${long(C.OWN)}]`); put(out);
  // An empty key would still make a browser say that it is managed.
  for (let k of keys) for (; k.length > C.POLICIES.length; k = k.slice(0, k.lastIndexOf('\\'))) { const x = values(k); if (x && (x.keys || Object.keys(x.v).length)) break; if (x) try { reg('delete', k, '/f'); } catch {} }
}
function setRules(l, level) {
  clearRules(); const { lists, single } = C.rules(l, level), out = [], mine = [];
  for (const { key, values: want } of lists) {
    // Firefox only takes values for a list when there is one with the name 1. When nobody else has it, it is ours, and is written down like a single rule.
    const v = values(key)?.v || {}, one = key.includes('Firefox') && !('1' in v);
    out.push(`[${long(key)}]`, ...want.slice(0, Math.max(0, 1000 - Object.keys(v).length)).map((d, i) => `${quote(one && !i ? 1 : C.FIRST + i)}=${quote(d)}`)); if (one) mine.push(`${quote(`${key.slice(C.POLICIES.length)}|1`)}=${quote(want[0])}`);
  }
  // A rule that is already there belongs to someone else, such as an employer, and stays.
  for (const { key, name, value } of single) if (values(key)?.v[name] === undefined) { const hex = value.toString(16).padStart(8, '0'); out.push(`[${long(key)}]`, `${quote(name)}=dword:${hex}`); mine.push(`${quote(`${key.slice(C.POLICIES.length)}|${name}`)}=dword:${hex}`); }
  put([...out, `[${long(C.OWN)}]`, `"id"=${quote(l.id)}`, ...mine]);
}

// The answer is the exit code: 0 done, 2 not understood, 5 the hosts file is guarded, 6 only the browsers' rules failed.
function run(arg) {
  const x = C.parse(arg); if (!x) return 2;
  if (x.act === 'has') { try { return fs.readFileSync(HOSTS, 'latin1').includes('# BEGIN Waqfa ') ? 0 : 1; } catch { return 1; } }
  const l = x.act === 'on' ? C.list(fs.readFileSync(LIST)) : null; let code = 0;
  try { writeHosts((old) => (l ? C.write(old, l, x.level, x.pins) : C.strip(old))); } catch (e) { console.error(e); return 5; }
  if (!win) return 0;
  try { if (l) setRules(l, x.level); else clearRules(); } catch (e) { console.error(e); code = 6; }
  try { execFileSync(tool('ipconfig.exe'), ['/flushdns'], { stdio: 'ignore', windowsHide: true }); } catch {}
  return code;
}
module.exports = { run, HOSTS, LIST };
