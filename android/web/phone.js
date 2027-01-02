'use strict';
// The phone's own pages and its way around the app. Loaded after home.js, whose helpers it uses and whose pages for a wide window it replaces.
if (!CSS.supports('color', 'light-dark(red,blue)')) { const x = document.createElement('p'); x.style.cssText = 'position:fixed;inset:0;z-index:9;background:#0b1430;color:#fff;padding:80px 28px;font:20px/1.5 sans-serif'; x.textContent = I18N.lang(Phone.system()).t('oldView'); document.body.append(x); } // a phone whose browser part was never updated cannot draw the pages
place = 'app'; // the gallery is about the photo behind the app, not a desktop
const ICON = { ...TAB, usage: 'M6 2.500h8a1.500 1.500 0 011.500 1.500v12a1.500 1.500 0 01-1.500 1.500H6A1.500 1.500 0 014.500 16V4A1.500 1.500 0 016 2.500zM10 7v3.200l2 1.300', todo: 'M3 5.2l1.4 1.4L7 4M3 11.200l1.400 1.400L7 10M10 5.500h7M10 11.500h7M10 16.500h7M3.500 16.500h2', more: 'M4 10h.01M10 10h.01M16 10h.01', adhan: 'M4 8v4h3l4 3.500v-11L7 8zM14 7.500a4 4 0 010 5', lock: 'M5 9h10v8H5zM7 9V6.500a3 3 0 016 0V9', bell: 'M10 3a4.500 4.500 0 00-4.500 4.500c0 4-1.500 5-1.500 5h12s-1.500-1-1.500-5A4.500 4.500 0 0010 3zM8.500 15.500a1.600 1.600 0 003 0', mute: 'M4 8v4h3l4 3.500v-11L7 8zM14 8l3.500 4M17.500 8L14 12', plus: 'M10 4v12M4 10h12', back: 'M12.500 4l-6 6 6 6', go: 'M7.500 4l6 6-6 6', check: 'M4 10.500l4 4 8-9', times: 'M10 2.500a7.500 7.500 0 100 15 7.500 7.500 0 000-15zM10 6v4l2.600 1.800', worship: 'M10 5.200C8 3.600 5.400 3.400 2.600 3.800v11.600c2.800-.4 5.400-.2 7.400 1.400 2-1.600 4.600-1.800 7.400-1.400V3.800C14.600 3.400 12 3.600 10 5.200z', place: 'M10 17.500s5.500-5 5.500-9.300a5.500 5.500 0 00-11 0c0 4.300 5.500 9.300 5.500 9.300zM10 10h.01' };
const ico = (k) => { const n = el('span', { className: 'i', 'aria-hidden': 'true' }); n.innerHTML = `<svg viewBox="0 0 20 20"><path d="${ICON[k]}"/></svg>`; return n; };
const MAIN = ['today', 'quran', 'adhkar', 'todo', 'more'], SUB = ['calendar', 'stats', 'owed', 'focus', 'usage', 'scenes', 'settings'], short = { quran: 'quranTab', more: 'moreTab', owed: 'owedTab' }, title = (k) => L.t(short[k] || k);
const act = (text, fn, cls = '', icon) => el('button', { className: cls, onclick: fn }, icon ? ico(icon) : null, text), P5 = () => info.todo.filter((x) => x.kind === 'prayer');

// ---- the way around ----
const bar5 = el('div', { id: 'tabs', role: 'navigation' }); document.body.append(bar5);
function tabs() {
  const here = MAIN.includes(tab) ? tab : 'more';
  bar5.replaceChildren(...MAIN.map((k) => { const b = el('button', { onclick: () => open1(k) }, ico(k), el('span', {}, title(k))); b.dataset.go = k; if (k === here) b.setAttribute('aria-current', 'page'); return b; }));
}
function open1(k) { if (k === 'quran' && tab === 'quran') { Q.side = false; pick(null); } if (k !== 'settings') part = ''; tab = k; draft = null; asking = null; scrollTo(0, 0); return refresh(); }
const backHead = (text, sub, to = 'more') => el('header', { className: 'sub' }, el('button', { className: 'round', 'aria-label': L.t('dBack'), onclick: () => goBack(to) }, ico('back')), el('div', {}, el('h1', {}, text), sub ? el('p', { className: 'soft' }, sub) : null));
const goBack = (to) => (to === 'settings' ? ((part = ''), settings(), scrollTo(0, 0)) : open1(to));
// The back button of Android. True when there was something to go back from.
globalThis.phoneBack = () => {
  const d = [...document.querySelectorAll('dialog[open]')].at(-1); if (d) { d.close(); return true; } if (!info || info.setup) return false;
  if (tab === 'quran' && Leaf.open && Q.panel === 'verse') { small(); return true; }
  if (tab === 'quran' && (Q.sel != null || Q.side || Q.panel === 'find')) { Q.side = false; if (Q.panel === 'find') closeFind(); pick(null); bar(); return true; }
  if (document.body.classList.contains('full')) { waqfa.home('fullScreen', false); return true; }
  if (tab === 'settings' && part) { goBack('settings'); return true; } if (SUB.includes(tab)) { open1('more'); return true; } if (tab !== 'today') { open1('today'); return true; } return false;
};
const drawn = render; let hour = '';
render = function () {
  if (!MAIN.includes(tab) && !SUB.includes(tab)) tab = 'today'; document.body.className = tab + (fullOn ? ' full' : ''); tabs();
  if (tab !== 'usage') leave1(); if (tab !== 'scenes') thumbs(); ({ today, calendar, stats, quran, adhkar, owed, focus, scenes, settings, todo, more, usage })[tab](); sky(); player(); bars();
  if (SUB.includes(tab) && tab !== 'settings') new MutationObserver((_, o) => { o.disconnect(); frame(); }).observe($('view'), { childList: true }); frame();
};
void drawn;
// The pages of the PC get a way back above them.
function frame() { if (SUB.includes(tab) && tab !== 'settings' && !$('view').querySelector(':scope > .sub')) { const o = $('view').querySelector(':scope > .head h1'); $('view').prepend(backHead(title(tab))); o?.closest('.head').classList.add('gone'); } }
for (const name of ['stats', 'week', 'calendar', 'owed', 'focus', 'scenes']) { const fn = globalThis[name]; globalThis[name] = async (...a) => { await fn(...a); if (tab === name || (name === 'week' && tab === 'stats')) { frame(); if (name === 'scenes') ownPhoto(); } }; }
const isDark = () => document.body.classList.contains('setup') || tab === 'today' || (tab === 'quran' && document.querySelector('.book.night')) || (!(tab === 'quran' && document.querySelector('.book')) && (info?.settings.theme === 'dark' || (info?.settings.theme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches)));
const bars = () => Phone.bars(!isDark(), fullOn);
{ const was = setLang; setLang = (c) => { L = I18N.lang(c); NAME = L.p; MARK = L.mark; document.documentElement.lang = c; document.documentElement.dir = L.dir; $('askNo').textContent = L.t('cancel'); $('askL').textContent = L.t('password'); }; void was; }
const scheme = () => { document.documentElement.style.colorScheme = { light: 'light', dark: 'dark' }[info?.settings.theme] || 'light dark'; };
{ const was = refresh; refresh = async () => { await was(); scheme(); }; }

// ---- today ----
let asking = null, ticking = 0;
const hms = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 3600)}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`; };
today = function () {
  const s = info.settings, d = new Date(info.now), skew = info.now - Date.now(), five = P5(), open = five.filter((x) => x.from <= info.now && !log[info.today]?.prayers[x.name]?.status), now = five.find((x) => x.name === info.current?.name && x.from <= info.now), ask1 = asking || (open.includes(now) ? now.name : open.at(-1)?.name) || null;
  const left = el('p', { className: 'left', role: 'timer' }), late = new Date(info.next.start).toDateString() !== d.toDateString(), tick = () => { const ms = info.next.start - Date.now() - skew; left.textContent = hms(ms); if (ms <= 0) { clearInterval(ticking); setTimeout(refresh, 800); } }; clearInterval(ticking); ticking = setInterval(() => (left.isConnected ? tick() : clearInterval(ticking)), 1000); tick();
  const where = s.city === 'Custom' ? L.t('placeIs') : L.city[s.city] || s.city;
  const arc = (x) => { const later = x.from > info.now, k = kind(log[info.today]?.prayers[x.name]), set = !later && k !== 'none', b = el('button', { className: `arch${later ? ' later' : ''}${x === now ? ' now' : ''}${set ? ' set ' + k : ''}`, disabled: later, 'aria-label': `${L.prayer(x.name, x.friday && s.fridayPrayer)} ${clock(x.from)}: ${later ? '' : L.kind[k]}`, onclick: () => { asking = asking === x.name ? null : x.name; today(); } }, el('b', {}, L.prayer(x.name, x.friday && s.fridayPrayer)), el('time', {}, clock(x.from)), set ? Widgets.mark(k, L) || '' : later ? '' : el('i', { className: 'dotted' })); b.dataset.p = x.name; if (x.name === info.next.name && !late) b.classList.add('next'); if (x.name === ask1) b.classList.add('asked'); return b; };
  const card = ask1 ? askCard(ask1, five.find((x) => x.name === ask1)) : null;
  $('view').replaceChildren(el('div', { className: 'hero' }, el('header', {}, el('p', {}, el('b', {}, L.date(d, { weekday: 'long', day: 'numeric', month: 'long' })), hijri(d, { day: 'numeric', month: 'long', year: 'numeric' })), el('button', { className: 'where', onclick: () => { tab = 'settings'; part = 'times'; refresh(); } }, ico('place'), where)),
    el('div', { className: 'count' }, el('h1', {}, late && info.next.name === 'fajr' ? L.t('tomorrowP') : info.next.title, el('time', {}, info.next.at)), left, info.fast.line ? el('p', { className: 'f-line1' }, info.fast.line) : null), el('div', { className: 'arcade' }, ...five.map(arc))),
  el('div', { className: 'desk' }, trouble(), lockCard(), card, newer(), nextCard(), el('p', { className: 'sun soft' }, el('span', {}, `${NAME.sunrise} ${info.times.sunrise.at}`), now ? el('span', {}, L.t('endsAt', { p: info.current.title, at: clock(info.current.end) })) : ''), fastCard(), daysLine()));
};
function askCard(name, x) {
  const cur = kind(log[info.today]?.prayers[name]), set = async (v) => { await waqfa.home('mark', info.today, name, cur === v ? null : v); asking = null; refresh(); }, label = L.prayer(name, x.friday && info.settings.fridayPrayer), b = (k, cls) => { const n = el('button', { className: cls, onclick: () => set(k) }, k === 'mosque' || k === 'home' ? Widgets.icon(k) : null, MARK[k]); n.dataset.s = k; n.setAttribute('aria-pressed', cur === k); return n; };
  return el('section', { className: 'card ask' }, el('h2', {}, cur === 'none' ? L.t('asked', { p: label }) : label), el('div', { className: 'two' }, b('mosque', 'main'), b('home', 'main')), el('div', { className: 'two' }, b('madeup', ''), b('missed', '')));
}
// A new version is on the phone already. It goes in by itself when the app is left, or now.
const newer = () => (info.update.status === 'ready' ? el('button', { className: 'card warn', id: 'newer', onclick: () => waqfa.home('update') }, el('span', {}, el('b', {}, L.t('updN', { v: info.update.version })), el('small', {}, L.t('updBar'))), el('span', { className: 'pill' }, L.t('updGo'))) : null);
const trouble = () => { const p = info.phone, bad = p.notify === false ? 'notify' : p.exact === false ? 'exact' : info.settings.phoneLock && !p.overlay ? 'overlay' : ''; return bad ? el('button', { className: 'card warn', onclick: () => waqfa.home('allow', bad) }, el('span', {}, el('b', {}, L.t(bad === 'overlay' ? 'plock' : `p_${bad}`)), el('small', {}, L.t(bad === 'overlay' ? 'plockNo' : `p_${bad}L`))), el('span', { className: 'pill' }, L.t('allow'))) : null; };
// What the adhan does: lock the phone, or only a notification. Asked once on the first page, and kept at the top of the settings of the adhan and of the lock.
const atAdhan = (said = () => {}) => { const on = info.settings.phoneLock, way = (id, lock, icon, t, l) => { const b = el('button', { id, role: 'radio', onclick: async () => { said(); if (lock !== on) { if (!lock) return put({ phoneLock: false }); if (!info.phone.pw) return lockOn(); await put({ phoneLock: true }); } if (lock && !info.phone.overlay) allowLock(); } }, ico(icon), el('span', {}, el('b', {}, L.t(t)), el('small', {}, L.t(l)))); b.setAttribute('aria-checked', on === lock); return b; }, n = el('div', { className: 'ways2', role: 'radiogroup', 'aria-label': L.t('atAdhan') }, way('onlyNote', false, 'bell', 'mNote', 'mNoteL'), way('andLock', true, 'lock', 'mLock', 'mLockL')); return n; };
const lockCard = () => (info.phone.pw || localStorage.lockNo || !Object.values(info.settings.adhanOn).some(Boolean) ? null : el('section', { className: 'card', id: 'lockCard' }, el('b', {}, L.t('atAdhan')), atAdhan(() => { localStorage.lockNo = '1'; $('lockCard').remove(); })));
// While the adhan is heard, every page has a button that stops it.
async function callBar() { const on = await waqfa.home('calling'), b = $('hush'); if (!on) return void b?.remove(); if (!b) document.body.append(el('button', { id: 'hush', className: 'main', onclick: () => { waqfa.home('hushAdhan'); $('hush').remove(); } }, L.t('hushA'))); }
waqfa.on('call', callBar); waqfa.on('changed', callBar); callBar();
const NAMEOF = (x) => (x.kind === 'prayer' ? L.prayer(x.name, x.friday && info.settings.fridayPrayer) : x.kind === 'adhkar' ? L.t(x.id === 'morning' ? 'dMorning' : 'dEvening') : x.kind === 'quran' ? L.t('t_quran', { a: x.have, b: x.goal }) : x.kind === 'kahf' ? L.t('t_kahf') : x.text);
const openItem = (x) => { if (x.kind === 'adhkar') { dset = x.id; open1('adhkar'); } else if (x.kind === 'quran') open1('quran'); else if (x.kind === 'kahf') { tab = 'quran'; readKahf(); } else if (x.kind === 'prayer') { asking = x.name; tab = 'today'; refresh(); } else editTask(x); };
// The one thing to do now, or the next one.
function nextCard() {
  const openOnes = info.todo.filter((x) => !x.done && x.kind !== 'prayer' && x.from && !(x.until <= info.now)), now = openOnes.filter((x) => x.from <= info.now).sort((a, b) => (b.kind === 'task') - (a.kind === 'task') || a.from - b.from), next = openOnes.filter((x) => x.from > info.now), list = [...now, ...next].slice(0, 3);
  if (!list.length) return info.todo.every((x) => x.done || x.missed) ? el('section', { className: 'card' }, el('p', {}, L.t('allDone'))) : null;
  return el('section', { className: 'card next' }, el('header', {}, el('h2', {}, L.t(now.length ? 'nextUp' : 'upNext')), el('button', { className: 'link', onclick: () => open1('todo') }, L.t('todo'))), ...list.map(line));
}
function line(x) {
  const task = x.kind === 'task', worship = !task && x.kind !== 'prayer', tick = task ? el('button', { className: 'tick', 'aria-label': `${L.t('doneIt')}: ${x.text}`, onclick: async (e) => { e.stopPropagation(); await waqfa.home('todoDone', x.id, !x.done); refresh(); } }, ico('check')) : el('span', { className: `tick ${x.kind}` }, ico(x.done ? 'check' : { adhkar: 'adhkar', quran: 'quran', kahf: 'quran', prayer: 'today' }[x.kind])); if (task) tick.setAttribute('aria-pressed', x.done);
  const sub = [task ? L.dur(Math.floor(x.minutes / 60), x.minutes % 60).replace(/^0 \S+ /, '') : '', x.late ? L.t('lateT', { d: L.date(new Date(x.date + 'T12:00'), { day: 'numeric', month: 'short' }) }) : '', task && x.every ? L.t(`e_${x.every}`) : '', task && !x.done && !x.from ? L.t('noRoom') : ''].filter(Boolean).join(' · ');
  const n = el('div', { className: `li ${x.kind}${x.done ? ' done' : ''}${x.missed ? ' missed' : ''}${worship ? ' worship' : ''}` }, el('time', {}, x.from ? clock(x.from) : ''), tick, el('button', { className: 'what', onclick: () => openItem(x) }, el('b', {}, NAMEOF(x)), sub ? el('small', {}, sub) : null), task && !x.done && !x.from && !x.every ? el('button', { className: 'pill', onclick: async () => { await waqfa.home('todoLater', x.id); refresh(); } }, L.t('toTomorrow')) : null); n.dataset.id = x.id; return n;
}
const fastCard = () => (info.fast.ramadan || info.fast.why || info.fast.today ? el('section', { className: 'card' }, el('h2', {}, info.fast.ramadan ? L.t('dToday', { d: L.days.ramadan }) : info.fast.why ? L.t('fToday', { d: L.fast[info.fast.why] }) : L.t('faT')), fastBtns(info.today, info.fast.ramadan, info.fast.today)) : null);
function daysLine() { const a = info.days.ahead, f = info.days.fast.tomorrow, t = [a ? (a.in ? L.t(a.in === 1 ? 'dTomorrow' : 'dIn', { d: L.days[a.key], n: a.in }) : L.t('dToday', { d: L.days[a.key] })) : '', f ? L.t('fTomorrow', { d: L.fast[f] }) : ''].filter(Boolean); return t.length ? el('p', { className: 'soft foot' }, ...t.map((x) => el('span', {}, x))) : null; }

// ---- to do ----
async function todo() {
  const all = info.todo, mine = all.filter((x) => x.kind === 'task'), set = all.filter((x) => x.from || x.done), rest = all.filter((x) => !x.from && !x.done), later = (await waqfa.home('todoAll')).filter((t) => !t.every && !t.done && t.date > info.today).sort((a, b) => (a.date + a.at > b.date + b.at ? 1 : -1)); if (tab !== 'todo') return;
  const count = all.filter((x) => !(x.kind === 'prayer' && x.from > info.now)), first = set.findIndex((x) => x.from > info.now), rows = set.map(line); if (first > 0) rows.splice(first, 0, el('div', { className: 'nowline', 'aria-hidden': 'true' }, el('time', {}, clock(info.now)), el('i')));
  $('view').replaceChildren(head(L.t('todo'), L.t('todoL', { a: count.filter((x) => x.done).length, b: count.length })), mine.length ? '' : el('p', { className: 'soft hint' }, L.t('todoEmpty')), el('div', { className: 'day-list' }, ...rows), rest.length ? el('section', { className: 'rest1' }, el('h2', {}, L.t('noRoom')), ...rest.map(line)) : '', later.length ? el('section', { className: 'rest1' }, el('h2', {}, L.t('coming')), ...later.map((t) => { const n = el('button', { className: 'li soon', onclick: () => editTask({ ...t, kind: 'task' }) }, el('b', {}, t.text), el('small', {}, [L.date(new Date(t.date + 'T12:00'), { weekday: 'short', day: 'numeric', month: 'short' }), t.at].filter(Boolean).join(' '))); return n; })) : '', el('button', { className: 'main fab', id: 'addTask', onclick: () => editTask() }, ico('plus'), L.t('addTask')));
}
const plus = (d, n) => { const x = new Date(d + 'T12:00'); x.setDate(x.getDate() + n); return key(x); };
const chips = (list, cur, fn, name) => { const g = el('div', { className: 'chips', role: 'group', 'aria-label': name }); const draw = (v) => { for (const b of g.children) b.setAttribute('aria-pressed', b.value === String(v)); }; g.append(...list.map(([v, t]) => el('button', { type: 'button', value: String(v), onclick: () => { draw(v); fn(v); } }, t))); draw(cur); return g; };
function sheet1(name, ...kids) { const d = el('dialog', { className: 'sheet' }, el('header', {}, el('h2', {}, name), el('button', { className: 'round', type: 'button', 'aria-label': L.t('close'), onclick: () => d.close() }, ico('plus'))), ...kids); d.addEventListener('close', () => d.remove()); d.addEventListener('click', (e) => { if (e.target === d) d.close(); }); document.body.append(d); d.showModal(); return d; }
function editTask(x) {
  const t = { text: '', minutes: 30, date: '', at: '', every: '', ...x }, old = !!x, text = el('input', { type: 'text', maxLength: 200, value: t.text, placeholder: L.t('whatTask'), 'aria-label': L.t('whatTask'), enterKeyHint: 'done' });
  const tom = plus(info.today, 1), pick1 = el('input', { type: 'date', min: info.today, value: t.date && t.date > tom ? t.date : '', hidden: !(t.date > tom), 'aria-label': L.t('w_date'), onchange: (e) => { t.date = e.target.value; } }), day1 = t.date > tom ? 'date' : t.date === tom ? 'tomorrow' : t.date ? 'today' : 'any';
  const time = el('input', { type: 'time', value: t.at || '', hidden: !t.at, 'aria-label': L.t('atTime'), onchange: (e) => { t.at = e.target.value; } });
  const f = el('form', { onsubmit: async (e) => { e.preventDefault(); if (!text.value.trim()) return text.focus(); await waqfa.home('todoPut', { ...(old && { id: x.id }), text: text.value, minutes: t.minutes, date: t.date, at: t.at, every: t.every }); d.close(); refresh(); } }, text,
    el('p', { className: 'lab' }, L.t('long')), chips([15, 30, 45, 60, 90, 120].map((n) => [n, n % 60 || n === 60 ? L.dur(0, n) : L.dur(n / 60, 0).replace(/\s*0 .*$/, '')]), t.minutes, (n) => { t.minutes = n; }, L.t('long')),
    el('p', { className: 'lab' }, L.t('when')), chips([['any', L.t('w_any')], ['today', L.t('w_today')], ['tomorrow', L.t('w_tomorrow')], ['date', L.t('w_date')]], day1, (v) => { pick1.hidden = v !== 'date'; t.date = v === 'any' ? '' : v === 'today' ? info.today : v === 'tomorrow' ? tom : pick1.value; }, L.t('when')), pick1,
    chips([['', L.t('noTime')], ['at', L.t('atTime')]], t.at ? 'at' : '', (v) => { time.hidden = !v; if (v && !time.value) time.value = clock(Math.ceil(info.now / 1800000) * 1800000); t.at = v ? time.value : ''; }, L.t('time')), time,
    el('p', { className: 'lab' }, L.t('repeatT')), chips(['', 'day', 'work', 'week'].map((k) => [k, L.t(`e_${k}`)]), t.every, (v) => { t.every = v; }, L.t('repeatT')),
    el('menu', {}, old ? el('button', { type: 'button', className: 'del', onclick: async () => { await waqfa.home('todoRemove', x.id); d.close(); refresh(); } }, L.t('del')) : null, el('button', { className: 'main' }, L.t(old ? 'saveT' : 'add'))));
  const d = sheet1(L.t(old ? 'editT' : 'addTask'), f); if (!old) text.focus();
}

// ---- more ----
function more() {
  const m = info.settings.muted, item = (k) => { const b = el('button', { className: 'way', onclick: () => open1(k) }, ico(k), el('span', {}, L.t(k)), ico('go')); b.dataset.go = k; return b; };
  $('view').replaceChildren(head(L.t('moreTab')), el('div', { className: 'list1' }, ...['usage', 'calendar', 'stats', 'owed', 'focus'].map(item)), el('div', { className: 'list1' }, item('scenes'), item('settings'), el('label', { className: 'way' }, ico('mute'), el('span', {}, L.t('muteAll')), el('input', { type: 'checkbox', role: 'switch', className: 'switch', checked: m, onchange: async () => { info.settings.muted = await waqfa.home('mute'); } }))), el('p', { className: 'soft foot' }, el('span', {}, `Waqfa ${info.version || ''}`), el('span', {}, L.t('phoneOnly'))));
}
function ownPhoto() { const g = $('view').querySelector('.gallery'); if (!g || $('ownAdd')) return; const b = el('button', { id: 'ownAdd', onclick: async () => { if (await waqfa.home('ownPhoto')) { info = await waqfa.home('info'); scenes(); sky(); } } }, ico('plus'), L.t('photoOwn')); g.before(b); }

// ---- settings: each change is saved at once ----
let trial = null; const hush1 = () => { trial?.pause(); trial = null; };
async function put(p) {
  const next = { ...info.settings, ...p }; let r = await waqfa.home('settings', '', next);
  if (r === 'password') return new Promise((yes) => { ask(L.t('sLock'), L.t('saveL'), L.t('saveB'), async (w) => { const ok = (await waqfa.home('settings', w, next)) === true; if (ok) { yes(true); await again(); } return ok; }); $('ask').addEventListener('close', () => { yes(false); again(); }, { once: true }); });
  await again(); return r;
}
const again = async () => { info = await waqfa.home('info'); setLang(info.lang); scheme(); tabs(); if (tab === 'settings') settings(); sky(); bars(); };
const SETS = [['adhan', 'sAdhan', 'adhan'], ['times', 'sTimes', 'times'], ['lock', 'sLock', 'lock'], ['remind', 'chRemind', 'bell'], ['worship', 'sWorship', 'worship'], ['general', 'sGeneral', 'settings']];
settings = function () {
  if (part === 'reminders') part = 'remind'; const s = info.settings, y = scrollY;
  if (!SETS.some(([k]) => k === part)) { part = ''; return void $('view').replaceChildren(backHead(L.t('settings')), el('div', { className: 'list1' }, ...SETS.map(([k, t, i]) => { const b = el('button', { className: 'way', onclick: () => { part = k; settings(); scrollTo(0, 0); } }, ico(i), el('span', {}, L.t(t), k === 'lock' ? el('small', { className: 'soft' }, L.t(info.phone.locked ? 'plockIs' : 'mNote')) : null), ico('go')); b.dataset.part = k; return b; })), perms()); }
  const f = (text, input, sub) => el(input?.matches?.('input,select') ? 'label' : 'div', { className: 'f' }, el('span', {}, text, sub ? el('small', { className: 'soft' }, sub) : null), input), sw = (k, o = s, then = (v) => put({ [k]: v })) => el('input', { type: 'checkbox', role: 'switch', className: 'switch', id: `s_${k}`, checked: o[k], onchange: (e) => then(e.target.checked) });
  const sel = (k, list, fn = (v) => put({ [k]: v })) => el('select', { id: `s_${k}`, onchange: (e) => fn(e.target.value) }, ...list.map(([v, t]) => el('option', { value: v, selected: String(v) === String(s[k]) }, t))), mins = (k, list, unit = (n) => L.dur(Math.floor(n / 60), n % 60).replace(/^0 \S+ /, '')) => sel(k, [...new Set([...list, s[k]])].sort((a, b) => a - b).map((n) => [n, n ? unit(n) : L.t('rsNone')]), (v) => put({ [k]: +v }));
  const five = (k) => el('div', { className: 'checks' }, ...P.map((p) => el('label', {}, el('input', { type: 'checkbox', checked: s[k][p], onchange: (e) => put({ [k]: { ...s[k], [p]: e.target.checked } }) }), el('span', {}, NAME[p]))));
  const page = {
    adhan: () => [el('h2', {}, L.t('atAdhan')), atAdhan(), info.phone.locked ? el('button', { className: 'link', id: 'whichLock', onclick: () => { part = 'lock'; settings(); scrollTo(0, 0); } }, L.t('mWhich')) : null, el('h2', {}, L.t('theAdhan')), voices1(), f(L.t('soundAt'), five('adhanOn')), el('div', { className: 'f' }, el('span', {}, L.t('volume')), el('input', { type: 'range', min: 0, max: 100, step: 5, value: s.volume, 'aria-label': L.t('volume'), onchange: (e) => put({ volume: +e.target.value }) })), f(L.t('adhanLoud'), sw('adhanLoud')), f(L.t('countdown'), sw('countdown')),
      el('div', { className: 'f tall' }, el('span', {}, L.t('adhanFajr'), el('small', { className: 'soft' }, s.adhanFajr ? s.adhanFajrName : L.t('fajrL'))), el('span', { className: 'btns' }, act(L.t('adhanAdd'), async () => { const r = await waqfa.home('adhanPick', 'fajr'); if (r) put({ adhanFajr: r.file, adhanFajrName: r.name }); }), s.adhanFajr ? act(L.t('sameA'), () => put({ adhanFajr: '', adhanFajrName: '' })) : null)), act(L.t('tryIt'), () => waqfa.home('tryAdhan'), 'wide')],
    times: () => [placeBox(), f(L.t('method'), sel('method', info.methods.map((m) => [m, m === 'Turkey' ? 'Diyanet' : m.replace(/([a-z])([A-Z])/g, '$1 $2')]))), f(L.t('hanafi'), sw('hanafiAsr')), f(L.t('friday'), sw('fridayPrayer')), el('h2', {}, L.t('fine')), ...P.map((p) => f(L.t('adjust', { p: NAME[p] }), stepper(s.offsets[p], -30, 30, L.t('uMin'), (v) => put({ offsets: { ...s.offsets, [p]: v } })))), f(L.t('hijri'), stepper(s.hijriOffset, -2, 2, L.t('uDay'), (v) => put({ hijriOffset: v })))],
    lock: lockPage,
    remind: () => [f(L.t('dhikrOn'), sw('dhikr')), ...(s.dhikr ? [f(L.t('remindEvery'), mins('remindEvery', [30, 60, 120, 180, 240])), f(L.t('remindSound'), sw('remindVoice', { remindVoice: s.remindSound && s.remindVoice }, (v) => put({ remindSound: v, remindVoice: v }))), el('button', { className: 'wide', id: 'tryDhikr', onclick: () => waqfa.home('remind') }, L.t('showOne'))] : []), f(L.t('adhkarOn'), sw('adhkarRemind')), f(L.t('quranOn'), sw('quranRemind')), f(L.t('kahfOn'), sw('kahf')), f(L.t('fastRemind'), sw('fastRemind')), f(L.t('weekly'), sw('weekly'))],
    worship: () => [f(L.t('ramMode'), sw('ramadanMode')), f(L.t('qAfter'), stepper(s.quranEvery, 0, 10, L.t('uPages'), (v) => put({ quranEvery: v })))],
    general: () => [f(L.t('language'), el('select', { id: 's_language', onchange: async (e) => { await waqfa.home('language', e.target.value); again(); } }, ...Object.entries(I18N.S).map(([c, x]) => el('option', { value: c, selected: c === L.code }, x.name)))), f(L.t('theme'), el('select', { id: 's_theme', onchange: async (e) => { await waqfa.home('theme', e.target.value); again(); } }, ...['light', 'dark', 'system'].map((k) => el('option', { value: k, selected: k === (s.theme || 'system') }, L.t(`th_${k}`))))),
      el('div', { className: 'f tall' }, el('span', {}, L.t('bk'), el('small', { className: 'soft', id: 'bkMsg' }, L.t('bkL'))), el('span', { className: 'btns' }, act(L.t('bkSave'), async () => { const r = await waqfa.home('backup'); if (r) $('bkMsg').textContent = r.ok ? L.t('bkDone', { f: r.file }) : L.t('bkFail'); }), act(L.t('bkRestore'), restore1))), updates1()],
  };
  $('view').replaceChildren(backHead(L.t(SETS.find(([k]) => k === part)[1]), '', 'settings'), el('div', { className: 'set1' }, ...page[part]().filter(Boolean)), ...(part === 'adhan' ? [perms()] : [])); scrollTo(0, y);
};
const updates1 = () => { const u = info.update, busy = ['checking', 'downloading'].includes(u.status), b = act(L.t(u.status === 'ready' ? 'updGo' : 'updCheck'), () => waqfa.home('update')); b.id = 'upd'; return el('div', { className: 'f' }, el('span', {}, L.t('version', { v: info.version }), el('small', { className: 'soft', role: 'status' }, u.status === 'idle' ? '' : u.status === 'ready' ? L.t('updN', { v: u.version }) : L.t(`upd${u.status[0].toUpperCase()}${u.status.slice(1)}`, { v: u.version }))), busy ? null : b); };
const stepper = (v, lo, hi, unit, fn) => el('span', { className: 'step' }, el('button', { 'aria-label': L.t('less'), disabled: v <= lo, onclick: () => fn(v - 1) }, '−'), el('b', {}, String(v)), el('span', {}, unit), el('button', { 'aria-label': L.t('plus'), disabled: v >= hi, onclick: () => fn(v + 1) }, '+'));
// The adhans to choose from. One that is not on the phone yet is fetched when it is chosen or listened to.
function voices1(then = (p) => put(p)) {
  const s = info.settings, p = info.phone, row1 = (name, file, sub, hearIt, choose, on) => { const n = el('div', { className: `va${on ? ' on' : ''}` }, el('button', { className: 'round', 'aria-label': `${L.t('hear')}: ${name}`, onclick: async (e) => { const b = e.currentTarget, stop = trial?.at === file; hush1(); document.querySelectorAll('.va .round').forEach((x) => x.replaceChildren(ico('adhan'))); if (stop) return; b.classList.add('busy'); const ok = await hearIt(), url = ok && (await waqfa.home('adhanUrl', file)); b.classList.remove('busy'); if (!url || !b.isConnected) return; trial = new Audio(url); trial.at = file; trial.volume = Math.max(0.1, s.volume / 100); trial.onended = () => { hush1(); b.replaceChildren(ico('adhan')); }; trial.play().catch(() => {}); b.replaceChildren(ico('mute')); } }, ico('adhan')), el('button', { className: 'what', onclick: choose }, el('b', {}, name), sub ? el('small', {}, sub) : null)); n.setAttribute('aria-current', on); return n; };
  const own = s.adhanFile && !p.adhans.some((a) => a.file === s.adhanFile);
  return el('div', { className: 'vas' }, ...p.adhans.map((a) => row1(a.name, a.file, s.adhanFile === a.file && !a.here ? L.t(p.adhan.failed === a.id ? 'adhanFail' : 'adhanLoad') : '', () => waqfa.home('adhanGet', a.id), () => { waqfa.home('adhanGet', a.id); then({ adhanFile: a.file, adhanName: '' }); }, s.adhanFile === a.file)), own ? row1(s.adhanName || L.t('adhanOwn'), s.adhanFile, L.t('adhanOwn'), async () => true, () => {}, true) : null,
    act(L.t('adhanAdd'), async () => { const r = await waqfa.home('adhanPick', 'all'); if (r) then({ adhanFile: r.file, adhanName: r.name }); }, 'link'));
}
// While the verses are hidden a tap only chooses the verse to recite from: the panel would lie over the page and the microphone.
{ const was = pick; pick = (n, open = true) => was(n, open && !Test.can); }
// The recitation test ends when the app is left. Where Android keeps the microphone shut, there is a way to its switch.
waqfa.on('pause', () => { if (['hear', 'fix'].includes(Test.state)) Test.end(); });
{ const was = Test.show; Test.show = () => { was(); const b = $('qTest'); if (b && !Test.state && Test.note === L.t('tMicOff')) b.classList.add('shut'), b.querySelector('.says').after(act(L.t('usAbout'), () => waqfa.home('allow', 'about'))); }; }
waqfa.on('adhan', () => { if (info?.setup) { if (stepN === 2) setup(); } else if (tab === 'settings' && part === 'adhan' && !trial) again(); });
function placeBox() {
  const s = info.settings, m = el('p', { className: 'soft', role: 'status' }, s.city === 'Custom' ? `${L.t('placeIs')}: ${s.lat}, ${s.lon}` : '');
  return el('div', { className: 'f tall' }, act(L.t('usePlace'), async () => { m.textContent = L.t('placeWait'); const p = await waqfa.home('place'); if (p) put({ city: 'Custom', lat: p[0], lon: p[1] }); else m.textContent = L.t('placeNo'); }, 'main wide', 'place'), m, el('label', { className: 'inline' }, el('span', {}, L.t('orCity')), el('select', { id: 's_city', onchange: (e) => e.target.value && put({ city: e.target.value }) }, s.city === 'Custom' ? el('option', { value: '' }, '–') : null, ...info.cities.map((c) => el('option', { value: c, selected: c === s.city }, L.city[c] || c)))));
}
function lockPage() {
  const s = info.settings, p = info.phone, n = (k, lo, hi, unit) => el('div', { className: 'f' }, el('span', {}, L.t({ snoozeMinutes: 'snooze', maxSnoozes: 'max', passwordDelaySeconds: 'delay', prayMinutes: 'pray', warnMinutes: 'warn', fridayTravel: 'travel', calmMinutes: 'calm' }[k])), stepper(s[k], lo, hi, L.t(unit), (v) => put({ [k]: v })));
  if (!p.locked) return [atAdhan(), el('p', { className: 'soft' }, L.t('plockL')), el('div', { className: 'btns' }, act(L.t('preview'), () => waqfa.home('preview'), 'wide'), p.pw ? act(L.t('mNewPw'), lockOn, 'wide') : null)];
  return [atAdhan(), el('section', { className: `card ${p.overlay ? '' : 'warn'}` }, el('h2', {}, L.t(p.overlay ? 'plockIs' : 'plock')), el('p', {}, L.t(p.overlay ? 'plockL' : 'plockAsk')), p.overlay ? null : act(L.t('plockGo'), () => waqfa.home('allow', 'overlay'), 'main')),
    el('div', { className: 'f tall' }, el('span', {}, L.t('plockAt')), el('div', { className: 'checks' }, ...P.map((k) => el('label', {}, el('input', { type: 'checkbox', checked: s.lockPrayers[k], onchange: (e) => put({ lockPrayers: { ...s.lockPrayers, [k]: e.target.checked } }) }), el('span', {}, NAME[k]))))),
    n('warnMinutes', 0, 60, 'uMin'), n('prayMinutes', 1, 60, 'uMin'), n('snoozeMinutes', 1, 30, 'uMin'), n('maxSnoozes', 0, 5, 'uTimes'), n('calmMinutes', 0, 5, 'uMin'), ...(s.fridayPrayer ? [n('fridayTravel', 0, 60, 'uMin')] : []), el('label', { className: 'f' }, el('span', {}, L.t('dOffer')), el('input', { type: 'checkbox', role: 'switch', className: 'switch', checked: s.adhkarAfter, onchange: (e) => put({ adhkarAfter: e.target.checked }) })),
    el('div', { className: 'btns' }, act(L.t('preview'), () => waqfa.home('preview')), act(L.t(info.pausedUntil > info.now ? 'changePause' : 'pause'), askPause), act(L.t('changePw'), changePw))];
}
function lockOn() {
  const a = el('input', { type: 'password', autocomplete: 'new-password' }), b = el('input', { type: 'password', autocomplete: 'new-password' }), m = el('p', { role: 'alert' });
  const f = el('form', { onsubmit: async (e) => { e.preventDefault(); if (a.value.length < 4) return (m.textContent = L.t('min4')); if (a.value !== b.value) return (m.textContent = L.t('differ')); const code = await waqfa.home('lockOn', a.value); if (!code) return;
    f.replaceChildren(el('h3', {}, L.t('codeT')), el('p', {}, L.t('codeL')), el('p', { className: 'code' }, code), el('menu', {}, el('button', { type: 'button', className: 'main', onclick: async () => { d.close(); await again(); if (!info.phone.overlay) allowLock(); } }, L.t('wrote')))); } }, el('p', {}, L.t('plockPw')), el('label', {}, L.t('password'), a), el('label', {}, L.t('repeat'), b), m, el('menu', {}, el('button', { className: 'main' }, L.t('plockOn'))));
  const d = sheet1(L.t('plock'), f); a.focus();
}
const allowLock = () => { const d = sheet1(L.t('plock'), el('p', {}, L.t('plockAsk')), el('menu', {}, act(L.t('plockGo'), () => { d.close(); waqfa.home('allow', 'overlay'); }, 'main'))); };
function perms() { const p = info.phone, bad = ['notify', 'exact', 'battery'].filter((k) => p[k] === false); return bad.length ? el('section', { className: 'perms' }, el('h2', {}, L.t('perms')), ...bad.map((k) => el('div', { className: 'f' }, el('span', {}, L.t(`p_${k}`), el('small', { className: 'soft' }, L.t(`p_${k}L`))), act(L.t('allow'), () => waqfa.home('allow', k))))) : ''; }
async function restore1() { const r = await waqfa.home('backupPick'); if (!r) return; if (!r.ok) return void ($('bkMsg').textContent = L.t('bkBad')); const say = L.t('bkAsk', { d: r.saved ? L.date(r.saved, { day: 'numeric', month: 'long', year: 'numeric' }) : '?', n: r.days }), go1 = async (w) => { const ok = await waqfa.home('backupUse', w); if (ok) { await again(); if ($('bkMsg')) $('bkMsg').textContent = L.t('bkBack'); } return ok; }; if (info.phone.locked) return ask(L.t('bkRestore'), say, L.t('bkYes'), go1); const d = sheet1(L.t('bkRestore'), el('p', {}, say), el('menu', {}, act(L.t('bkYes'), () => { d.close(); go1(''); }, 'main'))); }

// ---- the first minutes ----
let stepN = 0; const first1 = {};
setup = function () {
  document.body.className = 'setup'; bars(); const s = info.settings, dots = el('p', { className: 'dots3', 'aria-hidden': 'true' }, ...[0, 1, 2].map((i) => el('i', { className: i === stepN ? 'on' : '' }))), next = async () => { stepN++; if (stepN < 3) return setup(); hush1(); await waqfa.home('setup', { ...s, ...first1 }); tab = 'today'; refresh(); };
  const m = el('p', { className: 'say', role: 'status' }), where = async () => { m.textContent = L.t('placeWait'); const p = await waqfa.home('place'); if (!p) return (m.textContent = L.t('placeNo')); Object.assign(first1, { city: 'Custom', lat: p[0], lon: p[1] }); Object.assign(s, first1); next(); };
  const pages = [
    () => [el('h1', {}, L.t('hello')), el('p', {}, L.t('helloL')), act(L.t('usePlace'), where, 'main wide', 'place'), m, el('label', {}, L.t('orCity'), el('select', { id: 'firstCity', onchange: (e) => { if (e.target.value) { first1.city = s.city = e.target.value; next(); } } }, el('option', { value: '' }, '–'), ...info.cities.map((c) => el('option', { value: c }, L.city[c] || c)))), el('label', {}, L.t('language'), langSelect(setup))],
    () => [el('h1', {}, L.t('helloN')), el('p', {}, L.t('helloNL')), info.phone.notify ? act(L.t('begin'), next, 'main wide') : act(L.t('allow'), () => waqfa.home('allow', 'notify'), 'main wide', 'bell'), info.phone.notify ? '' : act(L.t('later'), next, 'link')],
    () => [el('h1', {}, L.t('helloA')), voices1((p) => { Object.assign(first1, p); Object.assign(s, p); setup(); }), act(L.t('begin'), next, 'main wide')],
  ];
  $('view').replaceChildren(el('div', { className: 'form' }, ...pages[stepN](), dots)); sky();
};
waqfa.on('changed', async () => { if (!info?.setup) return; const n = await waqfa.home('info'); info.phone = n.phone; if (stepN === 1) setup(); });
waqfa.on('ask', (a) => { if (a === 'tab:kahf' || !info || info.setup) return; part = ''; }); { const go1 = Phone.ready(); if (go1) setTimeout(() => { if (['week', 'kahf'].includes(go1)) phoneEvent('tab', go1); else if (MAIN.includes(go1) || SUB.includes(go1)) open1(go1); }, 300); }

// Coming back from Android's own settings: what was allowed there shows at once.
waqfa.on('changed', () => { if (info && !info.setup && tab === 'settings' && !document.querySelector('dialog[open]') && !$('view').contains(document.activeElement?.matches('input[type=range]') ? document.activeElement : null)) again(); });

// ---- the Quran in the hand: one page that fills the width, turned with a finger ----
fit = function () { const x = document.querySelector('.book-in'); if (!x || !document.querySelector('.spread')) return; const w = x.clientWidth, h = x.clientHeight; x.style.setProperty('--f', `${(Math.min(w / PAGE.w, qSize() ? Infinity : Math.max(h / PAGE.h, w / PAGE.w * 0.8)) * [1, 1.2, 1.45, 1.75, 2.1][qSize()]).toFixed(2)}px`); };
let from1 = null;
addEventListener('touchstart', (e) => { const b = e.target.closest?.('.book'); from1 = b && e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now(), box: b.querySelector('.book-in') } : null; }, { passive: true });
addEventListener('touchend', (e) => { const f = from1; from1 = null; if (!f || tab !== 'quran') return; const x = e.changedTouches[0].clientX - f.x, y = e.changedTouches[0].clientY - f.y; if (Math.abs(x) > 45 && Math.abs(x) > 2 * Math.abs(y) && Date.now() - f.t < 700 && f.box?.scrollWidth <= f.box?.clientWidth + 4) turnPage(x > 0 ? 1 : -1); }, { passive: true });
