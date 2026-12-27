/* global el, L, Q, Play, Pcm, pref, svg, GI, tab, waqfa, textView, goPage, goVerse, paint, panel, verseSound, shows, info, tool, $ */
// The hidden verses as a test: the person recites, the words appear as they are said, right ones in green and wrong ones in red.
// The listening itself is in src/hear. Nothing that the microphone hears is kept or leaves this PC.
const Test = {
  state: '', view: null, note: '', from: null, last: 0, told: new Set(), holding: false,
  get on() { return ['get', 'load', 'hear', 'fix'].includes(Test.state); },
  get can() { return tab === 'quran' && !textView() && pref('qHide') === '1' && !!Q.pages.length; },
  get start() { return Q.sel != null && shows(Q.sel) ? Q.sel : Q.pages[0].from; },
  name(n) { const s = Q.index.surahs.findLastIndex((x) => x.first <= n); return `${Q.index.surahs[s].name} ${s + 1}:${n - Q.index.surahs[s].first + 1}`; },
  set(state, note = '') { Test.state = state; Test.note = note; Test.show(); },
  async begin() {
    if (Test.on) return; const turn = (Test.turn = (Test.turn || 0) + 1), live = () => turn === Test.turn && Test.on; if (Play.on) Play.stop(); const from = (Test.from = Test.start), have = await waqfa.home('hearHave');
    if (!have.have) { Test.done = 0; Test.mb = have.mb; Test.set('get'); if (!(await waqfa.home('hearGet'))) return live() && Test.set('', L.t('tNoGet')); if (!live()) return; }
    Test.set('load'); let sound; try { sound = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 } }); } catch (e) { return live() && Test.set('', L.t(e.name === 'NotFoundError' ? 'tNoMic' : 'tMicOff')); }
    const drop = () => sound.getTracks().forEach((t) => t.stop()); if (!live()) return drop();
    const page = Q.pages.find((p) => from >= p.from && from <= p.to).page, [end] = await waqfa.home('mushaf', [Math.min(604, page + 19)]);
    await waqfa.home('reciting', true); if (!live() || !(await waqfa.home('hearStart', from, end.to))) { drop(); waqfa.home('reciting', false); return Test.state === 'load' && Test.set('', L.t('tNoStart')); }
    const ctx = new AudioContext({ sampleRate: 16000 }); await ctx.audioWorklet.addModule('mic.js'); const node = new AudioWorkletNode(ctx, 'mic', { numberOfOutputs: 0, channelCount: 1, channelCountMode: 'explicit' }); ctx.createMediaStreamSource(sound).connect(node); Test.close = () => { drop(); ctx.close().catch(() => {}); };
    if (!live()) return Test.close(); node.port.onmessage = (e) => Test.sound(e.data); sound.getTracks()[0].onended = () => Test.end();
    Test.view = null; Test.told = new Set(); Test.cuts.clear(); Test.heard = Date.now(); Test.moved = Date.now(); Test.last = Q.pages.at(-1).to; Q.open.clear(); Q.sel = null; if (Q.panel === 'verse') Q.panel = Q.back || 'mine'; Test.set('hear'); paint(); panel();
    Test.watch = setInterval(() => { if (!Test.can || document.hidden || Play.on) return Test.end(); const now = Date.now(), note = now - Test.heard > 7000 ? 'tQuiet' : now - Test.moved > 15000 && now - Test.heard < 2000 ? 'tLost' : ''; if (Test.state === 'hear' && note !== Test.hint) { Test.hint = note; Test.note = note && L.t(note, { v: Test.name(Test.view?.here?.[0] ?? from) }); Test.show(); } }, 500);
  },
  sound(x) {
    let s = 0; for (const v of x) s += v * v; const db = 10 * Math.log10(s / x.length + 1e-9), up = Math.max(0, Math.min(1, (db + 60) / 45)); $('qTest')?.style.setProperty('--up', up.toFixed(2)); if (Test.state !== 'hear') return; if (db > -50) Test.heard = Date.now(); waqfa.home('hearSound', x);
  },
  shut() { clearInterval(Test.watch); clearTimeout(Test.wait); Test.wait = Test.say = null; Test.busy = false; Test.close?.(); Test.close = null; Test.hint = ''; Test.voice?.close().catch(() => {}); Test.voice = null; },
  end() {
    if (!Test.on) return; const was = Test.state; Test.turn++; Test.shut(); waqfa.home('reciting', false); if (was === 'hear' || was === 'fix') { waqfa.home('hearEnd'); return Test.set('wait'); } waqfa.home('hearStop'); Test.set('');
  },
  clear() { Test.view = null; Test.set(''); paint(); if (Q.panel === 'test') Q.panel = 'mine'; panel(); },
  got({ type, v }) {
    if (type === 'get') { Test.done = v; const b = document.querySelector('#qTest progress'); if (b) b.value = v; return; }
    if (type === 'failed') { Test.shut(); waqfa.home('reciting', false); return Test.set('', L.t('tFailed')); }
    if (type === 'marks' && (Test.on || Test.state === 'wait')) return Test.marks(v);
    if (type === 'end') { if (v?.marks) Test.marks(v.marks); Test.set(Test.view && Object.keys(Test.view.verses).length ? 'done' : '', Test.view ? '' : L.t('tNothing')); if (Test.state === 'done') { Q.panel = 'test'; panel(); } }
  },
  marks(v) {
    if (v.here && String(v.here) !== String(Test.view?.here)) Test.moved = Date.now(); Test.view = v; paint(); Test.show(); if (!Test.on) return;
    const n = v.here?.[0], end = Q.pages.at(-1).to; if (n > end && n <= end + 60 && Test.last !== n) { Test.last = n; goPage(Q.pages.at(-1).page + 1, 1); }
    if (Test.how === 'word' && n != null) { Test.cut(n); if (n < 6235) Test.cut(n + 1); } Test.next();
    if (v.done) Test.end();
  },
  // What follows a mistake: the right word, the whole verse, or only a soft sound.
  get how() { return { 1: 'verse', sound: 'sound' }[pref('qFix')] || 'word'; },
  // The first mistake nobody spoke of yet, as { n, a, b, keys }: the verse, and the words from a to b.
  due() {
    const all = Test.view?.verses || {};
    for (const [k, x] of Object.entries(all)) {
      if (x.mark !== 'bad') continue; const n = +k; if (Test.how !== 'word') { if (!Test.told.has(k)) return { n, a: 1, b: 1, keys: [k] }; continue; }
      const key = (w, m = n) => `${m}:${w}`, past = Math.max(0, ...[...Test.told].filter((t) => t.startsWith(`${n}:`)).map((t) => +t.split(':')[1])) /* what comes before a word that was said is behind the person */, left = (x.wrong.length ? x.wrong : [1]).filter((w) => w > past); if (!left.length) continue; const a = left[0], keys = [key(a)]; let b = a; while (left.includes(b + 1)) keys.push(key(++b));
      // Where much was left out, the first words are enough to go on from, and one help for all the verses that were passed over.
      if (!x.wrong.length || b - a > 3) { b = a + 2; if (x.skipped) for (let m = n + 1; all[m]?.skipped; m++) keys.push(...all[m].wrong.map((w) => key(w, m))); } return { n, a, b, keys };
    }
    return null;
  },
  // A mistake may still be taken back, so it waits a little before it is spoken of.
  next() {
    if (Test.wait || Test.busy || Test.state !== 'hear' || !Test.due()) return;
    Test.wait = setTimeout(() => { Test.wait = null; const d = Test.state === 'hear' && Test.due(); if (!d) return; for (const k of d.keys) Test.told.add(k); if (Test.how === 'word') return void Test.fix(d); Test.tone(); if (Test.how === 'verse') setTimeout(() => Test.state === 'hear' && Test.fix(d), 400); else Test.next(); }, 900);
  },
  // Where the words are in the reciter's recording of a verse. The model that listens finds them, a verse ahead of the person.
  cuts: new Map(),
  cut(n) {
    const who = Play.opt('who'), k = `${who} ${n}`; if (!Test.cuts.has(k)) { Test.cuts.set(k, (async () => {
      const v = await verseSound(n, who); if (!v) return null; const c = new OfflineAudioContext(1, Math.ceil((v.size / Pcm.RATE) * 16000), 16000), b = c.createBuffer(1, v.size, Pcm.RATE), s = c.createBufferSource(); b.copyToChannel(Float32Array.from(v.l, (y, i) => (y + v.r[i]) / 65536), 0); s.buffer = b; s.connect(c.destination); s.start();
      const at = await waqfa.home('hearWords', n, (await c.startRendering()).getChannelData(0), Q.index.surahs.findIndex((x) => x.first === n) > 0 && !!Q.index.reciters.find((r) => r.id === who)?.basmala); return at && { v, at };
    })().catch(() => null).then((x) => { if (!x) Test.cuts.delete(k); return x; })); if (Test.cuts.size > 6) Test.cuts.delete(Test.cuts.keys().next().value); } return Test.cuts.get(k);
  },
  // The words a to b of verse n in the reciter's voice, or null where they cannot be told apart for sure.
  async words({ n, a, b }) {
    const got = await Promise.race([Test.cut(n), new Promise((r) => setTimeout(r, 6000))]), at = got?.at.slice(a - 1, b); if (!at?.length || at.some((x) => x[2] < -1.5)) return null;
    const from = Math.round(at[0][0] * Pcm.RATE), to = Math.min(got.v.size, Math.round(at.at(-1)[1] * Pcm.RATE)), soft = 0.012 * Pcm.RATE, side = (s) => got.v[s].slice(from, to).map((y, i) => y * Math.min(1, i / soft, (to - from - 1 - i) / soft)); return to - from > soft * 4 ? { l: side('l'), r: side('r'), size: to - from } : null;
  },
  // Two short soft notes: something was not right.
  tone() { if (info?.settings?.muted) return; const c = new AudioContext(), g = c.createGain(), t = c.currentTime; g.connect(c.destination); g.gain.setValueAtTime(0, t); for (const [i, f] of [[0, 392], [1, 311]]) { const o = c.createOscillator(); o.frequency.value = f; o.connect(g); o.start(t + i * 0.16); o.stop(t + i * 0.16 + 0.15); g.gain.linearRampToValueAtTime(0.07, t + i * 0.16 + 0.02); g.gain.linearRampToValueAtTime(0, t + i * 0.16 + 0.15); } setTimeout(() => c.close(), 700); },
  // The reciter says the word or the verse as it is. Meanwhile the microphone is not listened to.
  async fix(d) {
    const turn = Test.turn, word = Test.how === 'word', live = (state = 'fix') => Test.state === state && turn === Test.turn; let v; if (word) { Test.busy = true; v = !info?.settings?.muted && (await Test.words(d)); Test.busy = false; if (!live('hear')) return; if (!v) { Test.tone(); return Test.next(); } }
    Test.say = word ? d : null; waqfa.home('hearGap'); Test.set('fix', L.t('tFix', { v: Test.name(d.n) })); paint(); v ??= await verseSound(d.n, Play.opt('who')); if (!live()) return;
    const back = () => { if (!live()) return; Test.say = null; Test.heard = Test.moved = Date.now(); waqfa.home('hearGap'); Test.set('hear'); paint(); Test.next(); }; if (!v) return back();
    const out = (Test.voice = new AudioContext({ sampleRate: Pcm.RATE })), data = out.createBuffer(2, v.size, Pcm.RATE), node = out.createBufferSource(); [v.l, v.r].forEach((x, k) => data.copyToChannel(Float32Array.from(x, (y) => y / 32768), k)); node.buffer = data; node.connect(out.destination); node.onended = () => { out.close().catch(() => {}); if (Test.voice === out) Test.voice = null; back(); }; node.start();
  },
  bad() { return Object.entries(Test.view?.verses || {}).filter(([, v]) => v.mark === 'bad').map(([n, v]) => [+n, v]); },
  // The bar under the pages.
  show() {
    const main = document.querySelector('.mu-main'); let b = $('qTest'); if (!main || !(Test.can || Test.on || Test.state === 'wait')) return void b?.remove(); if (!b) { b = el('section', { id: 'qTest', 'aria-label': L.t('tName') }); main.append(b); }
    const s = Test.state, v = Test.view, mic = (name, id, fn) => el('button', { className: 'main', id, onclick: fn }, svg(GI[id === 'tEnd' ? 'stop' : 'mic']), L.t(name)), says = (t, id = '') => el('span', { className: 'says', id, role: 'status' }, t), count = () => el('span', { className: 'count' }, el('b', { className: 'good' }, String(v?.good || 0)), el('b', { className: 'bad' }, String(v?.bad || 0)));
    const key = document.activeElement?.closest?.('#qTest') ? document.activeElement.id : ''; b.className = s || 'off';
    b.replaceChildren(...(s === 'get' ? [says(L.t('tGet', { n: Test.mb })), el('progress', { max: 1, value: Test.done || 0 }), el('button', { onclick: () => Test.end() }, L.t('tCancel'))]
      : s === 'load' ? [says(L.t('tLoad'))] : s === 'wait' ? [says(L.t('tWait')), count()]
      : Test.on ? [mic('tEnd', 'tEnd', () => Test.end()), el('i', { className: 'up' }), says(Test.note || (v?.here ? Test.name(v.here[0]) : L.t('tGo', { v: Test.name(Test.from) }))), count()]
      : s === 'done' ? [says(L.t(v.bad ? 'tDone' : 'tAll', { a: v.good, b: v.bad })), mic('tAgain', 'tMic', () => { Q.sel = null; Test.again(); }), el('button', { id: 'tClear', onclick: () => Test.clear() }, L.t('tClear'))]
      : [mic('tMic', 'tMic', () => Test.begin()), says(Test.note || L.t('tFrom', { v: Test.name(Test.start) })), Test.fixing()])); if (key) $(key)?.focus();
  },
  async again() { const n = Test.from; Test.view = null; if (!shows(n)) { const v = await waqfa.home('verse', n); await goPage(v.page); } Q.sel = n; Test.state = ''; Test.begin(); },
  fixing: () => el('label', { className: 'opt', title: L.t('tFixH') }, el('span', {}, L.t('tFixL')), el('select', { id: 'tFix', onchange: (e) => pref('qFix', e.target.value) }, ...[['', 'tFixW', 'word'], ['1', 'tFixV', 'verse'], ['sound', 'tFixS', 'sound']].map(([value, name, how]) => el('option', { value, selected: Test.how === how }, L.t(name))))),
  // What to go over, beside the pages.
  list() {
    const why = (v) => L.t(v.skipped ? 'tSkip' : v.early ? 'tEarly' : v.added && v.wrong.length < 2 ? 'tAdded' : 'tWrong');
    return [el('h2', {}, L.t('tName')), el('p', { className: 'q-count' }, L.t(Test.view?.bad ? 'tDone' : 'tAll', { a: Test.view?.good || 0, b: Test.view?.bad || 0 })), el('div', { className: 'its', id: 'tBad' }, ...Test.bad().map(([n, v]) => el('button', { className: 'it', onclick: () => goVerse(n) }, el('b', { className: 'dot mk-red' }), el('span', {}, el('span', {}, Test.name(n)), el('small', {}, why(v)))))), el('p', { className: 'soft' }, L.t('tFair'))];
  },
};
waqfa.on('hear', (m) => Test.got(m));
waqfa.on('hush', (m) => { if (m?.stop) Test.end(); });
