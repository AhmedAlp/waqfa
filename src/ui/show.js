'use strict';
const $ = (id) => document.getElementById(id), stage = Stage($('sky'), $('scene'), $('photo')), amb = Sounds.ambience(), reader = Sounds.reader(), EACH = 20000, REST = 12000;
let L, v, name, drift = 0, on = true, i = Math.floor(Math.random() * 13) * 2, turn, calm, dark = false;
function sky() {
  if (!v) return; const w = innerWidth, h = innerHeight, d = new Date(Date.now() + drift), rtl = L.dir === 'rtl';
  dark = stage.update(name, +d, v.times, { w, h, rtl, own: v.own }).night; $('shade').className = stage.photo ? 'on' : ''; sound();
  $('clock').textContent = [d.getHours(), d.getMinutes()].map((n) => String(n).padStart(2, '0')).join(':'); $('next').textContent = v.next || '';
}
function sound() { amb.set(on && v.nature ? name : '', dark, v.volume * (reader.on ? 0.35 : 1)); $('snd').textContent = L.t(on ? 'sndOff' : 'sndOn'); }
function words() { clearTimeout(turn); reader.stop(); const x = v.words[i++ % v.words.length]; $('words').className = ''; setTimeout(() => { $('ar').textContent = x.ar; $('ar').className = x.ar.length > 110 ? 'long' : ''; $('text').textContent = x.text; $('ref').textContent = x.ref; $('words').className = 'in'; }, $('ar').textContent ? 1600 : 0);
  turn = on && v.volume && v.hear && x.voice ? setTimeout(() => { reader.play(x.voice, v.volume, () => { sound(); turn = setTimeout(words, REST); }); sound(); }, 2200) : setTimeout(words, EACH); }
function go(k) { const n = Scenes.ALL.filter((x) => x !== 'own' || v.own); name = n[(n.indexOf(name) + k + n.length) % n.length]; $('name').textContent = L.t('s_' + name); sky(); }
function wake() { document.body.className = ''; clearTimeout(calm); calm = setTimeout(() => (document.body.className = 'calm'), 3500); }
const load = async () => { const n = await waqfa.show('view'); if (!n) return; const first = !v; v = n; drift = v.now - Date.now(); if (first) { name = v.name; L = I18N.lang(v.lang); document.documentElement.lang = L.code; document.documentElement.dir = L.dir; $('close').textContent = L.t('close'); $('hint').textContent = L.t('playHint'); $('prev').setAttribute('aria-label', L.t('prevS')); $('fwd').setAttribute('aria-label', L.t('nextS')); go(0); words(); wake(); } else sky(); };
waqfa.on('hush', async () => { const was = v?.volume; await load(); if (v && !v.volume && was) { reader.stop(); clearTimeout(turn); turn = setTimeout(words, EACH); } sound(); });
waqfa.on('wall', async () => { const had = v?.hear; await load(); if (!had && v?.hear) { i--; words(); } }); // the recordings have arrived
$('prev').onclick = () => go(-1); $('fwd').onclick = () => go(1); $('snd').onclick = () => { on = !on; i--; words(); sound(); }; $('close').onclick = () => waqfa.show('close');
addEventListener('mousemove', wake); addEventListener('resize', sky);
addEventListener('keydown', (e) => { wake(); if (e.key === 'Escape') waqfa.show('close'); if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') go((e.key === 'ArrowRight') === (L?.dir !== 'rtl') ? 1 : -1); if (e.key.toLowerCase() === 'm') $('snd').click(); });
load(); setInterval(load, 60000); setInterval(sky, 10000);
