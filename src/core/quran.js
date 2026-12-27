'use strict';
// The person's place in the Quran, their goal after each prayer, and when they would finish at that pace.
const { dateKey } = require('./times');
const { KAHF } = require('./moments'), PAGES = 604, DAY = 86400000;
const of = (data) => (data.quran = { page: 1, done: 0, ...data.quran }); // page: the next one to read. done: times finished.
const today = (data, now) => data.log[dateKey(new Date(now))]?.quran || 0;

const valid = (page) => Number.isInteger(page) && page >= 1 && page <= PAGES;
const isKahf = (page, now) => new Date(now).getDay() === 5 && page >= KAHF[0] && page <= KAHF[1];
// The pages with a "read" mark in this round, each with the day it was read. On a Friday Al-Kahf is read anew.
const isRead = (data, page, now) => { const d = data.quran?.read?.[page]; return !!d && (!isKahf(page, now) || d === dateKey(new Date(now))); };
const marked = (data, now) => Object.keys(data.quran?.read || {}).map(Number).filter((p) => isRead(data, p, now));

// 'page' has been read. The place moves on when it is the saved one, or up to NEAR pages after it, or when there is no place yet.
// Elsewhere in the book a page only counts for the day, and for Al-Kahf on a Friday. 'move' sets the place.
const NEAR = 10;
function read(data, engine, page, now) {
  if (!valid(page)) return null;
  const q = of(data), day = dateKey(new Date(now)), d = engine.day(day), fresh = q.page === 1 && !q.done && !Object.keys(q.read || {}).length, kahf = isKahf(page, now); d.quran = (d.quran || 0) + 1;
  if (kahf && !d.kahf?.includes(page)) d.kahf = [...(d.kahf || []), page];
  (q.read ??= {})[page] = day;
  if (page !== q.page && (kahf || !(fresh || (page > q.page && page <= q.page + NEAR)))) return { finished: false, moved: false };
  let next = page + 1; while (next <= PAGES && q.read[next]) next++;
  if (next <= PAGES) { q.page = next; return { finished: false, moved: true }; }
  for (let p = q.page; p < page; p++) if (!q.read[p]) return { finished: false, moved: false }; // the last page, with pages before it still to read
  q.page = 1; q.done++; delete q.read; return { finished: true, moved: true };
}
// A click on the mark of a page: read, or not read after all. Then the place goes back to it if it had just moved past it.
function mark(data, engine, page, now) {
  if (!valid(page)) return null; if (!isRead(data, page, now)) return { on: true, ...read(data, engine, page, now) };
  const q = of(data), day = dateKey(new Date(now)), d = engine.day(day);
  if (q.read[page] === day) { if (d.quran) d.quran--; if (d.kahf) d.kahf = d.kahf.filter((p) => p !== page); }
  let p = page + 1; while (q.read[p]) p++; delete q.read[page]; if (p === q.page) q.page = page;
  return { on: false, finished: false, moved: q.page === page };
}
// To read on from 'page'. It and the pages after it are to be read again.
const move = (data, page) => { if (!valid(page)) return false; const q = of(data); q.page = page; for (let p = page; q.read?.[p]; p++) delete q.read[p]; return true; };
function status(data, now, every) {
  const q = of(data), read = today(data, now), goal = every * 5, left = PAGES - q.page + 1;
  // What is left of today's goal comes off first.
  return { page: q.page, done: q.done, today: read, goal, ends: goal ? now + Math.ceil(Math.max(0, left - Math.max(0, goal - read)) / goal) * DAY : 0 };
}
module.exports = { PAGES, read, mark, marked, move, status, of };
