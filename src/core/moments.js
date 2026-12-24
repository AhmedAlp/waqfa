'use strict';
// Small messages tied to the day itself: suhoor, a Sunnah fast tomorrow, Al-Kahf on Friday. Each is given once.
const { dateKey, dayTimes, leaveAt } = require('./times'), days = require('./days');
const MIN = 60000, SUHOOR = 30, KAHF = [293, 304];
const kahfLeft = (data, now) => { const read = data.log[dateKey(new Date(now))]?.kahf || []; for (let p = KAHF[0]; p <= KAHF[1]; p++) if (!read.includes(p)) return p; return 0; };

function due(data, now, fasting) {
  const s = data.settings, told = (data.state.told = data.state.told || {}), d = new Date(now), key = dateKey(d), t = dayTimes(d, s), out = [];
  const say = (id, x) => { if (!told[`${key} ${id}`]) { told[`${key} ${id}`] = 1; out.push({ id, ...x }); } };
  for (const k in told) if (k < dateKey(new Date(now - 3 * 1440 * MIN))) delete told[k];
  if (fasting && now < t.fajr && t.fajr - now <= SUHOOR * MIN) say('suhoor', { minutes: Math.ceil((t.fajr - now) / MIN), until: +t.fajr });
  if (d.getDay() === 5 && s.kahf && kahfLeft(data, now)) {
    const nine = new Date(d).setHours(9, 0, 0, 0), leave = leaveAt({ start: +t.dhuhr, friday: true }, s) - 35 * MIN;
    if (now >= nine && now < leave) say('kahf1', { page: kahfLeft(data, now) }); else if (now >= +t.asr + 25 * MIN && now < t.maghrib - 20 * MIN) say('kahf2', { page: kahfLeft(data, now) });
  }
  const next = days.fast(now, s.hijriOffset).tomorrow;
  if (s.fastRemind && next && now >= t.isha) { const f = dayTimes(new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 12), s).fajr; say('fast', { kind: next, fajr: +f }); }
  return out;
}
module.exports = { due, kahfLeft, KAHF };
