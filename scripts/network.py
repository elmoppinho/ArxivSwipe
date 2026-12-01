"""Optional two-hop coauthorship graph, using OpenAlex IDs and ORCID."""
import os,json,time,urllib.request,urllib.parse
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]; KEY=os.getenv('OPENALEX_API_KEY',''); ORCID='0000-0003-4498-3574'
def get(endpoint,**params):
    params['api_key']=KEY
    with urllib.request.urlopen('https://api.openalex.org/'+endpoint+'?'+urllib.parse.urlencode(params),timeout=60) as r:return json.load(r)
def works(aid):
    cursor='*'
    while cursor:
        r=get('works',filter='authorships.author.id:'+aid,select='id,authorships',per_page=200,cursor=cursor)
        if not r['results']:break
        yield from r['results'];cursor=r['meta'].get('next_cursor');time.sleep(.12)
def people(aid):
    res={}
    for w in works(aid):
        for a in w.get('authorships',[]):
            v=a.get('author',{});i=v.get('id');n=v.get('display_name')
            if i and n:res[i.rsplit('/',1)[-1]]=n
    return res
if not KEY:raise SystemExit('OPENALEX_API_KEY missing; keeping seed list')
a=get('authors',filter='orcid:'+ORCID)['results'];assert len(a)==1,'ORCID not uniquely resolved';own=a[0]['id'].rsplit('/',1)[-1];direct=people(own);direct.pop(own,None);second={}
for i in direct:second.update(people(i))
for i in [own,*direct]:second.pop(i,None)
p=ROOT/'data/network.json';seed=json.loads(p.read_text());d=sorted(set(direct.values())|set(seed['direct']));s=sorted(set(second.values())-set(d));p.write_text(json.dumps({'direct':d,'second':s,'source':'OpenAlex two-hop graph; ORCID '+ORCID},ensure_ascii=False,indent=2)+'\n');print(len(d),'direct;',len(s),'second')
