'use strict';
// Keeps one window per monitor behind the Windows desktop icons.
const { BrowserWindow, screen, app } = require('electron'), path = require('path');
const real = process.platform === 'win32';
let lib, wins = [], view, wanted = false, failed = '', again;
const seen = {}; // per monitor: what hides the desktop there

function load() {
  if (lib || !real) return;
  lib = require('electron-as-wallpaper');
  lib.wallpaper.on('visibility', (e) => { seen[e.monitor] = e; push(); });
  lib.wallpaper.on('lost', () => retry(1500)); // Explorer restarted and took the windows with it
  lib.wallpaper.on('attach-failed', (e) => { failed = String(e.error); close(); });
}
const retry = (ms) => { clearTimeout(again); again = setTimeout(() => { if (wanted) { close(); open(); } }, ms); };
const monitors = () => (real ? lib.monitors().map((m, i) => ({ i, name: m.device, primary: m.primary, dip: screen.screenToDipRect(null, m.rect) })) : screen.getAllDisplays().map((d, i) => ({ i, name: String(d.id), primary: d.id === screen.getPrimaryDisplay().id, dip: d.bounds })));

function open() {
  failed = '';
  try {
    load(); if (real) for (const v of lib.visibility()) seen[v.monitor] = v;
    for (const m of monitors()) {
      const w = new BrowserWindow({ ...m.dip, frame: false, show: false, skipTaskbar: true, focusable: false, resizable: false, movable: false, hasShadow: false, roundedCorners: false, backgroundColor: '#0b1230', title: 'Waqfa wallpaper', webPreferences: { preload: path.join(__dirname, 'preload.js'), spellcheck: false, backgroundThrottling: false } });
      wins.push({ w, m }); w.webContents.on('render-process-gone', () => retry(5000));
      w.loadFile(path.join(__dirname, 'ui/wall.html'));
      w.once('ready-to-show', () => { if (w.isDestroyed()) return; try { if (real) lib.attach(w, { placement: { monitor: m.name } }); w.showInactive(); } catch (e) { failed = e.message; close(); } });
    }
  } catch (e) { failed = e.message; close(); }
}
function close() { const old = wins; wins = []; for (const { w } of old) if (!w.isDestroyed()) w.destroy(); }
function push() { for (const x of wins) if (!x.w.isDestroyed()) x.w.webContents.send('wall', full(x)); }
function full({ m }) {
  const why = seen[m.name]?.reasons || [], away = why.some((r) => ['locked', 'displayOff'].includes(r)), v = view();
  return { ...v, primary: m.primary, words: m.primary ? v.words : null, panel: m.primary ? v.panel : null, paused: away || why.includes('fullscreen') || why.includes('covered'), motion: v.motion && !why.includes('batterySaver'), sound: v.sound && m.primary && !away, hear: v.hear && m.primary && !away };
}
module.exports = {
  // makeView is asked for what to show whenever something changes.
  start(makeView) { view = makeView; const again = () => retry(1500); screen.on('display-added', again); screen.on('display-removed', again); app.on('before-quit', close); },
  set(on) { wanted = on; if (on && !wins.length) open(); else if (!on) { clearTimeout(again); close(); } push(); },
  push, view: (sender) => { const x = wins.find(({ w }) => !w.isDestroyed() && w.webContents === sender); return x ? full(x) : null; },
  // Whether a full-screen app or game covers the main screen. Works without a wallpaper too.
  fullscreen() { if (!real) return false; try { load(); const main = lib.monitors().find((m) => m.primary)?.device; return lib.visibility().some((m) => m.monitor === main && m.reasons.includes('fullscreen')); } catch { return false; } },
  get state() { return { on: wins.length > 0, failed }; },
  info: () => (real && lib ? { ...lib.capabilities(), wins: wins.map(({ w }) => lib.getState(w)), seen: Object.values(seen).map((s) => [s.monitor, s.visible, s.reasons]) } : { wins: wins.length }),
};
