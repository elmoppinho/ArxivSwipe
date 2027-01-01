"""Public coauthorship links derived from zbMATH Open, FIZ Karlsruhe, CC BY-SA 4.0."""
import json,subprocess,urllib.parse,time,os
from pathlib import Path
from collections import defaultdict, Counter
from datetime import date
root=Path(__file__).resolve().parents[1]
own='waurick.marcus'
def query(codes):
    page=0;seen=set()
    while True:
        params=dict(search_string=' | '.join('ai:'+c for c in codes),results_per_page=500,page=page)
        url='https://api.zbmath.org/v1/document/_search?'+urllib.parse.urlencode(params)
        cache=os.getenv('ZB_CACHE')
        f=Path(cache)/('.'.join(codes)+'.'+str(page)) if cache else None
        if f and f.exists():data=json.loads(f.read_bytes())
        else:
            time.sleep(1)
            raw=subprocess.check_output(['curl','-fsS','--max-time','100','--retry','2',url])
            data=json.loads(raw)
            if f and data.get('status',{}).get('execution_bool'):f.write_bytes(raw)
        st=data['status'];assert st['execution_bool']
        docs=data['result'];print(codes[0],page,len(docs),st['nr_total_results'],flush=True)
        before=len(seen)
        for w in docs:
            if w['id'] not in seen:
                seen.add(w['id']);yield w
        if len(seen)>=st['nr_total_results']:return
        if len(seen)==before or page>50:raise ValueError('incomplete page')
        page+=1
def authors(w):
    return {a['codes'][0]:a['name'] for a in w['contributors']['authors'] if len(a.get('codes') or [])==1 and a.get('name')}
def profile(code):
    cache=os.getenv('ZB_CACHE')
    f=Path(cache)/('profile-'+code) if cache else None
    if f and f.exists():return f.read_text()
    time.sleep(1)
    url='https://api.zbmath.org/v1/author/'+urllib.parse.quote(code,safe='')
    try:
        raw=subprocess.check_output(['curl','-fsS','--max-time','25','--retry','1',url])
        record=json.loads(raw)['result']
        if record['code']==code and record.get('name') and 'unavailable due to' not in record['name']:
            if f:f.write_text(record['name'])
            return record['name']
    except (ValueError,KeyError,TypeError,subprocess.CalledProcessError):
        print('Profile unavailable',code)
    return None

def build():
    names=defaultdict(Counter);links=defaultdict(dict);works=set();checked=set()
    for w in query([own]):
        people=authors(w)
        if own not in people:continue
        works.add(w['id'])
        for c,n in people.items():
            names[c][n]+=1
            if c!=own:links[c][own]=w['id']
    direct=sorted(links);assert len(direct)>30
    for i in range(0,len(direct),4):
        group=direct[i:i+4]
        for w in query(group):
            people=authors(w)
            for via in set(group)&people.keys():
                checked.add(via)
                for c,n in people.items():
                    names[c][n]+=1
                    if c!=own and c not in direct:links[c].setdefault(via,w['id'])
    if set(direct)!=checked:raise ValueError('Missing authors in second pass: '+str(set(direct)-checked))
    def entry(c):
        valid=[n for n in names[c] if 'unavailable due to' not in n and len(n)<120]
        if not valid:
            fallback=profile(c)
            if fallback:valid=[fallback]
        variants=sorted(valid,key=lambda n:(-names[c][n],-len(n),n))
        return dict(code=c,names=variants,via=links[c])
    return dict(owner=own,works=len(works),license='https://creativecommons.org/licenses/by-sa/4.0/',origin='https://api.zbmath.org/v1/document/_search',source='zbMATH Open, FIZ Karlsruhe · CC BY-SA 4.0 · extracted coauthorship graph',date=date.today().isoformat(),direct=[entry(c) for c in direct],second=[entry(c) for c in sorted(set(links)-set(direct))])
if __name__=='__main__':
    data=build();print(len(data['direct']),len(data['second']))
    p=root/'data/zbnetwork.json';p.parent.mkdir(exist_ok=True)
    if p.exists():
        previous=json.loads(p.read_bytes())
        if any(len(data[k])<.9*len(previous[k]) for k in ('direct','second')):raise ValueError('Unexpected fall in graph size, retaining previous file')
    p.with_suffix('.tmp').write_text(json.dumps(data,ensure_ascii=False,sort_keys=True));p.with_suffix('.tmp').replace(p)
