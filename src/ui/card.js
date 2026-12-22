'use strict';
const $ = (id) => document.getElementById(id), STAY = 25000;
let timer; const wait = () => { clearTimeout(timer); timer = setTimeout(() => waqfa.card('close'), STAY); };
waqfa.card('view').then(async (v) => {
  if (!v) return;
  const L = I18N.lang(v.lang); document.documentElement.lang = L.code; document.documentElement.dir = L.dir;
  $('t').textContent = v.title; $('ar').textContent = v.ar || ''; $('ar').hidden = !v.ar; $('ar').className = v.ar?.length > 130 ? 'long' : ''; $('text').textContent = v.text; $('text').hidden = !v.text; $('ref').textContent = v.ref || '';
  $('set').textContent = L.t('cardSet'); $('x').setAttribute('aria-label', L.t('close'));
  await Promise.all([document.fonts.load('26px "Amiri Quran"', v.ar || 'ا'), document.fonts.load('15px Readex', v.text || 'ا')]).catch(() => {});
  await waqfa.card('size', $('box').getBoundingClientRect().height); Sounds.play(v.sound, v.volume); wait();
});
$('x').onclick = () => waqfa.card('close'); $('set').onclick = () => waqfa.card('settings');
document.onmouseenter = () => clearTimeout(timer); document.onmouseleave = wait; // reading it keeps it open
