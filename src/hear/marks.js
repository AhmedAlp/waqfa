'use strict';
// Keeps what was right and what was wrong, verse by verse. Words come in counted over the whole Quran, verses go out counted from 0.
class Marks {
  // counts: how many words each verse has.
  constructor(counts) { this.counts = counts; this.first = []; let n = 0; for (const c of counts) { this.first.push(n); n += c; } this.all = n; this.verses = new Map(); this.due = null; this.last = -1; this.count = 0; this.fix = null; this.jumps = 0; }
  at(w) { let a = 0, b = this.first.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (this.first[m] <= w) a = m; else b = m - 1; } return [a, w - this.first[a] + 1]; }
  verse(n) { let v = this.verses.get(n); if (!v) this.verses.set(n, (v = { said: new Set(), wrong: new Set(), free: new Set(), skipped: false, mark: '' })); return v; }
  // The person goes to another verse, forward or back, and starts over there. What was left out on the way is no mistake.
  from(n) { this.due = this.first[n]; this.last = this.due - 1; }
  jump(n) { for (const k of [...this.verses.keys()]) if (k >= n) this.verses.delete(k); this.from(n); this.fix = null; this.jumps++; }
  event(e) {
    if (e.type === 'found') { this.due = e.word; return; }
    if (e.type === 'back') { this.due = e.word; this.last = e.word - 1; return; }
    const [n, k] = this.at(e.word), v = this.verse(n);
    if (e.type === 'word') {
      // The person went on a little further than the word they were corrected at: said along with the reciter.
      for (let w = Math.max(this.last + 1, e.word - 8); this.last >= 0 && w < e.word; w++) { const [m, i] = this.at(w), x = this.verse(m); if (!x.said.has(i) && !x.wrong.has(i)) { x.free.add(i); this.judge(m); } }
      v.said.add(k); this.last = e.word; this.due = e.word + 1; this.judge(n); return;
    }
    const to = e.kind === 'skip' ? e.to : e.word + 1; for (let w = e.word; w < to; w++) { const [m, i] = this.at(w); this.verse(m).wrong.add(i); }
    for (let m = n; m <= this.at(to - 1)[0]; m++) { const x = this.verse(m); if (x.wrong.size === this.counts[m] && e.kind === 'skip') x.skipped = true; this.judge(m); }
    this.last = e.word - 1; this.due = e.word;
    // What the reciter says: the wrong word, or the first words of what was left out or of what should have come.
    const long = e.kind === 'skip' ? to - e.word : e.place != null || k === 1 ? 3 : 1 /* whoever begins a verse wrong needs more than its first word */, b = Math.min(this.counts[n], k + Math.min(long, 3) - 1); this.fix = { id: ++this.count, n, a: k, b, kind: e.kind === 'skip' ? (this.verses.get(n).skipped ? 'verse' : 'skip') : e.place != null ? 'other' : 'wrong', other: e.place != null ? this.at(e.place)[0] : null };
  }
  judge(n) { const v = this.verse(n), end = this.counts[n]; v.mark = v.wrong.size ? 'bad' : v.said.has(end) || v.free.has(end) ? 'good' : ''; }
  view() {
    const verses = {}; let good = 0, bad = 0; for (const [n, v] of [...this.verses].sort((a, b) => a[0] - b[0])) { const list = (s) => [...s].sort((a, b) => a - b); verses[n] = { said: list(v.said), wrong: list(v.wrong), free: list(v.free), skipped: v.skipped, mark: v.mark }; if (v.mark === 'good') good++; if (v.mark === 'bad') bad++; }
    return { verses, good, bad, here: this.due != null && this.due < this.all ? this.at(this.due) : null, done: this.due === this.all, fix: this.fix, jumps: this.jumps };
  }
}
module.exports = { Marks };
