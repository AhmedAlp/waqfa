'use strict';
const $ = (id) => document.getElementById(id), amb = Sounds.ambience(), EACH = 5 * 60000;
let v, stage, still, L, i = Math.floor(Math.random() * 16), turn, night = false, off = 0;
function paint() {
  if (!v) return; const now = Date.now() + v.shift;
  if (!stage || still !== !v.motion) { stage?.stop(); still = !v.motion; stage = Stage($('sky'), $('scene'), $('photo'), { still }); off = 0; }
  stage.pause(v.paused); if (v.paused && Date.now() - off < 600000) return; off = Date.now();
  night = stage.update(v.name, now, v.times, { w: innerWidth, h: innerHeight, rtl: L.dir === 'rtl', own: v.own }).night;
}
function words() { clearTimeout(turn); if (!v?.words) return void ($('words').className = ''); const x = v.words[i++ % v.words.length], had = $('words').className; $('words').className = ''; setTimeout(() => { if (!v.words) return; $('ar').textContent = x.ar; $('ar').className = x.ar.length > 130 ? 'long' : ''; $('text').textContent = x.text; $('ref').textContent = x.ref; $('words').className = 'in'; }, had ? 2000 : 0); turn = setTimeout(words, EACH); }
function panel() {
  const p = v.panel; $('panel').className = p ? 'in' : ''; if (!p) return; const d = new Date(Date.now() + v.shift), h = new Date(d); h.setDate(h.getDate() + p.hijri);
  $('date').textContent = `${L.date(d, { weekday: 'long', day: 'numeric', month: 'long' })}, ${L.hijri(h, { day: 'numeric', month: 'long', year: 'numeric' })}`; $('next').textContent = p.next;
  $('times').replaceChildren(...p.list.map((x) => { const li = document.createElement('li'), n = document.createElement('span'), t = document.createElement('time'); li.className = x.state; n.textContent = x.name; if (x.prayed) { const i = document.createElement('i'); i.textContent = '✓'; n.append(i); } t.textContent = x.at; li.append(n, t); return li; }));
  $('note').hidden = !p.note; if (p.note) { $('note').children[0].textContent = p.note.title; $('note').children[1].textContent = p.note.text; }
}
function take(n) {
  if (!n) return; const was = v; v = n; v.shift = n.now - Date.now(); L = I18N.lang(n.lang); document.documentElement.lang = L.code; document.documentElement.dir = L.dir; panel();
  if (was && (was.name !== n.name || was.own !== n.own)) off = 0;
  paint(); amb.set(n.sound ? n.name : '', night, n.volume); if (!was || !!was.words !== !!n.words || was.lang !== n.lang) words();
}
waqfa.on('wall', take); waqfa.wall().then(take); addEventListener('resize', () => { off = 0; paint(); }); setInterval(() => waqfa.wall().then(take), 60000);
