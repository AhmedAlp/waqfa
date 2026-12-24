# Builds the morning and evening sets of src/content/adhkar.json from Hassan al-Banna's Al-Ma'thurat (al-Wazifa).
# Usage: make-mathurat.py <mathurat.json> <uthmani.json> <quran-json/dist>. Run it after make-adhkar.py, which builds the 'after' set.
# Order, counts, the short version and the wording follow the book as printed on albanna.life/show-165383 and ikhwan.wiki.
# Dhikr text: ammarlow/almathurat (MIT), with the three corrections in FIX. Quran text: Tanzil Uthmani from api.alquran.cloud, unaltered.
# Verse translations: Saheeh International and Diyanet from quran-json. Turkish of the dhikr was written for this app, English partly.
import json,re,sys,os
src={x['id']:x['text'] for x in json.load(open(sys.argv[1]))['sections'] if x['type']=='dua'}
uth=json.load(open(sys.argv[2])); en,tr=[{c['id']:c for c in json.load(open(f'{sys.argv[3]}/quran_{l}.json'))} for l in ('en','tr')]
FIX={'pujianBagi':('يَا رَبِّ ','يَا رَبِّي '),'selawatNabi':('وَتَابِعِهِمْ','وَتَابِعِيهِمْ')}
BASM=uth['1']['1'].strip('\ufeff'); digits=str.maketrans('0123456789','٠١٢٣٤٥٦٧٨٩')
def quran(s,a,b,count=1,start=None,short=None):
    # Long passages become several parts, so each one fits on the screen in large letters.
    parts=[];size=0
    for n in range(a,b+1):
        t=uth[str(s)][str(n)].strip('\ufeff'); head=''
        if n==1 and s!=1:
            assert t.startswith(BASM); t=t[len(BASM):].strip(); head=BASM+'\n'
        if start: t=t[t.index(start):]
        e,u=[x[s]['verses'][n-1]['translation'].strip() for x in (en,tr)]
        if start: e='"'+e[e.index('Sufficient'):]; u=u[u.index('Allah bana'):]
        e,u=[x if x[-1] in '.!?"' else x+'.' for x in (e,u)]
        if not parts or size+len(t)>330: parts.append({'ar':'','en':[],'tr':[]}); size=0
        p=parts[-1]; size+=len(t); p['ar']+=(' ' if p['ar'] else '')+head+t+' \u06dd'+str(n).translate(digits); p['en'].append(e)
        if u not in p['tr']: p['tr'].append(u) # this translation often covers several verses at once and repeats itself
    for p in parts: p['en']=' '.join(p['en']); p['tr']=' '.join(p['tr'])
    r=f'{s}:{a}' if a==b else f'{s}:{a}-{b}'
    x={'parts':parts,'count':count,'ref':f"{en[s]['transliteration']} {r}",'refAr':f"{en[s]['name']} {r}",'quran':True}
    if short is not None: x['short']=short
    return x
def dhikr(i,e,t,count=3,short=True,ref=None,text=None,evening=None):
    a=text or src[i]
    if i in FIX: assert FIX[i][0] in a,i; a=a.replace(*FIX[i])
    x={'raw':a,'en':e,'tr':t,'count':count,'ref':ref or "Al-Ma'thurat"}
    if evening: x['eve']=evening
    if short: x['short']=True
    return x
L=[
 dhikr('','I seek refuge in Allah, the All-Hearing, the All-Knowing, from the accursed Satan.',"Kovulmuş şeytandan, her şeyi işiten ve bilen Allah'a sığınırım.",1,text='أَعُوذُ بِاللَّهِ السَّمِيعِ الْعَلِيمِ مِنَ الشَّيْطَانِ الرَّجِيمِ'),
 quran(1,1,7,short=True),quran(2,1,5),quran(2,255,257,short='ayat al-kursi'),quran(2,284,286,short=True),quran(3,1,2),quran(20,111,112),quran(9,129,129,7,start='حَسْبِىَ'),
 quran(17,110,111),quran(23,115,118),quran(30,17,26),quran(40,1,3),quran(59,22,24),quran(99,1,8),quran(109,1,6),quran(110,1,3),
 quran(112,1,4,3,short=True),quran(113,1,5,3,short=True),quran(114,1,6,3,short=True),
 dhikr('pujian','We have reached the morning, and all sovereignty belongs to Allah. All praise is for Allah, who has no partner. There is no god but Him, and to Him is the resurrection.',"Sabaha erdik; mülk de Allah'ın olarak sabaha erdi. Hamd, ortağı olmayan Allah'a mahsustur. O'ndan başka ilah yoktur ve diriliş O'nadır.",
  evening=('We have reached the evening, and all sovereignty belongs to Allah. All praise is for Allah, who has no partner. There is no god but Him, and to Him is the final return.',"Akşama erdik; mülk de Allah'ın olarak akşama erdi. Hamd, ortağı olmayan Allah'a mahsustur. O'ndan başka ilah yoktur ve dönüş O'nadır.")),
 dhikr('teguh','We have reached the morning upon the natural way of Islam, the word of pure faith, the religion of our Prophet Muhammad, peace and blessings be upon him, and the way of our father Ibrahim, who was upright and was not one of those who associate others with Allah.',"İslam fıtratı, ihlas kelimesi, Peygamberimiz Muhammed'in (sallallahu aleyhi ve sellem) dini ve hanif olan, müşriklerden olmayan babamız İbrahim'in milleti üzere sabaha erdik.",
  evening=('We have reached the evening upon the natural way of Islam, the word of pure faith, the religion of our Prophet Muhammad, peace and blessings be upon him, and the way of our father Ibrahim, who was upright and was not one of those who associate others with Allah.',"İslam fıtratı, ihlas kelimesi, Peygamberimiz Muhammed'in (sallallahu aleyhi ve sellem) dini ve hanif olan, müşriklerden olmayan babamız İbrahim'in milleti üzere akşama erdik.")),
 dhikr('syukur','O Allah, I have reached the morning in blessing, well-being and protection from You, so complete Your blessing, Your well-being and Your protection for me in this life and the next.',"Allah'ım, senden gelen nimet, afiyet ve örtü içinde sabaha erdim. Nimetini, afiyetini ve örtünü dünyada ve ahirette benim için tamamla.",
  evening=('O Allah, I have reached the evening in blessing, well-being and protection from You, so complete Your blessing, Your well-being and Your protection for me in this life and the next.',"Allah'ım, senden gelen nimet, afiyet ve örtü içinde akşama erdim. Nimetini, afiyetini ve örtünü dünyada ve ahirette benim için tamamla.")),
 dhikr('nikmat','O Allah, whatever blessing has come this morning to me or to any of Your creation is from You alone, without partner. So for You is all praise, and to You all thanks.',"Allah'ım, bu sabah bana veya yarattıklarından herhangi birine ulaşan her nimet yalnız sendendir, ortağın yoktur. Hamd sana, şükür de sanadır.",
  evening=('O Allah, whatever blessing has come this evening to me or to any of Your creation is from You alone, without partner. So for You is all praise, and to You all thanks.',"Allah'ım, bu akşam bana veya yarattıklarından herhangi birine ulaşan her nimet yalnız sendendir, ortağın yoktur. Hamd sana, şükür de sanadır.")),
 dhikr('pujianBagi','My Lord, all praise is for You, as befits the majesty of Your face and the greatness of Your authority.',"Rabbim, zatının celaline ve hükümranlığının büyüklüğüne yaraşır şekilde hamd sana mahsustur."),
 dhikr('ikrar','I am pleased with Allah as my Lord, with Islam as my religion, and with Muhammad as a Prophet and Messenger.',"Rab olarak Allah'tan, din olarak İslam'dan, nebi ve resul olarak Muhammed'den razı oldum."),
 dhikr('tasbih','How perfect Allah is and I praise Him by the number of His creation and His pleasure, and by the weight of His throne, and the ink of His words.',"Yarattıkları sayısınca, kendisinin razı olacağı kadar, arşının ağırlığınca ve kelimelerinin mürekkebi kadar Allah'ı hamd ile tesbih ederim."),
 dhikr('asma','In the name of Allah, with whose name nothing on earth or in the heavens can cause harm, and He is the All-Hearing, the All-Knowing.',"Adıyla birlikte yerde ve gökte hiçbir şeyin zarar veremediği Allah'ın adıyla. O her şeyi işitendir, bilendir.",ref='Abu Dawud, Tirmidhi'),
 dhikr('syirik','O Allah, we seek refuge in You from knowingly associating anything with You, and we ask Your forgiveness for what we do not know.',"Allah'ım, bilerek sana bir şeyi ortak koşmaktan sana sığınırız; bilmediklerimiz için de senden bağışlanma dileriz."),
 dhikr('makhluk',"I take refuge in Allah's perfect words from the evil that He has created.","Yarattıklarının şerrinden Allah'ın eksiksiz kelimelerine sığınırım."),
 dhikr('hutang','O Allah, I seek refuge in You from worry and grief, from weakness and laziness, from cowardice and miserliness, and from the burden of debt and being overpowered by men.',"Allah'ım, tasadan ve üzüntüden, acizlikten ve tembellikten, korkaklıktan ve cimrilikten, borcun altında ezilmekten ve insanların baskısından sana sığınırım."),
 dhikr('kesihatan','O Allah, grant my body health. O Allah, grant my hearing health. O Allah, grant my sight health.',"Allah'ım, bedenime afiyet ver. Allah'ım, işitmeme afiyet ver. Allah'ım, görmeme afiyet ver."),
 dhikr('kemiskinan','O Allah, I seek refuge in You from disbelief and poverty. O Allah, I seek refuge in You from the punishment of the grave. There is no god but You.',"Allah'ım, küfürden ve yoksulluktan sana sığınırım. Allah'ım, kabir azabından sana sığınırım. Senden başka ilah yoktur."),
 dhikr('keampunan','O Allah, You are my Lord. There is no god but You. You created me and I am Your servant, and I keep Your covenant and promise as best I can. I seek refuge in You from the evil I have done. I acknowledge Your favour upon me and I acknowledge my sin, so forgive me, for none forgives sins except You.',"Allah'ım, sen benim Rabbimsin, senden başka ilah yoktur. Beni sen yarattın, ben senin kulunum; gücüm yettiğince sana verdiğim söz ve ahit üzereyim. Yaptıklarımın şerrinden sana sığınırım. Üzerimdeki nimetini ikrar eder, günahımı itiraf ederim. Beni bağışla; günahları ancak sen bağışlarsın.",ref='Bukhari'),
 dhikr('istighfar','I seek the forgiveness of Allah. There is no god but Him, the Ever-Living, the Sustainer of all, and I turn to Him in repentance.',"Kendisinden başka ilah olmayan, Hayy ve Kayyûm olan Allah'tan bağışlanma diler ve O'na tövbe ederim."),
 dhikr('selawat','O Allah, send blessings upon our master Muhammad and the family of our master Muhammad, as You sent blessings upon our master Ibrahim and his family. And grant Your grace to our master Muhammad and his family, as You granted it to our master Ibrahim and his family, in all the worlds. You are worthy of all praise and glory.',"Allah'ım, efendimiz İbrahim'e ve ailesine salât ettiğin gibi efendimiz Muhammed'e ve ailesine de salât eyle. Efendimiz İbrahim'i ve ailesini âlemler içinde mübarek kıldığın gibi efendimiz Muhammed'i ve ailesini de mübarek kıl. Şüphesiz sen övülmeye layıksın, yücesin.",10,False),
 dhikr('tasbih100','How perfect Allah is, and all praise is for Allah. There is no god but Allah, and Allah is the greatest.',"Allah eksikliklerden uzaktır, hamd Allah'a mahsustur, Allah'tan başka ilah yoktur, Allah en büyüktür.",100,False),
 dhikr('keesaan','There is no god but Allah, alone, without partner. To Him belongs all sovereignty and praise, and He is able to do all things.',"Allah'tan başka ilah yoktur. O tektir, ortağı yoktur. Mülk O'nundur, hamd O'na mahsustur ve O her şeye gücü yetendir.",10,False),
 dhikr('taubat','How perfect You are, O Allah, and I praise You. I bear witness that there is no god but You. I seek Your forgiveness and turn to You in repentance.',"Allah'ım, seni hamd ile tesbih ederim. Senden başka ilah olmadığına şahitlik ederim. Senden bağışlanma diler ve sana tövbe ederim."),
 dhikr('selawatNabi','O Allah, send blessings upon our master Muhammad, Your servant, Your Prophet and Your Messenger, the unlettered Prophet, and upon his family and companions, and grant them peace, as many times as Your knowledge encompasses, Your pen has written and Your book has counted.\nAnd be pleased, O Allah, with our masters Abu Bakr, Umar, Uthman and Ali, with all the companions, and with those who followed them, and those who follow them in goodness until the Day of Judgement. Exalted is your Lord, the Lord of might, above what they describe. And peace upon the messengers. And praise to Allah, Lord of the worlds.',"Allah'ım, ilminin kuşattığı, kaleminin yazdığı ve kitabının saydığı kadar; kulun, nebin ve resulün, ümmi peygamber efendimiz Muhammed'e, ailesine ve ashabına salât ve selam eyle.\nAllah'ım, efendilerimiz Ebû Bekir, Ömer, Osman ve Ali'den, bütün sahabeden, tâbiînden ve kıyamet gününe kadar iyilikle onlara uyanlardan razı ol. Kudret sahibi Rabbin, onların nitelemelerinden uzaktır. Peygamberlere selam olsun. Hamd, âlemlerin Rabbi Allah'a mahsustur.",1),
]
rab=src['rabitah'].split('\n'); say=rab[1]; cut=' وَصَلِّ اللَّهُمَّ'; say=say[:say.index(cut)]+' اللَّهُمَّ آمِينَ'+cut+' عَلَى سَيِّدِنَا مُحَمَّدٍ وَعَلَى آلِهِ وَصَحْبِهِ وَسَلِّمْ'; mid=say.index(' وَاشْرَحْ صُدُورَهَا')
R=[dict(quran(3,26,27),rabita=True),
 {'parts':[
  {'ar':'اللَّهُمَّ إِنَّ هَٰذَا إِقْبَالُ لَيْلِكَ وَإِدْبَارُ نَهَارِكَ وَأَصْوَاتُ دُعَاتِكَ فَاغْفِرْ لِي','en':'O Allah, this is the coming of Your night, the departing of Your day, and the voices of those who call to You, so forgive me.','tr':"Allah'ım, bu, gecenin gelişi, gündüzünün gidişi ve sana çağıranların sesleridir; beni bağışla."},
  {'ar':say[:mid].strip(),'en':'O Allah, You know that these hearts have gathered in love of You, met in obedience to You, united in Your call and pledged to support Your law. So strengthen their bond, O Allah, make their affection last, guide them to their paths and fill them with Your light that never fades.','tr':"Allah'ım, biliyorsun ki bu kalpler senin sevginde toplandı, sana itaatte buluştu, davetinde birleşti ve şeriatına yardım etmek üzere sözleşti. Allah'ım, aralarındaki bağı güçlendir, sevgilerini daim kıl, onlara yollarını göster ve onları sönmeyen nurunla doldur."},
  {'ar':say[mid:].strip(),'en':'Open their chests with abundant faith in You and beautiful trust in You. Give them life through knowing You, and let them die as martyrs in Your way. You are the best protector and the best helper. O Allah, amen. And send blessings and peace, O Allah, upon our master Muhammad, his family and his companions.','tr':"Göğüslerini sana imanın bolluğu ve sana güzel tevekkülle genişlet. Onları seni tanımakla yaşat ve senin yolunda şehadetle öldür. Sen ne güzel mevlâ, ne güzel yardımcısın. Allah'ım, âmin. Allah'ım, efendimiz Muhammed'e, ailesine ve ashabına salât ve selam eyle."}],
  'count':1,'ref':"Al-Ma'thurat",'rabita':True}]
def build(eve):
    out=[]
    for x in L+(R if eve else []):
        x=dict(x)
        if 'raw' in x:
            a=re.sub(r'\[\[(.*?)\|(.*?)\]\]',lambda m:m[2 if eve else 1],x.pop('raw')).strip(' .').replace('.\n','\n'); e,t=x.get('eve') if eve and 'eve' in x else (x['en'],x['tr'])
            x={'parts':[{'ar':p,'en':q,'tr':r} for p,q,r in zip(*[s.split('\n') for s in (a,e,t)],strict=True)],'count':x['count'],'ref':x['ref'],**({'short':True} if 'short' in x else {})}
        if x.get('short')=='ayat al-kursi': x['short']=1 # the short version reads only the first part, which must be 2:255 alone
        out.append(x)
    return out
f=os.path.join(os.path.dirname(__file__),'../src/content/adhkar.json'); d=json.load(open(f)); d['morning'],d['evening']=build(False),build(True)
TR=["Allah'tan bağışlanma dilerim.","Allah'ım, sen Selâm'sın, selamet sendendir. Ey celal ve ikram sahibi, sen ne yücesin.","Allah eksikliklerden uzaktır, hamd Allah'a mahsustur ve Allah en büyüktür.","Allah'tan başka ilah yoktur. O tektir, ortağı yoktur. Mülk O'nundur, hamd O'na mahsustur ve O her şeye gücü yetendir."]
for x,t in zip(d['after'],TR,strict=True): x['tr']=t
assert L[3]['parts'][0]['ar'].endswith('٢٥٥') and len(d['morning'])==39 # the book's last two lines are one item here
json.dump(d,open(f,'w'),ensure_ascii=False,indent=1)
for x in d['evening']: print(x['count'],x['ref'],x.get('short',''),[len(p['ar']) for p in x['parts']],x['parts'][0]['ar'][:60],'|',x['parts'][0]['tr'][:50])
