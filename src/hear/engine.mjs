// Listens to a recitation from memory. Sound goes in, marks come out. It needs nothing from Electron or the page, only Node or a browser.
// The model that hears the sounds is Tilawa v6 (MIT). It works on this PC and sends nothing anywhere, unlike the package's createTilawa.
// What the sounds mean is worked out here: follow.js lays them over the text, marks.js keeps the result, place.js finds what was said elsewhere.
import * as ort from 'onnxruntime-web/wasm';
import { createV6StreamListener, loadReferenceIndex, MODEL_REGISTRY, ortBackend } from '@tilawa/core';
import { alignWordsCtc40ms, legalForms, normalizePhonemesForReference, PosteriorFrames } from '../../node_modules/@tilawa/core/dist/engine/index.js'; // the package does not name these
import follow from './follow.js'; import marks from './marks.js'; import place from './place.js';

// The softest moment between two times, in seconds: there one word is cut from the next.
function quietest(x, from, to) {
  const step = 80, half = 160; let best = Infinity, at = Math.max(0, from); for (let i = Math.max(half, Math.round(from * 16000)); i <= Math.min(x.length - half, to * 16000); i += step) { let e = 0; for (let k = i - half; k < i + half; k++) e += x[k] * x[k]; if (e < best) { best = e; at = i / 16000; } }
  return at;
}

// The words of the Quran as follow.js wants them: every way each may be said.
export function text(reference, phrases) {
  const said = (name) => phrases.phrases.filter((p) => p.name === name).map((p) => normalizePhonemesForReference(p.p, reference)), all = reference.words.map((w, i) => ({ forms: [...new Set(legalForms(reference, i).filter(Boolean))].slice(0, 6), first: w.word === 1 })), start = (s, f) => all[reference.words.findIndex((w) => w.surah === s)].forms.push(...f), at = (s, a, k) => all[reference.words.findIndex((w) => w.surah === s && w.ayah === a && w.word === k)];
  const basmala = all.slice(0, 4).map((w) => w.forms[0]).join(''), more = (forms, before) => [...forms, ...before.map((b) => b + forms[0])];
  reference.words.forEach((w, i) => { const x = all[i], f = x.forms[0] || ''; if (!x.first || !i) return;
    // Joined to the verse before, "Allah" and "al-" lose their first sound.
    if (/^ءa(ɫ|ل[^aiuāīū])/.test(f)) x.forms.push(f.slice(2)); if (w.ayah === 1 && w.surah !== 9) x.forms = more(x.forms, [basmala]); });
  start(2, said('amin').map((a) => a + all[reference.words.findIndex((w) => w.surah === 2)].forms[0])); at(2, 255, 47).forms.push('حiبuهuمā'); // what the model hears of "hifzuhuma", with most reciters
  return { words: all, before: [...said('istiadha'), ...said('amin'), ...said('takbir'), basmala] };
}

// For the second listening: how many seconds before the doubt it begins, how much sound before that it needs, and how strong a doubt starts it.
const BEFORE = 0.8, LEAD = 0.4, DOUBT = 1, LONG = 4, QUICK = 80; // ms for a third of a second of sound

// files: { model, wasm } as bytes, { reference, phrases } as objects. quick: another measure than QUICK, for a phone, which has the page to draw as well.
export async function load(files) {
  Object.assign(ort.env.wasm, { numThreads: 1, wasmBinary: files.wasm }); ort.env.logLevel = 'error';
  const tier = MODEL_REGISTRY.tiers.find((t) => t.tier === 'lite'), backend = await ortBackend(ort, files.model, 'web', { executionProviders: ['wasm'], intraOpNumThreads: 1 }), reference = loadReferenceIndex(files.reference), quran = text(reference, files.phrases); let known = null; const find = (s, part) => (known ??= new place.Places(quran.words.map((w) => w.forms[0] || ''))).find(s, part);
  const words = [], keys = [], places = new Map(); for (const w of reference.words) { const k = `${w.surah}:${w.ayah}`; if (!places.has(k)) { places.set(k, keys.length); keys.push([w.surah, w.ayah]); words.push(0); } words[places.get(k)]++; }
  const ids = new Map([...tier.manifest.tokens].map((t, i) => [t, i + 1])), first = []; let k = 0; for (const n of words) { first.push(k); k += n; }
  return {
    words,
    // Where each word of verse n is in a recording of it: [from, to, how sure] in seconds and -10 to 0, or null. 'basmala': the recording says it first.
    // The model says which sound is heard when, and the words are laid over that in their order. 'turn' runs one piece of the work, so that a long verse does not hold up the listening.
    async places(samples, n, basmala = false, turn = (fn) => fn()) {
      const list = (n) => Array.from({ length: words[n] }, (_, i) => first[n] + i), all = [...(basmala ? list(0) : []), ...list(n)], ear = createV6StreamListener(tier.manifest, backend), rows = new PosteriorFrames(tier.manifest.vocabSize);
      const add = (got) => { for (const c of got) if (c.evidence.posteriors) rows.append(c.evidence.posteriors); }; const piece = tier.manifest.stride10ms * 160; for (let i = 0; i < samples.length; i += piece) await turn(async () => add(await ear.pushAudio(samples.subarray(i, i + piece), 16000))); await turn(async () => add(await ear.end()));
      const at = alignWordsCtc40ms(rows, reference, all, rows.startFrame, rows.endFrame, { shift10ms: tier.manifest.shift10ms, tokenToId: ids }); if (at?.length !== all.length) return null;
      const cuts = [quietest(samples, at[0].start10 / 100 - 0.15, at[0].start10 / 100 + 0.02)]; at.forEach((x, i) => { const to = at[i + 1]; cuts.push(to ? quietest(samples, Math.min(x.end10, to.start10) / 100 - 0.04, Math.max(x.end10, to.start10) / 100 + 0.04) : samples.length / 16000); });
      return at.map((x, i) => [cuts[i], cuts[i + 1], x.meanLogProb]).slice(-words[n]);
    },
    // Hears a recitation that begins somewhere from verse 'from' to 'to', counted from 0, or anywhere else in the Quran. With 'hint' it begins at that verse and nowhere else.
    // 'show' is called with the marks each time they change. After a mistake (marks.fix) nothing is heard until go().
    start(from, to, hint, show) {
      const follower = () => new follow.Follow(tier.manifest.tokens, quran.words, quran.before), m = new marks.Marks(words), starts = []; for (let v = from; v <= to; v++) for (let i = 0; i < words[v]; i++) starts.push([first[v] + i, i ? 4 : 1]);
      // An ear hears the sound and lays it over the text. 'from' is where in the sound it began, in samples.
      const listen = (f, from) => ({ ear: createV6StreamListener(tier.manifest, backend), rows: new PosteriorFrames(tier.manifest.vocabSize), f, from }), PIECE = tier.manifest.stride10ms * 160;
      let now, f, held = false, over = false, time = 0, pushed = 0, tape = [], doubts = [], suspect = null, kept = [], tried = 0, second = null, cost = 0;
      const fresh = (g = f) => { f = g; now = listen(f, pushed); time = pushed / 16000; second = null; tape = []; }, keep = (x) => { tape.push(x); pushed += x.length; while (tape.length > 1 && tape.reduce((n, y) => n + y.length, 0) - tape[0].length > 160000) tape.shift(); };
      // The sound from sample 'from' on, as far as it is kept.
      const since = (from) => { const n = tape.reduce((n, y) => n + y.length, 0), x = new Float32Array(n); let i = 0; for (const y of tape) { x.set(y, i); i += y.length; } return x.subarray(Math.max(0, from - (pushed - n))); };
      // What was said when the person was not where they should be: the last sounds, or null.
      const elsewhere = (sounds, part) => { const p = find(sounds, part); return p && !(p.word < 4) ? p : null; };
      const hear = (row) => {
        let got = f.hear(row, (time += 0.04)); if (f.state === 'find') {
          // Not on these pages: look in the whole Quran, and go over it again from there.
          kept.push(Float32Array.from(row)); if (kept.length > 1500) kept.shift(); if (f.count >= 16 && f.count - tried >= 4) { tried = f.count; const p = elsewhere(f.said.slice(-32), 0.2); if (p) { const old = kept; kept = []; f.begin([[p.word, 0], [p.word + 1, 0.5], ...(p.word ? [[p.word - 1, 0.5]] : [])]); got = []; for (const [k, r] of old.entries()) { got.push(...f.hear(r, time - (old.length - 1 - k) * 0.04)); if (got.at(-1)?.type === 'mistake') break; } if (f.state === 'find') { f.begin(starts); kept = []; tried = 0; } } else if (f.count > 40) { f.begin(starts); kept = []; tried = 0; } }
        } else kept = [];
        tell(got);
      };
      const tell = (got) => { for (const e of got) { if (e.type === 'mistake') { held = true; if (e.sure !== true && doubts.filter((w) => w === e.word).length < 2) { suspect = e; break; } if (e.kind === 'wrong') { const p = elsewhere(e.sounds.slice(-e.heard), 0.15); if (p && (p.end < e.word - 3 || p.word > e.word + 3)) e.place = p.word; } } m.event(e); } if (got.length && !suspect) show(m.view()); };
      // The model hears best when it begins anew. So before a word is called wrong, the last sounds are heard a second time.
      // That begins as soon as there is a doubt, so that the answer is there when it is needed.
      const begin = ({ ends }) => {
        const b = ends.findLast(([, t]) => time - t >= BEFORE), kept = pushed - tape.reduce((n, y) => n + y.length, 0), piece = (at) => (at - now.from) / PIECE;
        return { b, at: now.from + PIECE * Math.max(0, b ? Math.floor(piece((b[1] - LEAD) * 16000)) : 0, Math.ceil(piece(kept))) };
      };
      const recheck = async (was) => {
        const { b, at } = begin(was), g = follower(); if (b) g.look(b[0]); else { Object.assign(g, { over: was.over, due: was.due }); g.quietly(...was.open); } g.time = at / 16000; second = listen(g, at); await more(since(at));
      };
      const more = async (x) => { const s = second; for (const c of await s.ear.pushAudio(x, 16000)) { const p = c.evidence.posteriors; if (!p) continue; s.rows.append(p); for (let k = 0; k < p.nFrames; k++) s.f.hear(s.rows.row(p.startFrame + k), s.f.time + 0.04); s.rows.dropBefore(p.startFrame + p.nFrames - 2); } };
      const again = async () => {
        const e = suspect; suspect = null; doubts.push(e.word); if (!second) await recheck(f.was); const s = second; second = null; held = false; if (s.f.fine(e.word)) { now = s; f = s.f; time = f.time; return show(m.view()); } e.sure = true; tell([e]);
      };
      const deal = (got) => { const { rows } = now; for (const c of got) { const p = c.evidence.posteriors; if (!p) continue; rows.append(p); for (let k = 0; k < p.nFrames && !held; k++) hear(rows.row(p.startFrame + k)); rows.dropBefore(p.startFrame + p.nFrames - 2); } };
      const take = async (samples) => {
        keep(samples); if (second) await more(samples); const t = performance.now(), got = await now.ear.pushAudio(samples, 16000); if (got.length) cost += ((performance.now() - t) / got.length - cost) / 8; deal(got);
        if (suspect) return again(); if (held || f.state !== 'on') return void (second = null); const old = second && (begin(f.trace()).at - second.from) / 16000 > LONG;
        // A quick computer lets a second ear run along all the time, and begins it anew every few seconds. A slow one waits for a doubt.
        if (f.unsure ? !second && f.unsure >= DOUBT : cost < (files.quick ?? QUICK) ? !second || old : (second = null)) await recheck(f.trace());
      };
      fresh(follower()); if (hint == null) f.begin(starts); else { f.jump(first[hint]); m.from(hint); }
      return {
        // One channel of sound, 16000 samples a second.
        async push(samples) { if (!held && !over) await take(samples); },
        // Listens again after a mistake. What was said in between does not count.
        go() { if (!held) return; held = false; doubts = []; fresh(); f.resume(); },
        // Goes on at verse n, counted from 0, whatever was heard before.
        jump(n) { held = false; suspect = null; doubts = []; kept = []; fresh(follower()); f.jump(first[n]); m.jump(n); show(m.view()); },
        async end() { if (!held) await this.push(new Float32Array(9600)); over = true; if (!held) { deal(await now.ear.end()); if (suspect) await again(); } const v = m.view(); show(v); return v; },
      };
    },
  };
}
