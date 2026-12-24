'use strict';
const $ = (id) => document.getElementById(id), reader = Sounds.reader();
let v, L, bar, stay = 0, over = false;
const leave = () => { reader.stop(); document.body.className = 'out'; setTimeout(() => waqfa.card('close'), 260); };
// The line along the bottom shows how long the card stays. It starts again once a reading ends.
function count(ms) { stay = ms; bar?.cancel(); bar = $('left').animate([{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], { duration: ms, fill: 'forwards' }); bar.onfinish = leave; if (over) bar.pause(); }
const face = () => { $('mute').setAttribute('aria-pressed', v.muted); const t = L.t(v.muted ? 'unmute' : 'mute'); $('mute').title = t; $('mute').setAttribute('aria-label', t); };
waqfa.card('view').then(async (n) => {
  if (!n) return; v = n; L = I18N.lang(v.lang); document.documentElement.lang = L.code; document.documentElement.dir = L.dir;
  for (const k of ['ar', 't', 'text', 'ref']) { const x = { ...v, t: v.title }[k]; $(k).textContent = x || ''; $(k).hidden = !x; } $('ar').className = v.ar?.length > 95 ? 'long' : ''; $('pic').src = v.pic; $('set').hidden = !v.ar; face(); $('go').hidden = !v.act; $('go').textContent = v.actText || '';
  for (const [id, k] of [['x', 'close'], ['set', 'cardSet']]) { $(id).title = L.t(k); $(id).setAttribute('aria-label', L.t(k)); }
  await Promise.all([document.fonts.load('23px "Amiri Quran"', v.ar || 'ا'), document.fonts.load('14px Readex', v.text || 'ا'), $('pic').decode()]).catch(() => {});
  const reading = 8000 + 45 * ((v.ar || '').length / 2 + (v.title || '').length + (v.text || '').length) + (v.act ? 12000 : 0), ms = Math.max(reading, v.stay || 0); document.body.className = 'in';
  await waqfa.card('size', { w: Math.ceil(document.body.getBoundingClientRect().width), h: Math.ceil(document.body.getBoundingClientRect().height) });
  if (v.voice && v.volume) { const from = Date.now(); count(120000); bar.pause(); reader.play(v.voice, v.volume, () => (v.unseen ? waqfa.card('close') : count(v.ar ? 6000 : Math.max(6000, ms - Date.now() + from)))); }
  else { Sounds.play(v.sound, v.volume); if (v.unseen) setTimeout(() => waqfa.card('close'), 3500); else count(ms); }
});
// A call started or the sound was muted while the card was up.
waqfa.on('hush', (n) => { if (!v) return; v.muted = n.muted; face(); if (n.quiet && reader.on) { reader.stop(); if (v.unseen) waqfa.card('close'); else count(6000); } });
$('x').onclick = leave; $('go').onclick = () => waqfa.card('act'); $('set').onclick = () => waqfa.card('settings'); $('mute').onclick = () => waqfa.card('mute');
document.onmouseenter = () => { over = true; bar?.pause(); }; document.onmouseleave = () => { over = false; if (!reader.on) bar?.play(); }; // reading it keeps it open
