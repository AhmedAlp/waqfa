# Builds src/content/reminders.json, the short dhikr shown during the day.
# Usage: make-reminders.py <Islamic-Pro-azkar-API/data> <HisnElMuslim/hisn.json>
# Arabic is copied from asellam/HisnElMuslim (MIT) and must also appear in YousefAsalya/Islamic-Pro-azkar-API (MIT).
# English is from the latter. Turkish was written for this app, because that dataset's Turkish is machine translated.
import json,re,sys,os
ar={a['filename']:a['text'] for c in json.load(open(f'{sys.argv[1]}/ar.json')) for a in c['array']}
en={a['filename']:a['text'] for c in json.load(open(f'{sys.argv[1]}/en.json')) for a in c['array']}
plain=lambda s:re.sub(r'[^\u0621-\u064a]','',re.sub('ى','ي',re.sub('[إأآٱ]','ا',s.replace('ـ',''))))
norm=lambda s:re.sub(r'[^a-z]','',s.lower())
book=[x['Text'] for c in json.load(open(sys.argv[2])).values() for x in c['Adhkar']]
R={'BM':('Bukhari, Muslim','البخاري ومسلم','Buhârî, Müslim'),'M':('Muslim','مسلم','Müslim'),'T':('Tabarani','الطبراني','Taberânî'),'H':('Al-Hakim','الحاكم','Hâkim'),'AN':("Abu Dawud, An-Nasa'i",'أبو داود والنسائي','Ebû Dâvûd, Nesâî')}
def item(f,src,text,e,tr):
    # text is the undotted wording; the pointed text is cut from the printed book by matching letters
    best=''
    for t in book: # the entry with the most vowel marks wins
        i=[k for k,ch in enumerate(t) if plain(ch)]; letters=''.join(plain(t[k]) for k in i); at=letters.find(plain(text))
        if at>=0:
            a=i[at]; z=i[at+len(plain(text))-1]+1
            while z<len(t) and '\u064b'<=t[z]<='\u0670': z+=1
            best=max(best,t[a:z],key=len)
    out=best
    assert plain(out)==plain(text) and plain(text) in plain(ar[f]),(f,out)
    assert norm(e) in norm(en[f]),(f,e,en[f])
    return {'ar':out,'en':e.replace('Allaah','Allah'),'tr':tr,'ref':R[src][0],'refAr':R[src][1],'refTr':R[src][2]}
L=[
 item('91','BM','سبحان الله وبحمده','How perfect Allah is and I praise Him.',"Allah'ı her türlü eksiklikten tenzih eder, O'na hamd ederim."),
 item('96','BM','أستغفر الله وأتوب إليه','I seek Allaah’s forgiveness and I turn to Him in repentance.',"Allah'tan bağışlanma diler ve O'na tövbe ederim."),
 item('257','M','سبحان الله والحمد لله ولا إله إلا الله والله أكبر','How perfect Allah is, and all praise is for Allah. None has the right to be worshipped except Allah, and Allah is the greatest.',"Allah eksikliklerden uzaktır, hamd Allah'a mahsustur, Allah'tan başka ilah yoktur, Allah en büyüktür."),
 item('98','T','اللهم صل وسلم على نبينا محمد','O Allaah, send prayers and peace upon our Prophet Muhammad.',"Allah'ım, Peygamberimiz Muhammed'e salât ve selam eyle."),
 item('260','BM','لا حول ولا قوة إلا بالله','There is no might nor power except with Allah.',"Güç ve kuvvet ancak Allah'ın yardımıyladır."),
 item('59','AN','اللهم أعني على ذكرك وشكرك وحسن عبادتك','O Allah, help me to remember You, to thank You, and to worship You in the best of manners.',"Allah'ım, seni anmak, sana şükretmek ve sana güzelce kulluk etmek için bana yardım et."),
 item('92','BM','لا إله إلا الله وحده لا شريك له له الملك وله الحمد وهو على كل شيء قدير','None has the right to be worshipped except Allah, alone, without partner, to Him belongs all sovereignty and praise, and He is over all things omnipotent.',"Allah'tan başka ilah yoktur. O tektir, ortağı yoktur. Mülk O'nundur, hamd O'na mahsustur ve O her şeye gücü yetendir."),
 item('88','H','يا حي يا قيوم برحمتك أستغيث أصلح لي شأني كله ولا تكلني إلى نفسي طرفة عين','O Ever Living, O Self-Subsisting and Supporter of all, by Your mercy I seek assistance, rectify for me all of my affairs and do not leave me to myself, even for the blink of an eye.',"Ey Hayy, ey Kayyûm! Rahmetinle yardım diliyorum. Bütün işlerimi düzelt ve beni göz açıp kapayıncaya kadar bile nefsime bırakma."),
]
# Every second one is from al-Banna's collection (built by make-mathurat.py), those with a recording of exactly the same words.
B=json.load(open(os.path.join(os.path.dirname(__file__),'../src/content/adhkar.json')))['morning']
for n,k in enumerate([25,28,26,37,30,32]): L.insert(2*n+1,{**{x:B[k]['parts'][0][x] for x in ('ar','en','tr')},'ref':"Al-Ma'thurat",'refAr':'المأثورات','refTr':"el-Me'sûrât"})
json.dump(L,open(os.path.join(os.path.dirname(__file__),'../src/content/reminders.json'),'w'),ensure_ascii=False,indent=1)
for x in L: print(x['ar'],'|',x['en'],'|',x['ref'])
