'use strict';
// Islamic days ahead, from the Umm al-Qura calendar that comes with Chromium, moved by the user's Hijri setting.
const fmt = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'numeric', year: 'numeric' });
function hijri(t, offset = 0) { const d = new Date(t); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + offset); const p = Object.fromEntries(fmt.formatToParts(d).map((x) => [x.type, x.value])); return { d: +p.day, m: +p.month, y: parseInt(p.year, 10) }; }
const DAYS = { '1-1': 'newyear', '1-10': 'ashura', '9-1': 'ramadan', '10-1': 'fitr', '12-1': 'dhulhijja', '12-9': 'arafah', '12-10': 'adha' };
const plus = (t, n) => { const d = new Date(t); d.setDate(d.getDate() + n); return +d; };
let memo = {};
function ahead(now, offset) { const id = `${new Date(now).toDateString()} ${offset}`; if (memo.id !== id) memo = { id, v: find(now, offset) }; return memo.v; }
function find(now, offset) { for (let n = 0; n < 360; n++) { const h = hijri(plus(now, n), offset), k = DAYS[`${h.m}-${h.d}`]; if (k) return { key: k, in: n }; } return null; }
// The fasts of the Sunnah: Monday, Thursday and the 13th to 15th of the Hijri month. Never in Ramadan or on the days of Eid.
function fast(t, offset) {
  const h = hijri(t, offset), w = new Date(t).getDay();
  if (h.m === 9 || (h.m === 10 && h.d === 1) || (h.m === 12 && h.d >= 10 && h.d <= 13)) return null;
  return h.d >= 13 && h.d <= 15 ? 'white' : w === 1 ? 'monday' : w === 4 ? 'thursday' : null;
}
module.exports = { hijri, ahead, fast: (now, offset) => ({ today: fast(now, offset), tomorrow: fast(plus(now, 1), offset) }) };
