'use strict';
// Settings, "Blur images": the switch, how strict it is, and how to add the extension. The choices go through the bar for saving, with the password.
function blurRows(s, { f, chk, touch, redraw }) {
  const small = (text) => el('small', { className: 'soft' }, text), two = (a, b) => el('span', {}, L.t(a), el('br'), small(L.t(b)));
  const pick = (id, now, list, set) => el('span', { className: 'seg', role: 'group', 'aria-label': id }, ...list.map(([v, t]) => { const b = el('button', { id: `bl_${v}`, onclick: () => { set(v); redraw(); } }, L.t(t)); b.setAttribute('aria-pressed', v === now); return b; }));
  const row = (a, b, input) => el('label', { className: 'f' }, two(a, b), input), sw = chk(s, 'blur'), was = sw.onchange; sw.id = 'blur'; sw.onchange = (e) => { was(e); redraw(); };
  const list = el('small', { className: 'soft', id: 'blSeen', role: 'status' });
  const look = async () => { const v = await waqfa.home('blur'); if (!list.isConnected || !v) return; list.replaceChildren(...(v.browsers.length ? v.browsers.map((b) => el('span', {}, L.t(b.broken ? 'blBroken' : b.n ? 'blSeen' : 'blIdle', { b: b.name, n: b.n, h: b.hid, ms: b.each, p: b.share }))) : [L.t('blNone')])); setTimeout(look, 5000); }; setTimeout(look);
  return [f(L.t('blOn'), sw), ...(s.blur ? [
    el('div', { className: 'f' }, el('span', {}, L.t('blHow'), el('br'), small(L.t(`blL_${s.blurLevel}`))), pick(L.t('blHow'), s.blurLevel, ['light', 'normal', 'strict'].map((k) => [k, `bl_${k}`]), (v) => { s.blurLevel = v; })),
    el('div', { className: 'f' }, el('span', {}, L.t('blLook')), pick(L.t('blLook'), s.blurHide ? 'gone' : 'soft', [['soft', 'blBlur'], ['gone', 'blHide']], (v) => { s.blurHide = v === 'gone'; })),
    row('blCover', 'blCoverL', chk(s, 'blurCover')), row('blVideo', 'blVideoL', chk(s, 'blurVideo')),
    row('blSkip', 'blSkipL', el('input', { type: 'text', id: 'blSkip', dir: 'ltr', placeholder: 'example.com, github.com', value: s.blurSkip, onchange: (e) => { s.blurSkip = e.target.value; touch(); } })),
    el('div', { className: 'f' }, el('span', {}, L.t('blBr'), el('br'), list)),
  ] : []), blurAdd(), el('p', { className: 'fx soft' }, L.t('blOff'))];
}
// How to add the extension. The page about adult sites shows it too.
function blurAdd() {
  const copy = (what) => el('button', { onclick: async (e) => { const b = e.target; if (await waqfa.home('blurCopy', what)) { b.textContent = L.t('blCopied'); setTimeout(() => { b.textContent = L.t('blCopy'); }, 1500); } } }, L.t('blCopy')), code = (t) => el('code', { dir: 'ltr' }, t);
  const where = code(''); waqfa.home('blur').then((v) => { if (v) where.textContent = v.folder; });
  return el('details', { className: 'bl-add' }, el('summary', {}, L.t('blAdd')), el('ol', {}, el('li', {}, L.t('bl1'), el('span', {}, 'Chrome, Brave ', code('chrome://extensions'), copy('chrome')), el('span', {}, 'Edge ', code('edge://extensions'), copy('edge'))), el('li', {}, L.t('bl2')), el('li', {}, L.t('bl3'), el('span', {}, where, copy('folder')))));
}
