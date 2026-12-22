'use strict';
const $ = (id) => document.getElementById(id), amb = Sounds.ambience(), EACH = 5 * 60000;
let v, stage, still, L, i = Math.floor(Math.random() * 16), turn, night = false, off = 0;
function paint() {
  if (!v) return; const now = Date.now() + v.shift;
  if (!stage || still !== !v.motion) { stage?.stop(); still = !v.motion; stage = Stage($('sky'), $('scene'), $('deep'), { still }); off = 0; }
  stage.pause(v.paused); if (v.paused && Date.now() - off < 600000) return; off = Date.now();
  night = stage.update(v.name, now, v.times, { w: innerWidth, h: innerHeight, rtl: L.dir === 'rtl', px: still ? 8.3e6 : 2.1e6 }).night;
}
function words() { clearTimeout(turn); if (!v?.words) return void ($('words').className = ''); const x = v.words[i++ % v.words.length], had = $('words').className; $('words').className = ''; setTimeout(() => { if (!v.words) return; $('ar').textContent = x.ar; $('ar').className = x.ar.length > 130 ? 'long' : ''; $('text').textContent = x.text; $('ref').textContent = x.ref; $('words').className = 'in'; }, had ? 2000 : 0); turn = setTimeout(words, EACH); }
function take(n) {
  if (!n) return; const was = v; v = n; v.shift = n.now - Date.now(); L = I18N.lang(n.lang); document.documentElement.lang = L.code; document.documentElement.dir = L.dir; $('next').textContent = n.next || '';
  if (was && was.name !== n.name) off = 0;
  paint(); amb.set(n.sound ? n.name : '', night, n.volume); if (!was || !!was.words !== !!n.words || was.lang !== n.lang) words();
}
waqfa.on('wall', take); waqfa.wall().then(take); addEventListener('resize', () => { off = 0; paint(); }); setInterval(() => waqfa.wall().then(take), 60000);
