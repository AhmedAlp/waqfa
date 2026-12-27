'use strict';
// Shows any background: a drawn one in an svg and a canvas, or a photo that drifts slowly like a camera.
const Stage = (svg, flat, photo, { fps = 30, still = false } = {}) => {
  let a, shown = '', url = '', paused = false; const moving = !still && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Two ends of a slow move: closer and to one side, then back. Each photo starts somewhere else.
  const drift = (img, n) => { const x = n % 2 ? 1 : -1, m = img.animate([{ transform: `scale(1.04) translate(${x * 1.5}%, .8%)` }, { transform: `scale(1.15) translate(${-x * 3}%, -1.2%)` }], { duration: 40000, direction: 'alternate', iterations: Infinity, easing: 'ease-in-out' }); if (paused) m.pause(); };
  function put(name, src, fade) {
    if (url === src) return; url = src; const img = new Image(), old = [...photo.children]; img.alt = ''; img.className = name === 'own' ? '' : 'p-' + name;
    img.onload = () => { if (url !== src) return; photo.append(img); if (moving) drift(img, Scenes.WALLS.indexOf(name)); img.animate([{ opacity: 0 }, { opacity: 1 }], { duration: old.length ? fade : 400 }).onfinish = () => old.forEach((o) => o.remove()); };
    img.onerror = () => { if (url === src) { url = ''; photo.replaceChildren(); } }; img.src = src;
  }
  return {
    pause(on) { paused = on; a?.pause(on); for (const m of photo.getAnimations({ subtree: true })) if (m.effect.getTiming().iterations === Infinity) on ? m.pause() : m.play(); },
    get photo() { return !photo.hidden; }, get loaded() { return !photo.hidden && !!photo.lastElementChild?.naturalWidth; },
    update(n, now, times, { w, h, rtl = false, own = '', fade = 2500 }) {
      const st = Sky.state(now, times), night = !st.day; if (n === 'own' && !own) n = 'suleymaniye'; const real = Scenes.WALLS.includes(n);
      photo.hidden = !real; flat.hidden = real; svg.style.visibility = real ? 'hidden' : 'visible';
      // After dark a daylight photo is dimmed a little, so it is not the brightest thing in the room.
      if (real) { a?.stop(); a = null; photo.className = night ? 'night' : ''; put(n, n === 'own' ? own : `photos/${n}.jpg`, fade); shown = n; return { night }; }
      url = ''; photo.replaceChildren(); const o = { w, h, horizon: 0.7, area: [0.62, 0.86], rtl, r: Math.min(w, h) * 0.075, stars: 160, frame: true };
      a ??= Scenes.attach(flat, fps); a.pause(paused || !moving); a.update(n, Sky.paint(svg, now, times, o), o); shown = n; return { night };
    },
    stop() { a?.stop(); photo.replaceChildren(); url = ''; },
  };
};
