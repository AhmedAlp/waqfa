'use strict';
// The sky as it is right now: colours follow today's prayer times, the sun follows its real path.
(function (root) {
  const MIN = 60000, DAY = 86400000;
  // [top of sky, horizon, far hill, near ground]
  const C = {
    night: ['#080f28', '#1c2a55', '#101a3a', '#080e22'], fajr: ['#141f4a', '#7d5678', '#2b2850', '#14152f'],
    sunrise: ['#2b4a80', '#a8643f', '#4a3f52', '#231f33'], dhuhr: ['#17517f', '#38789b', '#1f5a63', '#123a43'],
    asr: ['#1f5880', '#7b6b45', '#4a5540', '#263228'], maghrib: ['#2a2255', '#ad4d36', '#4d2740', '#24142b'],
    isha: ['#0c1535', '#33406e', '#171f44', '#0b1029'],
  };
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const mix = (a, b, t) => '#' + rgb(a).map((x, i) => Math.round(x + (rgb(b)[i] - x) * t).toString(16).padStart(2, '0')).join('');

  function state(now, t) {
    const keys = [[t.isha - DAY + 60 * MIN, 'night'], [t.fajr - 40 * MIN, 'night'], [t.fajr, 'fajr'], [t.sunrise, 'sunrise'], [t.sunrise + 90 * MIN, 'dhuhr'], [t.asr - 60 * MIN, 'dhuhr'], [t.asr, 'asr'], [t.maghrib, 'maghrib'], [t.isha, 'isha'], [t.isha + 60 * MIN, 'night'], [t.fajr + DAY, 'night']];
    let i = keys.findIndex(([k]) => k > now); if (i < 1) i = i === 0 ? 1 : keys.length - 1;
    const [a, ka] = keys[i - 1], [b, kb] = keys[i], f = Math.min(1, Math.max(0, (now - a) / (b - a)));
    const day = now >= t.sunrise && now <= t.maghrib + 20 * MIN; // the sun lingers on the horizon at Maghrib
    const start = day ? t.sunrise : now > t.maghrib ? t.maghrib : t.maghrib - DAY, end = day ? t.maghrib : now > t.maghrib ? t.sunrise + DAY : t.sunrise;
    const along = Math.min(1, (now - start) / (end - start));
    return { colors: C[ka].map((c, n) => mix(c, C[kb][n], f)), day, along, height: Math.sin(Math.PI * along) };
  }

  const NS = 'http://www.w3.org/2000/svg';
  const s = (tag, at = {}, ...kids) => { const n = document.createElementNS(NS, tag); for (const k in at) n.setAttribute(k, at[k]); n.append(...kids); return n; };
  let uid = 0;
  // Draws into an svg of w x h. horizon is where the ground starts; area is the span the sun travels.
  function paint(svg, now, t, { w, h, horizon, area = [0, 1], rtl = false, r = 40, stars = 60, ring = null, lift = 1.9, path = false }) {
    const st = state(now, t), id = 'g' + ++uid, H = h * horizon, x = (f) => { const p = area[0] + (area[1] - area[0]) * f; return (rtl ? 1 - p : p) * w; };
    const cx = x(st.along), cy = Math.min(H + r * 0.15 - st.height * (H - r * 2.2), ring == null ? h : H - r * lift), [top, low, far, near] = st.colors;
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`); svg.setAttribute('preserveAspectRatio', 'none');
    const grad = s('linearGradient', { id, x1: 0, y1: 0, x2: 0, y2: 1 }, s('stop', { offset: 0, 'stop-color': top }), s('stop', { offset: horizon, 'stop-color': low }));
    const out = [s('defs', {}, grad), s('rect', { width: w, height: h, fill: `url(#${id})` })];
    const dark = st.day ? 0 : Math.max(0, 1 - rgb(top).reduce((a, b) => a + b) / 260);
    if (dark > 0.1) { let q = 7; const rnd = () => (q = (q * 16807) % 2147483647) / 2147483647; const g = s('g', { fill: '#fff', opacity: dark.toFixed(2) }); for (let i = 0; i < stars; i++) g.append(s('circle', { cx: (rnd() * w).toFixed(1), cy: (rnd() * H * 0.85).toFixed(1), r: (0.5 + rnd() * 1.1).toFixed(2), opacity: (0.3 + rnd() * 0.7).toFixed(2) })); out.push(g); }
    const body = s('g', { class: 'sun' });
    const tone = st.day ? mix('#ffb25c', '#fff3cf', Math.min(1, st.height * 1.3)) : '#e9edf7';
    if (st.day) body.append(s('circle', { cx, cy, r: r * 1.9, fill: tone, opacity: 0.1 }), s('circle', { cx, cy, r, fill: tone }));
    else body.append(s('path', { d: `M ${cx + r * 0.35} ${cy - r * 0.94} A ${r} ${r} 0 1 0 ${cx + r * 0.94} ${cy + r * 0.35} A ${r * 0.8} ${r * 0.8} 0 1 1 ${cx + r * 0.35} ${cy - r * 0.94} Z`, fill: tone }));
    if (ring != null) { const R = r * 1.55, c = 2 * Math.PI * R; body.append(s('circle', { cx, cy, r: R, fill: 'none', stroke: '#fff', 'stroke-opacity': 0.25, 'stroke-width': 5 }), s('circle', { class: 'ring', cx, cy, r: R, fill: 'none', stroke: '#fff', 'stroke-width': 5, 'stroke-linecap': 'round', 'stroke-dasharray': c, 'stroke-dashoffset': c * (1 - ring), transform: `rotate(-90 ${cx} ${cy})` })); }
    if (path) out.push(s('path', { d: Array.from({ length: 61 }, (_, i) => { const f = i / 60; return `${i ? 'L' : 'M'}${x(f).toFixed(1)} ${(H - Math.sin(Math.PI * f) * (H - r * 2.2)).toFixed(1)}`; }).join(' '), fill: 'none', stroke: '#fff', 'stroke-opacity': 0.35, 'stroke-width': 1.5, 'stroke-dasharray': '2 6', 'stroke-linecap': 'round' }));
    out.push(body);
    const hill = (y, amp, k, p) => { let d = `M0 ${h} L0 ${y}`; for (let i = 0; i <= 40; i++) { const u = i / 40; d += ` L${(u * w).toFixed(1)} ${(y - amp * (Math.sin(u * k + p) + 0.45 * Math.sin(u * k * 2.3 + p * 2))).toFixed(1)}`; } return `${d} L${w} ${h} Z`; };
    out.push(s('path', { d: hill(H, h * 0.022, 5, 0.6), fill: far }), s('path', { d: hill(H + h * 0.055, h * 0.016, 4, 2.4), fill: near }));
    svg.replaceChildren(...out);
    return { ...st, cx, cy, x, ground: near };
  }
  root.Sky = { state, paint };
})(globalThis);
