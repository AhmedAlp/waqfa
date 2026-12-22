# Builds src/content/adhkar.json. Usage: make-adhkar.py <Islamic-Pro-azkar-API/data> <HisnElMuslim/hisn.json>
# Text and English: YousefAsalya/Islamic-Pro-azkar-API (MIT). Every text must match asellam/HisnElMuslim (MIT),
# which was typed from the printed Hisn al-Muslim. Only brackets and "say it N times" notes are removed.
# That dataset's Turkish is machine translated and partly broken, so Turkish shows the Arabic alone.
import json,re,sys,os
load=lambda l:{a['filename']:a for c in json.load(open(f'{sys.argv[1]}/{l}.json')) for a in c['array']}
ar,en=load('ar'),load('en'); book=json.load(open(sys.argv[2]))
plain=lambda s:re.sub(r'[^\u0621-\u064a]','',re.sub('ى','ي',re.sub('[إأآٱ]','ا',s.replace('ـ',''))))
pages=[plain(x['Text']) for c in book.values() for x in c['Adhkar']]
def item(f,count,ref,cut=None,part=None,encut=None):
    a,e=ar[f]['text'],en[f]['text']
    if cut: a=re.split(cut,a)[part]
    if encut is not None: e=encut(e)
    a=re.sub(r'\((ثَ?لا?َ?ا?ث|سَ?بْ?عَ?|مائة)[^)]*\)|[()\[\]]','',a); a=re.sub(r'\s+([،.])',r'\1',re.sub(r'\s+',' ',a)).strip(' .،')
    e=re.sub(r'[\u2019\']?\s*\((three|one hundred|Recite|thirty)[^)]*\)|’\(|[()]','',e); e=re.sub(r'\s+',' ',e).strip(' .,’')+'.'
    assert any(plain(a) in p for p in pages),(f,a)
    return {'ar':a,'en':e,'count':count,'ref':ref}
A=r'\((?:ثلاثاً وثلاثين)\)'
first=lambda s:re.split(r'\(\s*thirty',s)[0]; second=lambda s:re.split(r'thirty-three times\)?',s)[1]
both=[item('79',1,'Bukhari'),item('83',7,'Ibn as-Sunni, Abu Dawud'),item('86',3,'Abu Dawud, Tirmidhi'),item('87',3,'Ahmad, Abu Dawud, Tirmidhi'),item('91',100,'Muslim')]
out={'after':[item('66',1,'Muslim',r'\(ثَلاَثَاً\)|\(ثَلَاثًا\)',1,lambda s:re.split(r'three times\)',s)[1].split('(AS-Salam')[0]),item('69',33,'Muslim',A,0,first),item('69',1,'Muslim',A,1,second)],
 'morning':[item('78',1,'Tirmidhi',r'\[',0,lambda s:s.split('[In')[0])]+both,'evening':both+[item('216',3,'Ahmad')]}
out['after'].insert(0,item('66',3,'Muslim',r'\(ثَلاَثَاً\)|\(ثَلَاثًا\)',0,lambda s:s.split('(three')[0]))
json.dump(out,open(os.path.join(os.path.dirname(__file__),'../src/content/adhkar.json'),'w'),ensure_ascii=False,indent=1)
for k,l in out.items():
    print(k); [print(' ',x['count'],x['ar'],'|',x['en'],'|',x['ref']) for x in l]
