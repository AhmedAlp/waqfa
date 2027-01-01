'use strict';
// Decides when the PC is locked and what opens it. No Electron here, so it can be tested with a fake clock.
const { windows, dateKey, leaveAt } = require('./times');
const MIN = 60000;
const PLACES = ['mosque', 'home'];
const LONGEST_HOLD = 60; // minutes a call can hold a lock back
const SETTLE = 5000; // how long a full-screen app must be open, or closed, before it counts
const NOTICE_LASTS = 10 * MIN; // after this long back in full screen, the notice is given again
const AWAY = 5, WORTH = 15; // minutes away from the PC that count as a walk, after at least this many minutes of work
const REPEAT = 15; // minutes between the announcements of a prayer that waits for a game
const EASE = 2, IFTAR = 15; // while fasting: walks come half as often, and Maghrib has time for iftar
const CALM = 10; // active minutes without a small card after any other notification
const EARLIEST_PRAYED = 5; // minutes after the adhan before "I've prayed" is offered

class Engine {
  constructor({ settings, state, log }) {
    this.settings = settings;
    this.log = log; this.fasting = () => false; // set by main.js
    this.state = Object.assign({ session: null, prayers: {}, waitingBreak: null, workMs: 0, fixedDone: {}, warned: {}, held: {}, note: '', remindMs: 0, reminded: 0, careMs: 0, cared: 0, restMs: 0, activeFrom: 0, pausedUntil: 0, focus: null }, state);
  }

  day(key) { return (this.log[key] = this.log[key] || { prayers: {}, breaks: { taken: 0, skipped: 0 } }); }
  entry(w) { const p = this.day(w.date).prayers; return (p[w.name] = p[w.name] || {}); }
  prayerState(key) { return (this.state.prayers[key] = this.state.prayers[key] || { snoozes: 0, until: 0, released: false }); }

  windows(now) { return windows(new Date(now), this.settings); }
  current(now) { return this.windows(now).find((w) => w.start <= now && now < w.end); }
  next(now) { return this.windows(now).find((w) => w.start > now); }

  // The prayer a lock is for. On Fridays that is Jumu'ah already when it is time to leave for the mosque.
  lockWindow(now) { const n = this.next(now); return n && n.friday && this.settings.lockPrayers[n.name] && now >= leaveAt(n, this.settings) ? n : this.current(now); }
  every(now) { return this.settings.breakEvery * (this.fasting(now) ? EASE : 1); }

  // Prayers that are usually postponed get an earlier warning.
  usualSnoozes(name, now) {
    let n = 0, sum = 0;
    for (let i = 1; i <= 14; i++) {
      const e = this.log[dateKey(new Date(now - i * 1440 * MIN))]?.prayers[name];
      if (e && (e.status || e.password)) { n++; sum += e.snoozes || 0; }
    }
    return n >= 3 ? sum / n : 0;
  }
  warnMinutes(w, now) {
    const base = this.settings.warnMinutes;
    if (w.friday && this.settings.fridayPrayer) return Math.max(base, 30 - (this.settings.fridayTravel || 0));
    return base ? base + (this.usualSnoozes(w.name, now) >= 1 ? 10 : 0) : 0;
  }

  // Returns warnings to show. The lock itself is state.session.
  // full: whether a game or full-screen app is open. Every lock waits for it to close. Prayers are still announced, and again every REPEAT minutes.
  tick(now, { activeMs = 0, idleMs = 0, busy = false, full: look = () => false } = {}) {
    const inFull = !!look(), full = () => inFull; if (inFull) this.state.lastFull = now; else if (this.state.lastFull > now) this.state.lastFull = 0; // the clock was set back
    const s = this.settings, st = this.state, out = [];
    const w = this.lockWindow(now), key = dateKey(new Date(now));
    if (activeMs && (idleMs < MIN || busy || full())) { const d = this.day(key); d.active = Math.round((d.active || 0) + activeMs); } // time at the screen

    if (st.session?.kind === 'prayer' && st.session.key !== w?.key) st.session = null; // that prayer's time is over
    if (st.session?.stage === 'praying' && now >= st.session.until) st.session.stage = 'confirm';
    if (st.session?.kind === 'break' && now >= st.session.until) {
      this.day(dateKey(new Date(now))).breaks.taken++;
      st.session = null; st.workMs = 0;
    }
    if (now < st.pausedUntil) { st.workMs = 0; return out; }

    if (w && s.lockPrayers[w.name] && leaveAt(w, s) >= st.activeFrom && st.session?.kind !== 'prayer') {
      const p = this.prayerState(w.key);
      if (!p.released && !this.log[w.date]?.prayers[w.name]?.status && now >= p.until && busy && s.waitForCalls && now < Math.min(w.start + LONGEST_HOLD * MIN, w.end - 20 * MIN)) {
        if (!st.held[w.key]) { st.held[w.key] = true; out.push({ held: true, name: w.name, friday: w.friday }); }
      } else if (!p.released && !this.log[w.date]?.prayers[w.name]?.status && now >= p.until && now - (st.lastFull || 0) < SETTLE) {
        // Closing the game for a moment, as with Alt+Tab, does not count as leaving it.
        if (now - (p.toldAt || 0) >= REPEAT * MIN) { p.toldAt = now; out.push({ held: true, full: true, name: w.name, friday: w.friday, end: w.end }); }
      } else if (!p.released && !this.log[w.date]?.prayers[w.name]?.status && now >= p.until) {
        st.session = { kind: 'prayer', key: w.key, name: w.name, date: w.date, friday: w.friday, start: w.start, end: w.end, stage: 'ask', marked: false };
        st.waitingBreak = null; st.workMs = 0; this.endFocus(now);
      }
    }

    const next = this.next(now);
    if (next && s.lockPrayers[next.name] && !st.warned[next.key]) {
      const m = this.warnMinutes(next, now);
      if (m && leaveAt(next, s) > now && leaveAt(next, s) - now <= m * MIN) {
        st.warned[next.key] = true;
        out.push({ name: next.name, friday: next.friday, minutes: Math.ceil((next.start - now) / MIN), usual: this.usualSnoozes(next.name, now) >= 1 });
      }
    }

    if (st.session) return this.tidy(now), out;

    const onCall = busy && s.waitForCalls;
    // A prayer about to start is the break.
    const prayerSoon = next && s.lockPrayers[next.name] && leaveAt(next, s) - now < 10 * MIN;
    // A focus session ends with its walk. Until then walks wait, as they do for a full-screen app.
    let done = 0;
    if (st.focus && now >= st.focus.until) {
      done = st.focus.minutes; this.endFocus(now);
      if (s.breakEnabled && !prayerSoon && !onCall && idleMs < MIN && !full()) { st.workMs = Math.max(st.workMs, this.every(now) * MIN); st.breakHeld = true; st.breakAt = 0; }
      else { out.push({ focusDone: done }); done = 0; }
    }
    const held = () => !!st.focus || full();

    // Time away is a break too: the walk timer starts again, and a postponed walk is no longer owed.
    // In a call or a full-screen film the mouse also rests, so that needs a longer time.
    if (idleMs >= Math.min(s.breakMinutes, AWAY) * MIN && (idleMs >= s.breakMinutes * MIN || !(busy || full()))) {
      if (st.workMs >= WORTH * MIN || st.waitingBreak) this.day(dateKey(new Date(now))).breaks.taken++;
      st.workMs = 0; st.waitingBreak = null; if (!held()) { st.breakHeld = false; st.breakAt = 0; }
    }
    else if (idleMs < MIN) st.workMs += activeMs;

    const b = st.waitingBreak;
    // Reminders come only while someone is at the PC, never in extra time or just before a lock. In a call they come without sound.
    if (idleMs < MIN) st.remindMs += activeMs;
    const extra = w && s.lockPrayers[w.name] && st.prayers[w.key]?.until > now && !st.prayers[w.key].released;
    // Eyes, water and stretching take turns, but not when the walk is near.
    if (idleMs < MIN) { st.careMs += activeMs; st.restMs = Math.max(0, st.restMs - activeMs); } else if (idleMs >= AWAY * MIN) st.careMs = 0;
    const care = ['eyes', 'water', 'stretch'].filter((k) => s[k] && !(k === 'water' && this.fasting(now)));
    // Azkar and care cards share one rhythm: the shorter of the two times. When both are due, the one that has waited longer comes and the other takes the next turn.
    if (idleMs < MIN && !prayerSoon && !b && !extra && !st.focus && !done && !st.restMs) {
      const over = s.dhikr ? st.remindMs - s.remindEvery * MIN : -1; let late = care.length && !onCall ? st.careMs - s.careEvery * MIN : -1;
      if (late >= 0 && s.breakEnabled && st.workMs >= (this.every(now) - 5) * MIN) { st.careMs = 0; late = -1; }
      if (over >= 0 || late >= 0) {
        st.restMs = Math.min(s.dhikr ? s.remindEvery : Infinity, care.length ? s.careEvery : Infinity) * MIN;
        if (over >= late) { st.remindMs = 0; out.push({ remind: true }); } else { st.careMs = 0; out.push({ care: care[st.cared++ % care.length] }); }
      }
    }
    if (b) { if (now >= b.at && !prayerSoon && !onCall && this.clear(now, b, held, out)) this.startBreak(now, b); }
    else {
      const today = dateKey(new Date(now));
      for (const f of s.fixedLocks) {
        const at = +new Date(`${today}T${f.time}:00`), id = `${today} ${f.time}`;
        if (now < at || (st.held[id] !== 'full' && now >= at + (st.held[id] ? LONGEST_HOLD : 5) * MIN) || at < st.activeFrom || st.fixedDone[id]) continue;
        if (onCall) st.held[id] = st.held[id] || true;
        else if (!this.clear(now, f, held, out)) { st.held[id] = 'full'; return this.tidy(now), out; }
        else {
          st.fixedDone[id] = now; this.startBreak(now, { label: f.label, minutes: f.minutes, snoozes: 0 });
          return this.tidy(now), out;
        }
      }
      if (s.breakEnabled && st.workMs >= this.every(now) * MIN && !prayerSoon && !onCall && this.clear(now, { label: '', focus: done }, held, out)) this.startBreak(now, { label: '', minutes: s.breakMinutes, snoozes: 0 });
    }
    return this.tidy(now), out;
  }

  // A break never starts over a game or full-screen app. Once that closes there is one notice, then a minute to get ready.
  // Switching between programs does not start the minute again. Only a longer stay in full screen brings a new notice.
  clear(now, b, full, out) {
    const st = this.state;
    if (full()) {
      st.fullAt = st.fullAt || now;
      if (now - st.fullAt >= SETTLE) { st.breakHeld = true; st.closedAt = 0; } // shorter than this is only Alt+Tab passing by
      return false;
    }
    st.fullAt = 0; if (!st.breakHeld) return now - (st.lastFull || 0) >= SETTLE;
    st.closedAt = st.closedAt || now;
    if (!st.breakAt || now - st.breakAt > NOTICE_LASTS) { st.breakAt = now + MIN; out.push({ soon: true, label: b.label, ...(b.focus ? { focus: b.focus } : {}) }); }
    return now >= st.breakAt && now - st.closedAt >= SETTLE;
  }
  // Another notification was shown: the small cards leave some time after it.
  noticed() { this.state.restMs = Math.max(this.state.restMs, CALM * MIN); }
  startFocus(now, minutes) {
    if (this.state.session || !(minutes > 0)) return false;
    this.state.focus = { from: now, until: now + minutes * MIN, minutes }; return true;
  }
  endFocus(now) {
    const f = this.state.focus; if (!f) return false;
    const n = Math.round((Math.min(now, f.until) - f.from) / MIN), d = this.day(dateKey(new Date(now))); if (n > 0) d.focus = (d.focus || 0) + n;
    this.state.focus = null; return true;
  }
  startBreak(now, b) {
    this.endFocus(now);
    Object.assign(this.state, { breakHeld: false, breakAt: 0, fullAt: 0, closedAt: 0 });
    this.state.waitingBreak = null;
    this.state.session = { kind: 'break', key: `break:${now}`, stage: 'resting', label: b.label, minutes: b.minutes, snoozes: b.snoozes, start: now, until: now + b.minutes * MIN };
  }
  tidy(now) {
    const old = dateKey(new Date(now - 3 * 1440 * MIN));
    for (const m of [this.state.prayers, this.state.held, this.state.warned, this.state.fixedDone]) for (const k in m) if (k < old) delete m[k];
  }

  snoozesLeft() {
    const x = this.state.session; if (!x) return 0;
    const used = x.kind === 'prayer' ? this.prayerState(x.key).snoozes : x.snoozes;
    return Math.max(0, this.settings.maxSnoozes - used);
  }

  // What the lock screen may offer right now.
  view(now) {
    const x = this.state.session; if (!x) return null;
    const left = this.snoozesLeft(), prayer = x.kind === 'prayer';
    const started = x.prayingFrom || x.start;
    return { ...x, snoozesLeft: left, snoozeMinutes: this.settings.snoozeMinutes, passwordDelay: this.settings.passwordDelaySeconds,
      blocked: prayer && left === 0,
      can: {
        snooze: left > 0 && !x.marked && !['praying', 'adhkar'].includes(x.stage),
        goPray: prayer && x.stage === 'ask' && !x.marked,
        prayed: prayer && !x.marked && x.stage !== 'adhkar' && (x.stage === 'confirm' || now - Math.max(started, x.start) >= EARLIEST_PRAYED * MIN),
        notYet: prayer && x.stage === 'confirm',
      } };
  }

  goPray(now) {
    const x = this.state.session; if (!this.view(now)?.can.goPray) return false;
    const s = this.settings;
    x.stage = 'praying'; x.prayingFrom = now;
    x.until = Math.max(now, x.start) + (x.friday && s.fridayPrayer ? s.fridayMinutes : s.prayMinutes + (x.name === 'maghrib' && this.fasting(now) ? IFTAR : 0)) * MIN;
    return true;
  }
  notYet(now) {
    if (!this.view(now)?.can.notYet) return false;
    const x = this.state.session; x.stage = 'ask'; delete x.prayingFrom; delete x.until;
    return true;
  }
  prayed(now, place) {
    const v = this.view(now); if (!v?.can.prayed) return false;
    const x = this.state.session; this.day(dateKey(new Date(now))).breaks.taken++; this.state.workMs = 0; // getting up to pray counts as a walk
    Object.assign(this.entry(x), { status: 'prayed', at: now, snoozes: this.prayerState(x.key).snoozes }); if (PLACES.includes(place)) this.entry(x).place = place;
    if (v.blocked) { x.marked = true; x.stage = 'ask'; } // out of extra time: the password still opens the PC
    else if (this.settings.adhkarAfter) { x.stage = 'adhkar'; this.prayerState(x.key).released = true; }
    else this.release(x.key);
    return true;
  }
  // Adhkar are an offer: leaving early always opens the PC.
  endAdhkar(now, finished) {
    const x = this.state.session; if (x?.stage !== 'adhkar') return false;
    if (finished) this.adhkarDone(x.date, 'after');
    this.release(x.key); return true;
  }
  adhkarDone(date, set) { const d = this.day(date), a = (d.adhkar = d.adhkar || {}); if (set === 'after') a.after = Math.min(5, (a.after || 0) + 1); else a[set] = true; }
  snooze(now) {
    const v = this.view(now); if (!v?.can.snooze) return false;
    const x = this.state.session, at = now + this.settings.snoozeMinutes * MIN;
    if (x.kind === 'prayer') { const p = this.prayerState(x.key); p.snoozes++; p.until = at; this.entry(x).snoozes = p.snoozes; }
    else this.state.waitingBreak = { label: x.label, minutes: x.minutes, snoozes: x.snoozes + 1, at };
    this.state.session = null;
    return true;
  }
  // Call only after the password has been checked.
  openWithPassword(now) {
    const x = this.state.session; if (!x) return false;
    if (x.kind === 'prayer') { if (!x.marked) this.entry(x).password = true; this.release(x.key); }
    else { this.day(dateKey(new Date(now))).breaks.skipped++; this.state.session = null; this.state.workMs = 0; }
    return true;
  }
  release(key) { this.prayerState(key).released = true; this.state.session = null; }

  // Calendar edits. Only prayers whose time has started can be marked.
  // 'mosque' and 'home' mean prayed there.
  mark(date, name, what, now) {
    const start = this.startOf(date, name), place = PLACES.includes(what) ? what : null, status = place ? 'prayed' : what;
    if (!start || start > now || ![null, 'prayed', 'madeup', 'missed'].includes(status)) return false;
    const e = this.entry({ date, name });
    delete e.place; if (status) { e.status = status; e.at = now; if (place) e.place = place; } else { delete e.status; delete e.at; }
    return true;
  }
  startOf(date, name) {
    const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(date); if (!m) return 0;
    return this.windows(+new Date(+m[1], m[2] - 1, +m[3], 12)).find((w) => w.key === `${date}:${name}`)?.start || 0;
  }
}
module.exports = { Engine };
