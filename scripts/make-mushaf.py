#!/usr/bin/env python3
"""Builds the printed Madinah mushaf (1441 AH, 604 pages of 15 lines) for the reading page, and checks it.

Writes mushaf.json (which glyph stands where), mushaf-fonts.json (the page fonts and their checksums), quran-search.json (every
verse in everyday spelling) and puts the verses of quran.json on the pages of this print.
The page data of quran-qcf4 leaves out the pause signs. Their glyphs are the codes it skips, so they are put back after the word
before them. All of it is then compared, word by word and sign by sign, with a second source: the King Fahd Complex text in @quran.ws/text.
Usage: make-mushaf.py <quran-qcf4 1.1.0 folder> <@quran.ws/text 0.1.0 folder> <alquran.cloud /v1/meta file>
       <alquran.cloud /v1/quran/quran-simple-clean file>   (needs fonttools, brotli)
"""
import collections, hashlib, json, os, sys
from multiprocessing import Pool
from fontTools.ttLib import TTFont
qcf, ref, meta, clean = sys.argv[1:5]
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'content')
load = lambda f: json.load(open(f, encoding='utf-8'))
H, M, book = load(f'{ref}/data/hafs.json'), load(meta)['data'], load(f'{out}/quran.json')
name = lambda n: f'QCF4_Hafs_{n:02d}_W.woff2' if n else 'QCF4_QBSML.woff2'
def font(n): # each character of a page font: how many outlines it has, and how wide it is
    t = TTFont(f'{qcf}/fonts-woff2/{name(n)}'); g, m, u = t['glyf'], t['hmtx'].metrics, t['head'].unitsPerEm
    return {c: (g[x].numberOfContours, m[x][0] / u) for c, x in t.getBestCmap().items()}
with Pool() as pool: fonts = pool.map(font, range(48))
starts = H['ayah_starts'] + [len(H['words'])]; keys = [(s['number'], a + 1) for s in H['surahs'] for a in range(s['ayah_count'])]; at = {k: i for i, k in enumerate(keys)}
assert len(keys) == 6236
after = collections.defaultdict(list); before = set()
for w, k in H['marks']:
    t = H['mark_types'][k]
    if t['side'] == 'after': after[w].append(t['sign'])
    else: before.add(w)
CONTOURS = {'ۛ': {3}, 'ۖ': {2, 3, 6}, 'ۗ': {3, 4}, 'ۚ': {2}, 'ۘ': {2}, 'ۤ': {1}, 'ۜ': {1}} # how each sign is drawn; two of them touch the word in a few places

pages, page_font, count, last, signs, ends = [], [], collections.Counter(), None, 0, 0
found, quarter = collections.defaultdict(list), set()
for p in range(1, 605):
    d = load(f'{qcf}/pages/{p:03d}.json'); f = int(d['font'][-2:]); page_font.append(f); lines = []
    for l in d['lines']:
        line = []; lines.append(line)
        for x in l['words']:
            c = x['code']
            if x['type'] == 'surah_header': line.append(['h', x['sura']]); continue
            if x['type'] == 'bismillah': assert c in fonts[1]; line.append(['b', x['sura'], chr(c)]); continue # always in the first page font
            i = at[tuple(map(int, x['verse_key'].split(':')))]
            if last and last['font'] == f: # the pause signs that were left out
                for k in range(last['code'] + 1, c):
                    if k in fonts[f]: last['word'][0] += chr(k); found[last['n']].append(fonts[f][k][0]); signs += 1
            if not line or line[-1][0] != i: line.append([i, [], ''])
            run = line[-1]
            if x['type'] == 'word' and x['text'] == '#1969': last['word'][0] += chr(c); found[last['n']].append('sajdah')
            elif x['type'] == 'word' and keys[i] == (15, 7) and count[i] == 1 and not last.get('joined'): last['word'][0] += chr(c); last['joined'] = True # one word in the second source
            elif x['type'] == 'word': w = [chr(c)]; run[1].append(w); last = {'word': w, 'n': starts[i] + count[i]}; count[i] += 1
            elif x['type'] == 'quarter': run[1].append(['#' + chr(c)]); quarter.add(starts[i] + count[i])
            elif x['type'] == 'end': run[2] = chr(c); ends += 1; assert count[i] == starts[i + 1] - starts[i], keys[i]
            else: raise SystemExit(x)
            last = {**(last or {'word': ['']}), 'font': f, 'code': c}
    pages.append(lines)
assert ends == 6236 and quarter == before, 'verse ends and quarters'
for w in set(after) | set(found):
    a, b = after.get(w, []), found.get(w, [])
    assert len(a) == len(b) and all(y == 'sajdah' if s == '۩' else y in CONTOURS[s] for s, y in zip(a, b)), (w, H['words'][w], a, b)
print(sum(count.values()), 'words,', signs, 'pause signs and', ends, 'verse ends agree with the second source')

first = [next(r[0] for l in p for r in l if not isinstance(r[0], str)) for p in pages]
assert [starts[i] for i in first] == [w for w in H['page_starts']], 'pages start with the same words'
order = lambda refs: [at[(r['surah'], r['ayah'])] for r in refs]
juz, hizb = order(M['juzs']['references']), order(M['hizbQuarters']['references'])
text = {(s, a): t for p in book['pages'] for s, a, t in p}; ends_at = first[1:] + [6236]
book['pages'] = [[[*keys[i], text[keys[i]]] for i in range(a, b)] for a, b in zip(first, ends_at)]
book['juz'] = [sum(j <= i for j in juz) for i in first]; assert sum(map(len, book['pages'])) == 6236
page_of = {(s, a): n + 1 for n, p in enumerate(book['pages']) for s, a, _ in p}
for n, s in enumerate(book['surahs']): s['page'] = page_of[(n + 1, 1)]
# A line that fills the page is stretched to its edge; a short one is centred. The width is in thousandths of the font size.
wide = lambda f, s: sum(fonts[f][ord(c)][1] for c in s)
slim = [[[r if isinstance(r[0], str) else [r[0], ' '.join(w[0] for w in r[1]), r[2]] for r in l] for l in p] for p in pages]
widths = [[0 if isinstance(l[0][0], str) else round(1000 * wide(f, ''.join((r[1] + r[2]).replace(' ', '').replace('#', '') for r in l))) for l in p] for p, f in zip(slim, page_font)]
dump = lambda f, d: json.dump(d, open(f'{out}/{f}', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
dump('mushaf.json', {'font': page_font, 'juz': juz, 'hizb': hizb, 'sajda': order(M['sajdas']['references']), 'pages': slim, 'widths': widths})
dump('quran.json', book)
# Everyday spelling, word for word with the page. A few verses are missing there and come from Tanzil's simple text.
simple = [a['text'].lstrip('\ufeff') for s in load(clean)['data']['surahs'] for a in s['ayahs']]
def plain(i):
    w, n = H['rasm_imlai'][starts[i]:starts[i + 1]], starts[i + 1] - starts[i]
    if None not in w: return ' '.join(x.replace(' ', '\u00a0') for x in w)
    t = ' '.join(x for x in simple[i].split(' ') if any('\u0621' <= c <= '\u064a' for c in x)) # without its pause signs
    for x in ('يا', 'ها'): t = t.replace(f' {x} ', f' {x}\u00a0'); t = f'{x}\u00a0{t[3:]}' if t.startswith(x + ' ') else t
    assert len(t.split(' ')) == n, (keys[i], t); return t
dump('quran-search.json', [plain(i) for i in range(6236)])
blob = [open(f'{qcf}/fonts-woff2/{name(n)}', 'rb').read() for n in range(48)]
dump('mushaf-fonts.json', {'from': 'https://cdn.jsdelivr.net/npm/quran-qcf4@1.1.0/fonts-woff2/', 'files': [{'name': name(n), 'size': len(b), 'sha256': hashlib.sha256(b).hexdigest()} for n, b in enumerate(blob)]})
