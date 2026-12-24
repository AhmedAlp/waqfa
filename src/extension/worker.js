'use strict';
// Reads what the Waqfa app wants from state.json, a file the app writes into this folder. While it is off there is no script in any page and no model
// in memory: all that is left is one look at that small file every minute.
const FILES = [{ id: 'page', js: ['page.js'], css: ['page.css'], matches: ['<all_urls>'], allFrames: true, matchOriginAsFallback: true, runAt: 'document_start' }];
const read = async () => { try { return await (await fetch(chrome.runtime.getURL('state.json'), { cache: 'no-store' })).json(); } catch { return { on: false }; } };
const skipping = (s) => (s.skip || []).flatMap((h) => [`*://${h}/*`, `*://*.${h}/*`]);
let doing = null;
const sync = () => (doing ??= apply().catch((e) => console.error(e)).finally(() => { doing = null; }));
async function apply() {
  const s = await read(), was = (await chrome.storage.local.get('cfg')).cfg, cfg = { on: !!s.on, level: s.level, hide: !!s.hide, cover: !!s.cover, video: !!s.video, skip: s.skip || [] };
  // The app copied a newer version of these files here.
  if (s.version && s.version !== chrome.runtime.getManifest().version && (await chrome.storage.session.get('tried')).tried !== s.version) { await chrome.storage.session.set({ tried: s.version }); return chrome.runtime.reload(); }
  const there = (await chrome.scripting.getRegisteredContentScripts()).length > 0, changed = JSON.stringify(was) !== JSON.stringify(cfg);
  if (changed) await chrome.storage.local.set({ cfg }); // open pages listen to this
  if (cfg.on && (!there || changed)) {
    if (there) await chrome.scripting.unregisterContentScripts(); await chrome.scripting.registerContentScripts([{ ...FILES[0], ...(cfg.skip.length ? { excludeMatches: skipping(s) } : {}) }]);
    if (!was?.on) for (const t of await chrome.tabs.query({})) if (/^https?:/.test(t.url || '')) { const target = { tabId: t.id, allFrames: true }; chrome.scripting.insertCSS({ target, files: ['page.css'] }).catch(() => {}); chrome.scripting.executeScript({ target, files: ['page.js'] }).catch(() => {}); }
  }
  if (!cfg.on) { if (there) await chrome.scripting.unregisterContentScripts(); if (await chrome.offscreen.hasDocument()) await chrome.offscreen.closeDocument(); return; }
  await tell(s);
}
// The app shows what the checking costs. It listens on this PC only, and only while the blur is on.
async function tell(s) {
  if (!s.port) return; const n = (await chrome.offscreen.hasDocument()) ? await chrome.runtime.sendMessage({ to: 'model', ask: 'count' }).catch(() => null) : null;
  const ua = navigator.userAgentData?.brands.map((b) => b.brand).find((b) => !/Not|Chromium/.test(b)) || 'Chromium';
  await fetch(`http://127.0.0.1:${s.port}/`, { method: 'POST', body: JSON.stringify({ token: s.token, browser: ua, version: chrome.runtime.getManifest().version, ...n }) }).catch(() => {});
}
let opening = null;
const model = async () => { if (opening) return opening; if ((await chrome.offscreen.hasDocument()) && !opening) return; opening ??= chrome.offscreen.createDocument({ url: 'model.html', reasons: ['BLOBS'], justification: 'Checks pictures on this PC' }).finally(() => { opening = null; }); await opening; };
chrome.runtime.onMessage.addListener((m, from, answer) => {
  if (m.to === 'worker' && m.check) { const go = () => model().then(() => chrome.runtime.sendMessage({ to: 'model', check: m.check })); go().catch(go).then(answer, () => answer(null)); return true; } // the second try is for a model that was just closing
  if (m.to === 'worker' && m.idle) { chrome.offscreen.closeDocument().catch(() => {}); }
});
chrome.alarms.onAlarm.addListener(sync); chrome.action.onClicked.addListener(sync); for (const e of [chrome.runtime.onStartup, chrome.runtime.onInstalled]) e.addListener(() => { chrome.alarms.create('look', { periodInMinutes: 1 }); sync(); });
