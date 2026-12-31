'use strict';
const $ = (id) => document.getElementById(id), P = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
let L = I18N.lang('en'), NAME = L.p, MARK = L.mark;
const ROWS = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];
function setLang(c) { L = I18N.lang(c); NAME = L.p; MARK = L.mark; document.documentElement.lang = c; document.documentElement.dir = L.dir; document.querySelectorAll('[data-tab]').forEach((b) => { b.lastElementChild.textContent = b.title = L.t(['quran', 'owed'].includes(b.dataset.tab) ? b.dataset.tab + 'Tab' : b.dataset.tab); }); $('askNo').textContent = L.t('cancel'); $('askL').textContent = L.t('password'); }
const TAB = { today: 'M4 17V9.5C4 6 7.6 5.6 10 2.5 12.4 5.6 16 6 16 9.5V17zM10 17v-5', calendar: 'M3 4.5h14V17H3zM3 8.5h14M7 2.5v3.4M13 2.5v3.4', stats: 'M4 17v-6M10 17V3.5M16 17V8', adhkar: 'M10.0 2.2h.01M14.0 3.7h.01M16.1 7.3h.01M15.4 11.5h.01M12.1 14.2h.01M7.9 14.2h.01M4.6 11.5h.01M3.9 7.3h.01M6.0 3.7h.01M10 18h.01', quran: 'M10 5.2C8 3.6 5.4 3.4 2.6 3.8v11.6c2.8-.4 5.4-.2 7.4 1.4 2-1.6 4.6-1.8 7.4-1.4V3.8C14.6 3.4 12 3.6 10 5.2zM10 5.2v11.6', owed: 'M14.6 12.9A6.6 6.6 0 017.1 5.4a6.6 6.6 0 107.5 7.5zM13.5 3.2v3.6M11.7 5h3.6', focus: 'M10 2.5a7.5 7.5 0 107.5 7.5M10 6v4l2.6 1.8M14 3.6h.01M16.4 6h.01', scenes: 'M2.5 4h15v12h-15zM2.5 13.5l4.2-4.2 3.6 3.6 2.7-2.4 4.5 3.6M13.4 7.4h.01', settings: 'M3 6h7M14.5 6H17M3 14h2.5M10 14h7M12.2 3.8v4.4M7.8 11.8v4.4' };
document.querySelectorAll('[data-tab]').forEach((b) => { b.innerHTML = `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="${TAB[b.dataset.tab]}"/></svg><span></span>`; });
let info, log = {}, draft = null, part = 'general', tab = 'today', month = null, day = null;
const el = (tag, props = {}, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(props)) k in n ? (n[k] = v) : n.setAttribute(k, v); n.append(...kids.filter((x) => x != null)); return n; };
const pad = (n) => String(n).padStart(2, '0'), key = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hijri = (d, o) => { const x = new Date(d); x.setDate(x.getDate() + info.settings.hijriOffset); return L.hijri(x, o); };
// Light, dark, or as Windows has it. It changes at once, without the password.
const looks = () => el('span', { className: 'seg', role: 'group', 'aria-label': L.t('theme') }, ...['light', 'dark', 'system'].map((k) => { const b = el('button', { id: `th_${k}`, onclick: async () => { if (!(await waqfa.home('theme', k))) return; info.settings.theme = k; if (draft) draft.theme = k; for (const x of b.parentElement.children) x.setAttribute('aria-pressed', x === b); } }, L.t(`th_${k}`)); b.setAttribute('aria-pressed', (info.settings.theme || 'system') === k); return b; }));
const langSelect = (after) => el('select', { onchange: async (e) => { await waqfa.home('language', e.target.value); setLang(e.target.value); info.lang = info.settings.language = e.target.value; after(); } }, ...Object.entries(I18N.S).map(([c, x]) => el('option', { value: c, selected: c === L.code }, x.name)));

async function refresh() {
  info = await waqfa.home('info');
  setLang(info.lang);
  if (info.setup) return setup();
  log = await waqfa.home('log'); render();
}
function render() {
  $('nav').hidden = false; document.body.className = tab + (fullOn ? ' full' : '');
  document.querySelectorAll('[data-tab]').forEach((b) => (b.dataset.tab === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
  face(); $('soon').textContent = tab === 'today' ? '' : untilNext();
  const u = $('update'), up = info.update; u.hidden = up.status !== 'ready';
  if (!u.hidden) { u.children[0].textContent = L.t('updBar', { v: up.version }); u.children[1].textContent = L.t('updReady', { v: up.version }); u.children[1].onclick = () => waqfa.home('update'); }
  if (tab !== 'scenes') thumbs(); ({ today, calendar, stats, quran, adhkar, owed, focus, scenes, settings })[tab](); sky(); player();
}
function face() { const b = $('mute'), m = info.settings.muted, t = L.t(m ? 'unmute' : 'mute'); b.setAttribute('aria-pressed', m); b.setAttribute('aria-label', t); b.title = info.muteKey ? `${t} (${info.muteKey})` : t; b.lastElementChild.textContent = L.t(m ? 'mutedT' : 'mute'); }
$('mute').onclick = async () => { info.settings.muted = await waqfa.home('mute'); face(); };
const ms = () => Object.fromEntries(Object.entries(info.times).map(([k, v]) => [k, v.ms ?? v]));
// The photo of the lock screen is also the app's side panel. On Today it opens to fill the window.
const stage = Stage($('sky'), $('scene'), $('photo'), { still: true });
function sky() { if (info) stage.update(info.lockScene || 'suleymaniye', info.now, ms(), { w: innerWidth, h: innerHeight, rtl: L.dir === 'rtl', own: info.own }); }
function untilNext() { const m = Math.max(0, Math.ceil((info.next.start - info.now) / 60000)); return L.t('inTime', { p: info.next.title, t: L.dur(Math.floor(m / 60), m % 60).replace(/ /g, '\u00a0') }); }
const head = (title, sub, ...side) => el('header', { className: 'head' }, el('div', {}, el('h1', {}, title), sub ? el('p', { className: 'soft' }, sub) : null), ...side);
addEventListener('resize', sky);
document.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => { tab = b.dataset.tab; draft = null; refresh(); }));
waqfa.on('changed', (why) => { if (why === 'full') return void waqfa.home('isFull').then((on) => { document.body.classList.toggle('full', on); fullOn = on; if (tab === 'quran') quran(); }); if (why === 'mute') return void waqfa.home('info').then((i) => { if (info && !i.setup) { info.settings.muted = i.settings.muted; face(); } }); if (why === 'wall' && tab === 'scenes') return; if (why === 'voices') { if (tab === 'scenes' && document.querySelector('.hear')) waqfa.home('info').then((i) => { info = i; if (tab === 'scenes') scenes(); }); return; } if ((!['settings', 'adhkar', 'scenes', 'quran', 'owed'].includes(tab) || why === 'update') && info && !info.setup && !$('ask').open) refresh(); });
waqfa.on('ask', (a) => (a.startsWith('tab:') ? (tab = a.slice(4), draft = null, tab === 'shield' ? (tab = 'settings', part = 'shield', refresh()) : tab === 'kahf' ? (tab = 'quran', readKahf()) : tab === 'week' ? (tab = 'stats', stWeek = 1, refresh()) : refresh()) : a === 'reminders' ? (tab = 'settings', part = 'remind', draft = null, refresh()) : a === 'pause' ? askPause() : ask(L.t('quitT'), L.t('quitL'), L.t('quit'), (p) => waqfa.home('quit', p))));

const kind = (e) => (e?.status === 'prayed' ? e.place || 'prayed' : e?.status || 'none');
function marks(date, name) {
  const cur = kind(log[date]?.prayers[name]);
  return el('div', { className: 'marks' }, ...Object.entries(MARK).map(([s, t]) => { const b = el('button', { onclick: async () => { change = ''; await waqfa.home('mark', date, name, cur === s ? null : s); refresh(); } }, ...(s === 'mosque' || s === 'home' ? [Widgets.icon(s)] : []), t); b.dataset.s = s; b.setAttribute('aria-pressed', cur === s); b.setAttribute('aria-label', `${NAME[name]}: ${L.kind[s]}`); return b; }));
}
function note(date, name) { const e = log[date]?.prayers[name]; if (!e) return ''; return [kind(e) === 'prayed' ? L.t('whereQ') : '', e.snoozes ? L.t('extra', { n: e.snoozes }) : '', e.password ? L.t('openedPw') : ''].filter(Boolean).join(L.code === 'ar' ? '، ' : ', '); }
function row(date, p) { return el('div', { className: 'row' }, el('b', {}, NAME[p]), el('small', { className: 'soft' }, note(date, p)), marks(date, p)); }
let fullOn = false; // the window fills the screen, for reading
let change = ''; // the prayer whose answer is being changed
// Today is an arcade of five arches, one for each prayer. An arch fills in when its prayer is recorded.
function arch(p) {
  const t = info.times[p], later = t.ms > info.now, k = kind(log[info.today]?.prayers[p]), set = !later && k !== 'none' && k !== 'prayed' && change !== p, now = info.current?.name === p && !later, icon = set ? Widgets.mark(k, L) : null, n = set || later ? '' : note(info.today, p);
  const n1 = el('li', { className: `arch${later ? ' later' : ''}${now ? ' now' : ''}${set ? ' set ' + k : ''}` }, el('h2', {}, NAME[p]), el('time', {}, t.at),
    set ? el('div', { className: 'got' }, icon, el('b', {}, L.kind[k]), el('button', { className: 'link', 'aria-label': `${L.t('change')}: ${NAME[p]}`, onclick: () => { change = p; today(); } }, L.t('change'))) : later ? null : marks(info.today, p), n ? el('small', {}, n) : null);
  n1.dataset.p = p; return n1;
}
function today() {
  const d = new Date(info.now), paused = info.pausedUntil > info.now, s = info.settings, on = s.breakEnabled && !paused;
  const walk = el('section', { className: 'walk' }, el('h3', {}, L.t('walkT')), el('p', {}, paused ? L.t('pausedUntil', { t: L.date(info.pausedUntil, { weekday: 'long', hour: '2-digit', minute: '2-digit', hour12: false }) }) : info.focus.on ? L.t('fWalkL', { at: clock(info.focus.on.until) }) : info.held ? (info.heldBy ? L.t('walkWait', { a: info.heldBy }) : L.t('walkSoon')) : s.breakEnabled ? L.t('walkL', { n: Math.max(0, info.every - info.work) }) : L.t('workOff')),
    el('div', { className: 'meter' }, el('i', { style: `width:${on ? Math.min(100, (info.work / info.every) * 100) : 0}%` })),
    el('div', { className: 'acts' }, el('button', { onclick: askPause }, L.t(paused ? 'changePause' : 'pause')), info.held ? el('button', { id: 'breakNow', onclick: () => waqfa.home('breakNow') }, L.t('breakNow')) : el('button', { onclick: () => waqfa.home('preview') }, L.t('preview'))));
  $('view').replaceChildren(el('div', { className: 'hero' }, el('div', {}, el('p', {}, L.date(d, { weekday: 'long', day: 'numeric', month: 'long' })), el('p', {}, hijri(d, { day: 'numeric', month: 'long', year: 'numeric' })), el('h1', {}, untilNext()), info.fast.line ? el('p', { className: 'f-line1' }, info.fast.line) : null),
    el('aside', { className: 'panel' }, walk, info.fast.ramadan || info.fast.why || info.fast.today ? el('section', { className: 'w-fasting' }, el('h3', {}, info.fast.ramadan ? L.t('dToday', { d: L.days.ramadan }) : info.fast.why ? L.t('fToday', { d: L.fast[info.fast.why] }) : L.t('faT')), fastBtns(info.today, info.fast.ramadan, info.fast.today)) : null, ...Widgets.build({ ...info.panel, dated: true }, L, info.now))), el('ul', { className: 'arcade' }, ...P.map(arch)));
}
const clock = (t) => { const d = new Date(t); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; }, dur = (m) => L.dur(Math.floor(m / 60), m % 60);
let dset = null;
function adhkarLine(d) { const a = log[d]?.adhkar; return a ? [a.morning && L.t('dMorning'), a.evening && L.t('dEvening'), a.after && L.t('dAfterN', { n: a.after })].filter(Boolean).join(L.code === 'ar' ? '، ' : ', ') : ''; }
async function adhkar() {
  dset ??= info.now < info.times.asr.ms && info.now >= info.times.fajr.ms ? 'morning' : 'evening';
  const all = await waqfa.home('adhkar'), box = el('div', { id: 'dbox' }), done = log[info.today]?.adhkar || {};
  const book = dset !== 'after', brief = book && localStorage.short === '1', list = brief ? Adhkar.short(all[dset]) : all[dset], id = `${info.today} ${dset} ${brief}`;
  // The place is kept for the day, so the reader can stop and come back.
  const mark = (localStorage.place || '').split('|'), keep = book ? { at: mark[0] === id ? JSON.parse(mark[1]) : [0, 0], save: (at) => { localStorage.place = `${id}|${JSON.stringify(at)}`; } } : null;
  const begin = () => Adhkar.run(box, list, L, async () => { if (dset !== 'after') await waqfa.home('adhkarDone', dset); box.replaceChildren(el('div', {}, el('h2', {}, L.t('dDone')), el('p', { className: 'soft' }, L.t('dDoneL')), el('button', { style: 'margin-top:14px', onclick: () => { if (keep) keep.at = [0, 0]; begin(); } }, L.t('dAgain')))); }, keep);
  if (tab !== 'adhkar') return;
  $('view').replaceChildren(head(L.t('adhkar'), book ? L.t(brief ? 'dShortL' : 'dBook', { n: list.length }) : ''), el('div', { className: 'sets' }, ...[['morning', 'dMorning'], ['evening', 'dEvening'], ['after', 'dAfter']].map(([k, t]) => { const b = el('button', { onclick: () => { dset = k; refresh(); } }, L.t(t) + (done[k] === true ? ' ✓' : '')); b.setAttribute('aria-pressed', k === dset); return b; }), book ? el('label', { className: 'opt brief' }, el('input', { type: 'checkbox', role: 'switch', className: 'switch', id: 'brief', checked: brief, onchange: (e) => { localStorage.short = e.target.checked ? '1' : ''; refresh(); } }), el('span', {}, L.t('dShort'))) : null), box);
  begin();
}
let live = [], place = 'desk'; const thumbs = () => { live.forEach((x) => x.stop()); live = []; };
// One gallery, two homes for it: the Windows desktop, and the app with its lock screen.
function scenes() {
  thumbs(); const desk = place === 'desk', s = info.settings, w = info.wall, cur = desk ? s.wallScene : s.scene, shown = desk ? w.name : info.lockScene, auto = cur === 'auto', t = ms(), rtl = L.dir === 'rtl', night = !Sky.state(info.now, t).day;
  const again = async () => { info = await waqfa.home('info'); scenes(); };
  const wall = async (p) => { await waqfa.home('wall', p); await again(); }, use = async (n) => (desk ? wall({ wall: true, wallScene: n }) : (await waqfa.home('scene', n), again()));
  const picture = (n, big) => { if (Scenes.WALLS.includes(n)) { const src = n === 'own' ? info.own : `photos/${big ? '' : 'small/'}${n}.jpg`; return src ? [el('img', { src, alt: '' })] : []; } const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), cv = el('canvas'), k = big ? 2 : 1, o = { w: 320 * k, h: 180 * k, horizon: 0.7, area: [0.62, 0.86], rtl, r: 14 * k, stars: 40 * k, frame: true }, a = Scenes.attach(cv, 10); a.update(n, Sky.paint(svg, info.now, t, o), o); live.push(a); return [svg, cv]; };
  const cards = (desk ? Scenes.WALLS : [...Scenes.WALLS.filter((n) => n !== 'own' || info.own), ...Scenes.NAMES]).map((n) => {
    const on = cur === n && (!desk || s.wall), kids = picture(n);
    const pickOwn = async () => { if (await waqfa.home('ownPhoto')) await again(); };
    if (n === 'own' && !info.own) { const f = el('figure', {}, el('button', { className: 'view add', onclick: pickOwn }, L.t('ownAdd'))); f.dataset.s = n; return f; }
    const f = el('figure', { className: on ? 'on' : '', title: L.t('s_' + n) }, el('button', { className: 'view', 'aria-label': `${L.t(on ? 'playIt' : desk ? 'wallUse' : 'useIt', { s: L.t('s_' + n) })}${on ? '' : ': ' + L.t('s_' + n)}`, onclick: () => (on ? waqfa.home('play', n) : use(n)) }, ...kids, el('span', { className: 'do' }, L.t(on ? 'play' : 'useIt')), el('b', {}, L.t('s_' + n))), on && n === 'own' ? el('button', { className: 'swap', onclick: pickOwn }, L.t('ownChange')) : null);
    f.dataset.s = n; return f; });
  const press = (text, on, fn, id) => { const b = el('button', { onclick: fn }, text); b.setAttribute('aria-pressed', on); if (id) b.id = id; return b; };
  const flip = (k, text) => el('label', { className: 'opt' }, el('input', { type: 'checkbox', role: 'switch', className: 'switch', checked: s[k], id: k, onchange: (e) => wall({ [k]: e.target.checked }) }), el('span', {}, L.t(text)));
  const least = s.dhikr ? s.remindEvery : 0, pickOne = (k, text, list, at = s[k]) => el('label', { className: 'opt' }, el('span', {}, L.t(text)), el('select', { id: k, onchange: (e) => wall({ [k]: k === 'wallGap' ? +e.target.value : e.target.value }) }, ...list.map(([v, t]) => el('option', { value: v, selected: v === at }, t))));
  const say = desk && w.failed ? L.t('wallFail') : desk && !s.wall ? L.t('wallOffL') : L.t(desk ? (auto ? 'wallAutoL' : cur === 'mix' ? 'wallMixL' : 'wallL') : auto ? 'sceneAutoL' : 'sceneL', { s: L.t('s_' + shown) });
  const options = [el('p', { className: 'soft' }, say), el('div', { className: 'sets' }, press(L.t('sceneAuto'), auto && (!desk || s.wall), () => use(auto && (!desk || s.wall) ? shown : 'auto'), 'auto'), desk ? press(L.t('wallMix'), cur === 'mix' && s.wall, () => use(cur === 'mix' && s.wall ? shown : 'mix'), 'mix') : ''),
    desk ? el('div', { className: 'opts' }, flip('wall', 'wallOn'), ...(s.wall ? [flip('wallMotion', 'wallMotion'), flip('wallSound', 'wallSound'), flip('wallWords', 'wallWords')] : [])) : null,
    desk && s.wall ? el('div', { className: 'opts wg' }, el('span', {}, L.t('widgets')), el('div', { className: 'checks' }, ...[['wallPanel', 'wgPanel'], ['wallMonth', 'wgMonth'], ['wallAzkar', 'wgAzkar'], ['wallDays', 'wgDays'], ['wallClock', 'wgClock']].map(([k, t]) => el('label', {}, el('input', { type: 'checkbox', checked: s[k], id: k, onchange: (e) => wall({ [k]: e.target.checked }) }), el('span', {}, L.t(t)))))) : null,
    desk && s.wall && s.wallSound ? el('div', { className: 'opts hear' }, pickOne('wallPlay', 'hear', [['voice', L.t('hearVoice')], ['nature', L.t('hearNature')], ['both', L.t('hearBoth')]]), s.wallPlay === 'nature' ? null : pickOne('wallGap', 'gap', [...new Set([least, 2, 5, 10, 15, 30, 60])].filter((n) => n && n >= least).sort((a, b) => a - b).map((n) => [n, L.dur(0, n)]), Math.max(s.wallGap, least)), s.wallPlay === 'nature' ? null : el('span', { className: 'soft' }, L.t(info.voices.ready ? 'reciters' : info.voices.failed ? 'voicesFail' : 'voicesLoad'))) : null,
  ].filter(Boolean);
  $('view').replaceChildren(head(L.t('scenes'), '', el('div', { className: 'seg' }, press(L.t('placeDesk'), desk, () => { place = 'desk'; scenes(); }, 'placeDesk'), press(L.t('placeApp'), !desk, () => { place = 'app'; scenes(); }, 'placeApp'))),
    el('div', { className: 'shown' }, el('div', { className: 'big' }, ...picture(shown, true), el('p', {}, el('b', {}, L.t('s_' + shown)), el('button', { onclick: () => waqfa.home('play', shown) }, L.t('play')))), el('div', { className: 'side' }, ...options)), el('div', { className: 'gallery' }, ...cards));
}
let stTable = false;
let stWeek = -1; // weeks back, or -1 for the month
const stSeg = () => el('span', { className: 'seg' }, ...[['stMonth', -1], ['stWeek', 0]].map(([t, n]) => { const b = el('button', { id: t, onclick: () => { stWeek = n; stats(); } }, L.t(t)); b.setAttribute('aria-pressed', (stWeek < 0) === (n < 0)); return b; }));
async function stats() {
  if (stWeek >= 0) return week();
  const t = new Date(info.now); month ??= new Date(t.getFullYear(), t.getMonth(), 1); const r = await waqfa.home('stats', key(month).slice(0, 7)); if (tab !== 'stats' || !r) return;
  const m = r.months.at(-1), n = m.total, K = ['mosque', 'home', 'prayed', 'madeup', 'missed', 'none'], use = K.filter((k) => k !== 'prayed' || n.prayed), done = n.mosque + n.home + n.prayed + n.madeup, placed = n.mosque + n.home, go = (k) => () => { month = new Date(month.getFullYear(), month.getMonth() + k, 1); stats(); };
  const seg = (x, w, tip, tall) => { const i = el('i', { className: x }); i.style[tall ? 'height' : 'width'] = `${w}%`; i.dataset.tip = tip; return i; }, name = (ym) => L.date(new Date(+ym.slice(0, 4), +ym.slice(5) - 1, 1), { month: 'short' }), most = Math.max(1, ...r.months.map((x) => x.due));
  const bars = el('div', { className: 'hbars' }, ...P.map((p) => { const b = m.by[p], due = K.reduce((a, k) => a + b[k], 0); return el('div', { className: 'hbar' }, el('span', {}, NAME[p]), el('div', { className: 'track' }, ...use.filter((k) => b[k]).map((k) => seg(k, (b[k] / due) * 100, `${NAME[p]}, ${L.kind[k]}: ${b[k]}`))), el('b', {}, `${due - b.missed - b.none}/${due}`)); }));
  const cols = el('div', { className: 'cols' }, ...r.months.map((x) => el('button', { className: 'col', 'aria-pressed': x === m, 'aria-label': `${name(x.month)}: ${L.t('stHead', { a: x.due - x.total.missed - x.total.none, b: x.due })}`, onclick: () => { month = new Date(+x.month.slice(0, 4), +x.month.slice(5) - 1, 1); stats(); } }, el('b', {}, x.due ? String(x.due - x.total.missed - x.total.none) : ''), el('div', { className: 'stack', style: `height:${(x.due / most) * 100}%` }, ...[...K].reverse().filter((k) => x.total[k]).map((k) => seg(k, (x.total[k] / x.due) * 100, `${name(x.month)}, ${L.kind[k]}: ${x.total[k]}`, true))), el('span', {}, name(x.month)))));
  const table = el('table', {}, el('thead', {}, el('tr', {}, el('th', {}, L.t('prayer')), ...use.map((k) => el('th', {}, L.kind[k])))), el('tbody', {}, ...[...P.map((p) => [NAME[p], m.by[p]]), [L.t('stTotal'), n]].map(([x, b]) => el('tr', {}, el('th', {}, x), ...use.map((k) => el('td', {}, String(b[k])))))));
  const fact = (v, x) => el('p', {}, el('b', {}, String(v)), x), later = key(month).slice(0, 7) >= info.today.slice(0, 7), nextB = el('button', { onclick: go(1), 'aria-label': L.t('nextM'), disabled: later }, L.dir === 'rtl' ? '‹' : '›');
  $('view').replaceChildren(el('div', { className: 'st' },
    el('div', { className: 'calhead' }, el('div', {}, el('h1', {}, L.date(month, { month: 'long', year: 'numeric' })), el('p', { className: 'soft' }, m.due ? L.t('stHead', { a: done, b: m.due }) : L.t('stEmpty'))), stSeg(), el('button', { onclick: go(-1), 'aria-label': L.t('prevM') }, L.dir === 'rtl' ? '›' : '‹'), nextB),
    el('div', { className: 'whole' }, ...use.filter((k) => n[k]).map((k) => seg(k, (n[k] / m.due) * 100, `${L.kind[k]}: ${n[k]}`))), el('div', { className: 'nums' }, ...use.map((k) => el('div', { className: k }, el('b', {}, String(n[k])), el('span', {}, el('i', { className: k }), L.kind[k])))),
    el('section', {}, el('header', {}, el('h2', {}, L.t('stBy')), el('button', { className: 'link', id: 'stTable', onclick: () => { stTable = !stTable; stats(); } }, L.t(stTable ? 'stChart' : 'stTable'))), stTable ? table : bars, placed ? el('p', { className: 'soft' }, L.t('stMosqueOf', { n: Math.round((n.mosque / placed) * 100) })) : null),
    el('section', {}, el('header', {}, el('h2', {}, L.t('stSix'))), cols),
    el('div', { className: 'facts' }, fact(r.streak, L.t('stStreak')), fact(m.walks, L.t('stWalks')), fact(m.adhkar, L.t('stAdhkar'))), el('div', { id: 'tip', hidden: true })));
}
// One small label follows the pointer over any mark that carries a value.
addEventListener('mousemove', (e) => { const t = $('tip'), x = e.target.dataset?.tip; if (!t) return; t.hidden = !x; if (x) { t.textContent = x; t.style.left = `${Math.min(innerWidth - t.offsetWidth - 8, e.clientX + 14)}px`; t.style.top = `${e.clientY - 38}px`; } });
function calendar() {
  const t = new Date(info.now); month ??= new Date(t.getFullYear(), t.getMonth(), 1); day ??= info.today;
  const n = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate(), lead = (month.getDay() + 6) % 7, go = (k) => () => { month = new Date(month.getFullYear(), month.getMonth() + k, 1); calendar(); };
  const last = new Date(month.getFullYear(), month.getMonth(), n), h1 = hijri(month, { month: 'long' }), h2 = hijri(last, { month: 'long', year: 'numeric' });
  const cells = Array.from({ length: n }, (_, i) => { const d = new Date(month.getFullYear(), month.getMonth(), i + 1), k = key(d), l = log[k];
    const b = el('button', { className: 'day' + (k === info.today ? ' today' : ''), disabled: k > info.today, onclick: () => { day = k; calendar(); } }, el('b', {}, String(i + 1)), el('small', { title: hijri(d, { day: 'numeric', month: 'long', year: 'numeric' }) }, hijri(d, { day: 'numeric' })), el('div', { className: 'dots' }, ...(k > info.today ? [] : P.map((p) => el('i', { className: kind(l?.prayers[p]), title: `${NAME[p]}: ${L.kind[kind(l?.prayers[p])]}` })))));
    if (d.getDate() === 1) b.style.gridColumnStart = lead + 1; b.setAttribute('aria-pressed', k === day); return b; });
  const sel = new Date(day + 'T12:00'), br = log[day]?.breaks, open = P.filter((p) => day < info.today || info.times[p].ms <= info.now);
  $('view').replaceChildren(el('div', { className: 'split' }, el('div', {},
    el('div', { className: 'calhead' }, el('div', {}, el('h1', {}, L.date(month, { month: 'long', year: 'numeric' })), el('p', { className: 'soft' }, h2.startsWith(h1) ? h2 : L.t('range', { a: h1, b: h2 }))), el('button', { onclick: go(-1), 'aria-label': L.t('prevM') }, L.dir === 'rtl' ? '›' : '‹'), el('button', { onclick: go(1), 'aria-label': L.t('nextM') }, L.dir === 'rtl' ? '‹' : '›')),
    el('div', { className: 'grid', style: `--weeks:${Math.ceil((lead + n) / 7)}` }, ...[1, 2, 3, 4, 5, 6, 7].map((x) => el('span', {}, L.date(new Date(2024, 0, x), { weekday: 'short' }))), ...cells),
    el('div', { className: 'key soft' }, ...[...Object.entries(MARK), ['none', L.notMarked]].map(([c, x]) => el('span', {}, el('span', { className: 'dots' }, el('i', { className: c })), x)))),
    el('aside', { className: 'detail' }, el('h2', {}, L.date(sel, { weekday: 'long', day: 'numeric', month: 'long' })), el('p', { className: 'soft' }, br && br.taken + br.skipped ? L.t('breaks', { a: br.taken, b: br.skipped }) : L.t('noBreaks')), adhkarLine(day) ? el('p', { className: 'soft' }, L.t('dDay', { t: adhkarLine(day) })) : null, log[day]?.quran ? el('p', { className: 'soft' }, L.t('qDay', { n: log[day].quran })) : null, log[day]?.fast ? el('p', { className: 'soft' }, `${L.t('faT')}: ${L.t({ ramadan: 'faKept', missed: 'faNot', sunnah: 'faSunnah', makeup: 'faMakeup' }[log[day].fast])}`) : null, log[day]?.focus ? el('p', { className: 'soft' }, L.t('fDay', { t: dur(log[day].focus) })) : null,
      ...open.map((p) => row(day, p)), open.some((p) => !log[day]?.prayers[p]?.status) ? el('div', { className: 'rest' }, el('span', { className: 'soft' }, L.t('restAt')), ...['mosque', 'home'].map((k) => el('button', { className: 'link', onclick: async () => { await waqfa.home('markAll', day, k); refresh(); } }, L.kind[k]))) : null)));
}
function settings() {
  draft ??= structuredClone(info.settings); const s = draft;
  const bar = el('div', { id: 'bar', hidden: true }, el('span', { role: 'status' }, L.t('unsaved')), el('button', { onclick: () => { draft = null; settings(); } }, L.t('discard')), el('button', { className: 'main', id: 'save', onclick: save }, L.t('save')));
  const touch = () => { bar.hidden = JSON.stringify(s) === JSON.stringify(info.settings); };
  const f = (text, input) => el(['step', 'seg'].includes(input.className) ? 'div' : 'label', { className: 'f' }, el('span', {}, text), (input.className === 'step' && input.querySelector('input').setAttribute('aria-label', text), input));
  const step = (o, k, min, max, unit, by = 1) => { const i = el('input', { type: 'number', min, max, value: o[k], onchange: () => put(+i.value) }), put = (v) => { o[k] = Math.min(max, Math.max(min, Math.round(v) || 0)); i.value = o[k]; touch(); }, b = (t, d, n) => el('button', { type: 'button', 'aria-label': L.t(n), onclick: (e) => { e.preventDefault(); put(o[k] + d); } }, t);
    return el('span', { className: 'step' }, b('−', -by, 'less'), i, el('span', {}, unit), b('+', by, 'plus')); };
  const min = L.t('uMin'), num = (k, lo, hi, unit = min, by = 1) => step(s, k, lo, hi, unit, by);
  const chk = (o, k) => el('input', { type: 'checkbox', role: 'switch', className: 'switch', checked: o[k], onchange: (e) => { o[k] = e.target.checked; touch(); } });
  const coord = (k, m) => el('input', { type: 'number', min: -m, max: m, step: 'any', value: s[k], onchange: (e) => { s[k] = +e.target.value; touch(); } });
  const sel = (k, list) => el('select', { onchange: (e) => { s[k] = e.target.value; touch(); if (k === 'city') settings(); } }, ...list.map((x) => el('option', { value: x, selected: x === s[k] }, x === 'Custom' ? L.t('custom') : x === 'Turkey' ? 'Diyanet' : L.city[x] || x.replace(/([a-z])([A-Z])/g, '$1 $2'))));
  const fixed = el('div'), drawFixed = () => fixed.replaceChildren(...s.fixedLocks.map((x, i) => el('div', { className: 'fixed' }, ...[['time', 'time'], ['label', 'text']].map(([k, type]) => el('input', { type, value: x[k], placeholder: L.t('reason'), 'aria-label': L.t(k === 'time' ? 'time' : 'reason'), onchange: (e) => { x[k] = e.target.value; touch(); } })), step(x, 'minutes', 1, 60, min), el('button', { onclick: () => { s.fixedLocks.splice(i, 1); drawFixed(); touch(); } }, L.t('remove')))));
  drawFixed();
  const file = s.soundFile ? s.soundFile.split(/[\\/]/).pop() : L.t('chime');
  const parts = {
    general: ['sGeneral', () => [f(L.t('language'), langSelect(() => { s.language = L.code; settings(); sky(); })), f(L.t('theme'), looks()), f(L.t('startup'), chk(s, 'startWithWindows')),
      el('div', { className: 'f' }, el('span', {}, L.t('password')), el('button', { onclick: changePw }, L.t('changePw'))),
      f(L.t('weekly'), chk(s, 'weekly')),
      el('div', { className: 'f' }, el('span', {}, L.t('bk'), el('br'), el('small', { className: 'soft', id: 'bkMsg' }, L.t('bkL'))), el('span', { className: 'bk' }, el('button', { id: 'bkSave', onclick: async () => { const r = await waqfa.home('backup'); if (r) $('bkMsg').textContent = r.ok ? L.t('bkDone', { f: r.file }) : L.t('bkFail'); } }, L.t('bkSave')), el('button', { id: 'bkRestore', onclick: restore }, L.t('bkRestore')))),
      el('div', { className: 'f' }, el('span', {}, L.t('version', { v: info.version }), el('br'), el('small', { className: 'soft' }, info.update.status === 'idle' ? '' : L.t(`upd${info.update.status[0].toUpperCase()}${info.update.status.slice(1)}`, { v: info.update.version }))), ['off', 'checking', 'downloading', 'ready'].includes(info.update.status) ? null : el('button', { onclick: () => waqfa.home('update') }, L.t('updCheck')))]],
    remind: ['sSound', () => [f(L.t('dhikrOn'), chk(s, 'dhikr')), f(L.t('remindEvery'), num('remindEvery', 15, 240, min, 15)), f(L.t('remindSound'), el('select', { id: 'remindWith', onchange: (e) => { s.remindSound = e.target.value !== 'none'; if (s.remindSound) s.remindVoice = e.target.value === 'voice'; touch(); } }, ...[['voice', 'rsVoice'], ['bell', 'rsBell'], ['none', 'rsNone']].map(([k, t]) => el('option', { value: k, selected: k === (!s.remindSound ? 'none' : s.remindVoice ? 'voice' : 'bell') }, L.t(t))))), f(L.t('sound'), chk(s, 'sound')), f(L.t('calm'), el('select', { id: 'calmMinutes', onchange: (e) => { s.calmMinutes = +e.target.value; touch(); } }, ...[0, 1, 2, 3, 5].map((n) => el('option', { value: n, selected: n === s.calmMinutes }, n ? L.dur(0, n) : L.t('rsNone'))))), f(L.t('sceneSound'), chk(s, 'sceneSound')),
      el('div', { className: 'f' }, el('span', {}, L.t('adhan'), el('bdi', { className: 'soft' }, file)), el('span', {}, el('button', { onclick: async () => { info.settings.soundFile = s.soundFile = await waqfa.home('sound'); settings(); } }, L.t('choose')), ' ', s.soundFile ? el('button', { onclick: () => { s.soundFile = ''; settings(); } }, L.t('useChime')) : null)),
      f(L.t('volume'), el('input', { type: 'range', min: 0, max: 100, step: 5, value: s.volume, onchange: (e) => { s.volume = +e.target.value; Sounds.play('remind', s.volume); touch(); } })),
      el('div', { className: 'fx' }, el('button', { onclick: async () => { const r = await waqfa.home('remind'); $('whyNot').textContent = r ? L.t(r.by ? 'hiddenBy' : 'hiddenFull', { a: r.by }) : ''; } }, L.t('showOne')), el('span', { id: 'whyNot', className: 'soft', role: 'status' }))]],
    times: ['sTimes', () => [f(L.t('cityL'), sel('city', [...info.cities, 'Custom'])), ...(s.city === 'Custom' ? [f(L.t('lat'), coord('lat', 65)), f(L.t('lon'), coord('lon', 180))] : []), f(L.t('method'), sel('method', info.methods)), f(L.t('hanafi'), chk(s, 'hanafiAsr')), f(L.t('friday'), chk(s, 'fridayPrayer')), ...(s.fridayPrayer ? [f(L.t('travel'), num('fridayTravel', 0, 60, min, 5))] : []),
      el('details', {}, el('summary', {}, L.t('fine')), ...P.map((p) => f(L.t('adjust', { p: NAME[p] }), step(s.offsets, p, -30, 30, min))), f(L.t('hijri'), num('hijriOffset', -2, 2, L.t('uDay'))))]],
    lock: ['sLock', () => [el('div', { className: 'f' }, el('span', {}, L.t('lockAt')), el('div', { className: 'checks' }, ...P.map((p) => { const c = chk(s.lockPrayers, p); c.className = ''; return el('label', {}, c, el('span', {}, NAME[p])); }))),
      f(L.t('calls'), chk(s, 'waitForCalls')), f(L.t('dOffer'), chk(s, 'adhkarAfter')), f(L.t('warn'), num('warnMinutes', 0, 60, min, 5)), f(L.t('pray'), num('prayMinutes', 1, 60)), ...(s.fridayPrayer ? [f(L.t('fridayMin'), num('fridayMinutes', 5, 120, min, 5))] : []), f(L.t('snooze'), num('snoozeMinutes', 1, 30)), f(L.t('max'), num('maxSnoozes', 0, 5, L.t('uTimes'))), f(L.t('delay'), num('passwordDelaySeconds', 0, 60, L.t('uSec'), 5)),
      el('div', { className: 'fx' }, el('button', { onclick: () => waqfa.home('preview') }, L.t('preview')))]],
    worship: ['sWorship', () => [f(L.t('ramMode'), chk(s, 'ramadanMode')), f(L.t('fastRemind'), chk(s, 'fastRemind')), f(L.t('kahfOn'), chk(s, 'kahf')), f(L.t('qAfter'), num('quranEvery', 0, 10, L.t('uPages')))]],
    shield: ['sShield', () => [shieldBox()]],
    blur: ['sBlur', () => blurRows(s, { f, chk, touch, redraw: settings })],
    care: ['sCare', () => [f(L.t('careEyes'), chk(s, 'eyes')), f(L.t('careWater'), chk(s, 'water')), f(L.t('careStretch'), chk(s, 'stretch')), f(L.t('careEvery'), num('careEvery', 15, 120, min, 5)), el('div', { className: 'fx soft' }, L.t('careL'))]],
    breaks: ['sBreak', () => [f(L.t('breakOn'), chk(s, 'breakEnabled')), f(L.t('every'), num('breakEvery', 15, 480, min, 15)), f(L.t('length'), num('breakMinutes', 1, 60)), el('div', { className: 'fx' }, el('p', {}, L.t('fixed')), fixed, el('button', { onclick: () => { s.fixedLocks.push({ time: '15:00', label: L.t('walk'), minutes: 10 }); drawFixed(); touch(); } }, L.t('addTime')))]],
  };
  const wasOpen = $('view').querySelector('details')?.open && part === 'times';
  $('view').replaceChildren(head(L.t('settings')), el('div', { className: 'set' }, el('menu', {}, ...Object.entries(parts).map(([k, [t]]) => { const b = el('button', { onclick: () => { part = k; settings(); } }, L.t(t)); if (k === part) b.setAttribute('aria-current', 'true'); return b; })), el('section', { 'aria-label': L.t(parts[part][0]) }, ...parts[part][1]())), bar);
  if (wasOpen) $('view').querySelector('details').open = true;
  touch();
}
function save() {
  ask(L.t('save'), L.t('saveL'), L.t('saveB'), async (p) => { const ok = await waqfa.home('settings', p, draft); if (ok) { info = await waqfa.home('info'); draft = null; settings(); sky(); const b = $('bar'); b.replaceChildren(el('span', { role: 'status' }, L.t('saved'))); b.style.padding = '14px 24px'; b.hidden = false; setTimeout(() => { if (b.isConnected) b.hidden = true; }, 2500); } return ok; });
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
async function restore() {
  const r = await waqfa.home('backupPick'); if (!r) return; if (!r.ok) return void ($('bkMsg').textContent = L.t('bkBad'));
  ask(L.t('bkRestore'), L.t('bkAsk', { d: r.saved ? L.date(r.saved, { day: 'numeric', month: 'long', year: 'numeric' }) : '?', n: r.days }), L.t('bkYes'), async (p) => { const ok = await waqfa.home('backupUse', p); if (ok) { draft = null; await refresh(); if ($('bkMsg')) $('bkMsg').textContent = L.t('bkBack'); } return ok; });
}
function changePw() { const n = el('input', { type: 'password', autocomplete: 'off' }); ask(L.t('changePw'), L.t('min4'), L.t('change'), (p) => waqfa.home('password', p, n.value), el('label', {}, L.t('newPw'), n)); }
function setup() {
  document.body.className = 'setup'; $('nav').hidden = true;
  const a = el('input', { type: 'password' }), b = el('input', { type: 'password' }), c = el('select', {}, ...info.cities.map((x) => el('option', { selected: x === info.settings.city, value: x }, L.city[x] || x))), m = el('p', { role: 'alert' });
  $('view').replaceChildren(el('form', { className: 'form', onsubmit: async (e) => { e.preventDefault();
    if (a.value.length < 4) return (m.textContent = L.t('min4')); if (a.value !== b.value) return (m.textContent = L.t('differ'));
    const code = await waqfa.home('setup', { password: a.value, city: c.value });
    $('view').replaceChildren(el('div', { className: 'form' }, el('h1', {}, L.t('codeT')), el('p', { style: 'margin-top:12px' }, L.t('codeL')), el('p', { className: 'code' }, code), el('button', { className: 'main', onclick: refresh }, L.t('wrote'))));
  } }, el('h1', {}, L.t('setupT')), el('p', { style: 'margin-top:12px' }, L.t('setupL')), el('label', {}, L.t('language'), langSelect(setup)), el('label', {}, L.t('cityL'), c), el('label', {}, L.t('password'), a), el('label', {}, L.t('repeat'), b), m, el('button', { className: 'main' }, L.t('start'))));
  sky();
}
const first = () => refresh().catch((e) => { console.error('first page', e); setTimeout(first, 1000); }); // never leaves the window empty
first(); setInterval(() => { if (['today', 'focus'].includes(tab) && info && !info.setup && !$('ask').open) refresh(); }, 20000);
