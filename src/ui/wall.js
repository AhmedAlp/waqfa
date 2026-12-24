'use strict';
const $ = (id) => document.getElementById(id), amb = Sounds.ambience(), reader = Sounds.reader(), EACH = 5 * 60000;
let v, stage, still, L, i = Math.floor(Math.random() * 26), turn, night = false, off = 0;
function paint() {
  if (!v) return; const now = Date.now() + v.shift;
  if (!stage || still !== !v.motion) { stage?.stop(); still = !v.motion; stage = Stage($('sky'), $('scene'), $('photo'), { still }); off = 0; }
  stage.pause(v.paused); if (v.paused && Date.now() - off < 600000) return; off = Date.now();
  night = stage.update(v.name, now, v.times, { w: innerWidth, h: innerHeight, rtl: L.dir === 'rtl', own: v.own }).night;
}
// Each turn shows the next words and, with recitation on, reads them after a moment. The quiet time starts when the reading ends.
let MIN = 60000, item = null, quietFrom = 0;
function show() { const on = item && v.showWords, had = $('words').className; $('words').className = ''; if (on) setTimeout(() => { if (!v.showWords) return; $('ar').textContent = item.ar; $('ar').className = item.ar.length > 130 ? 'long' : ''; $('text').textContent = item.text; $('ref').textContent = item.ref; $('words').className = 'in'; }, had ? 2000 : 0); }
function words() {
  clearTimeout(turn); reader.stop(); quietFrom = 0; if (!v?.words) { item = null; return show(); } item = v.words[i++ % v.words.length]; show();
  if (!v.hear || !item.voice) return void (turn = setTimeout(words, EACH)); const now = item;
  turn = setTimeout(() => { reader.play(now.voice, v.voiceVolume, () => { nature(); quietFrom = Date.now(); wait(); }); nature(); }, 2500);
}
const wait = () => { clearTimeout(turn); turn = setTimeout(words, Math.max(1000, quietFrom + v.gap * MIN - Date.now())); };
const nature = () => amb.set(v.sound ? v.name : '', night, v.volume * (reader.on ? 0.35 : 1)); // softer under a reading
function recite(was) {
  if (!was) { words(); if (v.hear) { clearTimeout(turn); turn = setTimeout(words, 15000); } return; } // not in the first seconds after Windows starts
  if (was.hear && !v.hear) { reader.stop(); quietFrom = 0; clearTimeout(turn); turn = setTimeout(words, EACH); } // a call, a lock or a full-screen app: silent at once
  else if (!was.hear && v.hear) { if (!was.wants) words(); else { quietFrom = Date.now(); wait(); } } // just switched on: now; after a call: after the quiet time
  else if (quietFrom && was.gap !== v.gap) wait();
  if (!!was.words !== !!v.words) words(); else if (was.lang !== v.lang && item) { item = v.words[(i - 1) % v.words.length]; show(); } else if (was.showWords !== v.showWords) show();
  reader.volume = v.voiceVolume;
}
function panel() {
  const p = v.panel; $('panel').className = p ? 'in' : ''; if (!p) return; const d = new Date(Date.now() + v.shift), h = new Date(d); h.setDate(h.getDate() + p.hijri);
  $('date').textContent = `${L.date(d, { weekday: 'long', day: 'numeric', month: 'long' })}, ${L.hijri(h, { day: 'numeric', month: 'long', year: 'numeric' })}`; $('next').textContent = p.next;
  $('times').replaceChildren(...p.list.map((x) => { const li = document.createElement('li'), n = document.createElement('span'), t = document.createElement('time'); li.className = x.state; n.textContent = x.name; if (x.prayed) { const i = document.createElement('i'); i.textContent = '✓'; n.append(i); } t.textContent = x.at; li.append(n, t); return li; }));
  $('note').hidden = !p.note; if (p.note) { $('note').children[0].textContent = p.note.title; $('note').children[1].textContent = p.note.text; }
}
function take(n) {
  if (!n) return; const was = v; v = n; v.shift = n.now - Date.now(); L = I18N.lang(n.lang); document.documentElement.lang = L.code; document.documentElement.dir = L.dir; panel();
  if (was && (was.name !== n.name || was.own !== n.own)) off = 0;
  paint(); recite(was); nature();
}
waqfa.on('wall', take); waqfa.wall().then(take); addEventListener('resize', () => { off = 0; paint(); }); setInterval(() => waqfa.wall().then(take), 60000);
