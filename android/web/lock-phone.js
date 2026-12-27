'use strict';
// The heights of the bars of the phone. They can be known before the page is there, or change later.
globalThis.edges = (x) => x.split(',').forEach((n, i) => document.documentElement.style.setProperty(['--st', '--sb'][i], `${n}px`)); if (Phone.edges) edges(Phone.edges());
// The lock page on a phone: while the adhan is heard there is a button to stop it, and the recited azkar wait until it is over.
{
  const stop = document.createElement('button'); stop.id = 'hushAdhan'; stop.className = 'quiet'; $('until').after(stop); stop.onclick = () => { Phone.hushAdhan?.(); stop.hidden = true; };
  const face = () => { stop.textContent = L.t('qStop'); stop.hidden = !v?.sounding; }; const was = draw; draw = function () { was(); face(); };
  sound = function () { if (played || !v) { if (tune && !v?.volume) endTune(); return; } if (v.sounding) return; played = true; if (v.stage === 'ask') setTimeout(startTune, 1200); };
  waqfa.on('lock', face);
}
