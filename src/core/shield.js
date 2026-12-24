'use strict';
// The blocking of adult sites, without anything that touches the PC: what goes into the Windows hosts file and into the browsers' own rules.
const zlib = require('zlib'), net = require('net');
const WAIT = 60 * 60000; // from asking to switch it off until that is possible. Change it here; the screens show what this says.
const OPEN = 24 * 3600000; // how long it can then be switched off before the request is forgotten
const BEGIN = '# BEGIN Waqfa ', END = '# END Waqfa', PER_LINE = 9; // Windows reads at most nine names on a line

// The names that search engines and YouTube give for their strict version. A page asked for at these addresses is always filtered.
const GOOGLE = 'com com.tr ad ae al am as at az ba be bf bg bi bj bs bt by ca cat cd cf cg ch ci cl cm cn co.ao co.bw co.ck co.cr co.id co.il co.in co.jp co.ke co.kr co.ls co.ma co.mz co.nz co.th co.tz co.ug co.uk co.uz co.ve co.vi co.za co.zm co.zw com.af com.ag com.ar com.au com.bd com.bh com.bn com.bo com.br com.bz com.co com.cu com.cy com.do com.ec com.eg com.et com.fj com.gh com.gi com.gt com.hk com.jm com.kh com.kw com.lb com.ly com.mm com.mt com.mx com.my com.na com.ng com.ni com.np com.om com.pa com.pe com.pg com.ph com.pk com.pr com.py com.qa com.sa com.sb com.sg com.sl com.sv com.tj com.tw com.ua com.uy com.vc com.vn cv cz de dj dk dm dz ee es fi fm fr ga ge gg gl gm gr gy hn hr ht hu ie im iq is it je jo kg ki kz la li lk lt lu lv md me mg mk ml mn mu mv mw ne nl no nr nu pl pn ps pt ro rs ru rw sc se sh si sk sm sn so sr st td tg tl tm tn to tt vu ws'.split(' ').map((x) => `www.google.${x}`);
const YOUTUBE = ['www.youtube.com', 'm.youtube.com', 'youtubei.googleapis.com', 'youtube.googleapis.com', 'www.youtube-nocookie.com'];
const SAFE = {
  google: { ask: 'forcesafesearch.google.com', usual: '216.239.38.120', names: GOOGLE },
  youtube: { ask: { strict: 'restrict.youtube.com', moderate: 'restrictmoderate.youtube.com' }, usual: { strict: '216.239.38.120', moderate: '216.239.38.119' }, names: YOUTUBE },
  bing: { ask: 'strict.bing.com', names: ['www.bing.com'] },
  duck: { ask: 'safe.duckduckgo.com', names: ['duckduckgo.com', 'www.duckduckgo.com'] },
};
const LEVELS = ['strict', 'moderate'];
const of = (x, level) => (typeof x === 'string' ? x : x?.[level]);

function list(gz) { const [head, ...names] = zlib.gunzipSync(gz).toString().split('\n'); return { ...JSON.parse(head), names }; }

// ---- the hosts file. Text is handled as latin1, so what others wrote comes back byte for byte. ----
const SECTION = new RegExp(`(\\r?\\n)*${BEGIN}[^\\n]*\\n[\\s\\S]*?(${END}[^\\n]*(\\n|$)|$(?![\\s\\S]))`, 'g');
const strip = (text) => (text.includes(BEGIN) ? text.replace(SECTION, (m, _a, _b, _c, at) => (at ? '\r\n' : '')) : text);
function section(l, level, pins) {
  const out = [BEGIN + JSON.stringify({ id: l.id, youtube: level, pins }), '# Adult sites, written by the Waqfa app. Switch it off in the app, not here.'];
  for (const [k, ip] of Object.entries(pins)) for (let i = 0; i < SAFE[k].names.length; i += PER_LINE) out.push(`${ip} ${SAFE[k].names.slice(i, i + PER_LINE).join(' ')}`);
  for (let i = 0; i < l.names.length; i += PER_LINE) out.push(`0.0.0.0 ${l.names.slice(i, i + PER_LINE).join(' ')}`);
  return [...out, END, ''].join('\r\n');
}
const write = (text, l, level, pins) => `${strip(text).replace(/(\r?\n)+$/, '')}\r\n\r\n${section(l, level, pins)}`.replace(/^(\r\n)+/, '');
// What the file says now: null when the blocking is not in it, or only a part of it is left.
function read(text) {
  const a = text.indexOf(BEGIN); if (a < 0) return null; const b = text.indexOf(END, a); if (b < 0) return null;
  try { const x = JSON.parse(text.slice(a + BEGIN.length, text.indexOf('\n', a))); return { id: x.id, youtube: LEVELS.includes(x.youtube) ? x.youtube : 'strict', pins: x.pins || {}, names: (text.slice(a, b).match(/^0\.0\.0\.0 /gm) || []).length }; } catch { return null; }
}

// ---- what the app asks of the part that runs as administrator, as one word on its command line ----
const word = (level, pins) => `--shield=on,${level},${Object.entries(pins).map(([k, ip]) => `${k}:${ip}`).join(',')}`;
function parse(arg) {
  const [act, level, ...rest] = String(arg).replace('--shield=', '').split(','); if (act === 'off' || act === 'has') return { act };
  if (act !== 'on' || !LEVELS.includes(level)) return null; const pins = {};
  for (const p of rest) { const [k, ip] = p.split(':'); if (!Object.hasOwn(SAFE, k) || !net.isIPv4(ip) || /^(0|10|127|169\.254|172\.(1[6-9]|2\d|3[01])|192\.168|2(2[4-9]|[34]\d|5[0-5]))\./.test(ip)) return null; pins[k] = ip; }
  return pins.google && pins.youtube ? { act, level, pins } : null;
}

// ---- the browsers' own rules, in the registry: these also cover every address under a site, such as tr.example.com ----
const POLICIES = 'HKLM\\SOFTWARE\\Policies\\', OWN = 'HKLM\\SOFTWARE\\Waqfa\\Shield', FIRST = 70001; // our entries in a list start here
const TLDS = ['xxx', 'porn', 'adult', 'sex'];
const BROWSERS = {
  'Google\\Chrome': { ForceGoogleSafeSearch: 1, ForceYouTubeRestrict: 0 }, 'Microsoft\\Edge': { ForceGoogleSafeSearch: 1, ForceYouTubeRestrict: 0, ForceBingSafeSearch: 2 },
  'BraveSoftware\\Brave': { ForceGoogleSafeSearch: 1, ForceYouTubeRestrict: 0 }, Vivaldi: { ForceGoogleSafeSearch: 1, ForceYouTubeRestrict: 0 },
};
// Every list as { key, values }, and every single rule as { key, name, value }.
function rules(l, level) {
  const top = [...TLDS, ...l.names.slice(0, l.top)], lists = [{ key: `${POLICIES}Mozilla\\Firefox\\WebsiteFilter\\Block`, values: top.map((d) => `*://*.${d}/*`) }], single = [];
  for (const [b, r] of Object.entries(BROWSERS)) { lists.push({ key: `${POLICIES}${b}\\URLBlocklist`, values: top }); for (const [name, v] of Object.entries(r)) single.push({ key: POLICIES + b, name, value: name === 'ForceYouTubeRestrict' ? { strict: 2, moderate: 1 }[level] : v }); }
  return { lists, single };
}

// ---- switching it off: the password first, then the wait ----
const state = (s, t) => (!s.on ? 'off' : !s.offAt || t >= s.offAt + OPEN ? 'on' : t < s.offAt ? 'waiting' : 'open');
module.exports = { WAIT, OPEN, SAFE, LEVELS, POLICIES, OWN, FIRST, of, list, strip, write, read, word, parse, rules, state };
