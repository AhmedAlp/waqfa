'use strict';
// Blocks adult sites for the whole PC. The app only asks for it: Windows shows its question, and src/shield-admin.js does the work.
const fs = require('fs'), dns = require('dns').promises, net = require('net'), path = require('path');
const C = require('./core/shield'), { run, HOSTS, LIST } = require('./shield-admin');
const win = process.platform === 'win32';
let head; const listHead = () => { if (!head) { const { id, sites } = C.list(fs.readFileSync(LIST)); head = { id, sites }; } return head; };

// What is really in the hosts file. It is large, so it is read again only when it has changed.
let kept = null, stamp = '';
function look() {
  try { const s = fs.statSync(HOSTS), now = `${s.mtimeMs} ${s.size}`; if (now !== stamp) { kept = C.read(fs.readFileSync(HOSTS, 'latin1')); stamp = now; } } catch { kept = null; stamp = ''; }
  return kept;
}
const old = () => { const l = look(); return !!l && (l.id !== listHead().id || moved); };

const answers = (ip) => new Promise((done) => { const s = net.connect({ host: ip, port: 443, timeout: 4000 }), end = (ok) => { s.destroy(); done(ok); }; s.on('connect', () => end(true)); s.on('error', () => end(false)); s.on('timeout', () => end(false)); });
const ask = async (name) => { try { return (await Promise.race([dns.resolve4(name), new Promise((_, no) => setTimeout(no, 5000, Error('slow')))])).filter((ip) => net.isIPv4(ip)); } catch { return []; } };
async function pins(level) {
  const out = {}; await Promise.all(Object.entries(C.SAFE).map(async ([k, s]) => { const ip = (await ask(C.of(s.ask, level)))[0] || C.of(s.usual, level); if (ip) out[k] = ip; })); return out;
}
// The strict addresses are written down as numbers. If one ever moves, the site would stop opening, so this notices it.
let moved = false;
async function check() {
  const l = look(); moved = false; if (!l) return false;
  for (const [k, ip] of Object.entries(l.pins)) { if (await answers(ip)) continue; const next = (await ask(C.of(C.SAFE[k]?.ask, l.youtube) || '')).find((x) => x !== ip); if (next && (await answers(next))) moved = true; }
  return moved;
}

// ---- Windows' question "Do you want to allow this app to make changes?" ----
let api;
function load() {
  const koffi = require('koffi'), s = koffi.load('shell32.dll'), k = koffi.load('kernel32.dll');
  koffi.struct('SHELLEXECUTEINFOW', { cbSize: 'uint32', fMask: 'uint32', hwnd: 'uintptr_t', lpVerb: 'str16', lpFile: 'str16', lpParameters: 'str16', lpDirectory: 'str16', nShow: 'int', hInstApp: 'intptr_t', lpIDList: 'uintptr_t', lpClass: 'str16', hkeyClass: 'uintptr_t', dwHotKey: 'uint32', hIcon: 'uintptr_t', hProcess: 'uintptr_t' });
  return { size: koffi.sizeof('SHELLEXECUTEINFOW'), exec: s.func('bool __stdcall ShellExecuteExW(_Inout_ SHELLEXECUTEINFOW* i)'), wait: k.func('uint32 __stdcall WaitForSingleObject(uintptr_t h, uint32 ms)'), code: k.func('bool __stdcall GetExitCodeProcess(uintptr_t h, _Out_ uint32* c)'), close: k.func('bool __stdcall CloseHandle(uintptr_t h)') };
}
const later = (fn, ...a) => new Promise((ok, no) => fn.async(...a, (e, r) => (e ? no(e) : ok(r))));
async function admin(arg, hwnd) {
  if (!win) return run(arg); // a test on another system, with a hosts file of its own
  api ??= load(); const app = require('electron').app;
  const i = { cbSize: api.size, fMask: 0x40 | 0x100, hwnd: hwnd || 0, lpVerb: 'runas', lpFile: process.execPath, lpParameters: app.isPackaged ? arg : `"${path.join(__dirname, '..')}" ${arg}`, lpDirectory: null, nShow: 0, hInstApp: 0, lpIDList: 0, lpClass: null, hkeyClass: 0, dwHotKey: 0, hIcon: 0, hProcess: 0 };
  if (!(await later(api.exec, i)) || !i.hProcess) return 1223; // the person said no
  try { if (await later(api.wait, i.hProcess, 120000)) return 258; const c = [0]; api.code(i.hProcess, c); return c[0]; } finally { api.close(i.hProcess); }
}
let busy = false;
// '' when it worked, otherwise what went wrong: 'no' the person refused, 'guarded' another program protects the file, 'part' the browsers' rules are missing, 'fail'.
async function act(level, hwnd) {
  if (busy) return 'busy'; busy = true;
  try { const code = await admin(level ? C.word(level, await pins(level)) : '--shield=off', hwnd); moved = false; stamp = ''; return { 0: '', 1223: 'no', 5: 'guarded', 6: 'part' }[code] ?? 'fail'; } catch (e) { console.error('shield', e); return 'fail'; } finally { busy = false; }
}
module.exports = { sites: () => listHead().sites, look, old, check, on: act, off: (hwnd) => act('', hwnd), HOSTS };
