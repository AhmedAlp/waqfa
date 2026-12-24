'use strict';
const $ = (id) => document.getElementById(id), P = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
let L = I18N.lang('en'), NAME = L.p, MARK = L.mark;
const ROWS = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];
function setLang(c) { L = I18N.lang(c); NAME = L.p; MARK = L.mark; document.documentElement.lang = c; document.documentElement.dir = L.dir; document.querySelectorAll('[data-tab]').forEach((b) => (b.textContent = L.t(b.dataset.tab))); $('askNo').textContent = L.t('cancel'); $('askL').textContent = L.t('password'); }
let info, log = {}, draft = null, part = 'general', tab = 'today', month = null, day = null;
const el = (tag, props = {}, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(props)) k in n ? (n[k] = v) : n.setAttribute(k, v); n.append(...kids.filter((x) => x != null)); return n; };
const pad = (n) => String(n).padStart(2, '0'), key = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hijri = (d, o) => { const x = new Date(d); x.setDate(x.getDate() + info.settings.hijriOffset); return L.hijri(x, o); };
const langSelect = (after) => el('select', { onchange: async (e) => { await waqfa.home('language', e.target.value); setLang(e.target.value); info.lang = info.settings.language = e.target.value; after(); } }, ...Object.entries(I18N.S).map(([c, x]) => el('option', { value: c, selected: c === L.code }, x.name)));

async function refresh() {
  info = await waqfa.home('info');
  setLang(info.lang);
  if (info.setup) return setup();
  log = await waqfa.home('log'); render();
}
function render() {
  $('nav').hidden = false; document.body.className = tab;
  document.querySelectorAll('[data-tab]').forEach((b) => (b.dataset.tab === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
  face(); if (tab !== 'today') $('hero').replaceChildren();
  const u = $('update'), up = info.update; u.hidden = up.status !== 'ready';
  if (!u.hidden) { u.children[0].textContent = L.t('updBar', { v: up.version }); u.children[1].textContent = L.t('updReady', { v: up.version }); u.children[1].onclick = () => waqfa.home('update'); }
  if (tab !== 'scenes') thumbs(); ({ today, calendar, stats, adhkar, scenes, settings })[tab](); sky();
}
function face() { const b = $('mute'), m = info.settings.muted, t = L.t(m ? 'unmute' : 'mute'); b.setAttribute('aria-pressed', m); b.setAttribute('aria-label', t); b.title = info.muteKey ? `${t} (${info.muteKey})` : t; b.lastChild.textContent = m ? L.t('mutedT') : ''; }
$('mute').onclick = async () => { info.settings.muted = await waqfa.home('mute'); face(); };
const ms = () => Object.fromEntries(Object.entries(info.times).map(([k, v]) => [k, v.ms ?? v]));
function sky() {
  if (!info) return; const { width: w, height: h } = $('top').getBoundingClientRect(), t = ms(), rtl = L.dir === 'rtl', full = tab === 'today' && !info.setup;
  $('scene').hidden = !full;
  if (info.setup) return void Sky.paint($('sky'), info.now, t, { w, h, horizon: 0.72, area: [0.2, 0.8], rtl, r: 46, stars: 90 });
  if (!full) return void Sky.paint($('sky'), info.now, t, { w, h, horizon: 1.4, area: [2, 3], rtl, r: 1, stars: 30 });
  // The timetable is the sun's path: each prayer stands where it falls in the day.
  const edge = Math.max(32, (w - 1056) / 2) / w, from = t.fajr - 30 * 60000, to = t.isha + 30 * 60000, at = (x) => edge + (1 - 2 * edge) * ((x - from) / (to - from));
  const p = Sky.paint($('sky'), info.now, t, { w, h, horizon: 0.74, area: info.now >= t.sunrise && info.now <= t.maghrib ? [at(t.sunrise), at(t.maghrib)] : [0.6, 0.9], rtl, r: 24, stars: 90, path: info.now >= t.sunrise && info.now <= t.maghrib });
  layer.update(info.scene, p, { w, h, horizon: 0.74, rtl });
  document.querySelectorAll('.stop').forEach((n) => { const p = at(t[n.dataset.p]) * w; n.style.left = `${(rtl ? w - p : p) - $('hero').offsetLeft}px`; });
}
const layer = Scenes.attach($('scene'));
addEventListener('resize', sky);
document.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => { tab = b.dataset.tab; draft = null; refresh(); }));
waqfa.on('changed', (why) => { if (why === 'mute') return void waqfa.home('info').then((i) => { if (info && !i.setup) { info.settings.muted = i.settings.muted; face(); } }); if (why === 'wall' && tab === 'scenes') return; if (why === 'voices') { if (tab === 'scenes' && document.querySelector('.hear')) waqfa.home('info').then((i) => { info = i; if (tab === 'scenes') scenes(); }); return; } if ((!['settings', 'adhkar', 'scenes'].includes(tab) || why === 'update') && info && !info.setup && !$('ask').open) refresh(); });
waqfa.on('ask', (a) => (a === 'reminders' ? (tab = 'settings', part = 'remind', draft = null, refresh()) : a === 'pause' ? askPause() : ask(L.t('quitT'), L.t('quitL'), L.t('quit'), (p) => waqfa.home('quit', p))));

const kind = (e) => (e?.status === 'prayed' ? e.place || 'prayed' : e?.status || 'none');
function marks(date, name) {
  const cur = kind(log[date]?.prayers[name]);
  return el('div', { className: 'marks' }, ...Object.entries(MARK).map(([s, t]) => { const b = el('button', { onclick: async () => { await waqfa.home('mark', date, name, cur === s ? null : s); refresh(); } }, ...(s === 'mosque' || s === 'home' ? [Widgets.icon(s)] : []), t); b.dataset.s = s; b.setAttribute('aria-pressed', cur === s); b.setAttribute('aria-label', `${NAME[name]}: ${L.kind[s]}`); return b; }));
}
function note(date, name) { const e = log[date]?.prayers[name]; if (!e) return ''; return [kind(e) === 'prayed' ? L.t('whereQ') : '', e.snoozes ? L.t('extra', { n: e.snoozes }) : '', e.password ? L.t('openedPw') : ''].filter(Boolean).join(L.code === 'ar' ? '، ' : ', '); }
function row(date, p, later) {
  const n = note(date, p);
  return el('div', { className: 'row' + (later ? ' later' : '') }, el('b', {}, NAME[p]), el('small', { className: 'soft' }, n), later ? el('span', {}, info.times[p].at) : marks(date, p));
}
function today() {
  const m = Math.max(0, Math.ceil((info.next.start - info.now) / 60000)), left = L.dur(Math.floor(m / 60), m % 60), d = new Date(info.now), paused = info.pausedUntil > info.now, s = info.settings;
  $('hero').replaceChildren(el('h1', {}, L.t('inTime', { p: info.next.title, t: left })), el('p', {}, L.date(d, { weekday: 'long', day: 'numeric', month: 'long' }), el('br'), hijri(d, { day: 'numeric', month: 'long', year: 'numeric' })),
    ...P.map((p) => { const n = el('div', { className: `stop${info.times[p].ms <= info.now ? ' past' : ''}${info.next.name === p && info.times[p].ms > info.now ? ' next' : ''}` }, el('b', {}, NAME[p]), info.times[p].at); n.dataset.p = p; return n; }));
  $('view').replaceChildren(el('div', { className: 'split' },
    el('div', {}, ...P.map((p) => row(info.today, p, info.times[p].ms > info.now))),
    el('aside', {}, el('h2', {}, L.t('walkT')), el('p', { className: 'soft' }, paused ? L.t('pausedUntil', { t: L.date(info.pausedUntil, { weekday: 'long', hour: '2-digit', minute: '2-digit', hour12: false }) }) : s.breakEnabled ? L.t('walkL', { n: Math.max(0, s.breakEvery - info.work) }) : L.t('workOff')),
      el('div', { className: 'meter' }, el('i', { style: `width:${paused || !s.breakEnabled ? 0 : Math.min(100, (info.work / s.breakEvery) * 100)}%` })),
      el('div', { className: 'acts' }, el('button', { onclick: () => waqfa.home('preview') }, L.t('preview')), el('button', { onclick: askPause }, L.t(paused ? 'changePause' : 'pause'))))));
}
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
  $('view').replaceChildren(el('div', { className: 'sets' }, ...[['morning', 'dMorning'], ['evening', 'dEvening'], ['after', 'dAfter']].map(([k, t]) => { const b = el('button', { onclick: () => { dset = k; refresh(); } }, L.t(t) + (done[k] === true ? ' ✓' : '')); b.setAttribute('aria-pressed', k === dset); return b; }), book ? el('label', { className: 'opt brief' }, el('input', { type: 'checkbox', role: 'switch', className: 'switch', id: 'brief', checked: brief, onchange: (e) => { localStorage.short = e.target.checked ? '1' : ''; refresh(); } }), el('span', {}, L.t('dShort'))) : null), ...(book ? [el('p', { className: 'soft src' }, L.t(brief ? 'dShortL' : 'dBook', { n: list.length }))] : []), box);
  begin();
}
let live = [], place = 'desk'; const thumbs = () => { live.forEach((x) => x.stop()); live = []; };
// One gallery, two homes for it: the Windows desktop, and the app with its lock screen.
function scenes() {
  thumbs(); const desk = place === 'desk', s = info.settings, w = info.wall, cur = desk ? s.wallScene : s.scene, shown = desk ? w.name : info.lockScene, auto = cur === 'auto', t = ms(), rtl = L.dir === 'rtl', night = !Sky.state(info.now, t).day;
  const again = async () => { info = await waqfa.home('info'); scenes(); };
  const wall = async (p) => { await waqfa.home('wall', p); await again(); }, use = async (n) => (desk ? wall({ wall: true, wallScene: n }) : (await waqfa.home('scene', n), again()));
  const cards = (desk ? Scenes.WALLS : [...Scenes.WALLS.filter((n) => n !== 'own' || info.own), ...Scenes.NAMES]).map((n) => {
    const on = cur === n && (!desk || s.wall), kids = []; if (Scenes.WALLS.includes(n)) { if (n !== 'own') kids.push(el('img', { src: `photos/small/${n}.jpg`, alt: '' })); else if (info.own) kids.push(el('img', { src: info.own, alt: '' })); } else { const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), cv = el('canvas'); kids.push(svg, cv); const o = { w: 320, h: 180, horizon: 0.7, area: [0.62, 0.86], rtl, r: 14, stars: 40, frame: true }, a = Scenes.attach(cv, 10); a.update(n, Sky.paint(svg, info.now, t, o), o); live.push(a); }
    const pickOwn = async () => { if (await waqfa.home('ownPhoto')) await again(); };
    if (n === 'own' && !info.own) { const f = el('figure', {}, el('button', { className: 'view add', onclick: pickOwn }, L.t('ownAdd'))); f.dataset.s = n; return f; }
    const f = el('figure', { className: on ? 'on' : '', title: L.t('s_' + n) }, el('button', { className: 'view', 'aria-label': `${L.t(on ? 'playIt' : desk ? 'wallUse' : 'useIt', { s: L.t('s_' + n) })}${on ? '' : ': ' + L.t('s_' + n)}`, onclick: () => (on ? waqfa.home('play', n) : use(n)) }, ...kids, el('span', { className: 'do' }, L.t(on ? 'play' : 'useIt')), el('b', {}, L.t('s_' + n))), on && n === 'own' ? el('button', { className: 'swap', onclick: pickOwn }, L.t('ownChange')) : null);
    f.dataset.s = n; return f; });
  const press = (text, on, fn, id) => { const b = el('button', { onclick: fn }, text); b.setAttribute('aria-pressed', on); if (id) b.id = id; return b; };
  const flip = (k, text) => el('label', { className: 'opt' }, el('input', { type: 'checkbox', role: 'switch', className: 'switch', checked: s[k], id: k, onchange: (e) => wall({ [k]: e.target.checked }) }), el('span', {}, L.t(text)));
  const pickOne = (k, text, list) => el('label', { className: 'opt' }, el('span', {}, L.t(text)), el('select', { id: k, onchange: (e) => wall({ [k]: k === 'wallGap' ? +e.target.value : e.target.value }) }, ...list.map(([v, t]) => el('option', { value: v, selected: v === s[k] }, t))));
  $('view').replaceChildren(...[el('div', { className: 'bar' }, el('div', { className: 'sets' }, press(L.t('placeDesk'), desk, () => { place = 'desk'; scenes(); }, 'placeDesk'), press(L.t('placeApp'), !desk, () => { place = 'app'; scenes(); }, 'placeApp')), el('div', { className: 'sets' }, press(L.t('sceneAuto'), auto && (!desk || s.wall), () => use(auto && (!desk || s.wall) ? shown : 'auto'), 'auto'), desk ? press(L.t('wallMix'), cur === 'mix' && s.wall, () => use(cur === 'mix' && s.wall ? shown : 'mix'), 'mix') : '')),
    el('div', { className: 'sline' }, el('p', { className: 'soft' }, desk && w.failed ? L.t('wallFail') : desk && !s.wall ? L.t('wallOffL') : L.t(desk ? (auto ? 'wallAutoL' : cur === 'mix' ? 'wallMixL' : 'wallL') : auto ? 'sceneAutoL' : 'sceneL', { s: L.t('s_' + shown) }))),
    desk ? el('div', { className: 'opts' }, flip('wall', 'wallOn'), ...(s.wall ? [flip('wallMotion', 'wallMotion'), flip('wallSound', 'wallSound'), flip('wallWords', 'wallWords')] : [])) : null,
    desk && s.wall ? el('div', { className: 'opts wg' }, el('span', {}, L.t('widgets')), el('div', { className: 'checks' }, ...[['wallPanel', 'wgPanel'], ['wallMonth', 'wgMonth'], ['wallAzkar', 'wgAzkar'], ['wallDays', 'wgDays'], ['wallClock', 'wgClock']].map(([k, t]) => el('label', {}, el('input', { type: 'checkbox', checked: s[k], id: k, onchange: (e) => wall({ [k]: e.target.checked }) }), el('span', {}, L.t(t)))))) : null,
    desk && s.wall && s.wallSound ? el('div', { className: 'opts hear' }, pickOne('wallPlay', 'hear', [['voice', L.t('hearVoice')], ['nature', L.t('hearNature')], ['both', L.t('hearBoth')]]), s.wallPlay === 'nature' ? null : pickOne('wallGap', 'gap', [2, 5, 10, 15, 30, 60].map((n) => [n, L.dur(0, n)])), s.wallPlay === 'nature' ? null : el('span', { className: 'soft' }, L.t(info.voices.ready ? 'reciters' : info.voices.failed ? 'voicesFail' : 'voicesLoad'))) : null,
    el('div', { className: 'gallery' }, ...cards)].filter(Boolean));
}
let stTable = false;
async function stats() {
  const t = new Date(info.now); month ??= new Date(t.getFullYear(), t.getMonth(), 1); const r = await waqfa.home('stats', key(month).slice(0, 7)); if (tab !== 'stats' || !r) return;
  const m = r.months.at(-1), n = m.total, K = ['mosque', 'home', 'prayed', 'madeup', 'missed', 'none'], use = K.filter((k) => k !== 'prayed' || n.prayed), done = n.mosque + n.home + n.prayed + n.madeup, placed = n.mosque + n.home, go = (k) => () => { month = new Date(month.getFullYear(), month.getMonth() + k, 1); stats(); };
  const seg = (x, w, tip, tall) => { const i = el('i', { className: x }); i.style[tall ? 'height' : 'width'] = `${w}%`; i.dataset.tip = tip; return i; }, name = (ym) => L.date(new Date(+ym.slice(0, 4), +ym.slice(5) - 1, 1), { month: 'short' }), most = Math.max(1, ...r.months.map((x) => x.due));
  const bars = el('div', { className: 'hbars' }, ...P.map((p) => { const b = m.by[p], due = K.reduce((a, k) => a + b[k], 0); return el('div', { className: 'hbar' }, el('span', {}, NAME[p]), el('div', { className: 'track' }, ...use.filter((k) => b[k]).map((k) => seg(k, (b[k] / due) * 100, `${NAME[p]}, ${L.kind[k]}: ${b[k]}`))), el('b', {}, `${due - b.missed - b.none}/${due}`)); }));
  const cols = el('div', { className: 'cols' }, ...r.months.map((x) => el('button', { className: 'col', 'aria-pressed': x === m, 'aria-label': `${name(x.month)}: ${L.t('stHead', { a: x.due - x.total.missed - x.total.none, b: x.due })}`, onclick: () => { month = new Date(+x.month.slice(0, 4), +x.month.slice(5) - 1, 1); stats(); } }, el('b', {}, x.due ? String(x.due - x.total.missed - x.total.none) : ''), el('div', { className: 'stack', style: `height:${(x.due / most) * 100}%` }, ...[...K].reverse().filter((k) => x.total[k]).map((k) => seg(k, (x.total[k] / x.due) * 100, `${name(x.month)}, ${L.kind[k]}: ${x.total[k]}`, true))), el('span', {}, name(x.month)))));
  const table = el('table', {}, el('thead', {}, el('tr', {}, el('th', {}, L.t('prayer')), ...use.map((k) => el('th', {}, L.kind[k])))), el('tbody', {}, ...[...P.map((p) => [NAME[p], m.by[p]]), [L.t('stTotal'), n]].map(([x, b]) => el('tr', {}, el('th', {}, x), ...use.map((k) => el('td', {}, String(b[k])))))));
  const fact = (v, x) => el('p', {}, el('b', {}, String(v)), x), later = key(month).slice(0, 7) >= info.today.slice(0, 7), nextB = el('button', { onclick: go(1), 'aria-label': L.t('nextM'), disabled: later }, L.dir === 'rtl' ? '‹' : '›');
  $('view').replaceChildren(el('div', { className: 'st' },
    el('div', { className: 'calhead' }, el('div', {}, el('h1', {}, L.date(month, { month: 'long', year: 'numeric' })), el('p', { className: 'soft' }, m.due ? L.t('stHead', { a: done, b: m.due }) : L.t('stEmpty'))), el('button', { onclick: go(-1), 'aria-label': L.t('prevM') }, L.dir === 'rtl' ? '›' : '‹'), nextB),
    el('div', { className: 'nums' }, ...use.map((k) => el('div', { className: k }, el('b', {}, String(n[k])), el('span', {}, el('i', { className: k }), L.kind[k])))),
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
    const b = el('button', { className: 'day' + (k === info.today ? ' today' : ''), disabled: k > info.today, onclick: () => { day = k; calendar(); } }, el('b', {}, String(i + 1)), el('small', {}, hijri(d, { day: 'numeric', month: 'short' })), el('div', { className: 'dots' }, ...(k > info.today ? [] : P.map((p) => el('i', { className: kind(l?.prayers[p]), title: `${NAME[p]}: ${L.kind[kind(l?.prayers[p])]}` })))));
    if (d.getDate() === 1) b.style.gridColumnStart = lead + 1; b.setAttribute('aria-pressed', k === day); return b; });
  const sel = new Date(day + 'T12:00'), br = log[day]?.breaks, open = P.filter((p) => day < info.today || info.times[p].ms <= info.now);
  $('view').replaceChildren(el('div', { className: 'split' }, el('div', {},
    el('div', { className: 'calhead' }, el('div', {}, el('h1', {}, L.date(month, { month: 'long', year: 'numeric' })), el('p', { className: 'soft' }, h2.startsWith(h1) ? h2 : L.t('range', { a: h1, b: h2 }))), el('button', { onclick: go(-1), 'aria-label': L.t('prevM') }, L.dir === 'rtl' ? '›' : '‹'), el('button', { onclick: go(1), 'aria-label': L.t('nextM') }, L.dir === 'rtl' ? '‹' : '›')),
    el('div', { className: 'grid' }, ...[1, 2, 3, 4, 5, 6, 7].map((x) => el('span', {}, L.date(new Date(2024, 0, x), { weekday: 'short' }))), ...cells),
    el('div', { className: 'key soft' }, ...[...Object.entries(MARK), ['none', L.notMarked]].map(([c, x]) => el('span', {}, el('span', { className: 'dots' }, el('i', { className: c })), x)))),
    el('aside', { className: 'detail' }, el('h2', {}, L.date(sel, { weekday: 'long', day: 'numeric', month: 'long' })), el('p', { className: 'soft' }, br && br.taken + br.skipped ? L.t('breaks', { a: br.taken, b: br.skipped }) : L.t('noBreaks')), adhkarLine(day) ? el('p', { className: 'soft' }, L.t('dDay', { t: adhkarLine(day) })) : null,
      ...open.map((p) => row(day, p)), open.some((p) => !log[day]?.prayers[p]?.status) ? el('div', { className: 'rest' }, el('span', { className: 'soft' }, L.t('restAt')), ...['mosque', 'home'].map((k) => el('button', { className: 'link', onclick: async () => { await waqfa.home('markAll', day, k); refresh(); } }, L.kind[k]))) : null)));
}
function settings() {
  draft ??= structuredClone(info.settings); const s = draft;
  const bar = el('div', { id: 'bar', hidden: true }, el('span', { role: 'status' }, L.t('unsaved')), el('button', { onclick: () => { draft = null; settings(); } }, L.t('discard')), el('button', { className: 'main', id: 'save', onclick: save }, L.t('save')));
  const touch = () => { bar.hidden = JSON.stringify(s) === JSON.stringify(info.settings); };
  const f = (text, input) => el(input.className === 'step' ? 'div' : 'label', { className: 'f' }, el('span', {}, text), (input.className === 'step' && input.querySelector('input').setAttribute('aria-label', text), input));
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
    general: ['sGeneral', () => [f(L.t('language'), langSelect(() => { s.language = L.code; settings(); sky(); })), f(L.t('startup'), chk(s, 'startWithWindows')),
      el('div', { className: 'f' }, el('span', {}, L.t('password')), el('button', { onclick: changePw }, L.t('changePw'))),
      el('div', { className: 'f' }, el('span', {}, L.t('version', { v: info.version }), el('br'), el('small', { className: 'soft' }, info.update.status === 'idle' ? '' : L.t(`upd${info.update.status[0].toUpperCase()}${info.update.status.slice(1)}`, { v: info.update.version }))), ['off', 'checking', 'downloading', 'ready'].includes(info.update.status) ? null : el('button', { onclick: () => waqfa.home('update') }, L.t('updCheck')))]],
    remind: ['sSound', () => [f(L.t('dhikrOn'), chk(s, 'dhikr')), f(L.t('remindEvery'), num('remindEvery', 15, 240, min, 15)), f(L.t('remindSound'), el('select', { id: 'remindWith', onchange: (e) => { s.remindSound = e.target.value !== 'none'; if (s.remindSound) s.remindVoice = e.target.value === 'voice'; touch(); } }, ...[['voice', 'rsVoice'], ['bell', 'rsBell'], ['none', 'rsNone']].map(([k, t]) => el('option', { value: k, selected: k === (!s.remindSound ? 'none' : s.remindVoice ? 'voice' : 'bell') }, L.t(t))))), f(L.t('sound'), chk(s, 'sound')), f(L.t('sceneSound'), chk(s, 'sceneSound')),
      el('div', { className: 'f' }, el('span', {}, L.t('adhan'), el('bdi', { className: 'soft' }, file)), el('span', {}, el('button', { onclick: async () => { info.settings.soundFile = s.soundFile = await waqfa.home('sound'); settings(); } }, L.t('choose')), ' ', s.soundFile ? el('button', { onclick: () => { s.soundFile = ''; settings(); } }, L.t('useChime')) : null)),
      f(L.t('volume'), el('input', { type: 'range', min: 0, max: 100, step: 5, value: s.volume, onchange: (e) => { s.volume = +e.target.value; Sounds.play('remind', s.volume); touch(); } })),
      el('div', { className: 'fx' }, el('button', { onclick: () => waqfa.home('remind') }, L.t('showOne')))]],
    times: ['sTimes', () => [f(L.t('cityL'), sel('city', [...info.cities, 'Custom'])), ...(s.city === 'Custom' ? [f(L.t('lat'), coord('lat', 65)), f(L.t('lon'), coord('lon', 180))] : []), f(L.t('method'), sel('method', info.methods)), f(L.t('hanafi'), chk(s, 'hanafiAsr')), f(L.t('friday'), chk(s, 'fridayPrayer')),
      el('details', {}, el('summary', {}, L.t('fine')), ...P.map((p) => f(L.t('adjust', { p: NAME[p] }), step(s.offsets, p, -30, 30, min))), f(L.t('hijri'), num('hijriOffset', -2, 2, L.t('uDay'))))]],
    lock: ['sLock', () => [el('div', { className: 'f' }, el('span', {}, L.t('lockAt')), el('div', { className: 'checks' }, ...P.map((p) => { const c = chk(s.lockPrayers, p); c.className = ''; return el('label', {}, c, el('span', {}, NAME[p])); }))),
      f(L.t('calls'), chk(s, 'waitForCalls')), f(L.t('dOffer'), chk(s, 'adhkarAfter')), f(L.t('warn'), num('warnMinutes', 0, 60, min, 5)), f(L.t('pray'), num('prayMinutes', 1, 60)), ...(s.fridayPrayer ? [f(L.t('fridayMin'), num('fridayMinutes', 5, 120, min, 5))] : []), f(L.t('snooze'), num('snoozeMinutes', 1, 30)), f(L.t('max'), num('maxSnoozes', 0, 5, L.t('uTimes'))), f(L.t('delay'), num('passwordDelaySeconds', 0, 60, L.t('uSec'), 5)),
      el('div', { className: 'fx' }, el('button', { onclick: () => waqfa.home('preview') }, L.t('preview')))]],
    breaks: ['sBreak', () => [f(L.t('breakOn'), chk(s, 'breakEnabled')), f(L.t('every'), num('breakEvery', 15, 480, min, 15)), f(L.t('length'), num('breakMinutes', 1, 60)), el('div', { className: 'fx' }, el('p', {}, L.t('fixed')), fixed, el('button', { onclick: () => { s.fixedLocks.push({ time: '15:00', label: L.t('walk'), minutes: 10 }); drawFixed(); touch(); } }, L.t('addTime')))]],
  };
  const wasOpen = $('view').querySelector('details')?.open && part === 'times';
  $('view').replaceChildren(el('div', { className: 'set' }, el('menu', {}, ...Object.entries(parts).map(([k, [t]]) => { const b = el('button', { onclick: () => { part = k; settings(); } }, L.t(t)); if (k === part) b.setAttribute('aria-current', 'true'); return b; })), el('section', {}, el('h2', {}, L.t(parts[part][0])), ...parts[part][1]())), bar);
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
function changePw() { const n = el('input', { type: 'password', autocomplete: 'off' }); ask(L.t('changePw'), L.t('min4'), L.t('change'), (p) => waqfa.home('password', p, n.value), el('label', {}, L.t('newPw'), n)); }
function setup() {
  document.body.className = 'setup'; $('hero').replaceChildren();
  const a = el('input', { type: 'password' }), b = el('input', { type: 'password' }), c = el('select', {}, ...info.cities.map((x) => el('option', { selected: x === info.settings.city, value: x }, L.city[x] || x))), m = el('p', { role: 'alert' });
  $('view').replaceChildren(el('form', { className: 'form', onsubmit: async (e) => { e.preventDefault();
    if (a.value.length < 4) return (m.textContent = L.t('min4')); if (a.value !== b.value) return (m.textContent = L.t('differ'));
    const code = await waqfa.home('setup', { password: a.value, city: c.value });
    $('view').replaceChildren(el('div', { className: 'form' }, el('h1', {}, L.t('codeT')), el('p', { style: 'margin-top:12px' }, L.t('codeL')), el('p', { className: 'code' }, code), el('button', { className: 'main', onclick: refresh }, L.t('wrote'))));
  } }, el('h1', {}, L.t('setupT')), el('p', { style: 'margin-top:12px' }, L.t('setupL')), el('label', {}, L.t('language'), langSelect(setup)), el('label', {}, L.t('cityL'), c), el('label', {}, L.t('password'), a), el('label', {}, L.t('repeat'), b), m, el('button', { className: 'main' }, L.t('start'))));
  sky();
}
refresh(); setInterval(() => { if (tab === 'today' && info && !info.setup && !$('ask').open) refresh(); }, 20000);
