'use strict';
const $ = (id) => document.getElementById(id), P = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
let L = I18N.lang('en'), NAME = L.p, MARK = L.mark;
const ROWS = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];
function setLang(c) { L = I18N.lang(c); NAME = L.p; MARK = L.mark; document.documentElement.lang = c; document.documentElement.dir = L.dir; document.querySelectorAll('nav button').forEach((b) => (b.textContent = L.t(b.dataset.tab))); $('askNo').textContent = L.t('cancel'); $('askL').textContent = L.t('password'); }
let info, log = {}, tab = 'today', month = null, day = null;
const el = (tag, props = {}, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(props)) k in n ? (n[k] = v) : n.setAttribute(k, v); n.append(...kids.filter((x) => x != null)); return n; };
const pad = (n) => String(n).padStart(2, '0'), key = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hijri = (d, o) => { const x = new Date(d); x.setDate(x.getDate() + info.settings.hijriOffset); return L.hijri(x, o); };
const langSelect = (after) => el('select', { onchange: async (e) => { await waqfa.home('language', e.target.value); setLang(e.target.value); info.lang = info.settings.language = e.target.value; after(); } }, ...Object.entries(I18N.S).map(([c, x]) => el('option', { value: c, selected: c === L.code }, x.name)));

async function refresh() {
  info = await waqfa.home('info');
  setLang(info.lang);
  if (info.setup) return setup();
  log = await waqfa.home('log'); $('nav').hidden = false;
  document.querySelectorAll('nav button').forEach((b) => (b.dataset.tab === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
  ({ today, calendar, settings })[tab]();
}
document.querySelectorAll('nav button').forEach((b) => (b.onclick = () => { tab = b.dataset.tab; refresh(); }));
waqfa.on('changed', () => { if (tab !== 'settings' && !info?.setup) refresh(); });
waqfa.on('ask', (a) => (a === 'pause' ? askPause() : ask(L.t('quitT'), L.t('quitL'), L.t('quit'), (p) => waqfa.home('quit', p))));

function marks(date, name) {
  const cur = log[date]?.prayers[name]?.status;
  return el('div', { className: 'marks' }, ...Object.entries(MARK).map(([s, t]) => { const b = el('button', { onclick: async () => { await waqfa.home('mark', date, name, cur === s ? null : s); refresh(); } }, t); b.dataset.s = s; b.setAttribute('aria-pressed', cur === s); b.setAttribute('aria-label', `${NAME[name]}: ${t}`); return b; }));
}
function note(date, name) { const e = log[date]?.prayers[name]; if (!e) return ''; return [e.snoozes ? L.t('extra', { n: e.snoozes }) : '', e.password ? L.t('openedPw') : ''].filter(Boolean).join(L.code === 'ar' ? '، ' : ', '); }
function today() {
  const m = Math.max(0, Math.ceil((info.next.start - info.now) / 60000)), left = L.dur(Math.floor(m / 60), m % 60), d = new Date(info.now), paused = info.pausedUntil > info.now;
  $('view').replaceChildren(
    el('h1', {}, L.t('inTime', { p: info.next.title, t: left })),
    el('p', { className: 'soft' }, `${L.date(d, { weekday: 'long', day: 'numeric', month: 'long' })} · ${hijri(d, { day: 'numeric', month: 'long', year: 'numeric' })}`),
    el('div', { className: 'rows' }, ...ROWS.map((n) => { const past = info.times[n].ms <= info.now;
      return el('div', { className: 'row' + (info.current?.name === n && info.current.date === info.today ? ' now' : '') }, el('span', {}, NAME[n]), el('span', {}, info.times[n].at), n === 'sunrise' || !past ? el('span') : el('div', {}, marks(info.today, n), note(info.today, n) ? el('small', { className: 'soft', style: 'display:block;text-align:end;margin-top:4px;font-weight:400' }, note(info.today, n)) : null)); })),
    el('p', { className: 'soft' }, paused ? L.t('pausedUntil', { t: L.date(info.pausedUntil, { weekday: 'long', hour: '2-digit', minute: '2-digit', hour12: false }) }) : info.settings.breakEnabled ? L.t('work', { a: info.work, b: info.settings.breakEvery }) : L.t('workOff')),
    el('p', { style: 'margin-top:14px' }, el('button', { onclick: askPause }, L.t(paused ? 'changePause' : 'pause'))));
}
function calendar() {
  const t = new Date(info.now); month ??= new Date(t.getFullYear(), t.getMonth(), 1); day ??= info.today;
  const n = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate(), lead = (month.getDay() + 6) % 7, go = (k) => () => { month = new Date(month.getFullYear(), month.getMonth() + k, 1); calendar(); };
  const last = new Date(month.getFullYear(), month.getMonth(), n), h1 = hijri(month, { month: 'long' }), h2 = hijri(last, { month: 'long', year: 'numeric' });
  const cells = Array.from({ length: n }, (_, i) => { const d = new Date(month.getFullYear(), month.getMonth(), i + 1), k = key(d), l = log[k];
    const b = el('button', { className: 'day' + (k === info.today ? ' today' : ''), disabled: k > info.today, onclick: () => { day = k; calendar(); } }, el('b', {}, String(i + 1)), el('small', {}, hijri(d, { day: 'numeric', month: 'short' })), el('div', { className: 'dots' }, ...(k > info.today ? [] : P.map((p) => el('i', { className: l?.prayers[p]?.status || '', title: `${NAME[p]}: ${MARK[l?.prayers[p]?.status] || L.notMarked}` })))));
    if (d.getDate() === 1) b.style.gridColumnStart = lead + 1; b.setAttribute('aria-pressed', k === day); return b; });
  const sel = new Date(day + 'T12:00'), br = log[day]?.breaks;
  $('view').replaceChildren(
    el('div', { className: 'calhead' }, el('div', { style: 'flex:1' }, el('h1', {}, L.date(month, { month: 'long', year: 'numeric' })), el('p', { className: 'soft' }, h2.startsWith(h1) ? h2 : L.t('range', { a: h1, b: h2 }))), el('button', { onclick: go(-1), 'aria-label': L.t('prevM') }, L.dir === 'rtl' ? '›' : '‹'), el('button', { onclick: go(1), 'aria-label': L.t('nextM') }, L.dir === 'rtl' ? '‹' : '›')),
    el('div', { className: 'grid' }, ...[1, 2, 3, 4, 5, 6, 7].map((x) => el('span', {}, L.date(new Date(2024, 0, x), { weekday: 'short' }))), ...cells),
    el('div', { className: 'key soft' }, ...[...Object.entries(MARK), ['', L.notMarked]].map(([c, x]) => el('span', {}, el('span', { className: 'dots' }, el('i', { className: c })), x))),
    el('h2', {}, L.date(sel, { weekday: 'long', day: 'numeric', month: 'long' })),
    el('p', { className: 'soft' }, br && br.taken + br.skipped ? L.t('breaks', { a: br.taken, b: br.skipped }) : L.t('noBreaks')),
    el('div', {}, ...P.filter((p) => day < info.today || info.times[p].ms <= info.now).map((p) => el('div', { className: 'row', style: 'grid-template-columns:120px 1fr auto' }, el('span', {}, NAME[p]), el('small', { className: 'soft' }, note(day, p)), marks(day, p)))));
}
function settings() {
  const s = structuredClone(info.settings), box = $('view');
  const f = (text, input) => el('label', { className: 'f' }, el('span', {}, text), input);
  const num = (k, min, max, step = 1) => el('input', { type: 'number', min, max, step, value: s[k], onchange: (e) => (s[k] = +e.target.value) });
  const chk = (o, k) => el('input', { type: 'checkbox', checked: o[k], onchange: (e) => (o[k] = e.target.checked) });
  const sel = (k, list) => el('select', { onchange: (e) => { s[k] = e.target.value; if (k === 'city') custom.hidden = s.city !== 'Custom'; } }, ...list.map((x) => el('option', { value: x, selected: x === s[k] }, x === 'Custom' ? L.t('custom') : x === 'Turkey' ? 'Diyanet' : L.city[x] || x.replace(/([a-z])([A-Z])/g, '$1 $2'))));
  const custom = el('div', { hidden: s.city !== 'Custom' }, f(L.t('lat'), num('lat', -65, 65, 'any')), f(L.t('lon'), num('lon', -180, 180, 'any')));
  const fixed = el('div'), drawFixed = () => fixed.replaceChildren(...s.fixedLocks.map((x, i) => { const c = (k, type) => { const n = el('input', { type, value: x[k], 'aria-label': L.t({ time: 'time', label: 'reason', minutes: 'minutes' }[k]), onchange: (e) => (x[k] = type === 'number' ? +e.target.value : e.target.value) }); n.dataset.k = k; if (k === 'label') n.placeholder = L.t('reason'); if (type === 'number') { n.min = 1; n.max = 60; n.title = L.t('minutes'); } return n; };
    return el('div', { className: 'fixed' }, c('time', 'time'), c('label', 'text'), c('minutes', 'number'), el('button', { onclick: () => { s.fixedLocks.splice(i, 1); drawFixed(); } }, L.t('remove'))); }));
  drawFixed();
  const snd = el('span', { className: 'soft' }, s.soundFile || L.t('chime')), msg = el('p', { role: 'status' });
  box.replaceChildren(el('h1', { style: 'margin-bottom:22px' }, L.t('settings')),
    el('fieldset', {}, el('legend', {}, L.t('sTimes')), f(L.t('language'), langSelect(settings)), f(L.t('cityL'), sel('city', [...info.cities, 'Custom'])), custom, f(L.t('method'), sel('method', info.methods)), f(L.t('hanafi'), chk(s, 'hanafiAsr')),
      ...P.map((p) => f(L.t('adjust', { p: NAME[p] }), el('input', { type: 'number', min: -30, max: 30, value: s.offsets[p], onchange: (e) => (s.offsets[p] = +e.target.value) }))), f(L.t('hijri'), num('hijriOffset', -2, 2))),
    el('fieldset', {}, el('legend', {}, L.t('sLock')), el('div', { className: 'f' }, el('span', {}, L.t('lockAt')), el('div', { className: 'checks' }, ...P.map((p) => el('label', {}, chk(s.lockPrayers, p), NAME[p])))),
      f(L.t('warn'), num('warnMinutes', 0, 60)), f(L.t('pray'), num('prayMinutes', 1, 60)), f(L.t('friday'), chk(s, 'fridayPrayer')), f(L.t('fridayMin'), num('fridayMinutes', 5, 120)),
      f(L.t('snooze'), num('snoozeMinutes', 1, 30)), f(L.t('max'), num('maxSnoozes', 0, 5)), f(L.t('delay'), num('passwordDelaySeconds', 0, 60))),
    el('fieldset', {}, el('legend', {}, L.t('sBreak')), f(L.t('breakOn'), chk(s, 'breakEnabled')), f(L.t('every'), num('breakEvery', 15, 480)), f(L.t('length'), num('breakMinutes', 1, 60)), el('p', { className: 'soft', style: 'margin:10px 0 4px' }, L.t('fixed')), fixed, el('button', { onclick: () => { s.fixedLocks.push({ time: '15:00', label: L.t('walk'), minutes: 10 }); drawFixed(); } }, L.t('addTime'))),
    el('fieldset', {}, el('legend', {}, L.t('sSound')), f(L.t('sound'), chk(s, 'sound')), el('div', { className: 'f' }, el('span', {}, L.t('adhan'), snd), el('span', {}, el('button', { onclick: async () => { s.soundFile = await waqfa.home('sound'); snd.textContent = s.soundFile || L.t('chime'); } }, L.t('choose')), ' ', el('button', { onclick: () => { s.soundFile = ''; snd.textContent = L.t('chime'); } }, L.t('useChime')))), f(L.t('startup'), chk(s, 'startWithWindows'))),
    el('p', {}, el('button', { className: 'main', onclick: () => ask(L.t('save'), L.t('saveL'), L.t('saveB'), async (p) => { const ok = await waqfa.home('settings', p, s); if (ok) { info = await waqfa.home('info'); settings(); $('view').lastChild.textContent = L.t('saved'); } return ok; }) }, L.t('save')), ' ', el('button', { onclick: changePw }, L.t('changePw'))), msg);
}
function ask(title, text, yes, fn, extra) {
  $('askTitle').textContent = title; $('askText').textContent = text; $('askYes').textContent = yes; $('askExtra').replaceChildren(...(extra ? [extra] : [])); $('askPw').value = ''; $('askMsg').textContent = '';
  $('ask').querySelector('form').onsubmit = async (e) => { e.preventDefault(); if (await fn($('askPw').value)) $('ask').close(); else $('askMsg').textContent = L.t('failed'); };
  $('askNo').onclick = () => $('ask').close(); if (!$('ask').open) $('ask').showModal(); $('askPw').focus();
}
function askPause() {
  const s = el('select', { 'aria-label': L.t('pause') }, ...[['1', L.t('h1')], ['3', L.t('h3')], ['today', L.t('restDay')], ['0', L.t('noPause')]].map(([v, t]) => el('option', { value: v }, t)));
  ask(L.t('pause'), L.t('pauseL'), L.t('setPause'), async (p) => { const ok = await waqfa.home('pause', p, s.value); if (ok) refresh(); return ok; }, s);
}
function changePw() { const n = el('input', { type: 'password', autocomplete: 'off' }); ask(L.t('changePw'), L.t('min4'), L.t('change'), (p) => waqfa.home('password', p, n.value), el('label', {}, L.t('newPw'), n)); }
function setup() {
  const a = el('input', { type: 'password' }), b = el('input', { type: 'password' }), c = el('select', {}, ...info.cities.map((x) => el('option', { selected: x === info.settings.city, value: x }, L.city[x] || x))), m = el('p', { role: 'alert' });
  $('view').replaceChildren(el('form', { className: 'setup', onsubmit: async (e) => { e.preventDefault();
    if (a.value.length < 4) return (m.textContent = L.t('min4')); if (a.value !== b.value) return (m.textContent = L.t('differ'));
    const code = await waqfa.home('setup', { password: a.value, city: c.value });
    $('view').replaceChildren(el('div', { className: 'setup' }, el('h1', {}, L.t('codeT')), el('p', { style: 'margin-top:12px' }, L.t('codeL')), el('p', { className: 'code' }, code), el('button', { className: 'main', onclick: refresh }, L.t('wrote'))));
  } }, el('h1', {}, L.t('setupT')), el('p', { style: 'margin-top:12px' }, L.t('setupL')), el('label', {}, L.t('language'), langSelect(setup)), el('label', {}, L.t('cityL'), c), el('label', {}, L.t('password'), a), el('label', {}, L.t('repeat'), b), m, el('button', { className: 'main' }, L.t('start'))));
}
refresh(); setInterval(() => { if (tab === 'today' && info && !info.setup && !$('ask').open) refresh(); }, 20000);
