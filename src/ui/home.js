'use strict';
const $ = (id) => document.getElementById(id), P = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
const NAME = { fajr: 'Fajr', sunrise: 'Sunrise', dhuhr: 'Dhuhr', asr: 'Asr', maghrib: 'Maghrib', isha: 'Isha' }, MARK = { prayed: 'Prayed', madeup: 'Made up', missed: 'Missed' };
let info, log = {}, tab = 'today', month = null, day = null;
const el = (tag, props = {}, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(props)) k in n ? (n[k] = v) : n.setAttribute(k, v); n.append(...kids.filter((x) => x != null)); return n; };
const pad = (n) => String(n).padStart(2, '0'), key = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hijri = (d, o) => { const x = new Date(d); x.setDate(x.getDate() + info.settings.hijriOffset); return new Intl.DateTimeFormat('en-GB-u-ca-islamic-umalqura', o).format(x); };

async function refresh() {
  info = await waqfa.home('info');
  if (info.setup) return setup();
  log = await waqfa.home('log'); $('nav').hidden = false;
  document.querySelectorAll('nav button').forEach((b) => (b.dataset.tab === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
  ({ today, calendar, settings })[tab]();
}
document.querySelectorAll('nav button').forEach((b) => (b.onclick = () => { tab = b.dataset.tab; refresh(); }));
waqfa.on('changed', () => { if (tab !== 'settings' && !info?.setup) refresh(); });
waqfa.on('ask', (a) => (a === 'pause' ? askPause() : ask('Quit Waqfa?', 'Locks and reminders stop until you start it again.', 'Quit', (p) => waqfa.home('quit', p))));

function marks(date, name) {
  const cur = log[date]?.prayers[name]?.status;
  return el('div', { className: 'marks' }, ...Object.entries(MARK).map(([s, t]) => { const b = el('button', { onclick: async () => { await waqfa.home('mark', date, name, cur === s ? null : s); refresh(); } }, t); b.dataset.s = s; b.setAttribute('aria-pressed', cur === s); b.setAttribute('aria-label', `${NAME[name]}: ${t}`); return b; }));
}
function note(date, name) { const e = log[date]?.prayers[name]; if (!e) return ''; return [e.snoozes ? `extra time used ${e.snoozes}×` : '', e.password ? 'opened with password' : ''].filter(Boolean).join(', '); }
function today() {
  const m = Math.max(0, Math.ceil((info.next.start - info.now) / 60000)), left = m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`, d = new Date(info.now), paused = info.pausedUntil > info.now;
  $('view').replaceChildren(
    el('h1', {}, `${info.next.title} in ${left}`),
    el('p', { className: 'soft' }, `${d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}, ${hijri(d, { day: 'numeric', month: 'long', year: 'numeric' })}`),
    el('div', { className: 'rows' }, ...Object.keys(NAME).map((n) => { const past = info.times[n].ms <= info.now;
      return el('div', { className: 'row' + (info.current?.name === n && info.current.date === info.today ? ' now' : '') }, el('span', {}, NAME[n]), el('span', {}, info.times[n].at), n === 'sunrise' || !past ? el('span') : el('div', {}, marks(info.today, n), note(info.today, n) ? el('small', { className: 'soft', style: 'display:block;text-align:right;margin-top:4px;font-weight:400' }, note(info.today, n)) : null)); })),
    el('p', { className: 'soft' }, paused ? `Locks are paused until ${new Date(info.pausedUntil).toLocaleString('en-GB', { weekday: 'short', hour: '2-digit', minute: '2-digit' })}.` : info.settings.breakEnabled ? `${info.work} of ${info.settings.breakEvery} active minutes until your next walk.` : 'Walk breaks are off.'),
    el('p', { style: 'margin-top:14px' }, el('button', { onclick: askPause }, paused ? 'Change pause' : 'Pause locks')));
}
function calendar() {
  const t = new Date(info.now); month ??= new Date(t.getFullYear(), t.getMonth(), 1); day ??= info.today;
  const n = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate(), lead = (month.getDay() + 6) % 7, go = (k) => () => { month = new Date(month.getFullYear(), month.getMonth() + k, 1); calendar(); };
  const last = new Date(month.getFullYear(), month.getMonth(), n), h1 = hijri(month, { month: 'long' }), h2 = hijri(last, { month: 'long', year: 'numeric' });
  const cells = Array.from({ length: n }, (_, i) => { const d = new Date(month.getFullYear(), month.getMonth(), i + 1), k = key(d), l = log[k];
    const b = el('button', { className: 'day' + (k === info.today ? ' today' : ''), disabled: k > info.today, onclick: () => { day = k; calendar(); } }, el('b', {}, String(i + 1)), el('small', {}, hijri(d, { day: 'numeric', month: 'short' }).replace(/ AH$/, '')), el('div', { className: 'dots' }, ...(k > info.today ? [] : P.map((p) => el('i', { className: l?.prayers[p]?.status || '', title: `${NAME[p]}: ${MARK[l?.prayers[p]?.status] || 'not marked'}` })))));
    if (d.getDate() === 1) b.style.gridColumnStart = lead + 1; b.setAttribute('aria-pressed', k === day); return b; });
  const sel = new Date(day + 'T12:00'), br = log[day]?.breaks;
  $('view').replaceChildren(
    el('div', { className: 'calhead' }, el('div', { style: 'flex:1' }, el('h1', {}, month.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })), el('p', { className: 'soft' }, h2.startsWith(h1) ? h2 : `${h1} to ${h2}`)), el('button', { onclick: go(-1), 'aria-label': 'Previous month' }, '‹'), el('button', { onclick: go(1), 'aria-label': 'Next month' }, '›')),
    el('div', { className: 'grid' }, ...['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((x) => el('span', {}, x)), ...cells),
    el('div', { className: 'key soft' }, ...[...Object.entries(MARK), ['', 'Not marked']].map(([c, x]) => el('span', {}, el('span', { className: 'dots' }, el('i', { className: c })), x))),
    el('h2', {}, sel.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })),
    el('p', { className: 'soft' }, br && br.taken + br.skipped ? `Walk breaks: ${br.taken} taken, ${br.skipped} skipped` : 'No walk breaks recorded'),
    el('div', {}, ...P.filter((p) => day < info.today || info.times[p].ms <= info.now).map((p) => el('div', { className: 'row', style: 'grid-template-columns:120px 1fr auto' }, el('span', {}, NAME[p]), el('small', { className: 'soft' }, note(day, p)), marks(day, p)))));
}
function settings() {
  const s = structuredClone(info.settings), box = $('view');
  const f = (text, input) => el('label', { className: 'f' }, el('span', {}, text), input);
  const num = (k, min, max, step = 1) => el('input', { type: 'number', min, max, step, value: s[k], onchange: (e) => (s[k] = +e.target.value) });
  const chk = (o, k) => el('input', { type: 'checkbox', checked: o[k], onchange: (e) => (o[k] = e.target.checked) });
  const sel = (k, list) => el('select', { onchange: (e) => { s[k] = e.target.value; if (k === 'city') custom.hidden = s.city !== 'Custom'; } }, ...list.map((x) => el('option', { value: x, selected: x === s[k] }, x.replace(/([a-z])([A-Z])/g, '$1 $2'))));
  const custom = el('div', { hidden: s.city !== 'Custom' }, f('Latitude', num('lat', -65, 65, 'any')), f('Longitude', num('lon', -180, 180, 'any')));
  const fixed = el('div'), drawFixed = () => fixed.replaceChildren(...s.fixedLocks.map((x, i) => { const c = (k, type) => { const n = el('input', { type, value: x[k], 'aria-label': k, onchange: (e) => (x[k] = type === 'number' ? +e.target.value : e.target.value) }); n.dataset.k = k; if (k === 'label') n.placeholder = 'Reason, such as Walk'; if (type === 'number') { n.min = 1; n.max = 60; n.title = 'Minutes'; } return n; };
    return el('div', { className: 'fixed' }, c('time', 'time'), c('label', 'text'), c('minutes', 'number'), el('button', { onclick: () => { s.fixedLocks.splice(i, 1); drawFixed(); } }, 'Remove')); }));
  drawFixed();
  const snd = el('span', { className: 'soft' }, s.soundFile || 'Soft chime'), msg = el('p', { role: 'status' });
  box.replaceChildren(el('h1', { style: 'margin-bottom:22px' }, 'Settings'),
    el('fieldset', {}, el('legend', {}, 'Prayer times'), f('City', sel('city', [...info.cities, 'Custom'])), custom, f('Calculation method', sel('method', info.methods)), f('Later Asr (Hanafi)', chk(s, 'hanafiAsr')),
      ...P.map((p) => f(`Adjust ${NAME[p]} (minutes)`, el('input', { type: 'number', min: -30, max: 30, value: s.offsets[p], onchange: (e) => (s.offsets[p] = +e.target.value) }))), f('Adjust Hijri date (days)', num('hijriOffset', -2, 2))),
    el('fieldset', {}, el('legend', {}, 'Prayer lock'), el('div', { className: 'f' }, el('span', {}, 'Lock at'), el('div', { className: 'checks' }, ...P.map((p) => el('label', {}, chk(s.lockPrayers, p), NAME[p])))),
      f('Warn me before (minutes)', num('warnMinutes', 0, 60)), f('Time to pray before it asks (minutes)', num('prayMinutes', 1, 60)), f('Friday prayer at Dhuhr on Fridays', chk(s, 'fridayPrayer')), f('Time for Friday prayer (minutes)', num('fridayMinutes', 5, 120)),
      f('Extra time per tap (minutes)', num('snoozeMinutes', 1, 30)), f('How many times before only the password works', num('maxSnoozes', 0, 5)), f('Wait before the password can be typed (seconds)', num('passwordDelaySeconds', 0, 60))),
    el('fieldset', {}, el('legend', {}, 'Walk breaks'), f('Lock after a stretch of work', chk(s, 'breakEnabled')), f('Active minutes before a break', num('breakEvery', 15, 480)), f('Break length (minutes)', num('breakMinutes', 1, 60)), el('p', { className: 'soft', style: 'margin:10px 0 4px' }, 'Lock at set times'), fixed, el('button', { onclick: () => { s.fixedLocks.push({ time: '15:00', label: 'Walk', minutes: 10 }); drawFixed(); } }, 'Add a time')),
    el('fieldset', {}, el('legend', {}, 'Sound and startup'), f('Play a sound when locking', chk(s, 'sound')), el('div', { className: 'f' }, el('span', {}, 'Adhan recording: ', snd), el('span', {}, el('button', { onclick: async () => { s.soundFile = await waqfa.home('sound'); snd.textContent = s.soundFile || 'Soft chime'; } }, 'Choose file'), ' ', el('button', { onclick: () => { s.soundFile = ''; snd.textContent = 'Soft chime'; } }, 'Use chime'))), f('Start with Windows', chk(s, 'startWithWindows'))),
    el('p', {}, el('button', { className: 'main', onclick: () => ask('Save settings', 'Your password confirms the change.', 'Save', async (p) => { const ok = await waqfa.home('settings', p, s); if (ok) { info = await waqfa.home('info'); settings(); $('view').lastChild.textContent = 'Settings saved.'; } return ok; }) }, 'Save settings'), ' ', el('button', { onclick: changePw }, 'Change password')), msg);
}
function ask(title, text, yes, fn, extra) {
  $('askTitle').textContent = title; $('askText').textContent = text; $('askYes').textContent = yes; $('askExtra').replaceChildren(...(extra ? [extra] : [])); $('askPw').value = ''; $('askMsg').textContent = '';
  $('ask').querySelector('form').onsubmit = async (e) => { e.preventDefault(); if (await fn($('askPw').value)) $('ask').close(); else $('askMsg').textContent = 'That did not work. Check your password.'; };
  $('askNo').onclick = () => $('ask').close(); if (!$('ask').open) $('ask').showModal(); $('askPw').focus();
}
function askPause() {
  const s = el('select', { 'aria-label': 'Pause for' }, ...[['1', '1 hour'], ['3', '3 hours'], ['today', 'The rest of today'], ['0', 'Do not pause']].map(([v, t]) => el('option', { value: v }, t)));
  ask('Pause locks', 'Prayer times stay visible, but nothing locks.', 'Set pause', async (p) => { const ok = await waqfa.home('pause', p, s.value); if (ok) refresh(); return ok; }, s);
}
function changePw() { const n = el('input', { type: 'password', autocomplete: 'off' }); ask('Change password', 'Use at least 4 characters.', 'Change', (p) => waqfa.home('password', p, n.value), el('label', {}, 'New password', n)); }
function setup() {
  const a = el('input', { type: 'password' }), b = el('input', { type: 'password' }), c = el('select', {}, ...info.cities.map((x) => el('option', { selected: x === info.settings.city }, x))), m = el('p', { role: 'alert' });
  $('view').replaceChildren(el('form', { className: 'setup', onsubmit: async (e) => { e.preventDefault();
    if (a.value.length < 4) return (m.textContent = 'Use at least 4 characters.'); if (a.value !== b.value) return (m.textContent = 'The two passwords are different.');
    const code = await waqfa.home('setup', { password: a.value, city: c.value });
    $('view').replaceChildren(el('div', { className: 'setup' }, el('h1', {}, 'Write this code down'), el('p', { style: 'margin-top:12px' }, 'It opens the lock if you forget your password. It is shown only once, so keep it away from this PC.'), el('p', { className: 'code' }, code), el('button', { className: 'main', onclick: refresh }, 'I wrote it down')));
  } }, el('h1', {}, 'Set up your lock'), el('p', { style: 'margin-top:12px' }, 'At each prayer time, Waqfa covers your screens and helps you step away. Locks start with the next prayer.'), el('label', {}, 'City', c), el('label', {}, 'Password', a), el('label', {}, 'Repeat password', b), m, el('button', { className: 'main' }, 'Start')));
}
refresh(); setInterval(() => { if (tab === 'today' && info && !info.setup && !$('ask').open) refresh(); }, 20000);
