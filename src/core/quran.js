'use strict';
// The person's place in the Quran, their goal after each prayer, and when they would finish at that pace.
const { dateKey } = require('./times');
const PAGES = 604, DAY = 86400000;
const of = (data) => (data.quran = { page: 1, done: 0, ...data.quran }); // page: the next one to read. done: times finished.
const today = (data, now) => data.log[dateKey(new Date(now))]?.quran || 0;

// 'page' has been read. The place moves on from it, also when the person jumped there.
function read(data, engine, page, now) {
  if (!Number.isInteger(page) || page < 1 || page > PAGES) return null;
  const q = of(data), d = engine.day(dateKey(new Date(now))); d.quran = (d.quran || 0) + 1;
  if (page === PAGES) { q.page = 1; q.done++; return { finished: true }; }
  q.page = page + 1; return { finished: false };
}
function status(data, now, every) {
  const q = of(data), read = today(data, now), goal = every * 5, left = PAGES - q.page + 1;
  // What is left of today's goal comes off first.
  return { page: q.page, done: q.done, today: read, goal, ends: goal ? now + Math.ceil(Math.max(0, left - Math.max(0, goal - read)) / goal) * DAY : 0 };
}
module.exports = { PAGES, read, status, of };
