'use strict';
// One dhikr at a time. Tap the ring, or press Space, until it is full; the next one follows.
(function (root) {
  const WHO = { ar: { Muslim: 'مسلم', Bukhari: 'البخاري', 'Abu Dawud': 'أبو داود', Tirmidhi: 'الترمذي', Ahmad: 'أحمد', 'Ibn as-Sunni': 'ابن السني' }, tr: { Muslim: 'Müslim', Bukhari: 'Buhârî', 'Abu Dawud': 'Ebû Dâvûd', Tirmidhi: 'Tirmizî', Ahmad: 'Ahmed', 'Ibn as-Sunni': "İbnü's-Sünnî" } };
  const mk = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  function run(box, list, L, done) {
    let i = 0, n = 0;
    const text = mk('p', 'd-ar'), en = mk('p', 'd-en'), ref = mk('p', 'd-ref'), tap = mk('button', 'd-tap'), num = mk('b'), of = mk('small'), place = mk('p', 'd-place'), next = mk('button', 'd-next');
    text.lang = 'ar'; text.dir = 'rtl'; tap.append(num, of); next.textContent = L.t('dNext');
    const wrap = mk('div', 'dhikr'), words = mk('div', 'd-words'), side = mk('div', 'd-side'); words.append(place, text, en, ref); side.append(tap, next); wrap.append(words, side); box.replaceChildren(wrap);
    const draw = () => { const d = list[i]; text.textContent = d.ar; en.textContent = L.code === 'en' ? d.en : ''; ref.textContent = d.ref.split(', ').map((r) => WHO[L.code]?.[r] || r).join(L.code === 'ar' ? '، ' : ', '); num.textContent = n; of.textContent = L.t('dOf', { n: d.count }); place.textContent = L.t('dPlace', { a: i + 1, b: list.length }); tap.style.setProperty('--p', n / d.count); tap.setAttribute('aria-label', `${n} / ${d.count}`); };
    const step = () => { i++; n = 0; if (i >= list.length) return done(); draw(); };
    tap.onclick = () => { if (i >= list.length) return; n++; if (n >= list[i].count) { draw(); setTimeout(step, 250); n = -1e9; } else if (n > 0) draw(); };
    next.onclick = step; draw(); tap.focus();
  }
  root.Adhkar = { run };
})(globalThis);
