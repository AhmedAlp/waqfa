'use strict';
// Asks Windows whether a game or full-screen app covers the main screen: a window as large as the screen that is not just maximised.
// Some games keep the style of a title bar while they fill the screen, so the size decides and only a maximised window is left out.
const real = process.platform === 'win32', CAPTION = 0xc00000, MAXIMISED = 0x1000000, OVERLAY = 0x20 | 0x80 | 0x8000000; // clicks pass through, tool window, never takes the keyboard
const SHELL = /^(Progman|WorkerW|Shell_|Windows\.UI\.Core\.CoreWindow|XamlExplorerHostIslandWindow|MultitaskingViewFrame|ForegroundStaging|TaskSwitcher)/;
let api;
function load() {
  const koffi = require('koffi'), u = koffi.load('user32.dll'), s = koffi.load('shell32.dll');
  koffi.struct('POINT', { x: 'long', y: 'long' }); koffi.struct('RECT', { left: 'long', top: 'long', right: 'long', bottom: 'long' }); koffi.struct('MONITORINFO', { size: 'uint32', monitor: 'RECT', work: 'RECT', flags: 'uint32' });
  return { monitor: u.func('void* __stdcall MonitorFromWindow(uintptr_t h, uint32 f)'), monitorOf: u.func('void* __stdcall MonitorFromWindow(void* h, uint32 f)'), about: u.func('bool __stdcall GetMonitorInfoW(void* m, _Inout_ MONITORINFO* i)'), place: u.func('bool __stdcall SetWindowPos(uintptr_t h, intptr_t after, int x, int y, int w, int e, uint32 f)'), box: u.func('bool __stdcall GetWindowRect(uintptr_t h, _Out_ RECT* r)'), key: u.func('void __stdcall keybd_event(uint8 k, uint8 s, uint32 f, uintptr_t e)'), setFront: u.func('bool __stdcall SetForegroundWindow(uintptr_t h)'), move: u.func('void __stdcall mouse_event(uint32 f, uint32 x, uint32 y, uint32 d, uintptr_t e)'), front: u.func('void* __stdcall GetForegroundWindow()'), at: u.func('void* __stdcall WindowFromPoint(POINT p)'), root: u.func('void* __stdcall GetAncestor(void* h, uint32 f)'), rect: u.func('bool __stdcall GetWindowRect(void* h, _Out_ RECT* r)'),
    name: u.func('int __stdcall GetClassNameW(void* h, _Out_ uint16_t* s, int n)'), style: u.func('long __stdcall GetWindowLongW(void* h, int i)'), pid: u.func('uint32 __stdcall GetWindowThreadProcessId(void* h, _Out_ uint32* p)'), title: u.func('int __stdcall GetWindowTextW(void* h, _Out_ uint16_t* s, int n)'), size: u.func('int __stdcall GetSystemMetrics(int i)'), state: s.func('long __stdcall SHQueryUserNotificationState(_Out_ int* s)') };
}
const isFull = (w, width, height) => !SHELL.test(w.name) && !((w.ex || 0) & OVERLAY) && ((w.style & CAPTION) !== CAPTION || !(w.style & MAXIMISED)) && w.left <= 0 && w.top <= 0 && w.right >= width && w.bottom >= height;
function look(h) {
  if (!h) return null; const r = {}, p = [0], s = new Uint16Array(128); api.rect(h, r); api.pid(h, p); const n = api.name(h, s, 128);
  return { ...r, mine: p[0] === process.pid, name: String.fromCharCode(...s.subarray(0, n)), style: api.style(h, -16), ex: api.style(h, -20), h };
}
// The monitor a card can use, or null when every one shows a full-screen app the person is watching. Only what is in front counts:
// someone who works in a small window over a video, or on the other monitor, still gets the card.
// 'list' is the monitors as { id, primary, x, y, w, h } in real pixels, 'at' gives the window in the middle of one.
function choose(list, front, at) {
  const on = (m, w) => !!w && !w.mine && isFull({ ...w, left: w.left - m.x, top: w.top - m.y, right: w.right - m.x, bottom: w.bottom - m.y }, m.w, m.h);
  const cx = front && (front.left + front.right) / 2, cy = front && (front.top + front.bottom) / 2, here = front && !SHELL.test(front.name) ? list.find((m) => cx >= m.x && cx < m.x + m.w && cy >= m.y && cy < m.y + m.h) : null;
  const free = (m) => (m === here ? !on(m, front) : !on(m, at(m)));
  const main = list.find((m) => m.primary); return (main && free(main) ? main : here && free(here) ? here : list.find(free)) || null;
}
let hiding = '';
function spot(list) {
  hiding = ''; const main = list.find((m) => m.primary) || list[0] || null; if (!real) return main;
  try {
    api ??= load(); const front = api.front(), s = [0]; const at = (m) => look(api.root(api.at({ x: m.x + (m.w >> 1), y: m.y + (m.h >> 1) }), 2));
    if (api.state(s) === 0 && s[0] === 3) { hiding = title(front); return null; } // a game that owns the screen
    const m = choose(list, look(front), at); if (!m) hiding = title(front); return m;
  } catch { return main; }
}
// The name of the program in front is kept, so Today can say what a walk is waiting for.
let waiting = '', told = false;
const title = (h) => { const s = new Uint16Array(256), n = api.title(h, s, 256); return String.fromCharCode(...s.subarray(0, n)).split(/ [-–—] /).pop().trim().slice(0, 40); };
function fullscreen() {
  waiting = ''; if (!real) return false;
  try {
    api ??= load(); const w = api.size(0), h = api.size(1), s = [0]; if (api.state(s) === 0 && s[0] === 3) { waiting = title(api.front()); return true; } // 3: a game that owns the screen
    const f = look(api.front()); // in front on any monitor: a lock covers them all
    if (f && !f.mine) { const z = { left: 0, top: 0, right: 0, bottom: 0 }, i = { size: 40, monitor: { ...z }, work: { ...z }, flags: 0 }; api.about(api.monitorOf(f.h, 2), i); const m = i.monitor; if (isFull({ ...f, left: f.left - m.left, top: f.top - m.top, right: f.right - m.left, bottom: f.bottom - m.top }, m.right - m.left, m.bottom - m.top)) { waiting = title(f.h); return true; } }
    return [api.front(), api.root(api.at({ x: w >> 1, y: h >> 1 }), 2)].some((x) => { const i = look(x); if (!i || i.mine || !isFull(i, w, h)) return false; waiting = title(i.h); return true; });
  } catch (e) { if (!told) console.error('full screen check', e); told = true; return false; }
}
// What is wrong with a lock window: 'size' when it does not fill its monitor to the pixel (Windows then keeps the taskbar up),
// 'under' when a window of another program, such as the taskbar, shows over one of its edges. Empty when all is well.
const handle = (win) => win.getNativeWindowHandle().readBigUInt64LE();
function flaw(win) {
  if (!real) return '';
  try {
    api ??= load(); const h = handle(win), i = { size: 40, monitor: {}, work: {}, flags: 0 }, r = {}; for (const k of ['monitor', 'work']) i[k] = { left: 0, top: 0, right: 0, bottom: 0 };
    api.about(api.monitor(h, 2), i); api.box(h, r); const m = i.monitor; if (['left', 'top', 'right', 'bottom'].some((k) => r[k] !== m[k])) return 'size';
    const cx = (m.left + m.right) >> 1, cy = (m.top + m.bottom) >> 1, e = 6;
    return [[cx, m.bottom - e], [m.left + 20, m.bottom - e], [m.right - 20, m.bottom - e], [cx, m.top + e], [m.left + e, cy], [m.right - e, cy], [cx, cy]].some(([x, y]) => { const w = look(api.root(api.at({ x, y }), 2)); return w && !w.mine; }) ? 'under' : '';
  } catch { return ''; }
}
// Puts the window on top, exactly as large as its monitor, in one step and without taking the keyboard.
function cover(win) {
  if (!real) return win.moveTop();
  try {
    api ??= load(); const h = handle(win), z = { left: 0, top: 0, right: 0, bottom: 0 }, i = { size: 40, monitor: { ...z }, work: { ...z }, flags: 0 }; api.about(api.monitor(h, 2), i); const m = i.monitor;
    for (const after of [-1, 0]) api.place(h, after, m.left, m.top, m.right - m.left, m.bottom - m.top, 0x10);
  } catch { win.moveTop(); }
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
module.exports = { choose, spot, hiddenBy: () => hiding, flaw, cover, app: () => waiting, toFront, fullscreen, isFull, info: () => { try { api ??= load(); const s = [0]; api.state(s); return { state: s[0], front: { ...look(api.front()), h: undefined }, w: api.size(0), h: api.size(1) }; } catch (e) { return String(e); } } };
