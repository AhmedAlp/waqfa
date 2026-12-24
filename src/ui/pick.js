'use strict';
// The window where a reciter or a tafsir is chosen: portraits for the reciters, bound volumes for the tafsirs. Uses the helpers of home.js and quran.js.
const Pick = (() => {
  // A reciter without a free portrait is shown with a photo of the mosque he led, or of another mosque.
  const PLACE = { makkah: ['kaaba', 'haram'], madinah: ['nabawi', 'madinah'] }, OTHER = ['inside', 'dome', 'domes', 'golden', 'suleymaniye'], GROUPS = ['', 'makkah', 'madinah', 'egypt', 'mujawwad', 'teach'];
  // Who wrote each tafsir, and the colour of its binding.
  const BOOKS = { 'ar.muyassar': ['التفسير الميسر', 'نخبة من العلماء', '#1c4d3a'], 'ar.jalalayn': ['تفسير الجلالين', 'المحلي والسيوطي', '#5a1f28'], 'ar.waseet': ['التفسير الوسيط', '', '#23406b'], 'ar.baghawi': ['معالم التنزيل', 'البغوي', '#4b3417'], 'ar.qurtubi': ['الجامع لأحكام القرآن', 'القرطبي', '#2b2c4f'], 'ar.qutb': ['في ظلال القرآن', 'سيد قطب', '#17454a'] };
  let box = null, group = '', query = '', sample = null, sounding = '';
  const plain = (x) => x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f\u064b-\u065f'’\-]/g, '').replace(/ı/g, 'i').replace(/[أإآ]/g, 'ا'), press = (b, on) => (b.setAttribute('aria-pressed', on), b);
  const hush = () => { sample?.pause(); sample = null; sounding = ''; box?.querySelectorAll('.pk-hear[aria-pressed=true]').forEach((b) => press(b, false)); };
  // The same verse from everyone: the first after the basmala.
  async function hear(r, b) {
    const was = sounding === r.id; hush(); if (was) return; sounding = r.id; press(b, true); if (Play.on && !Play.held) Play.toggle();
    const v = await verseSound(1, r.id); if (sounding !== r.id) return; if (!v) { hush(); b.title = L.t('qNoSound'); return; }
    const out = new AudioContext({ sampleRate: Pcm.RATE }), data = out.createBuffer(2, v.size, Pcm.RATE), node = out.createBufferSource(); [v.l, v.r].forEach((x, k) => data.copyToChannel(Float32Array.from(x, (y) => y / 32768), k)); node.buffer = data; node.connect(out.destination);
    const mine = (sample = { pause: () => out.close().catch(() => {}) }); node.onended = () => { if (sample === mine) hush(); }; node.start();
  }
  function open(title, body, extra = '') {
    hush(); box?.remove(); box = el('dialog', { className: 'pk', 'aria-label': title }, el('header', { className: 'pk-head' }, el('h2', {}, title), extra, tool('stop', 'close', { id: 'pkShut', onclick: () => box.close() })), body);
    box.onclose = () => { hush(); box.remove(); box = null; player(); }; box.onclick = (e) => { if (e.target === box) box.close(); }; document.body.append(box); box.showModal();
  }
  const picture = (r, i) => (r.photo ? `reciters/${r.photo.file}` : `photos/small/${(PLACE[r.at] || OTHER)[i % (PLACE[r.at] || OTHER).length]}.jpg`);
  function card(r, i) {
    const on = Play.opt('who') === r.id, style = r.style ? L.t(`p_${r.style}`) : L.t('pMurattal'), name = r.name.replace(/[,،].*$/, ''), hearIt = press(el('button', { className: 'pk-hear', 'aria-label': L.t('pHear', { s: r.name }), title: L.t('pHear', { s: r.name }), onclick: (e) => { e.stopPropagation(); hear(r, hearIt); } }, svg(GI.play), svg(GI.pause)), false);
    const go = press(el('button', { className: 'pk-face', onclick: () => { Play.opt('who', r.id); Play.fail = false; box.close(); if (Play.on) Play.say(Play.n); } }, el('img', { src: picture(r, i), alt: '', loading: 'lazy', title: r.photo ? L.t('pPhoto', { by: r.photo.by, lic: r.photo.license }) : '' }), r.photo ? '' : el('span', { className: 'pk-name', lang: 'ar', dir: 'rtl' }, r.ar.replace(/،.*$/, '')), r.photo || r.name !== r.ar ? el('b', {}, name) : '', el('small', {}, r.at ? `${style}${comma()}${L.t(`p_${r.at}`)}` : style)), on);
    return el('div', { className: `pk-card${on ? ' on' : ''}${r.photo ? '' : ' place'}` }, go, hearIt);
  }
  function reciters() {
    group = ''; query = ''; const grid = el('div', { className: 'pk-grid' }), tabs = el('div', { className: 'sets pk-tabs' });
    const draw = () => {
      const q = plain(query.trim()), list = Q.index.reciters.map((r, i) => [r, i]).filter(([r]) => (!group || r.at === group || r.style === group) && (!q || plain(`${r.name} ${r.ar}`).includes(q))); hush();
      grid.replaceChildren(...list.map(([r, i]) => card(r, i)), list.length ? '' : el('p', { className: 'soft' }, L.t('pNone')));
      tabs.replaceChildren(...GROUPS.map((g) => press(el('button', { onclick: () => { group = g; draw(); } }, L.t(g ? `p_${g}` : 'pAll')), g === group)));
    };
    const find = el('input', { type: 'search', id: 'pkFind', placeholder: L.t('pFind'), 'aria-label': L.t('pFind'), oninput: (e) => { query = e.target.value; draw(); } });
    draw(); open(L.t('pWho'), el('div', { className: 'pk-body' }, tabs, grid, Q.index.reciters.some((r) => r.photo) ? el('p', { className: 'soft pk-by' }, L.t('pBy')) : ''), find); box.querySelector('.pk-card.on')?.scrollIntoView({ block: 'center' });
  }
  function tafsirs(now) {
    open(L.t('pTaf'), el('div', { className: 'pk-body' }, el('div', { className: 'pk-books' }, ...Q.index.tafsir.map((t) => {
      const [title, by, colour] = BOOKS[t], k = t.slice(3); return press(el('button', { className: `pk-book${t === now ? ' on' : ''}`, id: `pk_${k}`, onclick: () => { pref('qTaf', t); localStorage.qTafOpen = '1'; box.close(); panel(); } }, el('span', { className: 'pk-cover', style: `--c:${colour};--seal:${Art.picture('sign', 'cream')}`, lang: 'ar', dir: 'rtl', 'aria-hidden': 'true' }, el('b', {}, title), el('i', {}), el('small', {}, by)), el('span', { className: 'pk-about' }, el('b', {}, L.t(`t_${k}`)), el('small', {}, L.t(`td_${k}`)))), t === now);
    }))));
  }
  // What stands in the bar and beside the verse: the choice as it is, which opens the window.
  const reciter = () => { const i = Math.max(0, Q.index.reciters.findIndex((r) => r.id === Play.opt('who'))), r = Q.index.reciters[i]; return el('button', { className: 'pk-now', id: 'qr_who', 'aria-haspopup': 'dialog', 'aria-label': `${L.t('qWho')}: ${r.name}`, onclick: reciters }, el('img', { src: picture(r, i), alt: '' }), el('span', {}, r.name), svg(GI.up)); };
  const tafsir = (id) => el('button', { className: 'pk-now taf-now', id: 'qTafPick', 'aria-haspopup': 'dialog', 'aria-label': `${L.t('qTafPick')}: ${L.t(`t_${id.slice(3)}`)}`, onclick: () => tafsirs(id) }, el('i', { style: `--c:${BOOKS[id][2]}` }), el('span', {}, L.t(`t_${id.slice(3)}`)), svg(GI.down));
  return { reciter, tafsir, reciters, tafsirs, BOOKS };
})();
