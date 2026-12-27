'use strict';
// What a recitation from memory was like, word by word and verse by verse. It turns the events of the engine into marks
// for the page and knows nothing of the app around it, so another app can use it as it is.
// words[i] is how many words verse i has, and at(surah, ayah) gives i. The verses of the test are 'from' to 'to', all counted from 0.
class Judge {
  constructor(words, at, from, to) { Object.assign(this, { words, at, from, to, runs: [], wrong: new Map(), heard: new Set(), unheard: [], deaf: null, here: null, state: 'waiting', ended: false }); }
  // A word as one number, so that the words of the whole book stand in a row.
  key(n, w) { return n * 1000 + w; }
  next(k) { const n = Math.floor(k / 1000), w = k % 1000; return w < this.words[n] ? k + 1 : (n + 1) * 1000 + 1; }
  ref(r) { const n = r && this.at(r.surah, r.ayah); return n >= this.from && n <= this.to ? this.key(n, Math.min(r.word, this.words[n])) : 0; }
  // Returns true when there is something new to show.
  event(e) {
    if (e.type === 'position') return this.position(e); if (e.type !== 'checker') return false;
    const old = this.wrong.get(e.id), k = this.ref(e.location); if (!k) return false;
    if (e.state === 'confirmed' || (e.state === 'suspected' && e.due)) { if (old && old.sure === (e.state === 'confirmed')) return false; this.wrong.set(e.id, { k, kind: e.errorClass, sure: e.state === 'confirmed' }); return true; }
    if (e.state === 'suspected' || !old || old.sure) return false; this.wrong.delete(e.id); return true;
  }
  position(e) {
    const o = e.observed[0], was = this.state; this.state = e.state; if (e.state === 'lost') this.lost = true; for (const r of e.withdrawn || []) { const k = this.ref(r); if (k) this.heard.delete(k); }
    if (e.state !== 'locked' || !o || o.prefix) return was !== this.state; const a = this.ref(o.span.start), b = this.ref(o.word); if (!a || !b || b < a) return was !== this.state;
    // A run is a stretch read without a jump. While it goes on, it starts at the same word.
    let run = this.runs.at(-1); if (!run || run.a !== a) { this.runs.push((run = { a, b, lost: !!this.lost })); this.lost = false; } else run.b = Math.max(run.b, b);
    if (this.deaf != null && b > this.deaf) { this.unheard.push([this.deaf, this.next(this.next(b))]); this.deaf = null; }
    for (let k = a, i = 0; k <= b && i < 5000; k = this.next(k), i++) this.heard.add(k); this.here = b; return true;
  }
  // The microphone was not listened to for a while. If the reader is further on after it, the words between are not judged, nor the two after them, which may have been cut in half.
  gap() { this.deaf ??= this.here ?? 0; }
  free(k) { return this.unheard.some(([a, b]) => k > a && k <= b); }
  last(n) { return this.key(n, this.words[n]); }
  whole(run, n) { return run.a <= this.key(n, 1) && run.b >= this.last(n); }
  // A verse said too early: when it began, the one before it was still to come, and it was not said again after that one.
  early(n) {
    if (n <= this.from) return false; const all = this.runs, first = all.findIndex((r) => this.whole(r, n)); if (first < 0 || all.some((r) => r.a <= this.last(n - 1) && r.b >= this.last(n))) return false;
    const before = all.findIndex((r) => this.whole(r, n - 1)); return before > first && !all.slice(before).some((r) => this.whole(r, n));
  }
  // Words that were passed over: a later verse was begun with two words or said whole, and they never were. Where the engine had lost the reader in between, nobody knows.
  missed() {
    const out = []; if (!this.runs.length) return out; const top = Math.max(0, ...this.runs.map((r) => { let n = Math.floor(r.b / 1000); if (r.b < this.last(n) && r.b % 1000 < 2) n--; return r.a <= this.key(n, 1) ? n : 0; })), first = Math.min(...this.runs.map((r) => r.a));
    for (let n = Math.floor(first / 1000); n < top; n++) for (let w = 1; w <= this.words[n]; w++) { const k = this.key(n, w); if (k > first && !this.heard.has(k) && !this.runs.find((r) => r.a > k)?.lost) out.push(k); }
    return out;
  }
  // verses[n]: { said, wrong: words, skipped, added, early, mark: 'good', 'bad' or '' while it is not judged }
  view() {
    const verses = {}, of = (n) => (verses[n] ??= { said: [], wrong: [], mark: '' }); for (const k of this.heard) of(Math.floor(k / 1000)).said.push(k % 1000);
    const bad = (k) => { const v = of(Math.floor(k / 1000)), w = k % 1000; if (!v.wrong.includes(w)) v.wrong.push(w); return v; };
    for (const x of this.wrong.values()) if (!this.free(x.k)) { const v = bad(x.k); if (x.kind === 'added_word') v.added = true; } for (const k of this.missed()) if (!this.free(k)) bad(k); for (const [n, v] of Object.entries(verses)) if (v.wrong.length === this.words[n]) v.skipped = true;
    for (const [n, v] of Object.entries(verses)) { v.said.sort((a, b) => a - b); v.wrong.sort((a, b) => a - b); if (this.early(+n)) v.early = true; v.mark = v.wrong.length || v.early ? 'bad' : v.said.length === this.words[n] ? 'good' : ''; }
    const count = (m) => Object.values(verses).filter((v) => v.mark === m).length; return { from: this.from, to: this.to, state: this.state, here: this.here && [Math.floor(this.here / 1000), this.here % 1000], verses, good: count('good'), bad: count('bad'), ended: this.ended, done: this.here === this.last(this.to) };
  }
}
module.exports = { Judge };
