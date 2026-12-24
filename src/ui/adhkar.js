'use strict';
// One dhikr at a time. Tap the ring, or press Space, until it is full; the next one follows.
// A long passage comes in parts, and each tap on the ring turns to its next part.
(function (root) {
  const WHO = { ar: { Muslim: 'مسلم', Bukhari: 'البخاري', 'Abu Dawud': 'أبو داود', Tirmidhi: 'الترمذي', "Al-Ma'thurat": 'المأثورات' }, tr: { Muslim: 'Müslim', Bukhari: 'Buhârî', 'Abu Dawud': 'Ebû Dâvûd', Tirmidhi: 'Tirmizî', "Al-Ma'thurat": "Me'sûrât" } };
  const mk = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  // The book's short version leaves out the longer passages. A number says how many parts of an item it keeps.
  const short = (list) => list.filter((d) => d.short).map((d) => (typeof d.short === 'number' ? { ...d, parts: d.parts.slice(0, d.short) } : d));
  // keep: { at: [item, taps], save([item, taps]) } continues where the reader stopped.
  function run(box, list, L, done, keep) {
    let [i, n] = keep?.at || [0, 0], busy = false; if (!list[i]) i = n = 0;
    const text = mk('p', 'd-ar'), tl = mk('p', 'd-en'), ref = mk('p', 'd-ref'), tap = mk('button', 'd-tap'), num = mk('b'), of = mk('small'), place = mk('p', 'd-place'), next = mk('button', 'd-next', L.t('dNext')), back = mk('button', 'd-next d-back', L.t('dBack'));
    text.lang = 'ar'; text.dir = 'rtl'; tap.append(num, of);
    const wrap = mk('div', 'dhikr'), words = mk('div', 'd-words'), side = mk('div', 'd-side'), turn = mk('div', 'd-turn'); words.append(place, text, tl, ref); turn.append(back, next); side.append(tap, turn); wrap.append(words, side); box.replaceChildren(wrap);
    const parts = (d) => d.parts || [d], total = (d) => (parts(d).length > 1 ? parts(d).length : d.count);
    const draw = () => {
      const d = list[i], many = parts(d).length > 1, p = parts(d)[many ? Math.min(n, parts(d).length - 1) : 0], shown = many ? Math.min(n + 1, total(d)) : n;
      text.textContent = p.ar; text.className = 'd-ar' + (p.ar.length > 210 ? ' long' : ''); tl.textContent = L.code === 'ar' ? '' : p[L.code]; ref.textContent = d.quran ? L.t('quranRef', { ref: L.code === 'ar' ? d.refAr : d.ref }) : d.ref.split(', ').map((r) => WHO[L.code]?.[r] || r).join(L.code === 'ar' ? '، ' : ', ');
      num.textContent = shown; of.textContent = L.t(many ? 'dPart' : 'dOf', { n: total(d) }); place.textContent = L.t('dPlace', { a: i + 1, b: list.length }) + (d.rabita ? ` · ${L.t('dRabita')}` : ''); tap.style.setProperty('--p', shown / total(d)); tap.setAttribute('aria-label', `${shown} / ${total(d)}`); back.disabled = !i && !n; keep?.save([i, n]);
    };
    const step = () => { busy = false; i++; n = 0; if (i >= list.length) { keep?.save([0, 0]); return done(); } draw(); };
    tap.onclick = () => { if (busy || i >= list.length) return; n++; if (n < total(list[i])) return draw(); if (parts(list[i]).length > 1) return step(); draw(); busy = true; setTimeout(() => busy && step(), 250); };
    next.onclick = step; back.onclick = () => { busy = false; if (n) n = 0; else if (i) i--; draw(); }; draw(); tap.focus();
  }
  root.Adhkar = { run, short };
})(globalThis);
