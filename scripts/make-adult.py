"""Builds src/content/adult.gz, the names the blocking uses. Run: python3 scripts/make-adult.py PORN_HOSTS RANKS

PORN_HOSTS  https://raw.githubusercontent.com/StevenBlack/hosts/master/alternates/porn-only/hosts (MIT)
RANKS       top-1m.csv, Cisco Umbrella's list of the most asked-for names, only used to put the busiest sites first

The lists also hold ordinary places: file hosts, comics, news, a mirror of arXiv. Those were read by hand and are left out below.
The first line of the result is JSON, then one name a line. The first 'top' names are sites whose every address is blocked by the browsers' own rules."""
import gzip, hashlib, json, re, sys
from pathlib import Path

ORDINARY = set("""mail.ru vk.com yandex.by yandex.net yandex.com.tr kinopoisk.ru booth.pm imgbox.com pixhost.to chomikuj.pl itzmx.com opentor.org 1337x.to rarbg.to rargb.to katcr.to
kickasstorrents.to kickasstorrent.cr rutracker.net rutor.info limetorrents.lol thepiratebay0.org nyaa.net nyaa.si torrentfunk.com torrentdownloads.pro aletorrenty.pl best-torrents.net uniondht.org bittorrent.am
astalavr.com igg-games.com gamecopyworld.com apkcafe.ae streamtape.com doodcdn.co dood.to tapecontent.net filefactory.com filejoker.net k2s.cc tezfiles.com fastpic.ru fastpic.org radikal.ru imageban.ru
postimage.org pixroute.com uploadhouse.com mobypicture.com streamruby.com yapfiles.ru refinery29.com vox.com maxim.com mandatory.com ekstrabladet.dk vador.com allocine.fr thechive.com ebaumsworld.com
perezhilton.com laineygossip.com zimbio.com celebuzz.com dlisted.com metromix.com indpaedia.com evangelicaloutpost.com heinleincontest.info joycemeyer.org cannaweed.com mafab.hu tvigle.ru movieplaces.tv
gmpg.org skimlinks.com webpkgcache.com translate.goog hwcdn.net directnic.com contently.com online.net seznam.cz softonic.com tinder.com badoo.com chatango.com mangago.me mangatoon.mobi bato.to niadd.com
melonbooks.co.jp jlist.com loveshack.org utorrent.com 3m.com doctissimo.fr bergzeit.de cqcounter.com filmundo.de domknig.net bookfrom.net alarab.com relayblog.com eyny.com meendo.net meendo.com extreme-dm.com
startpagina.nl thuis.nl shopmaker.com ccbill.com payserve.com maccms.la telegram-groups.com doctordrywaterproofing.com tallermaintenancar.com downloadwap.com nan-net.com icrc.org lanl.gov gov.cn hidemyass.com
knuddels.de amazonaws.com akamaized.net cloudfront.net azurefd.net disqus.com quora.com firebaseio.com app.link imgix.net mercadolibre.com.co mystrikingly.com withlocals.com freetour.com
com.home me.home pics.home info.home xxx.home com.asus xxx.asus winsite.com whowhere.com virgin.net virginradioblog.fr omegle.com zproxy.org steamunlocked.net""".split())
HELP = re.compile(r'addict|nofap|noporn|fightthenewdrug|antiporn|quitporn|rehab|recovery|survivor|sexed|sexeducation|sexualhealth')  # sites that help people stop
ADULT = re.compile(r'porn|sex|xxx|xnxx|xvid|xham|hentai|nude|naked|fuck|boob|pussy|milf|escort|erot|onlyf|nsfw|bdsm|rule34|shemale|blowjob')
TWO = set('co.uk org.uk me.uk com.br net.br blog.br app.br art.br tv.br eco.br com.es co.jp ne.jp or.jp jp.net co.il com.au co.za org.za com.tr av.tr com.mx com.ar net.ar co.in org.in com.ua com.pl org.pl net.pl co.kr com.tw com.cn co.nz com.co net.co com.pe com.ve web.id sch.id my.id co.id com.vn com.hk com.sg com.my com.ph in.net eu.org com.pt us.com uk.com eu.com ru.com sa.com za.com com.ru net.ru org.ru com.ro co.ro com.se com.de de.com co.com com.com co.no com.ee org.es com.do co.cr com.in gb.net co.hu blog.hu'.split())

def base(name):
    p = name.split('.'); return '.'.join(p[-3:]) if '.'.join(p[-2:]) in TWO else '.'.join(p[-2:])

def main(hosts, ranks):
    listed = {m[1].lower().rstrip('.') for l in open(hosts, encoding='utf8') if (m := re.match(r'0\.0\.0\.0\s+([A-Za-z0-9._-]+)', l))}
    listed = {d for d in listed if re.fullmatch(r'(?!-)[a-z0-9_-]{1,63}(\.[a-z0-9_-]{1,63})*\.[a-z][a-z0-9-]+', d)}
    rank, seen = {}, []
    for l in open(ranks, encoding='utf8'):
        n, d = l.strip().split(',', 1); b = base(d); seen.append((d, b)); rank.setdefault(b, int(n))
    # A name on a busy site that is not listed itself, such as one blog among many, needs to say what it is.
    keep = {d for d in listed if base(d) not in ORDINARY and not HELP.search(d) and (base(d) in listed or base(d) not in rank or ADULT.search(d))}
    whole = {d for d in keep if base(d) == d}
    keep |= {'www.' + d for d in whole} | {'m.' + d for d in whole if d in rank}
    keep |= {d for d, b in seen if b in whole and re.fullmatch(r'[a-z0-9_.-]+', d)}  # addresses of these sites that people really ask for
    top = sorted((d for d in whole if d in rank), key=rank.get)[:990]
    rest = sorted(keep - set(top)); names = top + rest; text = '\n'.join(names)
    head = json.dumps({'id': hashlib.sha256(text.encode()).hexdigest()[:12], 'top': len(top), 'count': len(names), 'sites': len({base(d) for d in names})})
    out = Path(__file__).parent.parent / 'src/content/adult.gz'
    out.write_bytes(gzip.compress((head + '\n' + text).encode(), 9, mtime=0)); print(head, out.stat().st_size, 'bytes,', len(listed), 'listed,', len(listed - keep), 'left out')

if __name__ == '__main__':
    main(*sys.argv[1:])
