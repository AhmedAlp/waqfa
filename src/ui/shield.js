'use strict';
// Settings, "Adult sites": what is blocked on this PC, and the way to switch it off. It works at once, without the bar for saving.
let shWhy = '', shBusy = false;
function shieldBox() {
  const box = el('div', { id: 'shield' }), at = (t) => L.date(t, { hour: '2-digit', minute: '2-digit', hour12: false });
  const load = async () => { const v = await waqfa.home('shield'); if (box.isConnected && v) draw(v); };
  const go = (name, ...a) => async () => { if (shBusy) return; shBusy = true; shWhy = ''; draw(view, true); const r = await waqfa.home(name, ...a); shBusy = false; shWhy = r?.why || ''; if (box.isConnected) load(); };
  let view, timer;
  const btn = (text, onclick, id, main) => el('button', { id, className: main ? 'main' : '', disabled: shBusy, onclick }, L.t(text));
  function draw(v, wait) {
    view = v; clearTimeout(timer); const on = v.stage !== 'off', bad = on && (!v.up || v.old), n = v.wait <= 60 ? L.dur(0, v.wait) : L.dur(Math.floor(v.wait / 60), v.wait % 60);
    const [t, l] = !on ? ['shOffT', 'shOffL'] : !v.up ? ['shGoneT', 'shGoneL'] : v.old ? ['shOldT', 'shOldL'] : ['shOnT', 'shOnL'];
    const acts = !on ? [btn('shOn', () => go('shieldOn', level)(), 'shOn', true)] : bad ? [btn('shFix', go('shieldFix'), 'shFix', true)] : [];
    const level = v.youtube, seg = el('span', { className: 'seg', role: 'group', 'aria-label': 'YouTube' }, ...['strict', 'moderate'].map((k) => { const b = el('button', { id: `sh_${k}`, disabled: shBusy, onclick: () => { if (k === view.youtube) return; if (!on) return draw({ ...view, youtube: k }); if (k === 'strict') return go('shieldOn', k)(); ask(L.t('shEaseT'), L.t('shEaseL'), L.t('change'), async (p) => { const r = await waqfa.home('shieldEase', p); if (r) { shWhy = r.why; load(); } return !!r; }); } }, L.t(`sh_${k}`)); b.setAttribute('aria-pressed', k === v.youtube); return b; }));
    const off = v.stage === 'on' ? [el('span', {}, L.t('shStopL', { t: n })), btn('shStop', () => ask(L.t('shStopT'), L.t('shStopA', { t: n }), L.t('shStop'), async (p) => { const ok = await waqfa.home('shieldAsk', p); if (ok) load(); return ok; }), 'shStop')]
      : v.stage === 'waiting' ? [el('span', {}, L.t('shWaitL', { at: at(v.offAt) })), btn('shKeep', go('shieldKeep'), 'shKeep', true)]
      : [el('span', {}, L.t('shOpenL')), el('span', { className: 'bk' }, btn('shNow', go('shieldOff'), 'shNow'), btn('shKeep', go('shieldKeep'), 'shKeep', true))];
    box.replaceChildren(el('div', { className: `sh-top${on && !bad ? ' on' : bad ? ' bad' : ''}` }, el('h2', {}, L.t(t)), el('p', {}, L.t(l, { n: (Math.floor(v.sites / 5000) * 5000).toLocaleString(L.code === 'tr' ? 'tr' : 'en') })), ...acts, el('p', { id: 'shMsg', role: 'status', className: 'soft' }, wait ? L.t('shAsk') : shWhy ? L.t(`shWhy_${shWhy}`) : '')),
      el('div', { className: 'f' }, el('span', {}, 'YouTube', el('br'), el('small', { className: 'soft' }, L.t(v.youtube === 'strict' ? 'shYtS' : 'shYtM'))), seg),
      ...(on ? [el('div', { className: 'f' }, ...off), el('p', { className: 'fx' }, L.t('shPage')), blurAdd()] : []), el('p', { className: 'fx soft' }, L.t('shNote')));
    if (v.stage === 'waiting') timer = setTimeout(() => { if (box.isConnected) load(); }, 15000);
  }
  setTimeout(load); return box;
}
