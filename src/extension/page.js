'use strict';
// In every page while the blur is on. Only pictures on or near the screen are checked, small ones never, and nothing happens in a tab that is not shown.
(() => {
  if (window.__waqfa) return; window.__waqfa = true;
  const root = document.documentElement, SMALL = 90, PICS = 'img,video,[style*="background-image"]', asked = new WeakMap(), canvas = document.createElement('canvas'); let cfg = null, timer, seen, watch; canvas.width = canvas.height = 448; // twice what the model takes: a smaller copy changes its answer
  root.dataset.waqfa = 'cover'; // until the choices are read, a moment later
  const mark = (e, v) => { if (e.dataset.wq !== v) e.dataset.wq = v; }, address = (e) => (e.localName === 'img' ? e.currentSrc || e.src : /url\(["']?(.+?)["']?\)/.exec(e.style.backgroundImage)?.[1] || '');
  const ask = (url) => Promise.race([chrome.runtime.sendMessage({ to: 'worker', check: { url, level: cfg.level } }).catch(() => null), new Promise((r) => setTimeout(r, 12000, null))]);
  // The page may read its own pictures, which saves a second download. Those of other sites are fetched by the extension.
  const copy = (e) => { try { const c = canvas.getContext('2d', { willReadFrequently: true }); c.imageSmoothingQuality = 'high'; c.fillStyle = '#fff'; c.fillRect(0, 0, 448, 448); c.drawImage(e, 0, 0, 448, 448); return canvas.toDataURL('image/jpeg', 0.9); } catch { canvas.width = 448; return ''; } };
  async function check(e) {
    const url = address(e), box = e.getBoundingClientRect(); if (!url || (e.localName === 'img' && !e.complete)) return;
    if (asked.get(e) === url) return; if (Math.min(box.width, box.height) < SMALL) { if (box.width && box.height) mark(e, 'small'); return; }
    asked.set(e, url); const own = e.localName === 'img' && (/^(data|blob):/.test(url) || new URL(url, location.href).origin === location.origin) ? copy(e) : '', full = new URL(url, location.href).href;
    const r = await ask(own || full); if (!cfg.on || asked.get(e) !== url) return; mark(e, r ? (r.bad ? 'bad' : 'ok') : cfg.level === 'strict' ? 'bad' : 'ok');
  }
  // ---- video: one look every two seconds while it plays on the screen ----
  const films = new Map(); // video: how many good looks in a row
  async function looks() {
    if (document.hidden) return;
    for (const [v, good] of films) { if (!v.isConnected) { films.delete(v); continue; } const b = v.getBoundingClientRect(); if (Math.min(b.width, b.height) < SMALL || b.bottom < 0 || b.top > innerHeight || (v.paused && v.dataset.wq)) { if (!v.dataset.wq && b.width && b.width < SMALL) mark(v, 'small'); continue; }
      if (v.readyState < 2) continue; const pic = copy(v); if (!pic) { mark(v, 'ok'); films.delete(v); continue; } const r = await ask(pic); if (!cfg.on) return; if (r?.bad) { films.set(v, 0); mark(v, 'bad'); } else { films.set(v, good + 1); if (v.dataset.wq !== 'bad' || good >= 2) mark(v, 'ok'); } }
  }
  function add(e) { if (e.localName === 'video') { if (cfg.video) films.set(e, 0); else mark(e, 'ok'); } else seen.observe(e); }
  const scan = (n) => { if (n.nodeType !== 1) return; if (n.matches(PICS)) add(n); if (n.firstElementChild) for (const e of n.querySelectorAll(PICS)) add(e); };
  const loaded = (ev) => { const e = ev.target; if (e.localName === 'img') { if (e.dataset.wq && asked.get(e) !== address(e)) delete e.dataset.wq; seen.unobserve(e); seen.observe(e); } else if (e.localName === 'video') add(e); };
  function begin() {
    seen = new IntersectionObserver((l) => { for (const x of l) if (x.isIntersecting) check(x.target); }, { rootMargin: '300px' });
    watch = new MutationObserver((l) => { for (const m of l) if (m.type === 'childList') m.addedNodes.forEach(scan); else { const e = m.target; if (e.localName === 'img' ? e.dataset.wq && asked.get(e) !== address(e) : e.style.backgroundImage && asked.get(e) !== address(e)) { delete e.dataset.wq; seen.unobserve(e); seen.observe(e); } } });
    watch.observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['src', 'srcset', 'style'] }); document.addEventListener('load', loaded, true); document.addEventListener('loadeddata', loaded, true); scan(root); timer = setInterval(looks, 2000);
  }
  function end() { seen?.disconnect(); watch?.disconnect(); clearInterval(timer); document.removeEventListener('load', loaded, true); document.removeEventListener('loadeddata', loaded, true); films.clear(); seen = null; delete root.dataset.waqfa; for (const e of document.querySelectorAll('[data-wq]')) { delete e.dataset.wq; asked.delete(e); } }
  function use(c) { if (seen) end(); cfg = c || { on: false }; const h = location.hostname; if (!cfg.on || (cfg.skip || []).some((s) => h === s || h.endsWith('.' + s))) { cfg = { on: false }; return end(); } root.dataset.waqfa = ['on', cfg.cover && 'cover', cfg.hide && 'hide'].filter(Boolean).join(' '); begin(); }
  chrome.storage.local.get('cfg').then((x) => use(x.cfg)); chrome.storage.onChanged.addListener((x) => { if (x.cfg) use(x.cfg.newValue); });
})();
