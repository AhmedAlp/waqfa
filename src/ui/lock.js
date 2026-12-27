'use strict';
const $ = (id) => document.getElementById(id), main = new URLSearchParams(location.search).get('main') === '1';
if (!main) document.body.classList.add('side');
let counting = false, v = null, drift = 0, shown = '', openPass = false, passAt = 0, played = false, adhanOn = false;
const pad = (n) => String(n).padStart(2, '0');

let L = I18N.lang('en');
function words() {
  const o = { p: v.title, at: v.endsAt }, w = (k) => [L.t(k + 'T', o), L.t(k + 'L', o)];
  if (v.kind === 'break') return [v.label || L.t('breakT'), L.t(v.fasting ? 'breakLF' : 'breakL')];
  if (v.marked) return w('marked');
  if (v.iftar && v.stage === 'ask' && !v.blocked && !v.can.prayed) return [L.t('iftarT'), L.t('iftarLockL')];
  if (v.friday && v.stage === 'ask' && !v.blocked && v.now < v.start) { const d = new Date(v.start); return [L.t('timeT', o), L.t('fridayGo', { at: `${pad(d.getHours())}:${pad(d.getMinutes())}` })]; }
  if (v.stage === 'praying') return [v.title, L.t('prayingL')];
  return w(v.stage === 'confirm' ? 'confirm' : v.blocked ? 'blocked' : v.can.prayed ? 'have' : 'time');
}
function button(text, action, cls, place) {
  const b = document.createElement('button'); if (place) b.append(Widgets.icon(place)); b.append(text); if (cls) b.className = cls;
  b.onclick = async () => { b.disabled = true; if (action === 'pass') { openPass = true; passAt = Date.now() + v.passwordDelay * 1000; shown = ''; draw(); } else await waqfa.lock(action, place); };
  return b;
}
function draw() {
  if (!v) return;
  const id = JSON.stringify([v.key, v.stage, v.marked, v.can, openPass, v.snoozesLeft]);
  if (id !== shown) {
    shown = id; $('preview').hidden = !v.preview; $('preview').textContent = v.preview ? L.t('previewL') : '';
    [$('title').textContent, $('line').textContent] = words();
    const a = [], c = v.can, where = c.prayed ? [button(L.t('prayedM'), 'prayed', 'main', 'mosque'), button(L.t('prayedH'), 'prayed', 'main', 'home')] : [];
    if (c.goPray) a.push(button(L.t('go'), 'goPray', c.prayed ? '' : 'main'));
    if (c.notYet) a.push(button(L.t('notYet'), 'notYet'));
    if (c.snooze) a.push(button(L.t('more', { n: v.snoozeMinutes, k: v.snoozesLeft }), 'snooze'));
    if (!openPass) a.push(button(L.t('usePw'), 'pass', 'quiet'));
    $('actions').replaceChildren(...[where, a].filter((x) => x.length).map((x) => { const d = document.createElement('div'); d.append(...x); return d; })); $('pass').hidden = !openPass;
    quote(tune?.item);
    $('noteBox').hidden = !!v.preview || v.stage === 'confirm' || v.marked; $('notel').textContent = L.t('noteL'); $('note').placeholder = L.t('noteP'); if (document.activeElement !== $('note')) $('note').value = v.note || '';
    $('pwl').textContent = L.t('password'); $('openb').textContent = L.t('open');
  }
  const dh = v.stage === 'adhkar'; $('adhkar').hidden = !dh; $('body').hidden = dh; $('verse').hidden = dh; $('panel').hidden = dh; $('panel').replaceChildren(...(main && v.panel ? Widgets.build(v.panel, L, Date.now() + drift) : []));
  if (dh && !counting) {
    counting = true; const h = document.createElement('h1'), box = document.createElement('div'), b = button(L.t('dLeave'), 'x', 'leave'); h.textContent = L.t('dAfter'); b.onclick = () => waqfa.lock('endAdhkar', false);
    $('adhkar').replaceChildren(h, box, b); Adhkar.run(box, v.adhkar, L, () => waqfa.lock('endAdhkar', true));
  }
  tickView(); sky();
}
const stage = Stage($('sky'), $('scene'), $('photo')), amb = Sounds.ambience(), reader = Sounds.reader();
// A click on an empty place, or a key that nothing else needs, brings another photo. All of them pass before one comes again.
let picked = '', left = [], turned = 0;
const upNext = () => { if (!left.length) left = Scenes.PHOTOS.filter((n) => n !== (picked || v.scene)).sort(() => Math.random() - 0.5); new Image().src = `photos/${left[0]}.jpg`; };
function another() { const now = Date.now(); if (!v || now - turned < 400) return; turned = now; if (!left.length) upNext(); picked = left.shift(); sky(600); upNext(); }
addEventListener('click', (e) => { if (!e.target.closest('button,input,label,form,a,#adhkar')) another(); });
addEventListener('keydown', (e) => { if (e.repeat || e.ctrlKey || e.altKey || e.metaKey || ['Tab', 'Shift', 'Control', 'Alt', 'AltGraph', 'Meta', 'CapsLock'].includes(e.key) || e.target.closest('input') || (e.target.closest('button') && ['Enter', ' '].includes(e.key)) || v?.stage === 'adhkar') return; another(); });
function sky(fade) {
  if (!v) return; const now = Date.now() + drift, scene = picked || v.scene, { night } = stage.update(scene, now, v.times, { w: innerWidth, h: innerHeight, rtl: L.dir === 'rtl', own: v.own, ...(fade && { fade }) });
  // The sound of the place on the photo, softer under a recitation.
  amb.set(main && !silent && !adhanOn && (tune || (v.sceneSound && !v.preview && now - v.start > 5000)) ? scene : '', night, v.volume * (reader.on ? 0.25 : 0.7));
}
addEventListener('resize', () => sky()); setInterval(() => sky(), 5000);
function tickView() {
  if (!v) return;
  const now = Date.now() + drift, d = new Date(now);
  $('clock').textContent = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  $('until').textContent = v.kind === 'prayer' ? L.t('endsAt', { p: v.title, at: v.endsAt }) : v.next ? L.t('nextAt', { p: v.next.name, at: v.next.at }) : '';
  const timed = v.stage === 'praying' || v.stage === 'resting', s = Math.max(0, Math.ceil((v.until - now) / 1000));
  $('count').hidden = !timed; $('count').lastElementChild.textContent = `${pad(Math.floor(s / 60))}:${pad(s % 60)}`; if (timed) $('ring').style.strokeDashoffset = 100 - (100 * Math.max(0, v.until - now)) / (v.until - (v.prayingFrom || v.start));
  document.body.classList.add('ready');
  if (openPass) {
    const wait = Math.ceil((passAt - Date.now()) / 1000), i = $('pw');
    if (wait > 0) { i.disabled = true; $('msg').textContent = L.t('breathe', { n: wait }); }
    else if (i.disabled) { i.disabled = false; $('msg').textContent = ''; i.focus(); }
  }
}
let adhan, tune = null, silent = false, REST = 8000;
// The words under the clock: the dhikr that is being recited, or the verse of this lock.
function quote(x) {
  $('ar').textContent = (x || v.verse).ar; $('en').textContent = L.code === 'ar' ? '' : (x || v.verse)[L.code]; const r = x || v.verse, ref = L.code === 'ar' ? r.refAr : (L.code === 'tr' && r.refTr) || r.ref; $('ref').textContent = x || r.hadith ? ref : L.t('quran', { ref });
}
function turnTo(x) { $('verse').className = 'turn'; setTimeout(() => { quote(x); $('verse').className = ''; }, 600); }
// When a lock opens: a minute or two of recited azkar with quiet between them, over the sound of the photo's place.
function startTune() {
  if (tune || silent || !v?.calm || !v.volume || v.stage === 'adhkar') return;
  tune = { end: Date.now() + v.calm * 60000, i: 0, item: null }; $('snd').hidden = false; $('snd').textContent = L.t('sndOff'); sky(); tune.next = setTimeout(recite, 2500);
}
function recite() {
  if (!tune) return; if (Date.now() >= tune.end || v.stage === 'adhkar') return endTune();
  const t = tune, x = (t.item = v.azkar[t.i++ % v.azkar.length]), wait = (ms) => { if (tune === t) t.next = setTimeout(recite, Math.max(1500, Math.min(ms, t.end - Date.now()))); };
  turnTo(x); if (!x.voice) return wait(15000); // no recording on this PC yet: the words alone
  t.next = setTimeout(() => { if (tune !== t) return; reader.play(x.voice, v.volume, () => { sky(); wait(REST); }); sky(); }, 900);
}
function endTune() { if (!tune) return; clearTimeout(tune.next); const had = tune.item; tune = null; reader.stop(); if (had) turnTo(null); $('snd').hidden = !v.sceneSound; sky(); }
$('snd').onclick = () => { silent = true; endTune(); $('snd').hidden = true; sky(); };
function sound() {
  if (tune && !v.volume) endTune(); else if (tune) reader.volume = v.volume;
  if (played || !main) return; played = true;
  const chime = () => { if (v.sound) Sounds.play('lock', v.volume); setTimeout(startTune, v.sound ? 3500 : 800); };
  if (v.sound && v.adhan) { const a = (adhan = new Audio(v.adhan)); a.volume = v.volume / 100; adhanOn = true; a.onended = () => { adhanOn = false; startTune(); }; a.onerror = () => { adhanOn = false; chime(); }; a.play().catch(() => {}); } else chime();
}
function take(n) { if (!n) return; v = n; if (L.code !== n.lang) { L = I18N.lang(n.lang); shown = ''; } document.documentElement.lang = L.code; document.documentElement.dir = L.dir; drift = n.now - Date.now(); draw(); sound(); }
$('note').oninput = () => waqfa.lock('note', $('note').value);
$('pass').onsubmit = async (e) => { e.preventDefault(); const i = $('pw'); if (i.disabled) return; if (!(await waqfa.lock('password', i.value))) { $('msg').textContent = L.t('wrongLock'); i.select(); } };
waqfa.on('hush', () => waqfa.lock('view').then((n) => { take(n); if (adhan && n) adhan.volume = n.volume / 100; }));
waqfa.on('lock', take); waqfa.lock('view').then(take);
setInterval(tickView, 500); setInterval(() => waqfa.lock('view').then(take), 15000);
