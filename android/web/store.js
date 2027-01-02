'use strict';
// Files that are fetched once and then kept on the phone: in the browser's own database, by name.
const open = () => new Promise((yes, no) => { const r = indexedDB.open('waqfa', 1); r.onupgradeneeded = () => { r.result.createObjectStore('files').createIndex('kind', 'kind'); }; r.onsuccess = () => yes(r.result); r.onerror = () => no(r.error); });
let base; const db = () => (base ??= open());
const ask = async (mode, fn) => { const t = (await db()).transaction('files', mode), r = fn(t.objectStore('files')); return new Promise((yes, no) => { t.oncomplete = () => yes(r?.result); t.onerror = t.onabort = () => no(t.error); }); };
const read = async (name) => { try { return (await ask('readonly', (s) => s.get(name)))?.body ?? null; } catch { return null; } };
const keep = (name, body, kind = name.split('/')[0]) => ask('readwrite', (s) => s.put({ body, kind, size: body.length, at: Date.now() }, name)).catch(() => {}); // a full phone only means that it is fetched again
const names = async () => { try { return new Set(await ask('readonly', (s) => s.getAllKeys())); } catch { return new Set(); } };
// The oldest of a kind go when there are more than 'most' bytes of it.
async function tidy(kind, most) {
  const d = await db(), all = await new Promise((yes, no) => { const out = [], r = d.transaction('files').objectStore('files').index('kind').openCursor(IDBKeyRange.only(kind)); r.onsuccess = () => { const c = r.result; if (!c) return yes(out); out.push([c.value.at, c.value.size, c.primaryKey]); c.continue(); }; r.onerror = () => no(r.error); });
  let size = all.reduce((a, x) => a + x[1], 0); for (const x of all.sort((a, b) => a[0] - b[0])) { if (size <= most) break; await ask('readwrite', (s) => s.delete(x[2])); size -= x[1]; }
}
const sum = async (b) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map((x) => x.toString(16).padStart(2, '0')).join('');
// Everything from outside goes through the app, which lets only a few addresses pass.
// A part of a file is asked for in the address: a Range header the web view would apply a second time, to the part itself.
async function get(url, ms = 60000, range) { const r = await fetch(`net?u=${encodeURIComponent(url)}${range ? `&r=${encodeURIComponent(range)}` : ''}`, { signal: AbortSignal.timeout(ms) }); if (!r.ok) throw Error(`${url}: ${r.status}`); return Buffer.from(await r.arrayBuffer()); }
const waiting = new Map(), once = (key, fn) => { if (!waiting.has(key)) waiting.set(key, fn().catch((e) => { console.warn(String(e?.message || e)); return null; }).finally(() => waiting.delete(key))); return waiting.get(key); };
module.exports = { read, keep, names, tidy, sum, get, once };
