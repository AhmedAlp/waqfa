'use strict';
const adhan = require('adhan');
const PRAYERS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
const CITIES = {
  Istanbul: [41.0082, 28.9784], Ankara: [39.9334, 32.8597], Izmir: [38.4237, 27.1428],
  Bursa: [40.1885, 29.061], Antalya: [36.8969, 30.7133], Konya: [37.8746, 32.4932],
  Adana: [37.0, 35.3213], Gaziantep: [37.0662, 37.3833],
};
const METHODS = ['Turkey', 'MuslimWorldLeague', 'Egyptian', 'Karachi', 'UmmAlQura',
  'Qatar', 'Kuwait', 'MoonsightingCommittee', 'Singapore', 'Tehran', 'NorthAmerica'];

const pad = (n) => String(n).padStart(2, '0');
const dateKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12);

function dayTimes(date, s) {
  const [lat, lon] = s.city === 'Custom' ? [s.lat, s.lon] : CITIES[s.city];
  const params = adhan.CalculationMethod[s.method]();
  params.madhab = s.hanafiAsr ? adhan.Madhab.Hanafi : adhan.Madhab.Shafi;
  for (const p of PRAYERS) params.adjustments[p] = (s.offsets && s.offsets[p]) || 0;
  const t = new adhan.PrayerTimes(new adhan.Coordinates(lat, lon), date, params);
  return { fajr: t.fajr, sunrise: t.sunrise, dhuhr: t.dhuhr, asr: t.asr, maghrib: t.maghrib, isha: t.isha };
}

// Each prayer's window, from yesterday to tomorrow. Isha runs to the next Fajr.
function windows(now, s) {
  const days = [-1, 0, 1, 2].map((n) => { const d = addDays(now, n); return { d, t: dayTimes(d, s) }; });
  const out = [];
  for (let i = 0; i < 3; i++) {
    const { d, t } = days[i];
    const ends = { fajr: t.sunrise, dhuhr: t.asr, asr: t.maghrib, maghrib: t.isha, isha: days[i + 1].t.fajr };
    for (const name of PRAYERS) {
      out.push({ name, date: dateKey(d), key: `${dateKey(d)}:${name}`, start: +t[name], end: +ends[name],
        friday: name === 'dhuhr' && d.getDay() === 5 });
    }
  }
  return out;
}
// On Fridays the way to the mosque comes before the prayer.
const leaveAt = (w, s) => w.start - (w.friday && s.fridayPrayer ? s.fridayTravel || 0 : 0) * 60000;
module.exports = { leaveAt, PRAYERS, CITIES, METHODS, dateKey, dayTimes, windows };
