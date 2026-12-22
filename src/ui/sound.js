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
  return { play };
})();
