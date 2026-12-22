'use strict';
const $ = (id) => document.getElementById(id), scene = Scenes.attach($('scene')), amb = Sounds.ambience(), EACH = 20000;
let L, v, name, drift = 0, on = true, i = Math.floor(Math.random() * 8) * 2, calm, dark = false;
function sky() {
  if (!v) return; const w = innerWidth, h = innerHeight, d = new Date(Date.now() + drift), rtl = L.dir === 'rtl';
  const p = Sky.paint($('sky'), +d, v.times, { w, h, horizon: 0.7, area: [0.62, 0.86], rtl, r: Math.min(w, h) * 0.075, stars: 160 });
  scene.update(name, p, { w, h, horizon: 0.7, rtl, frame: true }); dark = !p.day; sound();
  $('clock').textContent = [d.getHours(), d.getMinutes()].map((n) => String(n).padStart(2, '0')).join(':'); $('next').textContent = v.next || '';
}
function sound() { amb.set(on ? name : '', dark, v.volume); $('snd').textContent = L.t(on ? 'sndOff' : 'sndOn'); }
function words() { const x = v.words[i++ % v.words.length]; $('words').className = ''; setTimeout(() => { $('ar').textContent = x.ar; $('ar').className = x.ar.length > 110 ? 'long' : ''; $('text').textContent = x.text; $('ref').textContent = x.ref; $('words').className = 'in'; }, $('ar').textContent ? 1600 : 0); }
function go(k) { const n = Scenes.NAMES; name = n[(n.indexOf(name) + k + n.length) % n.length]; $('name').textContent = L.t('s_' + name); sky(); }
function wake() { document.body.className = ''; clearTimeout(calm); calm = setTimeout(() => (document.body.className = 'calm'), 3500); }
const load = async () => { const n = await waqfa.show('view'); if (!n) return; const first = !v; v = n; drift = v.now - Date.now(); if (first) { name = v.name; L = I18N.lang(v.lang); document.documentElement.lang = L.code; document.documentElement.dir = L.dir; $('close').textContent = L.t('close'); $('hint').textContent = L.t('playHint'); $('prev').setAttribute('aria-label', L.t('prevS')); $('fwd').setAttribute('aria-label', L.t('nextS')); go(0); words(); setInterval(words, EACH); wake(); } else sky(); };
$('prev').onclick = () => go(-1); $('fwd').onclick = () => go(1); $('snd').onclick = () => { on = !on; sound(); }; $('close').onclick = () => waqfa.show('close');
addEventListener('mousemove', wake); addEventListener('resize', sky);
addEventListener('keydown', (e) => { wake(); if (e.key === 'Escape') waqfa.show('close'); if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') go((e.key === 'ArrowRight') === (L?.dir !== 'rtl') ? 1 : -1); if (e.key.toLowerCase() === 'm') $('snd').click(); });
load(); setInterval(load, 60000); setInterval(sky, 1000);
