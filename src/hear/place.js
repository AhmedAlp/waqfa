'use strict';
// Finds where in the Quran something was said, from its sounds alone. Sounds that are easily taken for each other count as one.
const ONE = { ɫ: 'ل', ʀ: 'ر', ŋ: 'ن', ɱ: 'م', Q: 'ق', T: 'ط', B: 'ب', J: 'ج', D: 'د', ā: 'a', ī: 'i', ū: 'u' };
class Places {
  // words: the sounds of every word, in order.
  constructor(words) { this.ids = new Map(); const all = [], at = []; let last = -1; words.forEach((f, w) => { for (const c of this.code(f)) { if (c === last) continue; all.push(c); at.push(w); last = c; } }); this.all = Uint8Array.from(all); this.at = Uint32Array.from(at); }
  code(s) { const out = []; for (const c of s) { const k = ONE[c] || c; let i = this.ids.get(k); if (!i) this.ids.set(k, (i = this.ids.size + 1)); if (out.at(-1) !== i) out.push(i); } return out; }
  // The one place where these sounds are said: { word, end, cost }, or null where there is none or more than one. 'part': how much may differ.
  find(sounds, part = 0.2) {
    const q = this.code(sounds), n = q.length, N = this.all.length; if (n < 8) return null; let row = new Uint8Array(n + 1), from = new Uint32Array(n + 1), next = new Uint8Array(n + 1), start = new Uint32Array(n + 1); for (let j = 0; j <= n; j++) row[j] = j;
    const most = Math.floor(n * part), hits = [];
    for (let i = 0; i < N; i++) {
      const c = this.all[i]; next[0] = 0; start[0] = i + 1;
      for (let j = 1; j <= n; j++) { let v = row[j - 1] + (q[j - 1] === c ? 0 : 1), s = from[j - 1]; if (row[j] + 1 < v) { v = row[j] + 1; s = from[j]; } if (next[j - 1] + 1 < v) { v = next[j - 1] + 1; s = start[j - 1]; } next[j] = v; start[j] = s; }
      if (next[n] <= most) { const h = hits.at(-1); if (h && i - h.end < n) { if (next[n] < h.cost) Object.assign(h, { cost: next[n], end: i, start: start[n] }); } else hits.push({ cost: next[n], end: i, start: start[n] }); }
      [row, next] = [next, row]; [from, start] = [start, from];
    }
    hits.sort((a, b) => a.cost - b.cost); const h = hits[0]; if (!h || (hits[1] && hits[1].cost <= h.cost + 1)) return null; return { word: this.at[h.start], end: this.at[h.end], cost: h.cost };
  }
}
module.exports = { Places };
