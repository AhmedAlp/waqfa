'use strict';
// Follows a person who recites from memory, sound by sound, and says at once what was right and what was not.
// It gets what the model hears in each moment, how likely every sound is, lays it over the words that are due, and knows nothing of the app or the model.
// Several readings of what is heard are kept side by side, each with a price: the text as it stands costs almost nothing, and what a person
// may do instead (stop and take it up again, leave words out, say something else) costs a little. A word is settled only
// when all readings that are still likely agree on it, so never before it was said.
// All prices are in nats, on top of what the likeliest sound of the moment would cost. So a word that was said clearly costs about 0.
const SAME = ['لɫ', 'رʀ', 'نŋ', 'مɱ', 'قQ', 'طT', 'بB', 'جJ', 'دD'], NEAR = ['هح', 'عء', 'صس', 'ضد', 'طت', 'قك', 'ذز', 'ثس', 'ضظ', 'ذظ', 'زظ'], LENGTH = ['aā', 'iī', 'uū'], VOWEL = 'aiuāīū';
const P = { floor: 7, near: 2, length: 1, lost: 4.5, lostVowel: 3, more: 3, odd: 5, oddSound: 2.4, skip: 7, skipFar: 0.05, back: 3, before: 6, missed: 0.8, torn: 1.5, sure: 6, still: 2.5, wrong: 6, tell: 4, far: 24, stray: 1.7, strange: 16, doubt: 2 };
const LIST = 60, BACK = 30;

class Follow {
  // tokens: the sounds of the model from 1 on, 0 is none. words[i] = { forms: ways to say it, first: whether a verse begins with it }. phrases: what may be said before the beginning.
  constructor(tokens, words, phrases = []) {
    this.ids = new Map([...tokens].map((t, i) => [t, i + 1])); this.size = this.ids.size + 1; this.none = this.ids.get('§') ?? -1; this.soft = new Set([...VOWEL].map((v) => this.ids.get(v))); const id = (t) => this.ids.get(t); this.weak = [id('ظ'), id('ء')];
    // What the model may hear for a sound of the text, and what that costs.
    this.like = Array.from({ length: this.size }, (_, i) => [[i, 0]]); const pair = (list, c) => { for (const [a, b] of list) if (id(a) && id(b)) { this.like[id(a)].push([id(b), c]); this.like[id(b)].push([id(a), c]); } }; pair(SAME, 0); pair(LENGTH, P.length); pair(NEAR, P.near);
    this.tokens = tokens; this.words = words; let first = 0; this.verse = words.map((w, i) => (w.first ? (first = i) : first)); this.phrases = phrases.map((p) => this.code(p)); this.coded = new Map(); this.price = new Float64Array(this.size); this.when = []; this.state = 'off';
  }
  // How long ago the last n sounds began, in seconds.
  since(n) { return this.when.length ? this.time - this.when[Math.max(0, this.when.length - n)] : 0; }
  code(f) { return Uint8Array.from([...f].map((t) => this.ids.get(t)).filter(Boolean)); }
  forms(w) { let f = this.coded.get(w); if (!f) this.coded.set(w, (f = this.words[w].forms.map((x) => this.code(x)))); return f; }
  // Begins to listen. starts: words where the person may begin, as [word, price].
  // The verses come in their order. Back is only to words of the verse that is due, or to the last words of the one before, to join them; to say a verse before once more is a mistake.
  back(v, due) { const a = this.verse[v]; return due < this.words.length && a === this.verse[due] ? true : v !== a && v >= due - 4 && a === this.verse[due - 1] && (due === this.words.length || this.verse[due] === due); }
  begin(starts) { this.ends = []; this.stray = 10; this.at = -1; this.state = 'find'; this.said = ''; this.total = this.sure = 0; this.last = 0; this.time = 0; this.open(starts, this.phrases); }
  // ---- readings ----
  // A row holds, for one way to say one word, the readings that have got to each of its sounds: L where the sound is still heard, B after it.
  // c is the price, h what was said so far as a chain of nodes, e the first mistake in it.
  row(f) { const n = f.length + 1, inf = () => new Float64Array(n).fill(Infinity), nil = () => Array(n).fill(null); return { f, Lc: inf(), Lh: nil(), Le: nil(), Bc: inf(), Bh: nil(), Be: nil() }; }
  open(starts, phrases = [], due = null) {
    this.opening = phrases; this.due0 = due; this.starts = starts; this.base = null; this.count = 0; this.pre = 0.5; this.grid = new Map(); this.odd = new Map(); this.lead = phrases.map((f) => this.row(f)); for (const r of this.lead) { r.Bc[0] = 0.5; this.drop(r); } for (const [w, c] of starts) this.enter(w, c, this.root(c), null);
    // While the reciter speaks, the person may have begun with that word already: then only the rest of it is heard.
    if (this.over && due != null) for (const r of this.grid.get(due)) for (let j = 1; j <= r.f.length / 2; j++) if (j * P.missed < r.Bc[j]) { r.Bc[j] = j * P.missed; r.Bh[j] = this.root(j * P.missed); r.Be[j] = null; }
    // Where one word is due, to begin with a verse before it is a mistake.
    if (due != null) for (let v = due - 1; v >= Math.max(0, due - BACK); v--) if (this.words[v].first && !this.back(v, due)) { const m = { kind: 'odd', w: due, c: P.before, n: this.total, p: this.root(0) }; this.enter(v, P.before, m, m); }
  }
  // Where a reading begins, and what the beginning cost.
  root(c) { return { kind: 'root', c, n: this.total, p: null }; }
  loss(k) { return this.soft.has(k) ? P.lostVowel : this.weak.includes(k) ? 2 : P.lost; } // the model often misses a ظ, and a breath or a click hides a hamza
  // Sounds of the text that were not heard.
  drop(r) { const { f, Bc, Bh, Be, Lc, Lh, Le } = r; for (let j = 1; j <= f.length; j++) { const l = Lc[j - 1] < Bc[j - 1], c = (l ? Lc[j - 1] : Bc[j - 1]) + this.loss(f[j - 1]); if (c < Bc[j]) { Bc[j] = c; Bh[j] = l ? Lh[j - 1] : Bh[j - 1]; Be[j] = l ? Le[j - 1] : Be[j - 1]; } } }
  enter(w, c, h, e) {
    if (w < 0 || w >= this.words.length) return; let g = this.grid.get(w); if (!g) this.grid.set(w, (g = this.forms(w).map((f) => this.row(f)))); for (const r of g) if (c < r.Bc[0]) { r.Bc[0] = c; r.Bh[0] = h; r.Be[0] = e; this.drop(r); }
  }
  step(r, blank) {
    const { f, Lc, Lh, Le, Bc, Bh, Be } = r, price = this.price; let best = Infinity;
    for (let j = f.length; j >= 0; j--) {
      const b = Math.min(Bc[j], Lc[j]) + blank, bl = Lc[j] < Bc[j], bh = bl ? Lh[j] : Bh[j], be = bl ? Le[j] : Be[j];
      if (j) { const same = j > 1 && f[j - 1] === f[j - 2]; let c = Lc[j], h = Lh[j], e = Le[j]; if (Bc[j - 1] < c) { c = Bc[j - 1]; h = Bh[j - 1]; e = Be[j - 1]; } if (!same && Lc[j - 1] < c) { c = Lc[j - 1]; h = Lh[j - 1]; e = Le[j - 1]; } Lc[j] = c + price[f[j - 1]]; Lh[j] = h; Le[j] = e; if (Lc[j] < best) best = Lc[j]; }
      Bc[j] = b; Bh[j] = bh; Be[j] = be; if (b < best) best = b;
    }
    this.drop(r); return best;
  }
  // One moment of 40 ms at time t (seconds). lp: how likely each sound is, as logarithms, 0 for none.
  hear(lp, t) {
    this.time = t; let top = 0; for (let i = 1; i < this.size; i++) if (lp[i] > lp[top]) top = i; const z = lp[top], none = this.none > 0 ? Math.max(lp[0], lp[this.none]) : lp[0]; if (top === this.none) top = 0;
    const fresh = top && top !== this.last; this.last = top; if (fresh) { this.said = (this.said + this.tokens[top - 1]).slice(-60); this.count++; this.total++; this.when.push(t); if (this.when.length > 40) this.when.shift(); this.quiet = 0; } else if (!top) this.quiet = (this.quiet || 0) + 1;
    if (!top && lp[0] > -0.02) return this.quiet === 9 || this.quiet === 25 ? this.settle(true) : [];
    const blank = Math.min(z - none, P.more); for (let i = 1; i < this.size; i++) { let c = P.floor; for (const [k, d] of this.like[i]) c = Math.min(c, z - lp[k] + d); this.price[i] = Math.max(0, c); }
    let best = Infinity; for (const g of this.grid.values()) for (const r of g) best = Math.min(best, this.step(r, blank)); for (const o of this.odd.values()) { if (fresh) { o.c += P.oddSound; o.n++; } best = Math.min(best, o.c); }
    // The rest of a word that was begun before the listening, or a cough, is let pass.
    if (this.count <= this.stray && fresh) { this.pre += P.stray; if (this.pre < best + P.far) for (const [w, c] of this.starts) this.enter(w, this.pre + c, this.root(this.pre + c), null); }
    if (this.lead.length) { let end = Infinity; for (const r of this.lead) { best = Math.min(best, this.step(r, blank)); end = Math.min(end, r.Lc[r.f.length], r.Bc[r.f.length]); } if (end < best + P.far) { for (const [w, c] of this.starts) this.enter(w, end + c, this.root(end + c), null); for (const r of this.lead) if (end + 0.5 < r.Bc[0]) { r.Bc[0] = end + 0.5; this.drop(r); } } }
    this.links(best); if (!top) return this.quiet === 9 || this.quiet === 25 ? this.settle(true) : []; return this.settle(false);
  }
  // From the end of one word to the next, and all that a person may do instead.
  links(best) {
    const far = best + P.far, ends = [], any = [], n = this.total;
    for (const [w, g] of this.grid) {
      let end = null, mid = null; for (const r of g) { const N = r.f.length; for (let j = 0; j <= N; j++) for (const [C, H, E] of [[r.Lc, r.Lh, r.Le], [r.Bc, r.Bh, r.Be]]) { const c = C[j]; if (c > far) continue; if (j === N) { if (!end || c < end.c) end = { c, h: H[j], e: E[j] }; } else if (j && (!mid || c < mid.c)) mid = { c, h: H[j], e: E[j], late: j > N / 2 }; } }
      if (end) { const node = { w, c: end.c, cost: end.c - (end.h?.c ?? 0), n, p: end.h }; ends.push([w, end.c, node, end.e]); any.push([w, end.c, node, end.e]); } if (mid) any.push([w, mid.c + P.torn, mid.h, mid.e, true, mid.late && this.words[w + 1]?.first]);
    }
    for (const [w, c, h, e] of ends) this.enter(w + 1, c, h, e);
    // Words left out: from the end of one word to a later one.
    for (const [w, c, h, e] of ends) for (let v = w + 2; v <= Math.min(w + LIST, this.words.length - 1); v++) { const d = c + P.skip + (v - w) * P.skipFar + (this.words[v].first || v === w + 2 ? 0 : 2); if (d > far) continue; const m = { kind: 'skip', w: w + 1, to: v, c: d, n, p: h }; this.enter(v, d, m, e || m); }
    // Taken up again from an earlier word. That is no mistake, but a verse before the one that is due is. Whoever has almost ended a verse has rather ended it than stopped to begin it again.
    for (const [w, c, h, e, mid, late] of any) for (let v = w, due = mid ? w : w + 1; v >= Math.max(0, w - BACK); v--) { const own = this.back(v, due); if (!own && !this.words[v].first) continue; const d = c + (own ? P.back : P.before) + (late && own && v < w ? P.torn + P.more : 0) + (this.words[v].first || v >= w - 4 ? 0 : 1.5); if (d > far) break; if (!own) { const m = { kind: 'odd', w: due, c: d, n, p: h }; this.enter(v, d, m, e || m); continue; } this.enter(v, d, { kind: 'back', w: v, due: mid ? w : w + 1, c: d, n, p: h }, e); }
    // Something else than the word that is due.
    const other = (v, c, h, e) => { const d = c + P.odd, o = this.odd.get(v); if (d > far || (o && o.c <= d)) return; const m = { kind: 'odd', w: v, c: d, n, p: h }; this.odd.set(v, { c: d, h: m, e: e || m, n: 0 }); };
    for (const [w, c, h, e] of ends) other(w + 1, c, h, e); for (const [w, c, h, e, mid] of any) if (mid) other(w, c - P.torn, h, e);
    for (const [v, o] of this.odd) { if (o.c > far) { this.odd.delete(v); continue; } if (o.n) { this.enter(v + 1, o.c, o.h, o.e); this.enter(v, o.c + 1, o.h, o.e); } }
    for (const [w, g] of this.grid) { let live = false; for (const r of g) for (const C of [r.Lc, r.Bc]) for (let j = 0; j < C.length; j++) if (C[j] > far) C[j] = Infinity; else live = true; if (!live) this.grid.delete(w); }
  }
  // All readings that are not much dearer than the best one, the best one first.
  alive(room) {
    const all = []; for (const [w, g] of this.grid) for (const r of g) { const N = r.f.length; for (let j = N ? 1 : 0; j <= N; j++) { const l = r.Lc[j] < r.Bc[j], c = l ? r.Lc[j] : r.Bc[j]; if (c < Infinity) all.push({ c, w, j, end: j === N, last: j === N - 1 && N > 3, h: l ? r.Lh[j] : r.Bh[j], e: l ? r.Le[j] : r.Be[j] }); } }
    for (const [w, o] of this.odd) all.push({ c: o.c, w, odd: true, h: o.h, e: o.e }); for (const r of this.lead) all.push({ c: Math.min(...r.Bc, ...r.Lc), lead: true, h: null, e: null });
    all.sort((a, b) => a.c - b.c); this.clean = all.find((x) => !x.e)?.c ?? Infinity; const top = all[0]?.c ?? 0; return all.filter((x) => x.c <= top + room);
  }
  settle(still) {
    let all = this.alive(still ? P.still : P.sure); let top = all[0]; if (!top) return [];
    // In a silence a word that has been said to its last sound is at its end, and not waiting for the longer way to say it.
    if (still && !top.end && top.last) { const x = this.alive(P.still + 1).find((y) => y.end && y.w === top.w && y.h === top.h); if (x) { all = all.filter((y) => y.w !== x.w || y.h !== x.h); all.unshift(x); top = x; } }
    if (still && top.end) all = all.filter((x) => x === top || x.w !== top.w || x.end || x.c < top.c || x.h !== top.h); if (this.state === 'look') return []; if (this.state === 'find') return this.find(all, still);
    // A mistake: no reading without one is nearly as likely.
    this.unsure = top.e && !still ? this.clean - top.c : 0; if (top.e && this.clean - top.c >= P.tell) {
      // Verses that begin alike: that the whole verse was left out says more than a wrong word in it.
      const left = top.e.kind !== 'skip' && all.find((x) => x.e?.kind === 'skip' && this.words[x.e.to].first && x.c <= top.c + 2); if (left) top = left; let after = 0; for (let h = top.h; h && h !== top.e; h = h.p) if (!h.kind) after++; return this.mistake(top.e, after); }
    // Nothing that may be said here is like what was heard.
    if (top.c - (this.base?.c ?? 0) >= P.strange) return this.mistake(top.e || { kind: 'odd', w: top.w ?? this.at, p: top.h });
    // The words that every likely reading holds. In a silence, a word that has been said to its end counts too.
    const chain = (x) => { const s = []; if (still && x.end) s.push({ w: x.w, c: x.c, cost: x.c - (x.h?.c ?? 0), n: this.total, p: x.h }); for (let h = x.h; h && h !== this.base; h = h.p) s.push(h); return s.reverse(); }, key = (h) => `${h.kind || ''}${h.w}`, mine = chain(top), others = all.slice(1).map((x) => new Set(chain(x).map(key)));
    const sure = []; for (const x of mine) { if (!others.every((s) => s.has(key(x)))) break; sure.push(x); }
    // One word like an earlier one does not mean that the person went back to it.
    for (let back; (back = sure.findLastIndex((x) => x.kind === 'back')) >= 0 && sure.length - back < 3; ) sure.length = back; return this.take(sure);
  }
  take(list) {
    const out = []; for (const x of list) { if (x.done) continue; x.done = true; this.base = x; if (x.kind === 'back') { this.at = x.w; out.push({ type: 'back', word: x.w }); continue; } if (x.kind || x.w < this.at) continue; if (x.cost >= P.wrong) return [...out, ...this.wrong({ w: x.w, cost: x.cost })]; this.at = x.w + 1; this.over = false; this.sure = x.n; this.ends.push([x.w, this.time - this.since(this.total - x.n)]); if (this.ends.length > 12) this.ends.shift(); out.push({ type: 'word', word: x.w, t: this.time, cost: x.cost }); }
    return out;
  }
  mistake(e, after = 0) {
    // It only looked like an earlier word: then the word that was due is meant, and what came after the leap does not count.
    let due = e, before = [], k = 0; for (let h = e.p; h && h !== this.base; h = h.p) { if (h.kind === 'back' && k < 3) { due = { kind: 'odd', w: h.due }; before = []; k = 0; continue; } if (!h.kind) k++; before.push(h); }
    const out = this.take(before.reverse()); if (out.at(-1)?.type === 'mistake') return out;
    // A few sounds like a word in the middle of a later verse do not mean that all before it was left out.
    if (due.kind === 'skip' && !after && !this.words[due.to].first && this.verse[due.to] !== this.verse[due.w]) due = { kind: 'odd', w: due.w }; return [...out, ...this.wrong(due)];
  }
  // Says what was wrong, and waits: at the word that was due, at an earlier one, or where the person has got to.
  // Whoever went on while the reciter spoke is heard from the middle of a word further on. That first word is let pass.
  // A word that was right stays right: something wrong after it belongs to the next one. Only where two verses begin alike, the first words may have been those of the later verse.
  wrong(e) { if (e.w < this.at && !(e.kind === 'skip' && e.w === this.verse[this.at] && this.words[e.to].first)) e = { kind: 'odd', w: this.at }; if (this.over && e.w > this.due[0]) { this.over = false; if (e.w <= this.due[0] + 4 || this.verse[e.w] === this.verse[this.due[0]]) { this.again(e.w); return []; } e = { kind: 'odd', w: this.due[0] }; } const w = e.w, skip = e.kind === 'skip', m = { type: 'mistake', kind: skip ? 'skip' : 'wrong', word: w, to: skip ? e.to : w + 1, sounds: this.said.slice(-24), heard: Math.min(24, this.total - this.sure), t: this.time, cost: e.cost }; this.was = this.trace(); this.at = w; this.due = [w, m.to]; this.again(w, m.to); return [m]; }
  // What a second listening needs: the last right words with the time of their end, and where the listening began.
  trace() { return { ends: this.ends, open: [this.starts, this.opening, this.due0], over: this.over, due: this.due }; }
  // A second opinion on what comes after word v: goes over the last sounds without deciding anything.
  look(v) { const s = [[v + 1, 0]]; for (const [k, c] of [[v, 0.5], [v + 2, 1], [v - 1, 1]]) if (k >= 0 && k < this.words.length) s.push([k, c]); this.quietly(s); }
  quietly(...s) { this.ends = []; this.stray = 5; this.said = ''; this.total = this.sure = this.last = this.quiet = this.time = 0; this.at = 0; this.state = 'look'; this.open(...s); }
  // Then: can it be that all was right after all, up to word w? If so, it goes on from here.
  fine(w) {
    this.at = w; const all = this.alive(P.sure), top = all[0]; if (!top || this.total < 6 || this.clean - top.c >= P.doubt) return false; const x = all.find((y) => !y.e && !y.lead); if (!x || x.c - this.pre0(x) >= P.strange || x.w < w - 1 || (x.w === w - 1 && !x.end)) return false;
    for (let h = x.h; h; h = h.p) if (!h.kind && h.w >= this.at && h.cost >= P.wrong) return false; this.state = 'on'; return true;
  }
  pre0(x) { let h = x.h; while (h?.p) h = h.p; return h ? h.c : 0; }
  // Listens again after a mistake, when what was heard in between does not count.
  resume() { this.last = this.quiet = 0; this.at = this.due[0]; this.over = true; this.again(...this.due); }
  // The person said where to go on: at word w. Before it may come what is said before a recitation.
  jump(w) { this.stray = 10; this.said = ''; this.total = this.time = 0; this.due = [w, w + 1]; this.resume(); this.over = false; this.open(this.starts, this.phrases, w); }
  // Where it may go on after word w was called wrong: there, a little further on where the reciter has got to, or earlier in the same verse.
  around(w, to = w + 1) {
    const s = [[w, 0]], n = this.words.length; for (let v = w + 1; v <= Math.min(w + 4, n - 1); v++) s.push([v, v === w + 1 ? 0.5 : 2]); for (let v = w - 1; v >= Math.max(0, w - BACK) && this.back(v, w); v--) s.push([v, this.words[v].first ? 1 : 2.5]); for (let v = Math.max(to, w + 5); v <= Math.min(to + 12, n - 1) && this.verse[v] === this.verse[w]; v++) s.push([v, 2.5]); return s;
  }
  again(w, to) { this.ends = []; this.sure = this.total; this.state = 'on'; this.open(this.around(w, to), [], w); }
  // Where did the person begin?
  find(all, still) {
    const top = all[0]; if (top.lead || top.e || this.count < 6 || (this.count < 9 && !still)) return []; const root = (x) => { let h = x.h, w = x.w; for (; h; h = h.p) if (h.kind !== 'root') w = h.w; return w; }, mine = root(top), rival = all.find((x) => !x.lead && Math.abs(root(x) - mine) > 3);
    if (top.c / this.count > 0.7 || (rival && rival.c - top.c < 3 && this.count < 25)) return []; this.state = 'on'; this.at = mine; this.lead = []; return [{ type: 'found', word: mine }, ...this.settle(still)];
  }
}
module.exports = { Follow };
