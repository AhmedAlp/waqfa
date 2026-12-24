'use strict';
const $ = (id) => document.getElementById(id), main = new URLSearchParams(location.search).get('main') === '1';
if (!main) document.body.classList.add('side');
let counting = false, v = null, drift = 0, shown = '', openPass = false, passAt = 0, played = false, adhanOn = false;
const pad = (n) => String(n).padStart(2, '0');

let L = I18N.lang('en');
function words() {
  const o = { p: v.title, at: v.endsAt }, w = (k) => [L.t(k + 'T', o), L.t(k + 'L', o)];
  if (v.kind === 'break') return [v.label || L.t('breakT'), L.t('breakL')];
  if (v.marked) return w('marked');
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
    shown = id;     $('preview').hidden = !v.preview; $('preview').textContent = v.preview ? L.t('previewL') : '';
    [$('title').textContent, $('line').textContent] = words();
    const a = [], c = v.can, where = c.prayed ? [button(L.t('prayedM'), 'prayed', 'main', 'mosque'), button(L.t('prayedH'), 'prayed', 'main', 'home')] : [];
    if (c.goPray) a.push(button(L.t('go'), 'goPray', c.prayed ? '' : 'main'));
    if (c.notYet) a.push(button(L.t('notYet'), 'notYet'));
    if (c.snooze) a.push(button(L.t('more', { n: v.snoozeMinutes, k: v.snoozesLeft }), 'snooze'));
    if (!openPass) a.push(button(L.t('usePw'), 'pass', 'quiet'));
    $('actions').replaceChildren(...[where, a].filter((x) => x.length).map((x) => { const d = document.createElement('div'); d.append(...x); return d; })); $('pass').hidden = !openPass;
    $('ar').textContent = v.verse.ar; $('en').textContent = L.code === 'ar' ? '' : v.verse[L.code]; $('ref').textContent = L.t('quran', { ref: L.code === 'ar' ? v.verse.refAr : v.verse.ref });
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
const stage = Stage($('sky'), $('scene'), $('photo')), amb = Sounds.ambience();
function sky() {
  if (!v) return; const now = Date.now() + drift, { night } = stage.update(v.scene, now, v.times, { w: innerWidth, h: innerHeight, rtl: L.dir === 'rtl', own: v.own });
  amb.set(main && v.sceneSound && !v.preview && !adhanOn && now - v.start > 5000 ? v.scene : '', night, v.volume * 0.7);
}
addEventListener('resize', sky); setInterval(sky, 5000);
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
let adhan;
function sound() {
  if (played || !main || !v.sound) return; played = true;
  const chime = () => Sounds.play('lock', v.volume);
  if (v.adhan) { const a = (adhan = new Audio(v.adhan)); a.volume = v.volume / 100; adhanOn = true; a.onended = a.onerror = () => (adhanOn = false); a.play().catch(() => { adhanOn = false; chime(); }); } else chime();
}
function take(n) { if (!n) return; v = n; if (L.code !== n.lang) { L = I18N.lang(n.lang); shown = ''; } document.documentElement.lang = L.code; document.documentElement.dir = L.dir; drift = n.now - Date.now(); draw(); sound(); }
$('note').oninput = () => waqfa.lock('note', $('note').value);
$('pass').onsubmit = async (e) => { e.preventDefault(); const i = $('pw'); if (i.disabled) return; if (!(await waqfa.lock('password', i.value))) { $('msg').textContent = L.t('wrongLock'); i.select(); } };
waqfa.on('hush', () => waqfa.lock('view').then((n) => { take(n); if (adhan && n) adhan.volume = n.volume / 100; }));
waqfa.on('lock', take); waqfa.lock('view').then(take);
setInterval(tickView, 500); setInterval(() => waqfa.lock('view').then(take), 15000);
