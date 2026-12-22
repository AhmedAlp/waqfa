'use strict';
const $ = (id) => document.getElementById(id), main = new URLSearchParams(location.search).get('main') === '1';
if (!main) document.body.classList.add('side');
let v = null, drift = 0, shown = '', openPass = false, passAt = 0, played = false;
const pad = (n) => String(n).padStart(2, '0');

function words() {
  if (v.kind === 'break') return [v.label || 'Time to move', 'Stand up, walk, drink some water. Your work is safe and still running underneath.'];
  if (v.marked) return ['Recorded', 'Your prayer is in the calendar. You used all your extra time, so enter your password to open the PC.'];
  if (v.stage === 'praying') return [v.title, 'Go ahead. The PC will wait, and nothing you had open will be lost.'];
  if (v.stage === 'confirm') return [`Did you pray ${v.title}?`, 'Answer honestly. This record is only for you.'];
  if (v.blocked) return [`${v.title} is waiting`, 'No more extra time for this one. The bug will still be there in ten minutes. The password opens the PC.'];
  if (v.can.prayed) return [`Have you prayed ${v.title}?`, `There is still time, until ${v.endsAt}.`];
  return [`Time for ${v.title}`, 'Leave the code where it is. A few minutes now, then come back with a clear head.'];
}
function button(text, action, cls) {
  const b = document.createElement('button'); b.textContent = text; if (cls) b.className = cls;
  b.onclick = async () => { b.disabled = true; if (action === 'pass') { openPass = true; passAt = Date.now() + v.passwordDelay * 1000; shown = ''; draw(); } else await waqfa.lock(action); };
  return b;
}
function draw() {
  if (!v) return;
  const id = JSON.stringify([v.key, v.stage, v.marked, v.can, openPass, v.snoozesLeft]);
  if (id !== shown) {
    shown = id; document.body.classList.remove('fajr', 'dhuhr', 'asr', 'maghrib', 'isha', 'break'); document.body.classList.add(v.kind === 'break' ? 'break' : v.name);
    [$('title').textContent, $('line').textContent] = words();
    const a = [], c = v.can;
    if (c.prayed) a.push(button(v.stage === 'praying' ? "I've finished praying" : 'Yes, I prayed', 'prayed', v.stage === 'confirm' || !c.goPray ? 'main' : ''));
    if (c.goPray) a.unshift(button("I'm going to pray", 'goPray', 'main'));
    if (c.notYet) a.push(button('Not yet', 'notYet'));
    if (c.snooze) a.push(button(`${v.snoozeMinutes} more minutes (${v.snoozesLeft} left)`, 'snooze'));
    if (!openPass) a.push(button('Use password', 'pass', 'quiet'));
    $('actions').replaceChildren(...a); $('pass').hidden = !openPass;
    $('ar').textContent = v.verse.ar; $('en').textContent = v.verse.en; $('ref').textContent = `Quran, ${v.verse.ref}. Translation: Saheeh International`;
  }
  tickView();
}
function tickView() {
  if (!v) return;
  const now = Date.now() + drift, d = new Date(now);
  $('clock').textContent = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  $('until').textContent = v.kind === 'prayer' ? `${v.title} ends at ${v.endsAt}` : v.next ? `${v.next.name} at ${v.next.at}` : '';
  const timed = v.stage === 'praying' || v.stage === 'resting', s = Math.max(0, Math.ceil((v.until - now) / 1000));
  $('count').hidden = !timed; $('count').textContent = `${pad(Math.floor(s / 60))}:${pad(s % 60)}`;
  if (openPass) {
    const wait = Math.ceil((passAt - Date.now()) / 1000), i = $('pw');
    if (wait > 0) { i.disabled = true; $('msg').textContent = `Take a breath. You can type in ${wait} s.`; }
    else if (i.disabled) { i.disabled = false; $('msg').textContent = ''; i.focus(); }
  }
}
function sound() {
  if (played || !main || !v.sound) return; played = true;
  if (v.adhan) { new Audio(v.adhan).play().catch(chime); } else chime();
}
function chime() {
  const x = new AudioContext();
  [392, 523.25, 587.33].forEach((f, i) => { const o = x.createOscillator(), g = x.createGain(), t = x.currentTime + i * 0.55;
    o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.18, t + 0.03); g.gain.exponentialRampToValueAtTime(0.001, t + 2.2); o.connect(g).connect(x.destination); o.start(t); o.stop(t + 2.3); });
}
function take(n) { if (!n) return; v = n; drift = n.now - Date.now(); draw(); sound(); }
$('pass').onsubmit = async (e) => { e.preventDefault(); const i = $('pw'); if (i.disabled) return; if (!(await waqfa.lock('password', i.value))) { $('msg').textContent = 'That password is not right. Your recovery code works here too.'; i.select(); } };
waqfa.on('lock', take); waqfa.lock('view').then(take);
setInterval(tickView, 500); setInterval(() => waqfa.lock('view').then(take), 15000);
