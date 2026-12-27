'use strict';
// The page about the time on the phone: apps, hours, sites, limits. The numbers come from src/core/usage.js.
const Use = { kind: 'day', back: 0, all: false, r: null, sites: false, open: new Set() };
const span1 = (ms) => { const m = Math.round(ms / 60000); return ms > 0 && m < 1 ? L.t('usUnder') : L.dur(Math.floor(m / 60), m % 60); };
const icon1 = (id) => { const i = el('img', { src: `icon/${id}`, alt: '', loading: 'lazy' }); i.onerror = () => i.replaceWith(el('span', { className: 'noicon' }, (Use.r?.names[id] || id)[0].toUpperCase())); return i; };
const label1 = (d) => L.date(new Date(d + 'T12:00'), { weekday: 'short', day: 'numeric', month: 'short' });
const grey = () => el('details', { className: 'soft grey' }, el('summary', {}, L.t('usGrey')), el('p', {}, L.t('usGreyL')), act(L.t('usAbout'), () => waqfa.home('allow', 'about')));

async function usage() {
  const r = await waqfa.home('usage', Use.kind, Use.back); if (tab !== 'usage' || !r || (r.locked && $('usPw'))) return; if (r.locked) return void gate(); Use.r = r; Use.lock = r.lock; Phone.cover(!!r.lock); const top = backHead(L.t('usage'), L.t('usSub'));
  if (!r.allowed) return void $('view').replaceChildren(top, el('section', { className: 'card' }, el('h2', {}, L.t('usOnT')), el('p', {}, L.t('usOnL')), act(L.t('usOn'), () => waqfa.home('allow', 'usage'), 'main wide', 'usage'), grey()));
  const seg = el('span', { className: 'seg', id: 'usKind' }, ...['day', 'week', 'month'].map((k) => { const b = el('button', { onclick: () => { Use.kind = k; Use.back = 0; Use.all = false; usage(); } }, L.t(`us_${k}`)); b.dataset.k = k; b.setAttribute('aria-pressed', Use.kind === k); return b; }));
  const from = r.dates[0], to = r.dates.at(-1), when = Use.kind === 'day' ? (!Use.back ? L.t('today') : label1(to)) : `${L.date(new Date(from + 'T12:00'), { day: 'numeric', month: 'short' })} – ${L.date(new Date(to + 'T12:00'), { day: 'numeric', month: 'short' })}`;
  const move = (n, k, off) => { const b = el('button', { className: 'round', 'aria-label': L.t(k), disabled: off, onclick: () => { Use.back += n; Use.all = false; usage(); } }, ico(n > 0 ? 'back' : 'go')); return b; };
  const nav = el('div', { className: 'us-nav' }, move(1, 'usBefore', !r.first || from <= r.first), el('b', {}, when), move(-1, 'usAfter', !Use.back));
  const mean = Use.kind === 'day' || !r.held ? r.ms : r.ms / r.held, limit = info.settings.usageTotal * 60000, over = Use.kind === 'day' && limit && r.ms > limit;
  const big = el('section', { className: 'card us-top' }, el('p', { className: `us-big${over ? ' over' : ''}` }, span1(mean)), el('p', { className: 'soft' }, [L.t(Use.kind === 'day' ? 'usOpens' : 'usMean', { n: r.opens, t: span1(r.ms) }), r.change == null ? '' : L.t(r.change > 0 ? 'usMore' : 'usLess', { n: Math.abs(r.change) })].filter(Boolean).join(' · ')), chart(r));
  const rows = r.apps.filter((x) => x.ms >= 5000 || x.opens > 2), some = Use.all ? rows : rows.slice(0, 7), most = Math.max(1, rows[0]?.ms || 0);
  const app = (x) => { const lim = info.settings.usageLimits[x.id], b = el('button', { className: 'us-app', onclick: () => one(x.id) }, icon1(x.id), el('span', { className: 'us-n' }, el('b', {}, r.names[x.id] || x.id), el('small', {}, `${L.t('usOpened', { n: x.opens })}${lim ? ` · ${L.t('usLimitIs', { t: span1(lim * 60000) })}` : ''}`), el('i', { className: Use.kind === 'day' && lim && x.ms > lim * 60000 ? 'over' : '', style: `width:${Math.max(1.5, (x.ms / most) * 100)}%` })), el('span', { className: 'us-t' }, span1(x.ms))); b.dataset.app = x.id; return b; };
  $('view').replaceChildren(top, seg, nav, r.ms ? big : el('p', { className: 'soft us-none' }, L.t('usNone')), rows.length ? el('section', {}, el('h2', {}, L.t('usApps')), el('div', { className: 'us-list' }, ...some.map(app)), rows.length > 7 ? act(L.t(Use.all ? 'usFewer' : 'usAll', { n: rows.length }), () => { Use.all = !Use.all; usage(); }, 'link') : null) : '', sites1(r), wishes(), guard1(r), el('p', { className: 'soft us-foot' }, L.t('usStay')), act(L.t('usForget'), () => { const d = sheet1(L.t('usForget'), el('p', {}, L.t('usForgetL')), el('menu', {}, act(L.t('usForgetB'), async () => { await waqfa.home('usageForget'); d.close(); Use.back = 0; usage(); }, 'main'))); }, 'link'));
}
// ---- the password of this page ----
const secret = (text, id, fresh1) => el('label', {}, text, el('input', { type: 'password', id, autocomplete: fresh1 ? 'new-password' : 'off' }));
function gate() {
  const i = secret(L.t('password'), 'usPw'), m = el('p', { role: 'alert' }), f = el('form', { className: 'card us-gate', onsubmit: async (e) => { e.preventDefault(); if (await waqfa.home('usageOpen', $('usPw').value)) { Use.lock = true; f.remove(); usage(); } else { m.textContent = L.t('usPwNo'); $('usPw').value = ''; $('usPw').focus(); } } }, ico('lock'), el('h2', {}, L.t('usPwAsk')), i, m, el('button', { className: 'main wide' }, L.t('usPwOpen')), el('p', { className: 'soft' }, L.t('usPwLost')));
  Use.r = null; $('view').replaceChildren(backHead(L.t('usage'), L.t('usSub')), f);
}
function guard1(r) {
  return el('section', { className: 'card us-lock' }, el('h2', {}, L.t(r.lock ? 'usPwIs' : 'usPwT')), el('p', {}, L.t('usPwL')), el('div', { className: 'btns' }, act(L.t(r.lock ? 'changePw' : 'usPwSet'), lock1, r.lock ? '' : 'wide', r.lock ? null : 'lock'), r.lock ? act(L.t('usPwOff'), async () => { await waqfa.home('usageUnlock'); usage(); }) : null));
}
function lock1() {
  const m = el('p', { role: 'alert' }), f = el('form', { onsubmit: async (e) => { e.preventDefault(); const a = $('usNew').value; if (a.length < 4) return (m.textContent = L.t('min4')); if (a !== $('usNew2').value) return (m.textContent = L.t('differ')); const code = await waqfa.home('usageLock', a); if (!code) return d.close();
    Use.lock = true; usage(); f.replaceChildren(el('h3', {}, L.t('codeT')), el('p', {}, L.t('usPwCode')), el('p', { className: 'code' }, code), el('menu', {}, el('button', { type: 'button', className: 'main', onclick: () => d.close() }, L.t('wrote')))); } }, el('p', {}, L.t('usPwL')), secret(L.t('password'), 'usNew', true), secret(L.t('repeat'), 'usNew2', true), m, el('menu', {}, el('button', { className: 'main' }, L.t('usPwSet'))));
  const d = sheet1(L.t('usPwT'), f); $('usNew').focus();
}
// Shut again as soon as the page is left, and nothing of it stays on the screen or in the list of open apps.
function leave1() { if (!Use.lock) return; Use.lock = false; Use.r = null; waqfa.home('usageShut'); Phone.cover(false); }
waqfa.on('pause', () => { if (tab !== 'usage' || !Use.lock) return; document.querySelectorAll('dialog[open]').forEach((d) => { if (!d.querySelector('.code')) d.close(); }); /* the recovery code stays until it is written down */ gate(); });
// A day by its hours, longer spans by their days.
function chart(r) {
  const day = Use.kind === 'day', v = day ? r.hours : r.dates.map((d) => r.each[d] || 0), top = day ? 3600000 : Math.max(3600000, ...v), mark = (i) => (day ? (i % 6 === 0 ? String(i).padStart(2, '0') : '') : r.dates.length <= 7 ? L.date(new Date(r.dates[i] + 'T12:00'), { weekday: 'short' }) : i % 7 === 1 ? L.date(new Date(r.dates[i] + 'T12:00'), { day: 'numeric' }) : '');
  const words = v.map((ms, i) => (ms ? `${day ? `${String(i).padStart(2, '0')}:00` : label1(r.dates[i])} ${span1(ms)}` : '')).filter(Boolean).join(', ');
  return el('div', { className: `us-chart${v.length > 7 ? ' many' : ''}`, dir: 'ltr', role: 'img', 'aria-label': words }, ...v.map((ms, i) => { const b = el(day ? 'span' : 'button', { className: 'us-c', title: `${span1(ms)}`, ...(day ? {} : { onclick: () => { Use.kind = 'day'; Use.back = r.ago[i]; Use.all = false; usage(); } }) }, el('span', { className: 'us-b' }, el('i', { style: `height:${ms ? Math.max(3, Math.min(100, (ms / top) * 100)) : 0}%` })), el('small', {}, mark(i))); return b; }));
}
function sites1(r) {
  if (!r.sitesOn) return el('section', { className: 'card' }, el('h2', {}, L.t('usSites')), el('p', {}, L.t('usSitesL')), act(L.t('usSitesOn'), () => { const d = sheet1(L.t('usSites'), el('p', {}, L.t('usSitesHow')), grey(), el('menu', {}, act(L.t('usOn'), () => { d.close(); waqfa.home('allow', 'sites'); }, 'main'))); }, 'wide'));
  const list = Use.sites ? r.sites : r.sites.slice(0, 5); return el('section', {}, el('h2', {}, L.t('usSites')), r.sites.length ? el('div', { className: 'us-list' }, ...list.map((x) => { const d = el('details', { className: 'us-site' }, el('summary', {}, el('span', { className: 'us-n' }, el('b', { dir: 'ltr' }, x.id), el('small', {}, L.t('usVisits', { n: x.opens }))), el('span', { className: 'us-t' }, span1(x.ms))), ...(x.pages.length ? x.pages.map(([p, ms]) => el('p', {}, el('span', { dir: 'ltr' }, nice(p)), el('span', {}, span1(ms)))) : [el('p', { className: 'soft' }, L.t('usNoPages'))])); d.dataset.site = x.id; d.open = Use.open.has(x.id); d.ontoggle = () => (d.open ? Use.open.add(x.id) : Use.open.delete(x.id)); return d; })) : el('p', { className: 'soft' }, L.t('usNoSites')), r.sites.length > 5 ? act(L.t(Use.sites ? 'usFewer' : 'usAllS', { n: r.sites.length }), () => { Use.sites = !Use.sites; usage(); }, 'link') : null);
}
const nice = (p) => { try { return decodeURIComponent(p); } catch { return p; } };
const minutes1 = (v, list, fn, id) => el('select', { id, onchange: (e) => fn(+e.target.value) }, ...[...new Set([...list, v])].sort((a, b) => a - b).map((n) => el('option', { value: n, selected: n === v }, n ? L.dur(Math.floor(n / 60), n % 60) : L.t('usNo'))));
function wishes() {
  const s = info.settings, f = (t, sub, input) => el('label', { className: 'f' }, el('span', {}, t, sub ? el('small', { className: 'soft' }, sub) : null), input), save = (p) => put(p).then(() => tab === 'usage' && usage());
  return el('section', { className: 'set1' }, el('h2', {}, L.t('usWarn')), f(L.t('usWarnOn'), L.t('usWarnL'), el('input', { type: 'checkbox', role: 'switch', className: 'switch', id: 's_usageWarn', checked: s.usageWarn, onchange: (e) => save({ usageWarn: e.target.checked }) })),
    ...(s.usageWarn ? [f(L.t('usNudge'), L.t('usNudgeL'), minutes1(s.usageNudge, [0, 10, 15, 20, 30, 45, 60], (v) => save({ usageNudge: v }), 's_usageNudge')), f(L.t('usTotal'), '', minutes1(s.usageTotal, [0, 60, 90, 120, 180, 240, 300, 360], (v) => save({ usageTotal: v }), 's_usageTotal')), el('p', { className: 'soft' }, L.t('usEach'))] : []));
}
// One app: its last two weeks and its limit.
async function one(id) {
  const days = await waqfa.home('usageApp', id), most = Math.max(1, ...days.map((x) => x.ms)), s = info.settings, held = days.filter((x) => x.ms), mean = held.reduce((n, x) => n + x.ms, 0) / (held.length || 1), name = Use.r.names[id] || id;
  const d = sheet1(name, el('div', { className: 'us-one' }, icon1(id), el('p', {}, el('b', {}, span1(days.at(-1).ms)), el('small', { className: 'soft' }, L.t('usOne', { n: days.at(-1).opens, t: span1(mean) })))),
    el('div', { className: 'us-chart many', dir: 'ltr', role: 'img', 'aria-label': held.map((x) => `${label1(x.date)} ${span1(x.ms)}`).join(', ') }, ...days.map((x, i) => el('span', { className: 'us-c', title: `${label1(x.date)}: ${span1(x.ms)}` }, el('span', { className: 'us-b' }, el('i', { style: `height:${x.ms ? Math.max(3, (x.ms / most) * 100) : 0}%` })), el('small', {}, i % 3 === 1 ? L.date(new Date(x.date + 'T12:00'), { day: 'numeric' }) : '')))),
    el('label', { className: 'f' }, el('span', {}, L.t('usLimit'), el('small', { className: 'soft' }, L.t(s.usageWarn ? 'usLimitL' : 'usLimitOff'))), minutes1(s.usageLimits[id] || 0, [0, 15, 30, 45, 60, 90, 120, 180], async (v) => { const l = { ...s.usageLimits }; if (v) l[id] = v; else delete l[id]; await put({ usageLimits: l }); usage(); }, 'usLimit')));
  return d;
}
