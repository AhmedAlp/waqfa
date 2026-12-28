/* global el, L, Q, Play, Pcm, pref, svg, GI, tab, waqfa, textView, goPage, goVerse, paint, panel, verseSound, shows, info, tool, $ */
// The hidden verses as a test: the person recites, the words appear as they are said, right ones in green and wrong ones in red.
// The listening itself is in src/hear. Nothing that the microphone hears is kept or leaves this PC.
const Test = {
  state: '', view: null, note: '', from: null, last: 0, spoken: 0, jumps: 0, fixes: 0, far: 0, // the furthest verse so far: the pages turn back only for a click
  get on() { return ['get', 'load', 'hear', 'fix'].includes(Test.state); },
  get hearing() { return Test.state === 'hear' || Test.state === 'fix'; },
  get can() { return tab === 'quran' && !textView() && pref('qHide') === '1' && !!Q.pages.length; },
  get start() { return Q.sel != null && shows(Q.sel) ? Q.sel : null; }, // a verse that was clicked; without one the person begins where they like
  name(n) { const s = Q.index.surahs.findLastIndex((x) => x.first <= n); return `${Q.index.surahs[s].name} ${s + 1}:${n - Q.index.surahs[s].first + 1}`; },
  set(state, note = '') { Test.state = state; Test.note = note; Test.show(); },
  async begin() {
    if (Test.on) return; const turn = (Test.turn = (Test.turn || 0) + 1), live = () => turn === Test.turn && Test.on; if (Play.on) Play.stop(); const from = (Test.from = Test.start), have = await waqfa.home('hearHave');
    if (!have.have) { Test.done = 0; Test.mb = have.mb; Test.set('get'); if (!(await waqfa.home('hearGet'))) return live() && Test.set('', L.t('tNoGet')); if (!live()) return; }
    Test.set('load'); let sound; try { sound = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 } }); } catch (e) { return live() && Test.set('', L.t(e.name === 'NotFoundError' ? 'tNoMic' : 'tMicOff')); }
    const drop = () => sound.getTracks().forEach((t) => t.stop()); if (!live()) return drop();
    await waqfa.home('reciting', true); if (!live() || !(await waqfa.home('hearStart', Q.pages[0].from, Q.pages.at(-1).to, from))) { drop(); waqfa.home('reciting', false); return Test.state === 'load' && Test.set('', L.t('tNoStart')); }
    const ctx = new AudioContext({ sampleRate: 16000 }); await ctx.audioWorklet.addModule('mic.js'); const node = new AudioWorkletNode(ctx, 'mic', { numberOfOutputs: 0, channelCount: 1, channelCountMode: 'explicit' }); ctx.createMediaStreamSource(sound).connect(node); Test.close = () => { drop(); ctx.close().catch(() => {}); };
    if (!live()) return Test.close(); node.port.onmessage = (e) => Test.sound(e.data); sound.getTracks()[0].onended = () => Test.end();
    const late = Q.sel; Test.view = null; Test.far = 0; Test.jumps = 0; Test.spoken = 0; Test.cuts.clear(); Test.heard = Date.now(); Test.moved = Date.now(); Test.last = null; if (from != null) Test.ready(from); Q.open.clear(); Q.sel = null; if (Q.panel === 'verse') Q.panel = Q.back || 'mine'; Test.set('hear'); paint(); panel(); if (late != null && late !== from) Test.jump(late);
    Test.watch = setInterval(() => { if (!Test.can || document.hidden || Play.on) return Test.end(); const now = Date.now(), note = now - Test.heard > 7000 ? 'tQuiet' : !Test.view?.here && now - Test.moved > 9000 ? 'tSeek' : ''; if (Test.state === 'hear' && note !== Test.hint) { Test.hint = note; Test.note = note && L.t(note); Test.show(); } }, 500);
  },
  sound(x) {
    let s = 0; for (const v of x) s += v * v; const db = 10 * Math.log10(s / x.length + 1e-9), up = Math.max(0, Math.min(1, (db + 60) / 45)); $('qTest')?.style.setProperty('--up', up.toFixed(2)); if (Test.state !== 'hear') return; if (db > -50) Test.heard = Date.now(); waqfa.home('hearSound', x);
  },
  shut() { clearInterval(Test.watch); Test.say = null; Test.close?.(); Test.close = null; Test.hint = ''; Test.hush(); },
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
    if (v.jumps !== Test.jumps) return; // from before the click
    const n = v.here?.[0]; if (String(v.here) !== String(Test.view?.here)) { Test.moved = Date.now(); if (Test.state === 'hear' && !Test.hint && Test.view?.jumps === v.jumps) Test.note = ''; } Test.view = v; paint(); Test.show(); if (!Test.on) return;
    if (n != null) { Test.ready(n); if (n >= Test.far) { Test.far = n; if (!shows(n)) Test.turnTo(n); } } if (v.fix && v.fix.id > Test.spoken) { Test.spoken = v.fix.id; Test.fix(v.fix); } if (v.done) Test.end();
  },
  // A click on a verse while the person recites: it goes on from there, forward or back, and the reciter stops speaking.
  jump(n) { Test.jumps++; Test.fixes++; Test.far = 0; Test.hush(); Test.say = null; Test.hint = ''; Test.last = null; Test.heard = Test.moved = Date.now(); waqfa.home('hearJump', n); Test.set('hear', L.t('tGo', { v: Test.name(n) })); Test.ready(n); paint(); },
  // The page with verse n, where the person is now.
  async turnTo(n) { if (Test.last === n) return; Test.last = n; const v = await waqfa.home('verse', n), turn = Test.turn; if (v && Test.on && turn === Test.turn && Test.last === n && !shows(n)) await goPage(v.page, v.page > Q.pages[0].page ? 1 : -1); Test.last = null; },
  // What follows a mistake: the right word, the whole verse, or only a soft sound.
  get how() { return { 1: 'verse', sound: 'sound' }[pref('qFix')] || 'word'; },
  // The recordings are made ready before they are needed, so that the reciter speaks at once.
  ready(n) { for (const v of [n, n + 1, n + 2]) if (v < 6236 && Test.how !== 'sound') { if (Test.how === 'word') Test.cut(v); else verseSound(v, Play.opt('who')); } },
  // Where the words are in the reciter's recording of a verse. The model that listens finds them, a verse ahead of the person.
  cuts: new Map(),
  cut(n) {
    const who = Play.opt('who'), k = `${who} ${n}`; if (!Test.cuts.has(k)) { Test.cuts.set(k, (async () => {
      const v = await verseSound(n, who); if (!v) return null; const c = new OfflineAudioContext(1, Math.ceil((v.size / Pcm.RATE) * 16000), 16000), b = c.createBuffer(1, v.size, Pcm.RATE), s = c.createBufferSource(); b.copyToChannel(Float32Array.from(v.l, (y, i) => (y + v.r[i]) / 65536), 0); s.buffer = b; s.connect(c.destination); s.start();
      const at = await waqfa.home('hearWords', n, (await c.startRendering()).getChannelData(0), Q.index.surahs.findIndex((x) => x.first === n) > 0 && !!Q.index.reciters.find((r) => r.id === who)?.basmala); return at && { v, at };
    })().catch(() => null).then((x) => { if (!x) Test.cuts.delete(k); return x; })); if (Test.cuts.size > 8) Test.cuts.delete(Test.cuts.keys().next().value); } return Test.cuts.get(k);
  },
  // The words a to b of verse n in the reciter's voice, or null where they cannot be told apart for sure.
  async words({ n, a, b }) {
    const got = await Promise.race([Test.cut(n), new Promise((r) => setTimeout(r, 900))]), at = got?.at.slice(a - 1, b); if (!at?.length || at.some((x) => x[2] < -1.5)) return null;
    while (at.length > 1 && at.at(-1)[1] - at[0][0] > 3.5) at.pop(); /* enough to go on from */
    const from = Math.round(at[0][0] * Pcm.RATE), to = Math.min(got.v.size, Math.round(at.at(-1)[1] * Pcm.RATE)), soft = 0.012 * Pcm.RATE, side = (s) => got.v[s].slice(from, to).map((y, i) => y * Math.min(1, i / soft, (to - from - 1 - i) / soft)); return to - from > soft * 4 ? { l: side('l'), r: side('r'), size: to - from } : null;
  },
  // Two short soft notes: something was not right.
  tone() { if (info?.settings?.muted) return; const c = new AudioContext(), g = c.createGain(), t = c.currentTime; g.connect(c.destination); g.gain.setValueAtTime(0, t); for (const [i, f] of [[0, 392], [1, 311]]) { const o = c.createOscillator(); o.frequency.value = f; o.connect(g); o.start(t + i * 0.16); o.stop(t + i * 0.16 + 0.15); g.gain.linearRampToValueAtTime(0.07, t + i * 0.16 + 0.02); g.gain.linearRampToValueAtTime(0, t + i * 0.16 + 0.15); } setTimeout(() => c.close(), 700); },
  hush() { const a = Test.voice; Test.voice = null; if (a) { a.pause(); URL.revokeObjectURL(a.src); } },
  // Speaks a little faster than the recording, in the same voice. Resolves when it is over.
  speak(v) {
    const n = v.size, b = new DataView(new ArrayBuffer(44 + n * 4)), str = (at, t) => [...t].forEach((c, i) => b.setUint8(at + i, c.charCodeAt(0))); str(0, 'RIFF'); b.setUint32(4, 36 + n * 4, true); str(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 2, true); b.setUint32(24, Pcm.RATE, true); b.setUint32(28, Pcm.RATE * 4, true); b.setUint16(32, 4, true); b.setUint16(34, 16, true); str(36, 'data'); b.setUint32(40, n * 4, true); for (let i = 0; i < n; i++) { b.setInt16(44 + i * 4, v.l[i], true); b.setInt16(46 + i * 4, v.r[i], true); }
    Test.hush(); const a = (Test.voice = new Audio(URL.createObjectURL(new Blob([b.buffer], { type: 'audio/wav' })))); a.playbackRate = 1.3; a.preservesPitch = true; return new Promise((done) => { a.onended = a.onerror = done; a.play().catch(done); setTimeout(done, (n / Pcm.RATE / 1.3) * 1000 + 3000); });
  },
  // Says at once what was wrong. Meanwhile the microphone is not listened to; then it goes on from that word.
  async fix(d) {
    const turn = Test.turn, no = ++Test.fixes, live = () => Test.state === 'fix' && turn === Test.turn && no === Test.fixes, at = Test.name(d.n), how = Test.how, muted = info?.settings?.muted; Test.say = d; Test.hint = '';
    Test.set('fix', L.t({ verse: 'tOut', other: 'tOther' }[d.kind] || (muted || how === 'sound' ? 'tOn' : 'tFix'), { v: at, o: d.other != null ? Test.name(d.other) : '' })); paint();
    const v = muted || how === 'sound' ? null : how === 'word' ? await Test.words(d) : await verseSound(d.n, Play.opt('who')); if (!live()) return; if (v) await Test.speak(v); else { Test.tone(); await new Promise((r) => setTimeout(r, muted ? 1200 : 450)); } if (!live()) return;
    Test.hush(); Test.say = null; Test.heard = Test.moved = Date.now(); waqfa.home('hearGap'); Test.set('hear', L.t('tOn', { v: at })); paint();
  },
  bad() { return Object.entries(Test.view?.verses || {}).filter(([, v]) => v.mark === 'bad').map(([n, v]) => [+n, v]); },
  // The bar under the pages.
  show() {
    const main = document.querySelector('.mu-main'); let b = $('qTest'); if (!main || !(Test.can || Test.on || Test.state === 'wait')) return void b?.remove(); if (!b) { b = el('section', { id: 'qTest', 'aria-label': L.t('tName') }); main.append(b); }
    const s = Test.state, v = Test.view, mic = (name, id, fn) => el('button', { className: 'main', id, onclick: fn }, svg(GI[id === 'tEnd' ? 'stop' : 'mic']), L.t(name)), says = (t, id = '') => el('span', { className: 'says', id, role: 'status' }, t), count = () => el('span', { className: 'count' }, el('b', { className: 'good' }, String(v?.good || 0)), el('b', { className: 'bad' }, String(v?.bad || 0)));
    const key = document.activeElement?.closest?.('#qTest') ? document.activeElement.id : ''; b.className = s || 'off';
    b.replaceChildren(...(s === 'get' ? [says(L.t('tGet', { n: Test.mb })), el('progress', { max: 1, value: Test.done || 0 }), el('button', { onclick: () => Test.end() }, L.t('tCancel'))]
      : s === 'load' ? [says(L.t('tLoad'))] : s === 'wait' ? [says(L.t('tWait')), count()]
      : Test.on ? [mic('tEnd', 'tEnd', () => Test.end()), el('i', { className: 'up' }), says(Test.note || (v?.here ? Test.name(v.here[0]) : Test.from != null ? L.t('tGo', { v: Test.name(Test.from) }) : L.t('tGoAny'))), count()]
      : s === 'done' ? [says(L.t(v.bad ? 'tDone' : 'tAll', { a: v.good, b: v.bad })), mic('tAgain', 'tMic', () => { Q.sel = null; Test.again(); }), el('button', { id: 'tClear', onclick: () => Test.clear() }, L.t('tClear'))]
      : [mic('tMic', 'tMic', () => Test.begin()), says(Test.note || (Test.start != null ? L.t('tFrom', { v: Test.name(Test.start) }) : L.t('tAny'))), Test.fixing()])); if (key) $(key)?.focus();
  },
  async again() { const n = +(Object.keys(Test.view?.verses || {})[0] ?? Q.pages[0].from); Test.view = null; if (!shows(n)) { const v = await waqfa.home('verse', n); await goPage(v.page); } Q.sel = n; Test.state = ''; Test.begin(); },
  fixing: () => el('label', { className: 'opt', title: L.t('tFixH') }, el('span', {}, L.t('tFixL')), el('select', { id: 'tFix', onchange: (e) => pref('qFix', e.target.value) }, ...[['', 'tFixW', 'word'], ['1', 'tFixV', 'verse'], ['sound', 'tFixS', 'sound']].map(([value, name, how]) => el('option', { value, selected: Test.how === how }, L.t(name))))),
  // What to go over, beside the pages.
  list() {
    const why = (v) => L.t(v.skipped ? 'tSkip' : 'tWrong');
    return [el('h2', {}, L.t('tName')), el('p', { className: 'q-count' }, L.t(Test.view?.bad ? 'tDone' : 'tAll', { a: Test.view?.good || 0, b: Test.view?.bad || 0 })), el('div', { className: 'its', id: 'tBad' }, ...Test.bad().map(([n, v]) => el('button', { className: 'it', onclick: () => goVerse(n) }, el('b', { className: 'dot mk-red' }), el('span', {}, el('span', {}, Test.name(n)), el('small', {}, why(v)))))), el('p', { className: 'soft' }, L.t('tFair'))];
  },
};
waqfa.on('hear', (m) => Test.got(m));
waqfa.on('hush', (m) => { if (m?.stop) Test.end(); });
