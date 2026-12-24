'use strict';
// Moving Islamic backgrounds, drawn over the live sky so they always carry the colours of the hour.
// Nothing here knows about the lock or the app: give attach() a canvas and update() a size and Sky.paint's result.
(function (root) {
  const NAMES = ['sky', 'mosque', 'sea', 'lanterns', 'rain', 'pattern'], TAU = Math.PI * 2;
  const AUTO = { fajr: 'mosque', morning: 'sea', dhuhr: 'pattern', asr: 'rain', maghrib: 'mosque', isha: 'lanterns' };
  // Real photos, for the desktop and the full-screen player. Files are in photos/, credits in photos/credits.json. 'own' is the user's picture.
  const PHOTOS = ['kaaba', 'madinah', 'quds', 'sultanahmet', 'suleymaniye', 'istanbul', 'lake', 'haram', 'nabawi', 'aqsa', 'autumn', 'inside', 'hassan', 'kazan', 'domes', 'dome', 'golden', 'maiden', 'bridge', 'stars'], WALLS = [...PHOTOS, 'own'], ALL = [...WALLS, ...NAMES];
  // With 'auto' each time of day has its own photos, and a new day brings the next one.
  const WALL = { fajr: ['lake', 'golden', 'istanbul'], morning: ['sultanahmet', 'nabawi', 'hassan', 'autumn'], dhuhr: ['kaaba', 'dome', 'inside'], asr: ['quds', 'domes', 'aqsa'], maghrib: ['madinah', 'kazan', 'maiden'], isha: ['suleymaniye', 'haram', 'stars', 'bridge'] };
  const ofDay = (list, now) => list[Math.floor((now + 3 * 3600000) / 86400000) % list.length];
  const pickWall = (name, prayer, now = 0) => (name === 'mix' ? PHOTOS[Math.floor(now / 600000) % PHOTOS.length] : name === 'auto' ? ofDay(WALL[prayer || 'morning'], now) : ALL.includes(name) ? name : 'suleymaniye');
  const pick = (name, prayer) => (name === 'auto' ? AUTO[prayer || 'morning'] : NAMES.includes(name) ? name : AUTO[prayer || 'morning']);
  // The lock screen: a photo unless a drawn background was chosen.
  const pickLock = (name, prayer, now) => (NAMES.includes(name) ? name : pickWall(name, prayer, now));
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t)).join()})`; };
  const seeded = (q) => () => (q = (q * 16807) % 2147483647) / 2147483647;
  const some = (n, seed, f) => { const r = seeded(seed); return Array.from({ length: n }, (_, i) => f(r, i)); };
  const STARS = some(26, 11, (r) => [r(), r() * 0.8, 1 + r() * 1.3, r() * TAU, 0.5 + r()]), DROPS = some(260, 5, (r) => [r(), r(), 0.6 + r() * 0.7, r()]), RINGS = some(26, 9, (r) => [r(), r(), r()]);
  const CLOUDS = some(5, 21, (r, i) => ({ x: r() + i * 0.22, y: 0.1 + r() * 0.34, s: 0.6 + r() * 0.8, v: 0.0022 + r() * 0.002, b: some(6, 31 + i, (q) => [q() * 2 - 1, q() - 0.5, 0.45 + q() * 0.55]) }));
  const GLINTS = some(90, 77, (r) => [r() * 2 - 1, r(), r() * TAU, 0.5 + r()]);

  function clouds(c, e, t, a) {
    for (const k of CLOUDS) {
      const s = k.s * e.h * 0.16, x = (((k.x + t * k.v) % 1.3) - 0.15) * e.w, y = k.y * e.H;
      for (const [bx, by, br] of k.b) { const X = x + bx * s * 1.5, Y = y + by * s * 0.35, R = s * br; c.save(); c.translate(X, Y); c.scale(1.25, 0.5); const g = c.createRadialGradient(0, 0, 0, 0, 0, R); g.addColorStop(0, `rgba(255,255,255,${a})`); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(-R, -R, 2 * R, 2 * R); c.restore(); }
    }
  }
  function twinkle(c, e, t) {
    if (!e.dark) return;
    for (const [x, y, r, p, v] of STARS) { c.globalAlpha = e.dark * (0.35 + 0.65 * Math.sin(t * v + p) ** 2); c.fillStyle = '#fff'; c.beginPath(); c.arc(x * e.w, y * e.H, r * e.h / 900 + 0.4, 0, TAU); c.fill(); }
    const s = t % 23; // a falling star now and then
    if (s < 0.9) { const n = Math.floor(t / 23), x = ((n * 0.37) % 0.6 + 0.3) * e.w - s * e.w * 0.16, y = (0.08 + ((n * 0.23) % 0.2)) * e.h + s * e.h * 0.13, g = c.createLinearGradient(x, y, x + e.w * 0.05, y - e.h * 0.045); g.addColorStop(0, '#fff'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.globalAlpha = e.dark * Math.sin((s / 0.9) * Math.PI); c.strokeStyle = g; c.lineWidth = 2; c.beginPath(); c.moveTo(x, y); c.lineTo(x + e.w * 0.05, y - e.h * 0.045); c.stroke(); }
    c.globalAlpha = 1;
  }
  function birds(c, e, t) {
    if (!e.day) return;
    c.strokeStyle = e.near; c.lineCap = 'round';
    for (let i = 0; i < 7; i++) {
      const x = ((((t * 0.011 + i * 0.013 + (i % 3) * 0.012) % 1.2) + 1.2) % 1.2 - 0.1) * e.w, y = e.H * (0.36 + 0.05 * Math.sin(t * 0.22 + i) + (i % 4) * 0.028), s = e.h * (0.007 + (i % 3) * 0.0016), f = Math.sin(t * (5 + (i % 3)) + i * 2) * 0.7;
      c.lineWidth = Math.max(1.2, e.h / 520); c.beginPath(); c.moveTo(x - s * 1.7, y - s * f); c.quadraticCurveTo(x - s * 0.7, y - s * (0.6 + f * 0.4), x, y); c.quadraticCurveTo(x + s * 0.7, y - s * (0.6 + f * 0.4), x + s * 1.7, y - s * f); c.stroke();
    }
  }
  const crescent = (c, x, y, r) => { c.beginPath(); c.arc(x, y, r, -0.9, Math.PI + 0.9); c.arc(x, y - r * 0.42, r * 0.8, Math.PI + 0.62, -0.62, true); c.closePath(); c.fill(); };
  // An Ottoman mosque standing on y, s wide between its outer minarets.
  function mosque(c, x, y, s, color, dark, t, far) {
    const X = (u) => x + u * s, Y = (v) => y - v * s, box = (a, b, v0, v1) => c.fillRect(X(a), Y(v1), (b - a) * s, (v1 - v0) * s);
    const dome = (u, v, rx, ry) => { c.beginPath(); c.moveTo(X(u - rx), Y(v)); c.bezierCurveTo(X(u - rx), Y(v + ry * 0.75), X(u - rx * 0.45), Y(v + ry), X(u), Y(v + ry * 1.04)); c.bezierCurveTo(X(u + rx * 0.45), Y(v + ry), X(u + rx), Y(v + ry * 0.75), X(u + rx), Y(v)); c.closePath(); c.fill(); };
    c.fillStyle = color;
    box(-0.4, 0.4, far ? 0 : -0.1, 0.13); for (const u of [-0.345, -0.235, 0.235, 0.345]) { box(u - 0.045, u + 0.045, 0.12, 0.145); dome(u, 0.144, 0.045, 0.04); }
    box(-0.235, 0.235, 0.1, 0.215); dome(-0.155, 0.213, 0.08, 0.065); dome(0.155, 0.213, 0.08, 0.065);
    box(-0.135, 0.135, 0.2, 0.285); for (const u of [-0.135, 0.135]) { box(u - 0.014, u + 0.014, 0.2, 0.3); dome(u, 0.3, 0.014, 0.022); }
    dome(0, 0.283, 0.13, 0.115); box(-0.003, 0.003, 0.39, 0.435); crescent(c, X(0), Y(0.448), s * 0.013);
    for (const [u, k] of [[-0.5, 0.86], [-0.42, 1], [0.42, 1], [0.5, 0.86]]) {
      box(u - 0.016, u + 0.016, far ? 0 : -0.1, 0.13 * k); box(u - 0.0095, u + 0.0095, 0.1, 0.5 * k);
      for (const b of [0.31, 0.41]) { c.beginPath(); c.moveTo(X(u - 0.0095), Y(b * k - 0.016)); c.lineTo(X(u - 0.018), Y(b * k)); c.lineTo(X(u - 0.018), Y(b * k + 0.011)); c.lineTo(X(u + 0.018), Y(b * k + 0.011)); c.lineTo(X(u + 0.018), Y(b * k)); c.lineTo(X(u + 0.0095), Y(b * k - 0.016)); c.fill(); }
      c.beginPath(); c.moveTo(X(u - 0.0125), Y(0.5 * k)); c.lineTo(X(u), Y(0.6 * k)); c.lineTo(X(u + 0.0125), Y(0.5 * k)); c.fill(); box(u - 0.0015, u + 0.0015, 0.59 * k, 0.625 * k); if (!far) crescent(c, X(u), Y(0.63 * k), s * 0.006);
    }
    if (dark > 0.05) { // lamps inside, once it is dark
      const lit = (u, v, w, hh, i) => { c.globalAlpha = dark * (0.75 + 0.2 * Math.sin(t * 1.3 + i * 1.7)); c.beginPath(); c.moveTo(X(u - w), Y(v)); c.lineTo(X(u - w), Y(v + hh * 0.6)); c.quadraticCurveTo(X(u - w), Y(v + hh * 0.85), X(u), Y(v + hh)); c.quadraticCurveTo(X(u + w), Y(v + hh * 0.85), X(u + w), Y(v + hh * 0.6)); c.lineTo(X(u + w), Y(v)); c.fill(); };
      c.fillStyle = '#ffcf7d'; for (let i = 0; i < 13; i++) lit(-0.36 + i * 0.06, 0.03, 0.011, 0.055, i); for (let i = 0; i < 7; i++) lit(-0.18 + i * 0.06, 0.155, 0.007, 0.03, i + 4); for (let i = 0; i < 9; i++) lit(-0.112 + i * 0.028, 0.245, 0.0045, 0.022, i);
      for (const [u, k] of [[-0.5, 0.86], [-0.42, 1], [0.42, 1], [0.5, 0.86]]) for (const b of [0.31, 0.41]) { c.globalAlpha = dark * 0.9; c.fillRect(X(u - 0.016), Y(b * k + 0.014), 0.032 * s, Math.max(1, s * 0.003)); }
      c.globalAlpha = 1;
    }
  }
  const at = (e, u) => (e.rtl ? 1 - u : u) * e.w;

  const draw = {
    sky(c, e, t) { twinkle(c, e, t); },
    mosque(c, e, t) { twinkle(c, e, t); clouds(c, e, t, e.day ? 0.1 : 0.035); birds(c, e, t); mosque(c, at(e, 0.76), e.H + e.h * 0.035, Math.min(e.w * 0.42, e.h * 0.78), mix(e.near, e.far, 0.18), e.dark, t); },
    sea(c, e, t) {
      twinkle(c, e, t); clouds(c, e, t, e.day ? 0.09 : 0.03); birds(c, e, t); const { w, h, H } = e, y0 = H - h * 0.02;
      mosque(c, at(e, 0.9), y0 + h * 0.004, h * 0.26, mix(e.low, e.near, 0.6), e.dark * 0.8, t, true);
      const g = c.createLinearGradient(0, y0, 0, h); g.addColorStop(0, mix(e.low, e.near, 0.45)); g.addColorStop(0.35, mix(e.far, e.near, 0.7)); g.addColorStop(1, e.near); c.fillStyle = g; c.fillRect(0, y0, w, h - y0);
      c.lineCap = 'round';
      for (const [gx, gy, p, v] of GLINTS) { const d = gy * gy, y = y0 + 4 + d * (h - y0), spread = w * (0.025 + d * 0.14), len = (0.008 + d * 0.03) * w * (0.6 + 0.4 * Math.sin(t * v + p)); c.globalAlpha = Math.max(0, Math.sin(t * v * 0.9 + p)) * (e.day ? 0.4 : 0.3) * (1 - Math.abs(gx) * 0.7) * (1 - d * 0.5); c.strokeStyle = e.tone; c.lineWidth = 1 + d * 2.5; const x = e.cx + gx * spread + Math.sin(t * 0.4 + p) * 6; c.beginPath(); c.moveTo(x - len / 2, y); c.lineTo(x + len / 2, y); c.stroke(); }
      c.globalAlpha = 0.13; c.strokeStyle = '#fff'; c.lineWidth = 1; // long quiet swells
      for (let i = 0; i < 9; i++) { const y = y0 + (((i + (t * 0.05) % 1) / 9) ** 2) * (h - y0); c.beginPath(); for (let k = 0; k <= 48; k++) { const u = k / 48; c.lineTo(u * w, y + Math.sin(u * 14 + i * 2 + t * 0.5) * (1 + (i / 9) * 4)); } c.stroke(); }
      c.globalAlpha = 1; // a dhow crossing slowly
      const s = h * 0.055, bx = (((0.58 + t * 0.0012) % 1.2) - 0.1), x = at(e, bx), y = y0 + h * 0.03 + Math.sin(t * 0.9) * s * 0.03, m = e.rtl ? -1 : 1; c.save(); c.translate(x, y); c.scale(m, 1); c.rotate(Math.sin(t * 0.7) * 0.025); c.fillStyle = mix(e.near, e.far, 0.1);
      c.beginPath(); c.moveTo(-s, -s * 0.22); c.quadraticCurveTo(-s * 0.7, s * 0.14, 0, s * 0.14); c.quadraticCurveTo(s * 0.8, s * 0.12, s * 1.25, -s * 0.34); c.quadraticCurveTo(s * 0.3, -s * 0.08, -s, -s * 0.22); c.fill(); c.fillRect(-s * 0.03, -s * 1.35, s * 0.06, s * 1.3);
      c.fillStyle = e.day ? '#f7ecd6' : mix(e.low, '#ffffff', 0.35); c.beginPath(); c.moveTo(-s * 0.72, -s * 0.34); c.quadraticCurveTo(s * 0.02, -s * 0.9, s * 0.62, -s * 1.95); c.quadraticCurveTo(s * 0.86, -s * 1.0, s * 0.62, -s * 0.36); c.quadraticCurveTo(0, -s * 0.24, -s * 0.72, -s * 0.34); c.fill(); c.restore();
    },
    lanterns(c, e, t) {
      twinkle(c, e, t); const { h } = e, glow = 0.45 + 0.55 * Math.max(e.dark, e.day ? 0.15 : 0.5);
      [[0.56, 0.24, 0.6], [0.655, 0.46, 0.95], [0.765, 0.2, 0.7], [0.86, 0.29, 1.1], [0.955, 0.26, 0.75]].forEach(([u, drop, k], i) => {
        const s = h * 0.075 * k, a = Math.sin(t * (0.55 + i * 0.06) + i * 1.9) * 0.035, len = drop * h; c.save(); c.translate(at(e, u), -4); c.rotate(a);
        c.strokeStyle = '#d9b26a'; c.lineWidth = Math.max(1, s * 0.03); c.setLineDash([s * 0.09, s * 0.06]); c.beginPath(); c.moveTo(0, 0); c.lineTo(0, len); c.stroke(); c.setLineDash([]); c.translate(0, len); c.rotate(a * 0.8);
        const f = glow * (0.86 + 0.14 * Math.sin(t * 3.1 + i * 4) * Math.sin(t * 1.7 + i)), g = c.createRadialGradient(0, s * 1.15, 0, 0, s * 1.15, s * 3.4); g.addColorStop(0, `rgba(255,190,96,${0.5 * f})`); g.addColorStop(1, 'rgba(255,170,80,0)'); c.fillStyle = g; c.fillRect(-s * 3.4, -s * 2.3, s * 6.8, s * 6.9);
        const brass = '#c1924a', deep = '#6d4a22'; c.strokeStyle = brass; c.lineWidth = s * 0.05; c.beginPath(); c.arc(0, s * 0.08, s * 0.1, 0, TAU); c.stroke();
        c.fillStyle = brass; c.beginPath(); c.moveTo(-s * 0.1, s * 0.18); c.quadraticCurveTo(-s * 0.16, s * 0.42, -s * 0.5, s * 0.62); c.lineTo(s * 0.5, s * 0.62); c.quadraticCurveTo(s * 0.16, s * 0.42, s * 0.1, s * 0.18); c.fill(); c.fillStyle = deep; c.fillRect(-s * 0.54, s * 0.6, s * 1.08, s * 0.08);
        const body = () => { c.beginPath(); c.moveTo(-s * 0.48, s * 0.68); c.lineTo(-s * 0.6, s * 1.12); c.lineTo(-s * 0.34, s * 1.78); c.lineTo(s * 0.34, s * 1.78); c.lineTo(s * 0.6, s * 1.12); c.lineTo(s * 0.48, s * 0.68); c.closePath(); }; const q = c.createRadialGradient(0, s * 1.2, 0, 0, s * 1.2, s * 0.75); q.addColorStop(0, '#fff3c9'); q.addColorStop(0.45, '#ffc562'); q.addColorStop(1, '#c9722c'); c.globalAlpha = 0.72 + 0.28 * f; c.fillStyle = q; body(); c.fill(); c.globalAlpha = 1;
        c.strokeStyle = deep; c.lineWidth = s * 0.045; body(); c.stroke(); c.beginPath(); for (const v of [-0.2, 0.2]) { c.moveTo(v * s * 0.8, s * 0.68); c.lineTo(v * s, s * 1.12); c.lineTo(v * s * 0.6, s * 1.78); } c.moveTo(-s * 0.6, s * 1.12); c.lineTo(s * 0.6, s * 1.12); c.stroke(); star(c, 0, s * 1.12, s * 0.17, 0); c.fillStyle = deep; c.fill();
        c.fillStyle = brass; c.beginPath(); c.moveTo(-s * 0.38, s * 1.78); c.lineTo(s * 0.38, s * 1.78); c.lineTo(s * 0.2, s * 1.94); c.lineTo(-s * 0.2, s * 1.94); c.fill(); c.beginPath(); c.arc(0, s * 2.02, s * 0.07, 0, TAU); c.fill(); c.restore();
      });
    },
    rain(c, e, t) {
      const { w, h, H } = e; clouds(c, e, t * 2, 0.11); clouds(c, { ...e, H: H * 0.6 }, t * 1.4 + 90, 0.08);
      c.strokeStyle = '#fff'; c.lineCap = 'round';
      for (const k of [0, 1]) { c.globalAlpha = k ? 0.34 : 0.17; c.lineWidth = k ? 1.5 : 1; c.beginPath(); DROPS.forEach(([x, y, v, p], i) => { if (i % 3 === 0 !== !!k) return; const Y = ((y + t * v * (k ? 1.25 : 0.85)) % 1.1) * h - h * 0.05, X = ((x + p * 0.1) % 1) * w * 1.05 - Y * 0.05, L = h * (k ? 0.035 : 0.022) * v; if (Y > H + (h - H) * (0.1 + p * 0.9)) return; c.moveTo(X, Y); c.lineTo(X - L * 0.05, Y + L); }); c.stroke(); }
      c.lineWidth = 1.2; for (const [x, y, p] of RINGS) { const a = (t * 0.8 + p) % 1, n = Math.floor(t * 0.8 + p), X = ((x + n * 0.381) % 1) * w, Y = H + h * 0.05 + y * (h - H - h * 0.05), r = a * h * 0.028 * (0.6 + y); c.globalAlpha = (1 - a) * 0.3; c.beginPath(); c.ellipse(X, Y, r, r * 0.28, 0, 0, TAU); c.stroke(); }
      c.globalAlpha = 1; if (e.frame) arch(c, e);
    },
    pattern(c, e, t) {
      const { w, h } = e, s = Math.max(96, Math.min(w, h * 1.7) / 9), nx = Math.ceil(w / s) + 1, ny = Math.ceil(h / s) + 1, turn = t * 0.05; c.lineWidth = Math.max(1, s / 110); c.strokeStyle = '#ffe9bf';
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const x = i * s, y = j * s, wave = Math.sin((x * 0.7 + y) / (s * 3.4) - t * 0.55), side = e.rtl ? 1 - x / w : x / w, a = (0.12 + 0.42 * Math.max(0, wave) ** 2) * (0.35 + 0.65 * side);
        c.globalAlpha = a; star(c, x, y, s / 2, 0); c.stroke(); star(c, x, y, s * 0.31, turn * ((i + j) % 2 ? 1 : -1)); c.stroke();
        c.globalAlpha = a * 0.9; star(c, x, y, s * 0.13, 0); c.stroke(); c.beginPath(); const X = x + s / 2, Y = y + s / 2, r = s * 0.2; c.moveTo(X, Y - r); c.lineTo(X + r, Y); c.lineTo(X, Y + r); c.lineTo(X - r, Y); c.closePath(); c.stroke();
      }
      c.globalAlpha = 1;
    },
  };
  // The eight-pointed star made by two crossed squares. At r = half a tile, neighbours touch and crosses appear between them.
  function star(c, x, y, r, turn) { c.beginPath(); for (let i = 0; i < 16; i++) { const a = turn + (i * Math.PI) / 8, k = i % 2 ? r * 0.7654 : r; c.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k); } c.closePath(); }
  // A pointed arch around the whole screen, as if watching from under a mosque's arcade.
  function arch(c, { w, h, near }) {
    const l = w * 0.018, r = w - l, spring = h * 0.4, top = h * 0.03; c.fillStyle = near; c.beginPath(); c.rect(0, 0, w, h); c.moveTo(l, h); c.lineTo(l, spring); c.bezierCurveTo(l, h * 0.12, w * 0.3, h * 0.09, w / 2, top); c.bezierCurveTo(w * 0.7, h * 0.09, r, h * 0.12, r, spring); c.lineTo(r, h); c.closePath(); c.fill('evenodd');
    c.strokeStyle = 'rgba(255,233,191,.4)'; c.lineWidth = Math.max(1.5, h / 500); const i = l * 0.45; c.beginPath(); c.moveTo(l - i, h); c.lineTo(l - i, spring); c.bezierCurveTo(l - i, h * 0.11, w * 0.3, h * 0.075, w / 2, top - h * 0.016); c.bezierCurveTo(w * 0.7, h * 0.075, r + i, h * 0.11, r + i, spring); c.lineTo(r + i, h); c.stroke();
  }

  // Runs until stop(). Draws one still picture when the person has asked Windows for less motion.
  function attach(canvas, fps = 30) {
    const c = canvas.getContext('2d'), still = matchMedia('(prefers-reduced-motion: reduce)'); let e = null, name = 'sky', last = 0, alive = true, paused = false;
    const frame = (now) => { if (!e) return; const k = canvas.width / e.w; c.setTransform(k, 0, 0, k, 0, 0); c.clearRect(0, 0, e.w, e.h); c.save(); draw[name](c, e, now / 1000 + 40); c.restore(); };
    const loop = (now) => { if (!alive) return; if (!paused && !still.matches && !document.hidden && now - last >= 1000 / fps - 4) { last = now; frame(now); } requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
    return { stop() { alive = false; }, pause(on) { paused = on; },
      // sky is what Sky.paint returned for the same size
      update(n, sky, { w, h, horizon, rtl = false, frame: f = false }) {
        const [top, low, far, near] = sky.colors, sum = rgb(top).reduce((a, b) => a + b), k = Math.min(1.5, devicePixelRatio || 1), W = Math.round(w * k), H = Math.round(h * k), first = !e || name !== n || canvas.width !== W || canvas.height !== H;
        if (canvas.width !== W) canvas.width = W; if (canvas.height !== H) canvas.height = H;
        name = n; e = { w, h, H: h * horizon, top, low, far, near, rtl, frame: f, day: sky.day, dark: sky.day ? 0 : Math.max(0, 1 - sum / 260), cx: sky.cx, cy: sky.cy, tone: sky.day ? '#ffe3a6' : '#e9edf7' };
        if (first || paused || still.matches) frame(performance.now());
      } };
  }
  const api = { NAMES, PHOTOS, WALLS, ALL, pick, pickWall, pickLock, attach }; if (typeof module === 'object' && module.exports) module.exports = api; else root.Scenes = api;
})(globalThis);
