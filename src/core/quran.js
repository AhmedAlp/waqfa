'use strict';
// The person's place in the Quran, their goal after each prayer, and when they would finish at that pace.
const { dateKey } = require('./times');
const { KAHF } = require('./moments'), PAGES = 604, DAY = 86400000;
const of = (data) => (data.quran = { page: 1, done: 0, ...data.quran }); // page: the next one to read. done: times finished.
const today = (data, now) => data.log[dateKey(new Date(now))]?.quran || 0;

// 'page' has been read. At the saved place, the place moves on.
// Elsewhere in the book a page only counts for the day, and for Al-Kahf on a Friday. 'move' sets the place.
function read(data, engine, page, now) {
  if (!Number.isInteger(page) || page < 1 || page > PAGES) return null;
  const q = of(data), d = engine.day(dateKey(new Date(now))); d.quran = (d.quran || 0) + 1;
  if (new Date(now).getDay() === 5 && page >= KAHF[0] && page <= KAHF[1] && !d.kahf?.includes(page)) d.kahf = [...(d.kahf || []), page];
  if (page !== q.page) return { finished: false };
  if (page === PAGES) { q.page = 1; q.done++; return { finished: true }; }
  q.page = page + 1; return { finished: false };
}
const move = (data, page) => { if (!Number.isInteger(page) || page < 1 || page > PAGES) return false; of(data).page = page; return true; };
function status(data, now, every) {
  const q = of(data), read = today(data, now), goal = every * 5, left = PAGES - q.page + 1;
  // What is left of today's goal comes off first.
  return { page: q.page, done: q.done, today: read, goal, ends: goal ? now + Math.ceil(Math.max(0, left - Math.max(0, goal - read)) / goal) * DAY : 0 };
}
module.exports = { PAGES, read, move, status, of };
