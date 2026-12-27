// Listens to a recitation from memory. Sound goes in, marks come out. It needs nothing from Electron or the page, only Node or a browser.
// The engine is Tilawa v6 (MIT). It works on this PC: createEngine sends nothing anywhere, unlike the package's createTilawa.
import * as ort from 'onnxruntime-web/wasm';
import { createEngine, createV6StreamListener, createV6Verifier, loadReferenceIndex, MODEL_REGISTRY, ortBackend } from '@tilawa/core';
import { Vad } from '../../node_modules/@tilawa/core/dist/runtime/audio.js'; // the package does not name it
import { alignWordsCtc40ms, PosteriorFrames } from '../../node_modules/@tilawa/core/dist/engine/index.js'; // nor these two
import judge from './judge.js';

// The softest moment between two times, in seconds: there one word is cut from the next.
function quietest(x, from, to) {
  const step = 80, half = 160; let best = Infinity, at = Math.max(0, from); for (let i = Math.max(half, Math.round(from * 16000)); i <= Math.min(x.length - half, to * 16000); i += step) { let e = 0; for (let k = i - half; k < i + half; k++) e += x[k] * x[k]; if (e < best) { best = e; at = i / 16000; } }
  return at;
}

// files: { model, verifier, wasm } as bytes, { reference, phrases } as objects.
export async function load(files) {
  Object.assign(ort.env.wasm, { numThreads: 1, wasmBinary: files.wasm }); ort.env.logLevel = 'error';
  const tier = MODEL_REGISTRY.tiers.find((t) => t.tier === 'lite'), check = MODEL_REGISTRY.verifier, options = { executionProviders: ['wasm'], intraOpNumThreads: 1 };
  const backend = await ortBackend(ort, files.model, 'web', options), verifier = createV6Verifier(check.manifest, await ortBackend(ort, files.verifier, 'web', options));
  const reference = loadReferenceIndex(files.reference), engine = createEngine({ reference, phrases: files.phrases, requireVerifier: true, model: { manifest: tier.manifest, backend, supported: tier.supported, verifier, gate: MODEL_REGISTRY.gate, shift10ms: tier.manifest.shift10ms } });
  const words = [], keys = [], places = new Map(); for (const w of reference.words) { const k = `${w.surah}:${w.ayah}`; if (!places.has(k)) { places.set(k, keys.length); keys.push([w.surah, w.ayah]); words.push(0); } words[places.get(k)]++; }
  const ids = new Map([...tier.manifest.tokens].map((t, i) => [t, i + 1])), first = []; let k = 0; for (const n of words) { first.push(k); k += n; }
  return {
    words,
    // Where each word of verse n is in a recording of it: [from, to, how sure] in seconds and -10 to 0, or null. 'basmala': the recording says it first.
    // The model says which sound is heard when, and the words are laid over that in their order. 'turn' runs one piece of the work, so that a long verse does not hold up the listening.
    async places(samples, n, basmala = false, turn = (fn) => fn()) {
      const list = (n) => Array.from({ length: words[n] }, (_, i) => first[n] + i), all = [...(basmala ? list(0) : []), ...list(n)], ear = createV6StreamListener(tier.manifest, backend), rows = new PosteriorFrames(tier.manifest.vocabSize);
      const add = (got) => { for (const c of got) if (c.evidence.posteriors) rows.append(c.evidence.posteriors); }; for (let i = 0; i < samples.length; i += 16000) await turn(async () => add(await ear.pushAudio(samples.subarray(i, i + 16000), 16000))); await turn(async () => add(await ear.end()));
      const at = alignWordsCtc40ms(rows, reference, all, rows.startFrame, rows.endFrame, { shift10ms: tier.manifest.shift10ms, tokenToId: ids }); if (at?.length !== all.length) return null;
      const cuts = [quietest(samples, at[0].start10 / 100 - 0.15, at[0].start10 / 100 + 0.02)]; at.forEach((x, i) => { const to = at[i + 1]; cuts.push(to ? quietest(samples, Math.min(x.end10, to.start10) / 100 - 0.04, Math.max(x.end10, to.start10) / 100 + 0.04) : samples.length / 16000); });
      return at.map((x, i) => [cuts[i], cuts[i + 1], x.meanLogProb]).slice(-words[n]);
    },
    // Hears the verses 'from' to 'to', counted from 0. 'show' is called with the marks each time they change.
    start(from, to, show) {
      const ref = (n) => ({ surah: keys[n][0], ayah: keys[n][1] }), session = engine.startMemorization({ from: ref(from), to: ref(to) }, { confirm: { after: 'delay', ms: 1500 } });
      const j = new judge.Judge(words, (s, a) => places.get(`${s}:${a}`) ?? -1, from, to), vad = new Vad(); let ending = null;
      session.subscribe((e) => { if (j.event(e)) show(j.view()); });
      return {
        // One channel of sound, 16000 samples a second. Silence is left out before the engine sees it.
        async push(samples) { if (ending) return; const x = vad.push(samples); if (x.length) await session.pushAudio(x, 16000); },
        // For a while nothing was heard, because the reciter was speaking. What the person said over it is not counted as left out.
        gap() { j.gap(); },
        end() { return (ending ??= (async () => { await session.end(); j.ended = true; const v = j.view(); show(v); session.dispose(); return v; })()); },
      };
    },
  };
}
