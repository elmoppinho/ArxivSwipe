#!/usr/bin/env python3
"""Archive official RSS announcement dates. All paths relative to repository."""
import email.utils, json, os, re, time, urllib.parse, urllib.request, xml.etree.ElementTree as ET
from pathlib import Path
from collections import defaultdict
from html import unescape
ROOT=Path(__file__).resolve().parents[1]; DATA=ROOT/'data'; DAYS=DATA/'days'
CATS=['math.AP','math.FA','math-ph','math.SP']; ATOM='http://www.w3.org/2005/Atom'; ARX='http://arxiv.org/schemas/atom'
def get(url):
    req=urllib.request.Request(url,headers={'User-Agent':'arXivSwipe/1.0 (personal research digest; '+os.getenv('ARXIV_CONTACT','GitHub Actions')+')','Accept':'application/xml, application/atom+xml, application/rss+xml'})
    with urllib.request.urlopen(req,timeout=60) as r: return r.read()
def clean(s): return ' '.join(unescape(s or '').split())
def field(node,name):
    for child in node:
        if child.tag.split('}')[-1]==name: return child.text or ''
    return ''
def day(s): return email.utils.parsedate_to_datetime(s).date().isoformat()
def parse_rss(xml,cat):
    channel=ET.fromstring(xml).find('channel'); assert channel is not None, 'No RSS channel'
    date=day(field(channel,'pubDate')); result=[]
    for item in channel.findall('item'):
        desc=field(item,'description'); guid=field(item,'guid'); link=field(item,'link'); aid=guid.split('arXiv.org:')[-1] if 'arXiv.org:' in guid else link.split('/abs/')[-1];
        if not re.fullmatch(r'(?:\d{4}\.\d{4,5}|[a-zA-Z.\-]+/\d{7})(?:v\d+)?',aid): raise ValueError(f'Unexpected arXiv identifier {aid!r}')
        typ=field(item,'announce_type') or 'new'; abstract=re.split(r'\bAbstract:\s*',desc,maxsplit=1)[-1]; cats=[clean(n.text) for n in item.findall('category') if n.text]
        result.append((day(field(item,'pubDate')) if field(item,'pubDate') else date,{'id':aid,'title':clean(field(item,'title')),'authors':[clean(n) for n in field(item,'creator').split(',') if clean(n)],'abstract':clean(abstract),'comments':clean(field(item,'comment') or field(item,'comments')),'metadataComplete':False,'categories':cats or [cat],'feeds':[cat],'type':typ,'link':'https://arxiv.org/abs/'+aid,'pdf':'https://arxiv.org/pdf/'+aid}))
    return date,result

def merge(a,b):
    r={**a,**b}; r['feeds']=sorted(set(a.get('feeds',[])+b.get('feeds',[])));r['categories']=list(dict.fromkeys(a.get('categories',[])+b.get('categories',[])));r['type']=min([a.get('type','new'),b.get('type','new')],key=lambda t:{'new':0,'cross':1,'replace':2,'replace-cross':3}.get(t,4))
    if a.get('metadataComplete') and not b.get('metadataComplete'):
        for k in ('authors','comments','metadataComplete'):r[k]=a[k]
    return r

def enrich(papers):
    todo=[p for p in papers.values() if not p.get('metadataComplete')]; errors=0
    for i in range(0,len(todo),35):
        batch=todo[i:i+35]; ids=[p['id'] for p in batch]; url='https://export.arxiv.org/api/query?'+urllib.parse.urlencode({'id_list':','.join(ids),'max_results':len(ids)})
        time.sleep(3.2)
        try:
            root=ET.fromstring(get(url)); byid={}
            for e in root.findall(f'{{{ATOM}}}entry'):
                aid=e.findtext(f'{{{ATOM}}}id','').split('/abs/')[-1]; byid[aid]=e
            for p in batch:
                e=byid.get(p['id']);
                if e is None and not re.search(r'v\d+$',p['id']): e=next((v for k,v in byid.items() if re.sub(r'v\d+$','',k)==p['id']),None)
                if e is None: continue
                names=[clean(n.findtext(f'{{{ATOM}}}name','')) for n in e.findall(f'{{{ATOM}}}author')];
                if names:p['authors']=names
                p['comments']=clean(e.findtext(f'{{{ARX}}}comment',''));p['metadataComplete']=True
        except Exception as e:
            print('Metadata enrichment failed; will retry:',e);errors+=1;break
    return errors

def write(path,obj):
    path.parent.mkdir(parents=True,exist_ok=True); path.write_text(json.dumps(obj,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def run():
    grouped=defaultdict(dict); feed_dates=[]
    for cat in CATS:
        d,items=parse_rss(get('https://rss.arxiv.org/rss/'+cat),cat);feed_dates.append(d)
        for date,p in items:
            k=p['id'];grouped[date][k]=merge(grouped[date][k],p) if k in grouped[date] else p
        time.sleep(3.2)
    if len(set(feed_dates))!=1: raise RuntimeError(f'Feeds are not synchronized: {feed_dates}; retry later')
    for date,ps in sorted(grouped.items()):
        path=DAYS/(date+'.json');old=json.loads(path.read_text()) if path.exists() else {'date':date,'papers':[]};allp={p['id']:p for p in old['papers']}
        for k,p in ps.items(): allp[k]=merge(allp[k],p) if k in allp else p
        enrich(allp);write(path,{'date':date,'papers':sorted(allp.values(),key=lambda p:(p['type'],p['id']))})
    # Retry missing comments in recent archived issues even after the RSS feed changes.
    recent=sorted(DAYS.glob('*.json'),reverse=True)[:3]
    for path in recent:
        if path.stem in grouped:continue
        old=json.loads(path.read_text());ps={p['id']:p for p in old['papers']}
        if any(not p.get('metadataComplete') for p in ps.values()):enrich(ps);write(path,{'date':old['date'],'papers':list(ps.values())})
    days=sorted((p.stem for p in DAYS.glob('*.json')),reverse=True);write(DATA/'index.json',{'days':days});print('Archived dates:',days[:5])
if __name__=='__main__':run()
