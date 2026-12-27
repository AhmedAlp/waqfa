'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), U = require('../src/core/usage');
const M = 60000, day = (ms, n, h = 9) => ({ a: { 'com.a.b': [ms, n], 'com.c.d': [ms / 2, 1] }, h: Array.from({ length: 24 }, (_, i) => (i === h ? ms * 1.5 : 0)), s: { 'example.com': [ms / 4, 2, [['/x', ms / 8]]] } });
test('days, weeks and months end today and never overlap', () => {
  assert.deepEqual(U.dates('day', '2026-03-01', 1), ['2026-02-28']); const w = U.dates('week', '2026-01-03'); assert.equal(w[0], '2025-12-28'); assert.equal(w.length, 7); assert.equal(U.dates('week', '2026-01-03', 1).at(-1), '2025-12-27'); assert.equal(U.dates('month', '2026-03-30').length, 30);
});
test('the time in apps, hours and sites is added up', () => {
  const r = U.sum({ '2026-01-01': day(10 * M, 3), '2026-01-02': day(20 * M, 4, 10) }, U.dates('week', '2026-01-03'));
  assert.deepEqual(r.apps.map((x) => [x.id, x.ms, x.opens]), [['com.a.b', 30 * M, 7], ['com.c.d', 15 * M, 2]]); assert.equal(r.ms, 45 * M); assert.equal(r.held, 2); assert.equal(r.hours[9], 15 * M); assert.equal(r.sites[0].pages[0][1], 3.75 * M);
});
test('a comparison is only made with enough whole days', () => {
  const days = {}; for (const d of U.dates('week', '2026-01-14')) days[d] = day(20 * M, 1); assert.equal(U.change(days, 'week', '2026-01-14'), null); for (const d of U.dates('week', '2026-01-14', 1)) days[d] = day(10 * M, 1);
  days['2026-01-14'] = day(M, 1); assert.equal(U.change(days, 'week', '2026-01-14'), 100); assert.equal(U.change(days, 'day', '2026-01-14'), null); assert.equal(U.change(days, 'day', '2026-01-14', 6), 100);
});
test('limits are only taken for real apps and sensible times', () => assert.deepEqual(U.limits({ 'com.a.b': 30, 'bad': 30, 'com.x.y': 2, 'com.x.z': 'a', 'com.a.c': 9999 }), { 'com.a.b': 30 }));
