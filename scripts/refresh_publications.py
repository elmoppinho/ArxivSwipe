#!/usr/bin/env python3
"""Refresh numbered public bibliography sections. Never read or write private data.
Fail closed if site structure is unfamiliar or entries disappear unexpectedly.
Books, edited volumes and theses are retained from the curated snapshot.
"""
import argparse, datetime, json, re, unicodedata, urllib.request
from pathlib import Path
from urllib.parse import urljoin, urlparse
from bs4 import BeautifulSoup
SOURCE='https://www.marcus-waurick.de/team'
TARGET=Path(__file__).resolve().parents[1]/'data/publications.json'
HEADINGS={'JOURNAL ARTICLES':'journal','BOOK CHAPTERS / PROCEEDINGS':'chapter','PREPRINTS':'preprint'}
def normal(s): return re.sub(r'[^a-z0-9]+',' ',unicodedata.normalize('NFKD',s).encode('ascii','ignore').decode().lower()).strip()
def clean(s): return ' '.join(s.replace('\ufeff','').split())
def aid(u):
 m=re.search(r'arxiv\.org/(?:abs|pdf)/((?:\d{4}\.\d{4,5}|[a-z.-]+/\d{7}))(?:v\d+)?',u,re.I)
 return m.group(1) if m else ''
def parse(html):
 soup=BeautifulSoup(html,'html.parser'); result={k:[] for k in HEADINGS.values()}; current=None
 for tag in soup.find_all(['h1','h2','h3','h4','h5','h6','li']):
  if tag.name!='li':
   name=clean(tag.get_text(' ',strip=True)).upper()
   if name in HEADINGS: current=HEADINGS[name]
   elif name: current=None
   continue
  if current is None or tag.find_parent('li'): continue
  # Duda uses line breaks and sometimes one paragraph per field.
  copy=BeautifulSoup(str(tag),'html.parser'); li=copy.li
  links=[]
  for a in li.find_all('a',href=True):
   url=urljoin(SOURCE,a['href']); label=clean(a.get_text(' ',strip=True))
   if urlparse(url).scheme in ('http','https') and url.rstrip('/')!=SOURCE.rstrip('/') and not url.startswith(SOURCE+'#'):
    if not any(x['url']==url for x in links): links.append({'label':'arXiv' if aid(url) else label or 'Link','url':url})
   if label.lower() in ('arxiv','open access link','link'): a.decompose()
  for br in li.find_all('br'): br.replace_with('\n')
  for p in li.find_all(['p','div']): p.append('\n')
  lines=[clean(x) for x in li.get_text().splitlines() if clean(x)]
  if len(lines)<2: raise ValueError(f'Unrecognised {current} entry: {lines!r}')
  authors,title=lines[:2]; citation=' '.join(lines[2:]); a=next((aid(x['url']) for x in links if aid(x['url'])),'')
  for doi in re.findall(r'10\.\d{4,9}/[^\s,;]+',citation):
   url='https://doi.org/'+doi.rstrip('.)');
   if not any(x['url']==url for x in links): links.append({'label':'DOI','url':url})
  result[current].append(dict(kind=current,title=title,authors=authors,citation=citation,links=links,arxiv=a))
 return result

def refresh(old, parsed):
 for kind, entries in parsed.items():
  previous=[x for x in old['entries'] if x['kind']==kind]
  if not entries or kind!='preprint' and len(entries)<len(previous): raise ValueError(f'{kind}: expected at least {len(previous)} items, got {len(entries)}')
  if kind=='preprint' and len(entries)<max(1,len(previous)//2): raise ValueError('Unexpected preprint list shrinkage')
  keys=[normal(x['title']) for x in entries]
  if len(set(keys))!=len(keys): raise ValueError(f'{kind}: duplicate titles')
  for row in entries:
   prior=next((x for x in previous if normal(x['title'])==normal(row['title']) or row['arxiv'] and row['arxiv']==x.get('arxiv')),None)
   if prior:
    if not row['arxiv']:row['arxiv']=prior.get('arxiv','')
    row['links'] += [x for x in prior.get('links',[]) if not any(y['url']==x['url'] for y in row['links'])]
  # Reject a badly interpreted page, rather than replacing a complete curated list.
  prior_titles={normal(x['title']) for x in previous}; overlap=len(prior_titles.intersection(keys))
  if kind!='preprint' and previous and overlap<len(previous)*.8: raise ValueError(f'{kind}: title overlap too small')
 new=[x for x in old['entries'] if x['kind'] not in parsed]
 for k in ('preprint','journal','chapter'):new.extend(parsed[k])
 # Preserve order of curated book entries and live lists.
 return {'source':SOURCE,'asOf':datetime.date.today().isoformat(),'entries':new}

def main():
 ap=argparse.ArgumentParser();ap.add_argument('--html',type=Path);args=ap.parse_args()
 old=json.loads(TARGET.read_text())
 html=args.html.read_text() if args.html else urllib.request.urlopen(urllib.request.Request(SOURCE,headers={'User-Agent':'arXivSwipe public bibliography sync/3.0'}),timeout=30).read().decode('utf-8')
 new=refresh(old,parse(html)); tmp=TARGET.with_suffix('.tmp');tmp.write_text(json.dumps(new,ensure_ascii=False,indent=2)+'\n');tmp.replace(TARGET)
 print('Public bibliography:',len(new['entries']))
if __name__=='__main__':main()
