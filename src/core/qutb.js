'use strict';
// Sayyid Qutb's "In the Shade of the Quran" as quran-tafsir.net shows it: one page for each verse. Takes only the text of the tafsir.
const NAMED = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", laquo: '«', raquo: '»' };
const address = (s, a) => `https://quran-tafsir.net/qotb/sura${s}-aya${a}.html`;
// Returns null when the page is not the one expected, and '' when it has no words about this verse.
function read(html, s, a) {
  const at = html.indexOf('id="div_qotb"'); if (at < 0) return null; const open = html.indexOf('>', at) + 1;
  let depth = 1, end = -1; for (const m of html.slice(open).matchAll(/<(\/?)div\b[^>]*>/g)) { depth += m[1] ? -1 : 1; if (!depth) { end = open + m.index; break; } } if (end < 0) return null;
  const box = html.slice(open, end), line = box.indexOf('<hr'); if (line < 0 || !box.slice(0, line).includes(`(${a})`)) return null; // the verse itself stands above the line
  return box.slice(line).replace(/<a\b[^>]*btn_tag[\s\S]*?<\/a>/g, '').replace(/<\/p>|<br\s*\/?>|<\/div>/g, '\n').replace(/<[^>]*>/g, '')
    .replace(/&(#?\w+);/g, (x, n) => NAMED[n] ?? (/^#\d+$/.test(n) ? String.fromCodePoint(+n.slice(1)) : x))
    .split('\n').map((x) => x.replace(/\s+/g, ' ').replace(/ ([.,،؛:!؟)])/g, '$1').replace(/\( /g, '(').replace(/\.( ?\.)+/g, '..').trim()).filter((x) => x && !/^[\d\s.\-–]+$/.test(x)).join('\n\n');
}
module.exports = { read, address };
