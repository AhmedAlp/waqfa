'use strict';
// Asks Windows whether a game or full-screen app covers the main screen: a window without a title bar, as large as the screen.
const real = process.platform === 'win32', CAPTION = 0xc00000;
const SHELL = /^(Progman|WorkerW|Shell_|Windows\.UI\.Core\.CoreWindow|XamlExplorerHostIslandWindow|MultitaskingViewFrame|ForegroundStaging|TaskSwitcher)/;
let api;
function load() {
  const koffi = require('koffi'), u = koffi.load('user32.dll'), s = koffi.load('shell32.dll');
  koffi.struct('POINT', { x: 'long', y: 'long' }); koffi.struct('RECT', { left: 'long', top: 'long', right: 'long', bottom: 'long' });
  return { front: u.func('void* __stdcall GetForegroundWindow()'), at: u.func('void* __stdcall WindowFromPoint(POINT p)'), root: u.func('void* __stdcall GetAncestor(void* h, uint32 f)'), rect: u.func('bool __stdcall GetWindowRect(void* h, _Out_ RECT* r)'),
    name: u.func('int __stdcall GetClassNameW(void* h, _Out_ uint16_t* s, int n)'), style: u.func('long __stdcall GetWindowLongW(void* h, int i)'), pid: u.func('uint32 __stdcall GetWindowThreadProcessId(void* h, _Out_ uint32* p)'), size: u.func('int __stdcall GetSystemMetrics(int i)'), state: s.func('long __stdcall SHQueryUserNotificationState(_Out_ int* s)') };
}
const isFull = (w, width, height) => !SHELL.test(w.name) && (w.style & CAPTION) !== CAPTION && w.left <= 0 && w.top <= 0 && w.right >= width && w.bottom >= height;
function look(h) {
  if (!h) return null; const r = {}, p = [0], s = new Uint16Array(128); api.rect(h, r); api.pid(h, p); const n = api.name(h, s, 128);
  return { ...r, mine: p[0] === process.pid, name: String.fromCharCode(...s.subarray(0, n)), style: api.style(h, -16) };
}
function fullscreen() {
  if (!real) return false;
  try {
    api ??= load(); const w = api.size(0), h = api.size(1), s = [0]; if (api.state(s) === 0 && s[0] === 3) return true; // 3: a game that owns the screen
    return [api.front(), api.root(api.at({ x: w >> 1, y: h >> 1 }), 2)].some((x) => { const i = look(x); return !!i && !i.mine && isFull(i, w, h); });
  } catch { return false; }
}
module.exports = { fullscreen, isFull, info: () => { try { api ??= load(); const s = [0]; api.state(s); return { state: s[0], front: look(api.front()), w: api.size(0), h: api.size(1) }; } catch (e) { return String(e); } } };
