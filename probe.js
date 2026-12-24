const { app, BrowserWindow, screen } = require('electron'), S = require('./src/fullscreen'), koffi = require('koffi');
app.on('window-all-closed', () => {});
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
app.whenReady().then(async () => {
  const u = koffi.load('user32.dll'), find = u.func('uintptr_t __stdcall FindWindowW(str16 c, str16 t)'), pos = u.func('bool __stdcall SetWindowPos(uintptr_t h, intptr_t a, int x, int y, int w, int e, uint32 f)');
  const tray = find('Shell_TrayWnd', null), b = screen.getPrimaryDisplay().bounds, out = (...a) => console.log('PROBE', process.argv.slice(2).join(' '), ...a);
  const J = (x) => JSON.stringify(x, (k, v) => (typeof v === 'bigint' ? String(v) : k === 'h' ? undefined : v));
  const kinds = { kiosk: { kiosk: true, alwaysOnTop: true, resizable: false, movable: false, minimizable: false, closable: false }, plain: { resizable: false, movable: false, minimizable: false, maximizable: false, thickFrame: false }, full: { fullscreen: true, thickFrame: false }, sizable: { thickFrame: false, movable: false } };
  for (const [k, o] of Object.entries(kinds)) {
    const w = new BrowserWindow({ ...b, frame: false, skipTaskbar: true, show: false, backgroundColor: '#0f2230', ...o }); w.setAlwaysOnTop(true, 'screen-saver'); await w.loadURL('data:text/html,<h1>lock'); w.show(); w.focus(); await wait(1200);
    let r = {}; try { r = S.rect(w); } catch (e) { r = String(e); } out(k, 'shown', J(r), 'flaw', S.flaw(w), 'err', S.why(), 'electron', J(w.getBounds()));
    S.cover(w); await wait(600); out(k, 'covered', J(S.rect(w)), 'flaw', S.flaw(w), 'err', S.why());
    const seen = async (what, ms) => { const c = {}; let n = 0; const t = Date.now(); while (Date.now() - t < ms) { const f = S.flaw(w) || 'fine'; c[f] = (c[f] || 0) + 1; await wait(20); } out(k, what, J(c)); };
    await seen('at rest', 3000); pos(tray, -1, 0, 0, 0, 0, 0x13); await seen('taskbar raised', 1500); S.cover(w); await seen('covered again', 3000); w.destroy(); await wait(500);
  }
  app.exit(0);
}).catch((e) => { console.log('PROBE', String(e.stack)); app.exit(1); });
