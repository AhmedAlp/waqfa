'use strict';
// Asks Windows whether another program is making sound: every program has a session on each speaker or headphone, with a level meter.
// Only the loudness is read, never the sound itself.
const real = process.platform === 'win32', ALL = 23, RENDER = 0, ACTIVE = 1, LOUD = 0.0005; // LOUD: anything above silence
let api, told = false;
function load() {
  const koffi = require('koffi'), ole = koffi.load('ole32.dll'), P = 'void *', O = '_Out_ void **', way = (name, ...args) => koffi.proto('__stdcall', name, 'int32', [P, ...args]);
  const id = (s) => { const [a, b, c, d, e] = s.split('-'), x = Buffer.alloc(16); x.writeUInt32LE(parseInt(a, 16), 0); x.writeUInt16LE(parseInt(b, 16), 4); x.writeUInt16LE(parseInt(c, 16), 6); Buffer.from(d + e, 'hex').copy(x, 8); return x; };
  const init = ole.func('int32 __stdcall CoInitializeEx(void *r, uint32 how)'), make = ole.func('int32 __stdcall CoCreateInstance(void *cls, void *outer, uint32 where, void *iid, _Out_ void **out)');
  init(null, 2); // Electron has done this already; then it changes nothing
  // A method of a COM object is a place in the table its first field points to.
  const at = (o, n, proto, ...args) => { const r = koffi.call(koffi.decode(koffi.decode(o, P), n * 8, P), proto, o, ...args); if (r < 0) throw Error(`COM ${n}: ${(r >>> 0).toString(16)}`); return r; };
  const T = { ask: way('WqAsk', P, O), free: way('WqFree'), list: way('WqList', 'int32', 'uint32', O), one: way('WqOne', P, 'uint32', P, O), get: way('WqGet', O), item: way('WqItem', 'int32', O), num: way('WqNum', '_Out_ uint32 *'), level: way('WqLevel', '_Out_ float *') };
  const ID = { cls: id('BCDE0395-E52F-467C-8E3D-C4579291692E'), devices: id('A95664D2-9614-4F35-A746-DE8DB63617E6'), sessions: id('77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F'), control: id('BFB7FF88-7239-4FC9-8FA2-07C950BE9C6D'), meter: id('C02216F6-8C67-4B5B-9D00-D008E73E0064') };
  const out = (o, n, proto, ...args) => { const x = [null]; at(o, n, proto, ...args, x); return x[0]; };
  const root = [null], r = make(ID.cls, null, ALL, ID.devices, root); if (r < 0) throw Error('no sound system ' + (r >>> 0).toString(16));
  return { at, out, T, ID, root: root[0] };
}
// The process ids with sound right now, on every speaker and headphone that is connected.
function loud() {
  api ??= load(); const { at, out, T, ID, root } = api, pids = new Set(), held = [], keep = (x) => (held.push(x), x);
  try {
    const speakers = keep(out(root, 3, T.list, RENDER, ACTIVE)); // EnumAudioEndpoints
    for (let i = 0, n = out(speakers, 3, T.num); i < n; i++) {
      const speaker = keep(out(speakers, 4, T.item, i)), manager = keep(out(speaker, 3, T.one, ID.sessions, ALL, null)), list = keep(out(manager, 5, T.get));
      for (let k = 0, m = out(list, 3, T.num); k < m; k++) {
        const s = keep(out(list, 4, T.item, k)); if (out(s, 3, T.num) !== ACTIVE) continue;
        const pid = out(keep(out(s, 0, T.ask, ID.control)), 14, T.num); // GetProcessId
        if (pid && out(keep(out(s, 0, T.ask, ID.meter)), 3, T.level) > LOUD) pids.add(pid); // GetPeakValue
      }
    }
  } finally { for (const x of held) if (x) at(x, 2, T.free); }
  return [...pids];
}
// 'own' gives the process ids of this app. It is only asked when something is heard.
function others(own) {
  if (!real) return false;
  try { const pids = loud(); if (!pids.length) return false; const mine = own(); return pids.some((p) => !mine.includes(p)); } catch (e) { if (!told) console.error('sound check', e); told = true; return false; }
}
module.exports = { others, loud };
