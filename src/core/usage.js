'use strict';
// What the days of the phone add up to. A day is { a: { app: [ms, opens] }, h: 24 times, s: { site: [ms, visits, [[page, ms], …]] } }.
const { dateKey } = require('./times');
const HOUR = 3600000, plus = (date, n) => { const d = new Date(date + 'T12:00'); d.setDate(d.getDate() + n); return dateKey(d); };
const total = (day) => Object.values(day?.a || {}).reduce((n, x) => n + x[0], 0), opens = (day) => Object.values(day?.a || {}).reduce((n, x) => n + x[1], 0);
// The days of a day, a week or a month that ends 'back' times earlier. The last ones end today, so they are always whole.
const SPAN = { day: 1, week: 7, month: 30 };
function dates(kind, today, back = 0) { const n = SPAN[kind] || 1, end = plus(today, -back * n); return Array.from({ length: n }, (_, i) => plus(end, i - n + 1)); }
const add = (into, key, x) => { const y = (into[key] ??= [0, 0]); y[0] += x[0]; y[1] += x[1]; return y; };

function sum(days, list) {
  const apps = {}, sites = {}, hours = Array(24).fill(0), held = list.filter((d) => days[d]);
  for (const d of held) {
    for (const [k, x] of Object.entries(days[d].a || {})) add(apps, k, x); (days[d].h || []).forEach((ms, i) => { hours[i] += ms; });
    for (const [k, x] of Object.entries(days[d].s || {})) { const y = add(sites, k, x); y[2] ??= {}; for (const [p, ms] of x[2] || []) y[2][p] = (y[2][p] || 0) + ms; }
  }
  const rows = (o) => Object.entries(o).map(([id, x]) => ({ id, ms: x[0], opens: x[1], ...(x[2] && { pages: Object.entries(x[2]).sort((a, b) => b[1] - a[1]).slice(0, 12) }) })).sort((a, b) => b.ms - a.ms || b.opens - a.opens);
  const out = { apps: rows(apps), sites: rows(sites), hours, held: held.length, ms: 0, opens: 0 }; for (const x of out.apps) { out.ms += x.ms; out.opens += x.opens; } return out;
}
// How the average day compares with the span before, in percent, or null when there is too little to say. A day that is not over is compared with nothing.
function change(days, kind, today, back = 0) {
  if (kind === 'day' && !back) return null; const mean = (list) => { const l = list.filter((d) => days[d] && d !== today); return l.length >= Math.min(3, SPAN[kind]) ? l.reduce((n, d) => n + total(days[d]), 0) / l.length : 0; };
  const a = mean(dates(kind, today, back)), b = mean(dates(kind, today, back + 1)); return a && b ? Math.round((a / b - 1) * 100) : null;
}
const line = (days, today, id, n = 14) => Array.from({ length: n }, (_, i) => { const d = plus(today, i - n + 1), x = days[d]?.a?.[id]; return { date: d, ms: x?.[0] || 0, opens: x?.[1] || 0 }; });
const first = (days) => Object.keys(days).sort()[0] || null;

// Limits as the person set them: minutes for each app.
const APP = /^[A-Za-z][\w]*(\.[\w]+)+$/;
const limits = (x) => Object.fromEntries(Object.entries(x && typeof x === 'object' && !Array.isArray(x) ? x : {}).filter(([k, v]) => APP.test(k) && k.length < 160 && Number.isFinite(v) && v >= 5 && v <= 720).slice(0, 100).map(([k, v]) => [k, Math.round(v)]));
module.exports = { HOUR, SPAN, dates, sum, change, line, total, opens, first, limits };
