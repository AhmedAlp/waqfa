'use strict';
// Asks Windows whether a game or full-screen app covers the main screen: a window without a title bar, as large as the screen.
const real = process.platform === 'win32', CAPTION = 0xc00000;
const SHELL = /^(Progman|WorkerW|Shell_|Windows\.UI\.Core\.CoreWindow|XamlExplorerHostIslandWindow|MultitaskingViewFrame|ForegroundStaging|TaskSwitcher)/;
let api;
function load() {
  const koffi = require('koffi'), u = koffi.load('user32.dll'), s = koffi.load('shell32.dll');
  koffi.struct('POINT', { x: 'long', y: 'long' }); koffi.struct('RECT', { left: 'long', top: 'long', right: 'long', bottom: 'long' });
  return { key: u.func('void __stdcall keybd_event(uint8 k, uint8 s, uint32 f, uintptr_t e)'), setFront: u.func('bool __stdcall SetForegroundWindow(uintptr_t h)'), move: u.func('void __stdcall mouse_event(uint32 f, uint32 x, uint32 y, uint32 d, uintptr_t e)'), front: u.func('void* __stdcall GetForegroundWindow()'), at: u.func('void* __stdcall WindowFromPoint(POINT p)'), root: u.func('void* __stdcall GetAncestor(void* h, uint32 f)'), rect: u.func('bool __stdcall GetWindowRect(void* h, _Out_ RECT* r)'),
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
// Windows only lets the program with the last input come forward, so this first sends a mouse move of nothing (PowerToys does the same).
// True when a window of this app is in front. The taskbar and the Start menu then go behind the lock.
function toFront(win) {
  if (!real) return true;
  try {
    api ??= load(); const f = look(api.front()); if (f?.mine) return true;
    // The Start menu and search do not give way to another window, but Esc closes them.
    if (f?.name === 'Windows.UI.Core.CoreWindow') { api.key(0x1b, 0, 0, 0); api.key(0x1b, 0, 2, 0); }
    api.move(1, 0, 0, 0, 0); api.setFront(win.getNativeWindowHandle().readBigUInt64LE()); return !!look(api.front())?.mine;
  } catch { return true; }
}
module.exports = { toFront, fullscreen, isFull, info: () => { try { api ??= load(); const s = [0]; api.state(s); return { state: s[0], front: look(api.front()), w: api.size(0), h: api.size(1) }; } catch (e) { return String(e); } } };
