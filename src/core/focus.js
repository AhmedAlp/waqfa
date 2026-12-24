'use strict';
// Blocks of work that fit between the prayers, so that a prayer never cuts one in half.
const MIN = 60000, BEFORE = 5, SHORT = 15; // minutes kept free before a prayer; the shortest block worth starting
const { windows, leaveAt } = require('./times');

// The block that would start now: as long as asked, or shorter when a prayer is near. A small rest at the end is not left over.
function fit(now, next, minutes, s) {
  const room = next ? Math.floor((leaveAt(next, s) - now) / MIN) - BEFORE : Infinity;
  if (room < SHORT) return 0;
  return room < minutes || room - minutes < SHORT / 1.5 ? Math.min(room, Math.round(minutes * 1.2)) : minutes;
}
// Everything from now to the last prayer of the day: work, walks and prayers, in order.
// after: 'now' is the end of a session, so its walk comes first.
function plan(now, s, minutes, after) {
  const day = new Date(now).toDateString(), all = windows(new Date(now), s).filter((w) => new Date(w.start).toDateString() === day), out = [];
  let t = now; const cur = all.find((w) => w.start <= now && now - w.start < (s.prayMinutes + BEFORE) * MIN); if (cur) t = cur.start + (s.prayMinutes + BEFORE) * MIN;
  const walk = (w) => { if (!s.breakEnabled || leaveAt(w, s) - t < 10 * MIN) return; const rest = Math.min(s.breakMinutes * MIN, leaveAt(w, s) - t); out.push({ kind: 'walk', from: t, until: t + rest }); t += rest; }; // near a prayer, the prayer is the break
  for (const w of all.filter((x) => x.start > now)) {
    if (after) walk(w); after = false;
    for (let n = fit(t, w, minutes, s); n; n = fit(t, w, minutes, s)) {
      out.push({ kind: 'focus', from: t, until: t + n * MIN, minutes: n }); t += n * MIN;
      walk(w);
    }
    out.push({ kind: 'prayer', name: w.name, friday: w.friday, from: w.start }); t = w.start + ((w.friday && s.fridayPrayer ? s.fridayMinutes : s.prayMinutes) + BEFORE) * MIN;
  }
  return out;
}
module.exports = { fit, plan, SHORT };
