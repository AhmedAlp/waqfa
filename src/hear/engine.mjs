// Listens to a recitation from memory. Sound goes in, marks come out. It needs nothing from Electron or the page, only Node or a browser.
// The engine is Tilawa v6 (MIT). It works on this PC: createEngine sends nothing anywhere, unlike the package's createTilawa.
import * as ort from 'onnxruntime-web/wasm';
import { createEngine, createV6Verifier, loadReferenceIndex, MODEL_REGISTRY, ortBackend } from '@tilawa/core';
import { Vad } from '../../node_modules/@tilawa/core/dist/runtime/audio.js'; // the package does not name it
import judge from './judge.js';

// files: { model, verifier, wasm } as bytes, { reference, phrases } as objects.
export async function load(files) {
  Object.assign(ort.env.wasm, { numThreads: 1, wasmBinary: files.wasm }); ort.env.logLevel = 'error';
  const tier = MODEL_REGISTRY.tiers.find((t) => t.tier === 'lite'), check = MODEL_REGISTRY.verifier, options = { executionProviders: ['wasm'], intraOpNumThreads: 1 };
  const backend = await ortBackend(ort, files.model, 'web', options), verifier = createV6Verifier(check.manifest, await ortBackend(ort, files.verifier, 'web', options));
  const reference = loadReferenceIndex(files.reference), engine = createEngine({ reference, phrases: files.phrases, requireVerifier: true, model: { manifest: tier.manifest, backend, supported: tier.supported, verifier, gate: MODEL_REGISTRY.gate, shift10ms: tier.manifest.shift10ms } });
  const words = [], keys = [], places = new Map(); for (const w of reference.words) { const k = `${w.surah}:${w.ayah}`; if (!places.has(k)) { places.set(k, keys.length); keys.push([w.surah, w.ayah]); words.push(0); } words[places.get(k)]++; }
  return {
    words,
    // Hears the verses 'from' to 'to', counted from 0. 'show' is called with the marks each time they change.
    start(from, to, show) {
      const ref = (n) => ({ surah: keys[n][0], ayah: keys[n][1] }), session = engine.startMemorization({ from: ref(from), to: ref(to) }, { confirm: { after: 'delay', ms: 1500 } });
      const j = new judge.Judge(words, (s, a) => places.get(`${s}:${a}`) ?? -1, from, to), vad = new Vad(); let ending = null;
      session.subscribe((e) => { if (j.event(e)) show(j.view()); });
      return {
        // One channel of sound, 16000 samples a second. Silence is left out before the engine sees it.
        async push(samples) { if (ending) return; const x = vad.push(samples); if (x.length) await session.pushAudio(x, 16000); },
        end() { return (ending ??= (async () => { await session.end(); j.ended = true; const v = j.view(); show(v); session.dispose(); return v; })()); },
      };
    },
  };
}
