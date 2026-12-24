#!/usr/bin/env python3
"""Writes tajweed.json: the colour fonts of the same print, one for each page, with their checksums.

Their glyphs are numbered in the order of the page, so no table of glyphs is needed. This compares every one of them with the
glyph of the plain fonts by its width, and lists the few places where the numbering is one off and the lines that are drawn a little wider.
Usage: make-tajweed.py <quran-qcf4 1.1.0 folder> <@tlawat/mushaf-fonts-qpc-v4-tajweed 1.20260912.0 folder>   (needs fonttools, brotli)
"""
import json, os, sys
from multiprocessing import Pool
from fontTools.ttLib import TTFont
qcf, taj = sys.argv[1:3]; out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'content')
FIRST = 0xfc41; SKIP = {307: 152}; LACK = {60: 23} # a glyph too many, and one too few: pause signs that are drawn with the word before them
M = json.load(open(f'{out}/mushaf.json')); files = json.load(open(f'{taj}/manifest.json'))['files']
def widths(f): t = TTFont(f); u = t['head'].unitsPerEm; return {c: t['hmtx'].metrics[g][0] / u for c, g in t.getBestCmap().items()}
def plain(n): return widths(f'{qcf}/fonts-woff2/QCF4_Hafs_{n:02d}_W.woff2')
def colour(p): return widths(f"{taj}/fonts/{files[str(p)]['file']}")
if __name__ == '__main__':
    with Pool() as pool: old = [None] + pool.map(plain, range(1, 48)); new = pool.map(colour, range(1, 605))
    wide, off, count = {}, 0, 0
    for p in range(1, 605):
        a, b, i = old[M['font'][p - 1]], new[p - 1], 0; total = sum(FIRST <= c < 0xfd3e for c in b); at = 0
        for k, line in enumerate(M['pages'][p - 1]):
            was = now = 0
            for x in line:
                if x[0] in ('h', 'b'): continue
                for c in (x[1] + x[2]).replace(' ', '').replace('#', ''):
                    count += 1; was += a[ord(c)]
                    if LACK.get(p) == at: at += 1; continue
                    if SKIP.get(p) == i: i += 1
                    w = b[FIRST + i]; now += w; i += 1; at += 1; off += abs(w - a[ord(c)]) > .004
                    assert abs(w - a[ord(c)]) < .26, (p, at, w, a[ord(c)])
            if abs(now - was) > .02: wide.setdefault(str(p), {})[k] = round(M['widths'][p - 1][k] + (now - was) * 1000)
        assert i == total, (p, i, total)
    print(count, 'glyphs agree;', off, 'of them are drawn a little wider or narrower;', sum(map(len, wide.values())), 'lines measured again')
    list_ = [[files[str(p)]['file'], files[str(p)]['bytes'], files[str(p)]['sha256']] for p in range(1, 605)]
    json.dump({'from': 'https://cdn.jsdelivr.net/npm/@tlawat/mushaf-fonts-qpc-v4-tajweed@1.20260912.0/fonts/', 'first': FIRST, 'skip': SKIP, 'lack': LACK, 'widths': wide, 'files': list_}, open(f'{out}/tajweed.json', 'w'), separators=(',', ':'))
