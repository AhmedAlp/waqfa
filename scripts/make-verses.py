# Copies verses unchanged from the quran-json package. Usage: make-verses.py <quran-json/dist>
import json,sys,os
d=sys.argv[1]
en={c['id']:c for c in json.load(open(d+'/quran_en.json'))}
tr={c['id']:c for c in json.load(open(d+'/quran_tr.json'))}
# The bundled font cannot draw the open tanween marks U+0656, U+0657 and U+065E as this source uses them,
# so verses that contain them are left out. The text is never altered to fit.
pick={
 'prayer':[(2,238),(20,14),(29,45),(2,45),(23,1),(14,40),(2,153),(2,43)],
 'after':[(13,28),(2,152),(2,186),(94,7),(94,8)],
 'break':[(94,5),(13,28),(2,152),(93,5)],
 'day':[(13,28),(94,5),(2,152),(39,53),(11,115),(50,16),(2,153),(3,139),(2,186),(16,128),(53,39),(93,5),(3,8)],
}
out={k:[{'ref':f"{en[s]['transliteration']} {s}:{a}",'ar':en[s]['verses'][a-1]['text'],'refAr':f"{en[s]['name']} {s}:{a}",'en':en[s]['verses'][a-1]['translation'],'tr':tr[s]['verses'][a-1]['translation']} for s,a in v] for k,v in pick.items()}
json.dump(out,open(os.path.join(os.path.dirname(__file__),'../src/content/verses.json'),'w'),ensure_ascii=False,indent=1)
