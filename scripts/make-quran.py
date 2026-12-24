#!/usr/bin/env python3
"""Builds src/content/quran.json, quran-en.json and quran-tr.json for the reading page.

Arabic and page numbers (Madinah mushaf, 604 pages): Tanzil Uthmani through api.alquran.cloud, unaltered. Only the basmala
that the source joins to the first verse of a surah is kept apart. Translations: npm package quran-json (CC BY-SA 4.0),
Saheeh International and Diyanet. Usage: make-quran.py <quran-uthmani.json> <quran-json/dist folder>
"""
import json, re, sys, unicodedata, os
src, dist = sys.argv[1], sys.argv[2]
out = os.path.join(os.path.dirname(__file__), '..', 'src', 'content')
TR = "Fâtiha,Bakara,Âl-i İmrân,Nisâ,Mâide,En'âm,A'râf,Enfâl,Tevbe,Yûnus,Hûd,Yûsuf,Ra'd,İbrâhîm,Hicr,Nahl,İsrâ,Kehf,Meryem,Tâhâ,Enbiyâ,Hac,Mü'minûn,Nûr,Furkân,Şuarâ,Neml,Kasas,Ankebût,Rûm,Lokmân,Secde,Ahzâb,Sebe',Fâtır,Yâsîn,Sâffât,Sâd,Zümer,Mü'min,Fussilet,Şûrâ,Zuhruf,Duhân,Câsiye,Ahkâf,Muhammed,Fetih,Hucurât,Kâf,Zâriyât,Tûr,Necm,Kamer,Rahmân,Vâkıa,Hadîd,Mücâdele,Haşr,Mümtehine,Saf,Cuma,Münâfikûn,Tegâbün,Talâk,Tahrîm,Mülk,Kalem,Hâkka,Meâric,Nûh,Cin,Müzzemmil,Müddessir,Kıyâme,İnsân,Mürselât,Nebe',Nâziât,Abese,Tekvîr,İnfitâr,Mutaffifîn,İnşikâk,Bürûc,Târık,A'lâ,Gâşiye,Fecr,Beled,Şems,Leyl,Duhâ,İnşirâh,Tîn,Alak,Kadir,Beyyine,Zilzâl,Âdiyât,Kâria,Tekâsür,Asr,Hümeze,Fîl,Kureyş,Mâûn,Kevser,Kâfirûn,Nasr,Tebbet,İhlâs,Felak,Nâs".split(',')
assert len(TR) == 114
data = json.load(open(src))['data']['surahs']
en, tr = (json.load(open(f'{dist}/quran_{c}.json')) for c in ('en', 'tr'))
plain = lambda t: re.sub(r'[^\u0621-\u064a]', '', ''.join(c for c in unicodedata.normalize('NFD', t.replace('\u0671', '').replace('\u0670', '').replace('\u0640', '')) if not unicodedata.combining(c)).replace('ى', 'ي')).replace('ا', '').replace('ء', '')
base = plain(data[0]['ayahs'][0]['text'])
pages, juz, names, T, off = [[] for _ in range(604)], [0] * 604, [], {'en': [], 'tr': []}, []
for s in data:
    n = s['number']; names.append({'ar': en[n - 1]['name'], 'en': en[n - 1]['transliteration'], 'tr': TR[n - 1], 'count': len(s['ayahs']), 'page': s['ayahs'][0]['page']})
    for lang, d in (('en', en), ('tr', tr)):
        assert len(d[n - 1]['verses']) == len(s['ayahs']); T[lang] += [v['translation'] for v in d[n - 1]['verses']]
    for a in s['ayahs']:
        t = a['text'].lstrip('\ufeff')
        if a['numberInSurah'] == 1 and n not in (1, 9):
            words = t.split(' '); assert plain(' '.join(words[:4])) == base, (n, words[:4]); t = ' '.join(words[4:])
        # The same letters as a second, independent text (King Fahd Complex, in quran-json).
        if plain(t) != plain(en[n - 1]['verses'][a['numberInSurah'] - 1]['text']): off.append((n, a['numberInSurah'], plain(t), plain(en[n - 1]['verses'][a['numberInSurah'] - 1]['text'])))
        pages[a['page'] - 1].append([n, a['numberInSurah'], t]); juz[a['page'] - 1] = juz[a['page'] - 1] or a['juz']
assert sum(map(len, pages)) == 6236 and all(pages)
print('letters differ from the second text in', len(off), 'verses'); [print(x) for x in off[:12]]
dump = lambda f, d: json.dump(d, open(os.path.join(out, f), 'w'), ensure_ascii=False, separators=(',', ':'))
dump('quran.json', {'surahs': names, 'juz': juz, 'pages': pages}); dump('quran-en.json', T['en']); dump('quran-tr.json', T['tr'])
