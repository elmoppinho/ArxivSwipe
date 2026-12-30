#!/usr/bin/env python3
"""Archive official RSS announcement dates. All paths relative to repository."""
from datetime import datetime, timezone
import email.utils, json, os, re, time, urllib.parse, urllib.request, xml.etree.ElementTree as ET
from pathlib import Path
from collections import defaultdict
from html import unescape
ROOT=Path(__file__).resolve().parents[1]; DATA=ROOT/'data'; DAYS=DATA/'days'
CATS=['math.AP','math.FA','math-ph','math.SP']; ATOM='http://www.w3.org/2005/Atom'; ARX='http://arxiv.org/schemas/atom'
def get(url):
    req=urllib.request.Request(url,headers={'User-Agent':'arXivSwipe/4.9 (personal research digest; '+os.getenv('ARXIV_CONTACT','GitHub Actions')+')','Accept':'application/xml, application/atom+xml, application/rss+xml'})
    with urllib.request.urlopen(req,timeout=60) as r: return r.read()
def clean(s): return ' '.join(unescape(s or '').split())
def field(node,name):
    for child in node:
        if child.tag.split('}')[-1]==name: return child.text or ''
    return ''
def day(s): return email.utils.parsedate_to_datetime(s).date().isoformat()
def announced_version(aid, link, description):
    base=re.sub(r'v\d+$','',aid,flags=re.I)
    explicit=re.search(r'v([1-9]\d*)$',aid,re.I)
    if explicit:return int(explicit.group(1))
    # Only parse same-paper references from RSS, not version mentions in the abstract.
    path=urllib.parse.urlsplit(link).path
    m=re.fullmatch(r'/abs/'+re.escape(base)+r'v([1-9]\d*)',path,re.I)
    if m:return int(m.group(1))
    prefix=re.split(r'\bAbstract:\s*',description,maxsplit=1,flags=re.I)[0]
    m=re.search(r'\barXiv:\s*'+re.escape(base)+r'v([1-9]\d*)\b',prefix,re.I)
    return int(m.group(1)) if m else None

def parse_rss(xml,cat):
    channel=ET.fromstring(xml).find('channel'); assert channel is not None, 'No RSS channel'
    date=day(field(channel,'pubDate')); result=[]
    for item in channel.findall('item'):
        desc=field(item,'description'); guid=field(item,'guid'); link=field(item,'link'); aid=guid.split('arXiv.org:')[-1] if 'arXiv.org:' in guid else link.split('/abs/')[-1];
        if not re.fullmatch(r'(?:\d{4}\.\d{4,5}|[a-zA-Z.\-]+/\d{7})(?:v\d+)?',aid): raise ValueError(f'Unexpected arXiv identifier {aid!r}')
        version=announced_version(aid,link,desc); typ=field(item,'announce_type') or 'new'; abstract=re.split(r'\bAbstract:\s*',desc,maxsplit=1)[-1]; cats=[clean(n.text) for n in item.findall('category') if n.text]
        result.append((day(field(item,'pubDate')) if field(item,'pubDate') else date,{'id':aid,**({'announcedVersion':version} if version is not None else {}),'title':clean(field(item,'title')),'authors':[clean(n) for n in field(item,'creator').split(',') if clean(n)],'abstract':clean(abstract),'comments':clean(field(item,'comment') or field(item,'comments')),'metadataComplete':False,'categories':cats or [cat],'feeds':[cat],'type':typ,'link':'https://arxiv.org/abs/'+aid,'pdf':'https://arxiv.org/pdf/'+aid}))
    return date,result

def merge(a,b):
    r={**a,**b}; r['feeds']=sorted(set(a.get('feeds',[])+b.get('feeds',[])));r['categories']=list(dict.fromkeys(a.get('categories',[])+b.get('categories',[])));r['type']=min([a.get('type','new'),b.get('type','new')],key=lambda t:{'new':0,'cross':1,'replace':2,'replace-cross':3}.get(t,4))
    if a.get('announcedVersion') is not None:r['announcedVersion']=a['announcedVersion']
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
def utcnow(): return datetime.now(timezone.utc).isoformat(timespec='seconds')
def run():
    grouped=defaultdict(dict); feeds={}; started=utcnow()
    status_path=DATA/'sync-status.json'
    try: previous=json.loads(status_path.read_text())
    except (OSError,ValueError): previous={}
    for cat in CATS:
        try:
            d,items=parse_rss(get('https://rss.arxiv.org/rss/'+cat),cat)
            feeds[cat]={'ok':True,'date':d,'count':len(items)}
            # Even an empty issue is represented in the archive.
            grouped[d]
            for date,p in items:
                k=p['id'];grouped[date][k]=merge(grouped[date][k],p) if k in grouped[date] else p
        except Exception as exc:
            feeds[cat]={'ok':False,'error':str(exc)[:240]}
            print(f'::warning::{cat}: {exc}')
        time.sleep(3.2)
    metadata_errors=0
    for date,ps in sorted(grouped.items()):
        path=DAYS/(date+'.json');old=json.loads(path.read_text()) if path.exists() else {'date':date,'papers':[]};allp={p['id']:p for p in old['papers']}
        for k,p in ps.items(): allp[k]=merge(allp[k],p) if k in allp else p
        metadata_errors+=enrich(allp);write(path,{'date':date,'papers':sorted(allp.values(),key=lambda p:(p['type'],p['id']))})
    recent=sorted(DAYS.glob('*.json'),reverse=True)[:3]
    for path in recent:
        if path.stem in grouped:continue
        old=json.loads(path.read_text());ps={p['id']:p for p in old['papers']}
        if any(not p.get('metadataComplete') for p in ps.values()):metadata_errors+=enrich(ps);write(path,{'date':old['date'],'papers':list(ps.values())})
    days=sorted((p.stem for p in DAYS.glob('*.json')),reverse=True);write(DATA/'index.json',{'days':days})
    n=sum(v['ok'] for v in feeds.values()); dates={v['date'] for v in feeds.values() if v['ok']}; complete=n==len(CATS) and len(dates)==1
    finished=utcnow(); event=os.getenv('GITHUB_EVENT_NAME','local')
    runid=os.getenv('GITHUB_RUN_ID',''); record={'startedAt':started,'finishedAt':finished,'event':event,'runId':runid,'result':'ok' if complete else 'partial' if n else 'failed','feeds':feeds,'metadataErrors':metadata_errors,'latestDay':days[0] if days else None,'lastSuccessfulAt':finished if complete else previous.get('lastSuccessfulAt'),'lastScheduledAt':started if event=='schedule' else previous.get('lastScheduledAt'),'lastScheduledResult':('ok' if complete else 'partial' if n else 'failed') if event=='schedule' else previous.get('lastScheduledResult')}
    record['lastManualAt']=finished if event=='workflow_dispatch' else previous.get('lastManualAt') or (previous.get('finishedAt') if previous.get('event')=='workflow_dispatch' else None)
    record['lastManualRunId']=runid if event=='workflow_dispatch' else previous.get('lastManualRunId') or (previous.get('runId') if previous.get('event')=='workflow_dispatch' else None)
    record['lastManualResult']=record['result'] if event=='workflow_dispatch' else previous.get('lastManualResult') or (previous.get('result') if previous.get('event')=='workflow_dispatch' else None)
    # Notify once for a fully retrieved issue. A partial issue stays available but does not suppress a later complete notification.
    complete_day=next(iter(dates)) if complete else None
    last_notice=previous.get('lastCompleteDay');record['lastCompleteDay']=max(filter(None,[last_notice,complete_day]),default=None)
    if complete_day and (not last_notice or complete_day>last_notice):
        if os.getenv('GITHUB_OUTPUT'):
            with open(os.environ['GITHUB_OUTPUT'],'a') as f:f.write('date='+complete_day+'\n')
    write(status_path,record);print('Archived dates:',days[:5]);print('RSS result:',record['result'])
    if not complete:print('::warning::RSS incomplete; retained existing archive. See data/sync-status.json.')
    return record
if __name__=='__main__':run()
