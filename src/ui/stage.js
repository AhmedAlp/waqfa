'use strict';
// Puts any background, flat or 3D, into an svg and two canvases. Falls back to a flat one when 3D is not possible.
const Stage = (svg, flat, deep, { fps = 30, still = false } = {}) => {
  // Without a graphics chip the processor would draw every 3D frame, so such a PC gets a still picture. The test sets localStorage.soft to see motion anyway, in a small picture.
  const soft = Stage.soft ??= (() => { try { const g = document.createElement('canvas').getContext('webgl2'), r = String(g.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)); g.getExtension('WEBGL_lose_context').loseContext(); return /swiftshader|llvmpipe|basic render/i.test(r); } catch { return false; } })(), trial = soft && localStorage.soft === '1';
  let a, b, broken = false, name = '', paused = false, clear;
  const world = (n) => typeof World === 'object' && Scenes.WORLDS.includes(n) && !broken;
  const part = (which) => { flat.hidden = which !== 'flat'; svg.style.visibility = which === 'flat' ? 'visible' : 'hidden'; deep.hidden = which !== 'deep'; };
  return {
    pause(on) { paused = on; a?.pause(on); b?.pause(on); },
    get deep() { return !deep.hidden; }, get broken() { return broken; },
    // px is the most pixels to draw, so a 4K screen does not need a gaming card.
    update(n, now, times, { w, h, rtl = false, px = 2.1e6 }) {
      if (trial) px = 1e5; else if (soft) px = Math.min(px, 2.1e6);
      const st = Sky.state(now, times);
      if (world(n)) try {
        if (!b) { const c = deep.cloneNode(); deep.replaceWith(c); deep = c; b = World.attach(deep, { fps, still: still || (soft && !trial), quality: soft ? 1 : 2 }); b.pause(paused); }
        b.update(n, st, { w, h, scale: Math.min(devicePixelRatio || 1, Math.sqrt(px / (w * h))) }); part('deep'); if (a) { a.stop(); a = null; } name = n; return { night: !st.day };
      } catch (e) { console.warn('3D is not available:', e.message); broken = true; b?.stop?.(); b = null; }
      const m = Scenes.WORLDS.includes(n) ? Scenes.FLAT[n] : n, o = { w, h, horizon: 0.7, area: [0.62, 0.86], rtl, r: Math.min(w, h) * 0.075, stars: 160, frame: true };
      a ??= Scenes.attach(flat, still ? 0.02 : fps); a.pause(paused || still); a.update(m, Sky.paint(svg, now, times, o), o); part('flat'); if (b) { b.stop(); b = null; } name = n; return { night: !st.day };
    },
    stop() { a?.stop(); b?.stop(); },
  };
};
