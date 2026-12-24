'use strict';
// Soft bells made on the spot, so there are no recordings to license or load. Volume is 0 to 100.
const Sounds = (() => {
  const SETS = { lock: { notes: [392, 523.25, 587.33], gap: 0.55, last: 2.2, level: 0.26 }, remind: { notes: [659.25, 987.77], gap: 0.16, last: 1.5, level: 0.14 }, done: { notes: [523.25, 659.25, 783.99, 1046.5], gap: 0.18, last: 1.8, level: 0.2 } };
  let x;
  function play(name, volume = 70) {
    const s = SETS[name], v = s.level * (volume / 100); if (!(v > 0)) return;
    x ??= new AudioContext();
    s.notes.forEach((f, i) => [[1, 1], [2.76, 0.18]].forEach(([k, part]) => { // a bell's overtone fades sooner than its note
      const o = x.createOscillator(), g = x.createGain(), t = x.currentTime + 0.02 + i * s.gap, end = t + s.last * (k === 1 ? 1 : 0.4);
      o.frequency.value = f * k; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * part, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, end);
      o.connect(g).connect(x.destination); o.start(t); o.stop(end + 0.05); }));
  }

  // The sound of a background, made from noise and small tones, so it never repeats exactly. No music.
  const rnd = (a, b) => a + Math.random() * (b - a);
  function ambience() {
    let c, out, stops = [], now = '', timers = [];
    const noise = (brown) => { const n = c.sampleRate * 6, b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); let l = 0; for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; l = (l + 0.02 * w) / 1.02; d[i] = brown ? l * 3.5 : w; } for (let i = 0; i < 4000; i++) { const f = i / 4000; d[i] = d[i] * f + d[n - 4000 + i] * (1 - f); } const s = c.createBufferSource(); s.buffer = b; s.loop = true; s.loopEnd = (n - 4000) / c.sampleRate; s.start(0, rnd(0, 4)); stops.push(s); return s; };
    const chain = (src, level, ...filters) => { let n = src; for (const [type, f, q = 0.5] of filters) { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; n.connect(b); n = b; } const g = c.createGain(); g.gain.value = level; n.connect(g).connect(out); return { g: g.gain, f: n.frequency }; };
    const sway = (param, hz, depth) => { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = hz; g.gain.value = depth; o.connect(g).connect(param); o.start(); stops.push(o); };
    const pip = (f0, f1, len, level, delay = 0) => { const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + delay; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + len * 0.2); g.gain.linearRampToValueAtTime(0, t + len); o.connect(g).connect(out); o.start(t); o.stop(t + len + 0.02); };
    const wind = (level) => { const w = chain(noise(true), level, ['bandpass', 420, 0.7]); sway(w.g, 0.07, level * 0.5); sway(w.f, 0.05, 160); };
    const crickets = () => { const f = rnd(3900, 4500), l = rnd(0.006, 0.018), n = 3 + Math.floor(Math.random() * 3); for (let i = 0; i < n; i++) pip(f, f * 1.01, 0.035, l, i * 0.06); };
    const bird = () => { const f = rnd(2300, 3600), l = rnd(0.008, 0.025), n = 2 + Math.floor(Math.random() * 4); for (let i = 0; i < n; i++) pip(f * rnd(0.95, 1.1), f * rnd(1.15, 1.5), rnd(0.05, 0.11), l, i * 0.14); };
    const every = (fn, a, b) => { const live = { on: true }, go = () => { if (!live.on) return; fn(); setTimeout(go, rnd(a, b)); }; setTimeout(go, rnd(a, b) / 2); timers.push(live); };
    const make = {
      sky: (night) => { wind(0.5); if (night) every(crickets, 500, 1400); },
      mosque: (night) => { wind(0.35); every(night ? crickets : bird, night ? 500 : 1500, night ? 1400 : 5000); },
      lanterns: () => { wind(0.25); every(crickets, 350, 1100); },
      sea: () => { const a = chain(noise(true), 0.36, ['lowpass', 520]); sway(a.g, 0.11, 0.2); const b = chain(noise(false), 0.028, ['bandpass', 1900, 0.4]); sway(b.g, 0.11, 0.024); sway(b.g, 0.047, 0.008); },
      rain: () => { chain(noise(false), 0.05, ['highpass', 900], ['lowpass', 7500]); chain(noise(true), 0.3, ['lowpass', 380]); every(() => pip(rnd(900, 1900), rnd(500, 800), 0.03, rnd(0.004, 0.014)), 40, 220); },
      pattern: () => { const w = chain(noise(false), 0.075, ['bandpass', 1400, 0.6]); sway(w.g, 0.23, 0.02); every(() => { const f = rnd(420, 1100); pip(f, f * rnd(1.3, 1.9), rnd(0.04, 0.09), rnd(0.03, 0.08)); }, 45, 190); }, // a courtyard fountain
    };
    const people = (night) => { wind(0.3); const m = chain(noise(true), 0.22, ['bandpass', 330, 1.1]); sway(m.g, 0.13, 0.07); if (!night) every(bird, 2500, 8000); }; // a large, calm crowd far away
    const shore = (night) => { make.sea(); every(night ? crickets : bird, night ? 900 : 2500, night ? 2600 : 7000); };
    Object.assign(make, { kaaba: people, madinah: people, istanbul: shore, lake: shore, quds: make.mosque, haram: people, nabawi: people, aqsa: make.mosque, autumn: make.mosque, inside: people, hassan: shore, kazan: make.mosque, domes: make.mosque, dome: people, golden: shore, maiden: shore, bridge: shore, stars: make.sky, sultanahmet: make.mosque, own: make.sky, suleymaniye: (night) => { make.pattern(); every(night ? crickets : bird, night ? 700 : 2000, night ? 1800 : 6000); } });
    const quiet = () => { timers.forEach((x) => (x.on = false)); timers = []; if (!out) return; const g = out, s = stops; stops = []; out = null; g.gain.cancelScheduledValues(c.currentTime); g.gain.setTargetAtTime(0, c.currentTime, 0.25); setTimeout(() => { s.forEach((n) => { try { n.stop(); } catch {} }); g.disconnect(); }, 1500); };
    return {
      // An empty name is silence.
      set(name, night, volume) {
        const id = name && volume > 0 ? `${name}${!!night}` : '';
        if (id !== now) { quiet(); now = id; if (id) { c ??= new AudioContext(); out = c.createGain(); out.gain.value = 0; out.connect(c.destination); make[name](night); } }
        if (out) out.gain.setTargetAtTime((volume / 100) * 0.9, c.currentTime, 0.9);
      },
      get playing() { return now; }, get context() { return c; }, get out() { return out; },
    };
  }
  // One recitation at a time. 'from' and 'to' are seconds in the recording, 0 means to its end.
  function reader() {
    let a, watch;
    const end = () => { clearInterval(watch); const x = a; a = null; return x; };
    const fade = (x) => { const t = setInterval(() => { if (x.volume <= 0.06) { clearInterval(t); x.pause(); } else x.volume = Math.max(0, x.volume - 0.05); }, 25); };
    return {
      play(clip, volume, done) {
        const old = end(); if (old) fade(old); const x = (a = new Audio(clip.src)), over = () => { if (a === x) { end(); x.pause(); done(); } };
        x.gain = clip.gain; x.volume = (volume / 100) * clip.gain; x.onended = x.onerror = over; x.currentTime = clip.from;
        watch = setInterval(() => { if (clip.to && x.currentTime >= clip.to) over(); }, 30); x.play().catch(over);
      },
      stop() { const x = end(); if (x) fade(x); },
      set volume(v) { if (a) a.volume = (v / 100) * a.gain; },
      get on() { return !!a; }, get at() { return a ? a.currentTime : 0; },
    };
  }
  return { play, ambience, reader };
})();
