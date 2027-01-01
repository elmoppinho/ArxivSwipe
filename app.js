'use strict';
const APP_VERSION='4.10.12';
const $=s=>document.querySelector(s), main=$('#main'), modal=$('#modal'), mb=$('#modalbody');
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm=x=>String(x).normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const today=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};
const fmt=d=>d?new Date(d+'T12:00:00').toLocaleDateString('de-DE',{day:'numeric',month:'long',year:'numeric'}):'–';
const defaults=['evolutionary equations','nonlocal homogenisation','nonlocal homogenization','operator-theoretic homogenisation','homogenisation','homogenization','port-hamiltonian','boundary triples','boundary triplets','maxwell equations','maxwell system','semigroup stability','operator semigroups','exponential stability','resolvent estimates','finite propagation speed','finite speed of propagation','g-convergence','h-convergence','material laws','differential-algebraic equations','maximal regularity','div-curl','skew-selfadjoint','m-accretive','m-dissipative','memory-type','fractional differential equations'];
const core=new Set(['evolutionary equations','nonlocal homogenisation','nonlocal homogenization','operator-theoretic homogenisation','port-hamiltonian','boundary triples','boundary triplets','semigroup stability','finite propagation speed','finite speed of propagation','g-convergence','h-convergence','material laws','div-curl']);
// iOS can close a database connection while the app is suspended. Reopen without
// touching any stored data, and retry only if no transaction has been started.
let openDbPromise=null,openDbHandle=null;
function resetDb(){if(openDbHandle){try{openDbHandle.close()}catch{}}openDbHandle=null;openDbPromise=null}
function getDB(){
 if(openDbPromise)return openDbPromise;
 const pending=new Promise((res,rej)=>{
  const r=indexedDB.open('arxiv-swipe',1);
  r.onupgradeneeded=()=>{for(const n of ['kv','pdf'])if(!r.result.objectStoreNames.contains(n))r.result.createObjectStore(n)};
  r.onsuccess=()=>{const d=r.result;if(openDbPromise!==pending){d.close();rej(Error('Veraltete Speicherverbindung'));return}openDbHandle=d;
   d.onclose=()=>{if(openDbHandle===d){openDbHandle=null;openDbPromise=null}};
   d.onversionchange=()=>{if(openDbHandle===d)resetDb();else d.close()};res(d)};
  r.onerror=()=>{if(openDbPromise===pending)openDbPromise=null;rej(r.error||Error('Lokaler Speicher nicht erreichbar'))};
  r.onblocked=()=>{if(openDbPromise===pending)openDbPromise=null;rej(Error('Lokaler Speicher blockiert – andere App-Fenster schließen'))}
 });openDbPromise=pending;return pending
}
// All IndexedDB operations have a bounded wait; abort a stalled transaction before
// allowing another write. If the completion outcome is uncertain, require a reload.
let storageUncertain=false;
async function runTx(stores,mode,work,limit=12000){
 if(mode==='readwrite'&&storageUncertain)throw Error('Speicherstatus unklar. App vollständig schließen und erneut öffnen.');
 async function connect(){let openTimer;return Promise.race([getDB(),new Promise((_,reject)=>{openTimer=setTimeout(()=>{resetDb();reject(Error('Lokaler Speicher antwortet nicht – App erneut öffnen.'))},12000)})]).finally(()=>clearTimeout(openTimer))}
 let d=await connect(),t;try{t=d.transaction(stores,mode)}catch(e){if(e.name!=='InvalidStateError')throw e;resetDb();d=await connect();t=d.transaction(stores,mode)}
 return new Promise((resolve,reject)=>{
  let result,err,settled=false,timer;
  const finish=(error)=>{if(settled)return;settled=true;clearTimeout(timer);error?reject(error):resolve(result)};
  const abort=e=>{err=e;try{t.abort();finish(e)}catch{if(mode==='readwrite')storageUncertain=true;finish(Error('Speicherstatus unklar. App vollständig schließen und erneut öffnen.'))}};
  t.oncomplete=()=>finish();t.onabort=()=>finish(err||t.error||Error('Lokaler Speichervorgang abgebrochen'));t.onerror=()=>{};
  timer=setTimeout(()=>abort(Error('Lokaler Speicher hat zu lange nicht geantwortet. Bitte erneut versuchen.')),limit);
  try{work(t,v=>{result=v},abort)}catch(e){abort(e)}
 });
}
async function db(store,key,value){return runTx(store,value===undefined?'readonly':'readwrite',(t,done)=>{const s=t.objectStore(store),r=value===undefined?s.get(key):value===null?s.delete(key):s.put(value,key);r.onsuccess=()=>done(r.result)})}

// Archive issues are stored separately from frequently edited personal metadata.
// The original 4.10.6 "state" is never deleted on migration. An atomic commit
// publishes the new manifest only when all referenced issues are durable.
const SPLIT_STATE='state-split-v1',ISSUE_PREFIX='state-split-day:';
let splitStorage=true,storedDayRefs=new Map(),storageNotice='';
function storedStateInTx(t,done,fail){
 const kv=t.objectStore('kv'),r=kv.get(SPLIT_STATE);
 r.onsuccess=()=>{
  const record=r.result;
  if(record===undefined){const old=kv.get('state');old.onsuccess=()=>done({state:old.result,split:false});return}
  if(!record||record.format!==1||!record.meta||!Array.isArray(record.dates)||new Set(record.dates).size!==record.dates.length||record.dates.some(d=>typeof d!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(d))){fail(Error('Neuer Archivindex beschädigt. Keine Daten überschrieben.'));return}
  const days={};let remaining=record.dates.length;
  const finish=()=>done({state:{...record.meta,days},split:true});
  if(!remaining){finish();return}
  for(const date of record.dates){const get=kv.get(ISSUE_PREFIX+date);get.onsuccess=()=>{const issue=get.result;if(!issue||!Array.isArray(issue.papers)){fail(Error('Lokale Ausgabe '+date+' fehlt. Keine Daten überschrieben.'));return}days[date]=issue;if(--remaining===0)finish()}}
 };
}
function readStoredState(){return runTx('kv','readonly',(t,done,fail)=>storedStateInTx(t,done,fail),60000)}
function writeSplitState(kv,value,refs,force=false){
 const {days,...meta}=value,next=new Map(Object.entries(days||{}));
 for(const [date,issue] of next)if(force||refs.get(date)!==issue)kv.put(issue,ISSUE_PREFIX+date);
 for(const date of refs.keys())if(!next.has(date))kv.delete(ISSUE_PREFIX+date);
 kv.put({format:1,meta,dates:[...next.keys()]},SPLIT_STATE);
 return next;
}
async function persistState(value=state,pdfChanges=[],force=false){
 let next;
 await runTx(pdfChanges.length?['kv','pdf']:'kv','readwrite',t=>{
  const kv=t.objectStore('kv');
  if(splitStorage)next=writeSplitState(kv,value,storedDayRefs,force);
  else kv.put(value,'state');
  if(pdfChanges.length){const pdf=t.objectStore('pdf');for(const [key,blob] of pdfChanges)blob===null?pdf.delete(key):pdf.put(blob,key)}
 },force?90000:15000);
 if(next)storedDayRefs=next;
}
async function loadLocalState(){
 const loading=$('#bootMessage');if(loading)loading.textContent='Lokale Daten werden geöffnet und bei Bedarf optimiert …';
 const result=await readStoredState();const value={...structuredClone(freshState),...(result.state||{})};
 if(result.split){storedDayRefs=new Map(Object.entries(value.days));return value}
 // A failed migration leaves the legacy snapshot intact and fully usable.
 try{await persistState(value,[],true)}catch(e){if(storageUncertain)throw e;splitStorage=false;storageNotice='Speicheroptimierung nicht möglich – bisheriger Datenbestand bleibt unverändert. Bitte Vollbackup erstellen.'}
 return value;
}
let state={days:{},decisions:{},history:[],reviews:[],events:[],grants:[],manuscripts:[],hiddenPreprints:[],publications:null,keywords:defaults,extraDirect:[],extraSecond:[],replacements:false,hideHigherVersions:false,selectedCategories:null,superOnly:false,selected:null},network={direct:[],second:[]},tab='swipe',date=null,busy=false, status='Noch nicht synchronisiert',pdfTarget=null,pdfURL=null,reswipeKey=null,rejectedDate='all',rejectedQuery='',rejectedScroll=0;
const freshState=structuredClone(state);let initialized=false,backupBusy=false,backupVerified=null,rollbackAvailable=false,backupMode='restore';
const save=(pdfChanges=[])=>persistState(state,pdfChanges).catch(e=>{toast('Speichern fehlgeschlagen: '+e.message);throw e});
let userWritePending=0;
function savingButton(button){
 if(!button)return ()=>{};
 const old=button.disabled,original=button.textContent;
 button.disabled=true;button.setAttribute('aria-busy','true');
 if(button.tagName==='BUTTON')button.textContent='Speichere …';
 return ()=>{button.disabled=old;button.removeAttribute('aria-busy');if(button.tagName==='BUTTON')button.textContent=original};
}
// Foreground edits get priority over an archive commit. No network request is made
// inside this lock, and failures roll back the mutation while retaining the form.
async function privateChange(apply,rollback,{button=null,pdfChanges=[],onError=null}={}){
 if(!initialized||backupBusy||storageUncertain||userWritePending||button?.disabled){if(!button?.disabled)toast(storageUncertain?'App bitte vollständig schließen und erneut öffnen.':'Ein lokaler Vorgang läuft – bitte erneut versuchen.');return false}
 const origin=state,restoreButton=savingButton(button);let locked=false,applied=false;
 userWritePending++;
 try{
  const until=Date.now()+2500;
  while(busy&&!backupBusy&&state===origin&&Date.now()<until)await new Promise(r=>setTimeout(r,40));
  if(busy||backupBusy||state!==origin||storageUncertain)throw Error('Lokaler Speicher ist beschäftigt. Deine Eingaben bleiben erhalten.');
  busy=true;locked=true;applied=true;apply();await save(pdfChanges);return true;
 }catch(e){if(applied)rollback();(onError||toast)('Speichern fehlgeschlagen: '+(e?.message||e));return false}
 finally{if(locked)busy=false;userWritePending--;restoreButton()}
}
let timer;function toast(t){const el=$('#toast');el.textContent=t;el.style.display='block';clearTimeout(timer);timer=setTimeout(()=>el.style.display='none',3800)}
const json=async (path,fresh=false)=>{const url=fresh?path+(path.includes('?')?'&':'?')+'arxivFresh='+Date.now():path;const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),15000);try{const r=await fetch(url,{cache:fresh?'no-store':'no-cache',signal:controller.signal});if(!r.ok)throw Error(`${path}: HTTP ${r.status}`);return await r.json()}finally{clearTimeout(timer)}};
const dates=()=>Object.keys(state.days).sort().reverse();const key=(d,p)=>d+'|'+p.id;const decision=(d,p)=>state.decisions[key(d,p)];const CATEGORY_OPTIONS=[['math.AP','Analysis of PDEs'],['math.FA','Functional Analysis'],['math-ph','Mathematical Physics'],['math.SP','Spectral Theory']];
const canonicalCat=c=>c==='math.MP'?'math-ph':c;
const selectedCats=()=>Array.isArray(state.selectedCategories)?state.selectedCategories:CATEGORY_OPTIONS.map(([c])=>c);
const dayPapers=d=>state.days[d]?.papers||[];
// Version numbers refer to the announcement, never to the integrated latest
// Atom metadata of a paper first announced on an older day.
function idVersion(value){const m=String(value||'').trim().match(/v([1-9]\d*)(?:\.pdf)?(?:[?#][^\s]*)?$/i);if(!m)return null;const n=Number(m[1]);return Number.isSafeInteger(n)?n:null}
function paperVersion(p){
 const explicit=idVersion(p.id);if(explicit!==null)return explicit;
 if(Number.isSafeInteger(p.announcedVersion)&&p.announcedVersion>0)return p.announcedVersion;
 const base=String(p.id||'').replace(/v\d+$/i,'');
 for(const url of [p.link,p.pdf]){
  const m=String(url||'').match(/^https?:\/\/(?:www\.)?arxiv\.org\/(?:abs|pdf)\/(.+?)(?:\.pdf)?(?:[?#].*)?$/i);
  if(m&&m[1].replace(/v\d+$/i,'')===base){const v=idVersion(m[1]);if(v!==null)return v}
 }
 return null
}
function higherVersion(p){const v=paperVersion(p);return v===null?String(p.type||'').startsWith('replace'):v>=2}
const eligibleCache=new WeakMap();
const eligible=d=>{const issue=state.days[d];if(!issue)return [];const active=new Set(selectedCats()),sig=[...active].join('|')+'|'+state.replacements+'|'+!!state.hideHigherVersions;const cached=eligibleCache.get(issue);if(cached?.sig===sig)return cached.papers;const papers=dayPapers(d).filter(p=>((p.newsletterImported&&!(p.categories||[]).length&&!(p.feeds||[]).length&&active.size>0)||(p.categories||[]).concat(p.feeds||[]).some(c=>active.has(canonicalCat(c))))&&(state.replacements||!String(p.type).startsWith('replace'))&&(!state.hideHigherVersions||!higherVersion(p)));eligibleCache.set(issue,{sig,papers});return papers};
const pending=d=>eligible(d).filter(p=>!decision(d,p));
const matchCache=new WeakMap();
const signalKey=x=>String(x??'').normalize('NFKD').toLowerCase().replace(/ß/g,'ss').replace(/\p{M}/gu,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const coreKeys=new Set([...core].map(signalKey));
function uniqueSignals(words){
 const seen=new Set();return words.filter(w=>{const n=signalKey(w);if(!n||seen.has(n))return false;seen.add(n);return true})
}
let signalMemo;
function match(p){
 const cached=matchCache.get(p);if(cached?.keywords===state.keywords)return cached.result;
 if(signalMemo?.words!==state.keywords)signalMemo={words:state.keywords,terms:uniqueSignals(state.keywords).map(k=>[k,signalKey(k)])};
 const t=' '+signalKey(displayTex(p.title))+' ',a=' '+signalKey(displayTex(p.abstract))+' ',hits=[];let score=0;
 for(const [k,n] of signalMemo.terms){
  const term=' '+n+' ',title=t.includes(term),abs=a.includes(term);
  if(title||abs){hits.push(k);score+=(title?4:2)+(coreKeys.has(n)?3:0)}
 }
 const result={score,hits,super:score>=6};matchCache.set(p,{keywords:state.keywords,result});return result
}
// Text accents in arXiv metadata, not mathematical accent commands.
const TEX_ACCENTS={'"':'\u0308',"'":'\u0301','`':'\u0300','^':'\u0302','~':'\u0303','=':'\u0304','.':'\u0307','u':'\u0306','v':'\u030c','H':'\u030b','c':'\u0327','k':'\u0328','r':'\u030a','b':'\u0331','d':'\u0323'};
const TEX_LETTERS={ae:'æ',AE:'Æ',oe:'œ',OE:'Œ',aa:'å',AA:'Å',o:'ø',O:'Ø',l:'ł',L:'Ł',ss:'ß',SS:'ẞ',i:'ı',j:'ȷ',dh:'ð',DH:'Ð',th:'þ',TH:'Þ',ng:'ŋ',NG:'Ŋ'};
function decodeTextLetters(value){let t=String(value??'');
  // Convert only single-letter text accents; preserve other commands and groups.
  t=t.replace(/\\(["'`^~=.]|[uvHckrbd](?![A-Za-z]))\s*(?:\{\s*(\\[ij]|\p{L})\s*\}|(\\[ij]|\p{L}))/gu,(_,a,b,c)=>{let l=b||c;return ((l==='\\i'?'i':l==='\\j'?'j':l)+TEX_ACCENTS[a]).normalize('NFC')});
  t=t.replace(/\\(ae|AE|oe|OE|aa|AA|ss|SS|dh|DH|th|TH|ng|NG|o|O|l|L|i|j)(?![A-Za-z])(?:\{\}|[ \t])?/g,(_,a)=>TEX_LETTERS[a]);
  // Remove braces around a converted non-ASCII letter (typical BibTeX accent grouping).
  t=t.replace(/\{([^{}\x00-\x7f])\}/gu,'$1');return t.normalize('NFC');
}
function displayTex(value){const t=String(value??'');let out='',start=0,i=0;while(i<t.length){let end='',open='';if(t[i]==='\\'&&t[i+1]==='('){open='\\(';end='\\)'}else if(t[i]==='\\'&&t[i+1]==='['){open='\\[';end='\\]'}else if(t[i]==='$'&&(i===0||t[i-1]!=='\\')){open=t[i+1]==='$'?'$$':'$';end=open}else if(t[i]==='\\'){i+=2;continue}if(!end){i++;continue}out+=decodeTextLetters(t.slice(start,i));let j=i+open.length;while(j<t.length){if(t.startsWith(end,j)&&(end[0]==='\\'||j===0||t[j-1]!=='\\'))break;if(t[j]==='\\'&&end[0]==='$')j+=2;else j++;}if(j>=t.length)return out+t.slice(i);out+=t.slice(i,j+end.length);i=start=j+end.length;}return out+decodeTextLetters(t.slice(start));}
const escTex=x=>esc(displayTex(x));
function cleanName(value){return decodeTextLetters(value).replace(/[{}]/g,'').replace(/\s*\((?:eds?\.?|editors?)\)\s*$/i,'').replace(/\s+/g,' ').trim()}
const escName=x=>esc(cleanName(x));
function nameFold(value){return cleanName(value).toLowerCase().replace(/ß/g,'ss').replace(/æ/g,'ae').replace(/œ/g,'oe').replace(/ø/g,'o').replace(/ł/g,'l').replace(/ı/g,'i').replace(/ð/g,'d').replace(/þ/g,'th').normalize('NFD').replace(/\p{M}/gu,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim()}
const parsedSurnames=new Map();
function surnameKeys(value){
 if(parsedSurnames.has(value))return parsedSurnames.get(value);
 const keys=parseSurname(value);if(parsedSurnames.size>=12000)parsedSurnames.clear();parsedSurnames.set(value,keys);return keys
}
function parseSurname(value){const n=cleanName(value).toLowerCase();const german=n.replace(/ä/g,'ae').replace(/ö/g,'oe').replace(/ü/g,'ue');const plain=nameFold(n).replace(/ /g,'');const alt=nameFold(german).replace(/ /g,'');const keys=new Set([plain,alt]);for(const k of [...keys]){keys.add(k.replace(/([aou])e/g,'$1'));if(k==='kalauch'||k==='kaulauch'){keys.add('kalauch');keys.add('kaulauch')}if(k==='arora'||k==='ahora'){keys.add('arora');keys.add('ahora')}}return [...keys].filter(Boolean)}
const parsedPeople=new Map();
function nameParts(value){
 if(parsedPeople.has(value))return parsedPeople.get(value);
 const parts=parsePerson(value);if(parsedPeople.size>=12000)parsedPeople.clear();parsedPeople.set(value,parts);return parts
}
function parsePerson(value){const name=cleanName(value);let given='',surname='';if(name.includes(',')){const [last,...rest]=name.split(',');surname=last.trim();given=rest.join(' ').trim()}else{let words=name.split(/\s+/).filter(Boolean);if(words.length>1&&/^(?:Jr\.?|Sr\.?|II|III|IV)$/i.test(words.at(-1)))words.pop();let i=words.length-1;while(i>0&&/^(?:van|von|de|del|della|der|den|ter|ten|di|da|dos|du|la|le|el|al)$/i.test(words[i-1]))i--;surname=words.slice(Math.max(0,i)).join(' ');given=words.slice(0,Math.max(0,i)).join(' ')}const g=nameFold(given);const initials=g.split(' ').filter(Boolean).map(x=>x[0]);const keys=[...new Set([...surnameKeys(surname),...surnameKeys(surname.split(/\s+/).at(-1)||'')])];return {name,keys,initial:initials[0]||'',initials,given:g,surname}}
function bibliographyNames(value){return (Array.isArray(value)?value:String(value??'').replace(/,?\s+(?:and|und|&)\s+/gi,',').split(/[,;\n]+/)).map(cleanName).filter(Boolean)}
const BIBLIOGRAPHY_COAUTHORS=["Heinrich Kuettler", "Rainer Picard", "Sascha Trostorff", "Yi-Sheng Lim", "Timo Sprekeler", "Andreas Buchinger", "Nathanael Skrepek", "Marianna Porfido", "Bernhard Aigner", "Jacson Simsen", "Krešimir Burazin", "Ivana Crnjac", "Marko Erceg", "Maja Jolić", "Shane Cooper", "Imane Essadeq", "Sahiba Arora", "Felix Schwenninger", "Ingrid Vukusic", "Sebastian Franz", "Marco Erceg", "Johanna Frohberg", "S. Trostorff", "Tomáš Dohnal", "Mathias Ionescu-Tira", "R. Picard", "B. Watson", "K. Diethelm", "K. Kitzing", "S. Siegmund", "D. Pauly", "S. Nicaise", "S. Neukamm", "M. Varga", "S.-A. Wegner", "S. Cooper", "A.F.M. ter Elst", "G. Gorden", "S. Franz", "K. Cherednichenko", "K. Höhne", "B. Garay", "A. Süß", "S. Mukhopadyay", "A. J. Mulholland", "P. Getto", "S. Seidler", "C. Seifert", "C. Schubert", "J. Voigt", "A. Kalauch", "M. Wehowski", "S. Pannier", "W. Graf", "M. Kaliske", "Dirk Pauly", "Christian Seifert", "H. Zwart", "D. McGhee", "Fritz Gesztesy", "Des McGhee", "Felix L. Schwenninger", "Anke Kalauch"];
// Bibliographically confirmed expansions; do not invent full names from initials.
const VERIFIED_COAUTHOR_NAMES=['Jürgen Voigt','Bruce Watson','Carsten Schubert','Barnabas Garay'];
function derivedNameVariants(value){const n=nameParts(value);if(!n.surname)return [];const out=new Set([n.name]);const initials=n.initials.map(x=>x.toUpperCase());if(initials.length){const one=initials[0],all=initials.join('');for(const form of new Set([one+'.',one,initials.map(x=>x+'.').join(' '),initials.map(x=>x+'.').join(''),all,initials.join(' ')])){out.add(form+' '+n.surname);out.add(n.surname+', '+form)}if(n.given){const given=n.name.includes(',')?n.name.split(',').slice(1).join(',').trim():n.name.slice(0,n.name.length-n.surname.length).trim();out.add(n.surname+', '+given)}}return [...out]}
function compatibleGiven(a,b){const x=a.given.split(' ').filter(Boolean),y=b.given.split(' ').filter(Boolean);if(!x.length||!y.length||a.initial!==b.initial)return false;if(x[0].length===1||y[0].length===1)return true;if(x[0]!==y[0]&&!surnameKeys(x[0]).some(k=>surnameKeys(y[0]).includes(k)))return false;return x.slice(1).every((v,i)=>!y[i+1]||v===y[i+1]||((v.length===1||y[i+1].length===1)&&v[0]===y[i+1][0]));}
function networkSearchMatch(r,query){const q=nameFold(query);if(q&&r.sources.some(x=>nameFold(x).includes(q)))return true;if(!q)return true;const k=q.replace(/ /g,'');if([...r.names,...r.variants,...r.possibleVariants].some(n=>nameFold(n).includes(q)||nameFold(n).replace(/ /g,'').includes(k))||r.keys.some(v=>v.includes(k)))return true;const n=nameParts(query);return !!n.initial&&n.initial===r.initial&&n.keys.some(v=>r.keys.includes(v));}
function personName(x){
 const s=cleanName(x).replace(/\s*\(\d+\)$/,'').trim(),a=s.split(',');
 return a.length===2?(a[1].trim()+' '+a[0].trim()).trim():s
}
function sameAuthor(a,b){return a.keys.some(k=>b.keys.includes(k))&&compatibleGiven(a,b)}
function importNames(text,anchor){
 let names=[];
 if(/\bauthor\s*=/i.test(text)){
  const fields=/\bauthor\s*=\s*([{"])/ig;let m;
  while((m=fields.exec(text))){
   const start=fields.lastIndex;let end=start,depth=1;
   for(;end<text.length;end++){
    const c=text[end];if(c==='\\'){end++;continue}
    if(m[1]==='"'){if(c==='"')break}
    else if(c==='{')depth++;else if(c==='}'&&!--depth)break
   }
   if(end===text.length)throw Error('Unvollständiges BibTeX-Autorenfeld');
   const authors=text.slice(start,end).split(/\s+and\s+/i).map(personName);
   if(authors.some(x=>sameAuthor(nameParts(x),anchor)))names.push(...authors);
   fields.lastIndex=end+1
  }
 }else names=text.split(/[;\n]/).map(s=>personName(s.replace(/^\s*(?:[-•]|\d+[.)])\s+/,'')));
 const out=new Map();
 for(const x of names){
  const n=nameParts(x);
  if(!n.initial||!n.surname||n.keys.includes('waurick')||sameAuthor(n,anchor)||/[0-9@=<>:]/.test(x)||x.length>100)continue;
  out.set(nameFold(x),x)
 }
 return [...out.values()]
}
function bindAuthorImport(){
 const input=$('#graphText'),via=$('#graphVia'),preview=$('#graphPreview'),add=$('#graphAdd');
 let names=[],target='';
 function check(){
  names=[];add.disabled=true;preview.textContent='';
  if(!input.value.trim())return;
  try{
   const v=via.value.trim(),a=nameParts(v||'Marcus Waurick');
   if(v&&!coauthorIndex().groups[0].some(r=>sameAuthor(r,a)))throw Error('Bitte einen direkten Koautor mit Vor- und Nachnamen angeben.');
   names=importNames(input.value,a);target=v?'#second':'#direct';
   preview.textContent=names.length?(v?'Indirekt':'Direkt')+' ('+names.length+') · '+names.join(' · '):'Keine passenden Namen gefunden.';
   add.disabled=!names.length
  }catch(e){preview.textContent=e.message}
 }
 input.oninput=via.oninput=check;
 add.onclick=()=>{
  const area=$(target),lines=area.value.split('\n').map(s=>s.trim()).filter(Boolean);
  area.value=[...new Set([...lines,...names])].join('\n');
  input.value='';check();preview.textContent='Namen übernommen. Bitte prüfen und unten speichern.'
 };
}
const ownEdges=new WeakMap(),issueEdges=new WeakMap();
function archiveEdges(issue,direct){
 const cached=issueEdges.get(issue);if(cached?.direct===direct)return cached.edges;
 const edges=[];
 for(const paper of issue.papers||[]){
  const names=paper.authors;
  if(!Array.isArray(names)||names.length<2||names.length>30)continue;
  const via=names.find(x=>typeof x==='string'&&direct.has(nameFold(/[{},\\]/.test(x)?personName(x):x)));
  if(via)edges.push([names,2,'über '+personName(via)+' · arXiv '+paper.id])
 }
 issueEdges.set(issue,{direct,edges});return edges
}
function validZb(z){
 return z?.owner==='waurick.marcus'&&typeof z.date==='string'&&[z.direct,z.second].every(g=>Array.isArray(g)&&g.every(r=>typeof r?.code==='string'&&Array.isArray(r.names)&&r.names.every(x=>typeof x==='string')&&r.via&&typeof r.via==='object'))
}
function zbInputs(z){
 const out=[[],[]];if(!validZb(z))return out;
 const direct=new Map(z.direct.map(r=>[r.code,personName(r.names[0]||r.code)]));
 for(const [i,group] of [z.direct,z.second].entries())for(const r of group){
  const via=Object.keys(r.via).map(k=>direct.get(k)).filter(Boolean);
  out[i].push([r.names,i+1,'zbMATH · '+r.code+(via.length?' · über '+via.join(', '):''),r])
 }
 return out
}
function zbInfo(){
 const z=network.zb;
 return validZb(z)?'<p class="tiny muted">zbMATH Open · '+esc(z.date)+' · '+z.direct.length+' direkte und '+z.second.length+' indirekte IDs. Ergänzt durch lokale Quellen. <a href="https://zbmath.org/authors/waurick.marcus" target="_blank" rel="noopener">Profil</a> · FIZ Karlsruhe · Bearbeitung unter <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener">CC BY-SA 4.0</a></p>':'<p class="tiny muted">zbMATH-Daten noch nicht geladen. Archiv synchronisieren.</p>'
}
function zbEvidence(row){
 if(!row.zb)return '';
 const id=Object.values(row.zb.via)[0];
 return '<p class="tiny"><a target="_blank" rel="noopener" href="https://zbmath.org/authors/'+encodeURIComponent(row.zb.code)+'">Profil ↗</a>'+(Number.isSafeInteger(id)?' · <a target="_blank" rel="noopener" href="https://zbmath.org/'+id+'">Gemeinsame Arbeit ↗</a>':'')+'</p>'
}
let networkMemo=null,anchorMemo=null;
function coauthorIndex(){
 const deps=[network,state.publications,state.extraDirect,state.extraSecond],issues=Object.values(state.days||{});
 if(networkMemo&&deps.every((x,i)=>x===networkMemo.deps[i])&&issues.length===networkMemo.issues.length&&issues.every((x,i)=>x===networkMemo.issues[i]))return networkMemo;
 const map=new Map(),groups=[[],[]];
 const [zd,zs]=zbInputs(network.zb),byCode=new Map();
 const inputs=[...zd,[VERIFIED_COAUTHOR_NAMES,1,'Bibliografisch bestätigt'],[BIBLIOGRAPHY_COAUTHORS,1,'Publikationsliste'],[(state.publications?.entries||[]).flatMap(p=>bibliographyNames(p.authors)),1,'Lokale Publikationsliste'],[network.direct,1,'Netzwerkdatei'],[state.extraDirect,1,'Eigene Liste'],
 [['Kai Diethelm','Konrad Kitzing','Rainer Picard','Stefan Siegmund','Sascha Trostorff'],1,'arXiv 1909.07662'],
 [['Andreas Buchinger','Sebastian Franz','Nathanael Skrepek'],1,'arXiv 2409.07084']];
 for(const issue of issues){
  let own=ownEdges.get(issue);
  if(!own){
   own=[];
   for(const p of issue.papers||[]){
    if(Array.isArray(p.authors)&&p.authors.length<=30&&p.authors.some(x=>typeof x==='string'&&/^(?:Marcus Waurick|Waurick,\s*Marcus)$/i.test(x.trim())))own.push([p.authors,1,'arXiv '+p.id])
   }
   ownEdges.set(issue,own)
  }
  for(const edge of own)inputs.push(edge)
 }
 const direct=new Set(inputs.flatMap(([names])=>(names||[]).map(personName).filter(x=>nameParts(x).given.split(' ')[0].length>1).map(nameFold)));
 direct.delete('marcus waurick');
 if(!anchorMemo||direct.size!==anchorMemo.size||[...direct].some(k=>!anchorMemo.has(k)))anchorMemo=direct;
 for(const entry of zs)inputs.push(entry);
 inputs.push([['Sebastian Bauer','Michael Schomburg'],2,'über Dirk Pauly · arXiv 1511.06697'],[['Marius Mitrea','Roger Nichols'],2,'über Fritz Gesztesy · arXiv 1210.0667'],[network.second,2,'Netzwerkdatei'],[state.extraSecond,2,'Eigene Liste']);
 for(const issue of issues)for(const edge of archiveEdges(issue,anchorMemo))inputs.push(edge);
 for(const [names,level,source,zb] of inputs)for(const value of names||[]){const n=nameParts(personName(value));if(!n.keys.length||(!n.initial&&!zb)||n.keys.includes('waurick')&&(!n.initial||n.initial==='m'))continue;
  const candidates=[...new Set(n.keys.flatMap(k=>map.get(k)||[]))];const same=r=>zb&&r.zb?zb.code===r.zb.code:r.names.some(v=>nameFold(v)===nameFold(n.name))||compatibleGiven(r,n)&&surnameKeys(r.surname).some(k=>surnameKeys(n.surname).includes(k));
  if(level===2&&!zb&&candidates.some(r=>r.level===1&&same(r)))continue;
  let row=(zb&&byCode.get(zb.code))||candidates.find(r=>r.level===level&&same(r));
  if(!row){row={...n,level,names:[],sources:[],variants:[]};groups[level-1].push(row)}
  if(zb){row.zb=zb;byCode.set(zb.code,row)}
  if(!row.names.includes(n.name))row.names.push(n.name);if(row.sources.length<8&&!row.sources.includes(source))row.sources.push(source);if(n.given.length>row.given.length){row.name=n.name;row.given=n.given;row.surname=n.surname;row.initials=n.initials}
  row.keys=[...new Set([...row.keys,...n.keys])];for(const k of row.keys){if(!map.has(k))map.set(k,[]);if(!map.get(k).includes(row))map.get(k).push(row)}
 }
 for(const g of groups){for(const r of g){Object.defineProperty(r,'variants',{configurable:true,get(){const value=[...new Set(r.names.flatMap(derivedNameVariants))].filter(n=>!r.names.includes(n));Object.defineProperty(r,'variants',{value});return value}});r.possibleVariants=nameFold(r.surname)==='arora'&&r.initial==='s'?['S. Ahora']:nameFold(r.surname)==='kalauch'&&r.initial==='a'?['A. Kaulauch','Anke Kaulauch']:[];}g.sort((a,b)=>a.surname.localeCompare(b.surname,'de')||a.name.localeCompare(b.name,'de'))}return networkMemo={deps,map,groups,issues};
}
function authorMatch(value,index=coauthorIndex()){const n=nameParts(personName(value));if(!n.keys.length||n.keys.includes('waurick')&&(!n.initial||n.initial==='m'))return null;const rows=[...new Set(n.keys.flatMap(k=>index.map.get(k)||[]))];let best=null;for(const r of rows){const exact=r.names.some(v=>nameFold(v)===nameFold(n.name));const initial=!!n.initial&&n.initial===r.initial;if(r.level===2&&!exact&&!compatibleGiven(r,n)&&!r.names.some(x=>compatibleGiven(nameParts(x),n)))continue;const conflict=!!n.initial&&!!r.initial&&!initial;const typo=['arora','ahora','kalauch','kaulauch'].includes(nameFold(n.surname))&&nameFold(n.surname)!==nameFold(r.surname);const strength=exact?3:initial&&!typo&&compatibleGiven(r,n)?2:1;const score=strength*10+(r.level===1?1:0);if(!best||score>best.score)best={row:r,level:r.level,strength,conflict,typo,score}}return best}
function authorLevel(n){return authorMatch(n)?.level||0}
function authors(p){const index=coauthorIndex();return (p.authors||[]).map(n=>{const hit=authorMatch(n,index);if(!hit)return escName(n);const label=(hit.level===1?'Koautor':'Ko-Koautor')+(hit.strength===1?(hit.typo?'? · Mögliche abweichende Schreibweise':hit.conflict?'? · Nachname, abweichende Initiale':'? · Nachname, Vorname nicht eindeutig'):' · Name/Initiale')+' — '+hit.row.name;return `<strong class="${hit.level===2?'second ':''}${hit.strength===1?'possible-author':''}" title="${esc(label)}">${escName(n)}${hit.strength===1?'<sup>?</sup>':''}</strong>`}).join(', ')}
function coauthorView(){const idx=coauthorIndex();show(`<h2>Koautorennetzwerk</h2>${zbInfo()}<p class="tiny muted">Publikationsliste, Netzwerkdatei und manuelle Ergänzungen. Namensbasierte Kandidaten, keine sichere Personenidentifikation. ? = nur Nachname (ggf. abweichende Initiale). Geladene Artikel ergänzen das Netzwerk. Für indirekte Verbindungen im Archiv muss der vollständige Name des direkten Koautors übereinstimmen. Namensähnlichkeit ist kein Identitätsnachweis.</p><label>Suche nach Name, Verbindung oder arXiv-ID</label><input id="networkSearch" placeholder="z. B. Kalauch"><label>Liste</label><select id="networkFilter"><option value="1">Koautoren (${idx.groups[0].length})</option><option value="2">Ko-Koautoren (${idx.groups[1].length})</option></select><p class="tiny muted">${idx.groups[1].length?'Indirekte Treffer aus gemeinsamen Artikeln zeigen den vermittelnden Namen und die arXiv-ID. Eigene Ergänzungen und Netzwerkdatei sind separat gekennzeichnet.':'Keine indirekten Namen verfügbar. Optionalen OpenAlex-Workflow konfigurieren oder Namen manuell ergänzen.'}</p><p id="networkCount" class="tiny muted"></p><div id="networkList"></div><button id="networkMore" class="secondary full">Weitere anzeigen</button><button id="networkCopy" class="secondary full">Liste als TXT exportieren</button>`);let limit=60;const selected=()=>{const q=$('#networkSearch').value;return idx.groups[Number($('#networkFilter').value)-1].filter(r=>networkSearchMatch(r,q))};const update=()=>{const rows=selected();$('#networkCount').textContent=`${Math.min(limit,rows.length)} von ${rows.length} Namenseinträgen`;$('#networkList').innerHTML=rows.slice(0,limit).map(r=>`<div class="panel network-entry"><strong>${escName(r.name)}</strong><p class="tiny muted">${esc(r.sources.join(' · '))}</p>${zbEvidence(r)}<details><summary>Schreibweisen</summary><p class="tiny">Erfasst: ${esc(r.names.join(' / '))}</p><p class="tiny muted">Initialenvarianten: ${esc(r.variants.join(' / ')||'—')}</p>${r.possibleVariants.length?'<p class="tiny muted">Mögliche Tippfehler (?): '+esc(r.possibleVariants.join(' / '))+'</p>':''}</details></div>`).join('')||'<p class="muted">Keine Namen gefunden.</p>';$('#networkMore').hidden=rows.length<=limit};let searchTimer;$('#networkSearch').oninput=()=>{clearTimeout(searchTimer);searchTimer=setTimeout(()=>{if($('#networkList')&&modal.open){limit=60;update()}},160)};$('#networkFilter').onchange=()=>{limit=60;update()};$('#networkMore').onclick=()=>{limit+=100;update()};$('#networkCopy').onclick=()=>download('arxiv-koautorennetzwerk.txt',(validZb(network.zb)?'Bearbeitung nach zbMATH Open, FIZ Karlsruhe · https://api.zbmath.org/ · CC BY-SA 4.0 https://creativecommons.org/licenses/by-sa/4.0/ · '+network.zb.date+'\n\n':'')+idx.groups.map((g,i)=>(i?'Ko-Koautoren':'Koautoren')+'\n'+g.map(r=>r.name+' — '+r.sources.join(', ')+' — Erfasst: '+r.names.join(' / ')+' — Initialenvarianten: '+r.variants.join(' / ')+(r.possibleVariants.length?' — Mögliche Tippfehler (?): '+r.possibleVariants.join(' / '):'')).join('\n')).join('\n\n'));update()}
const allPending=()=>dates().reduce((s,d)=>s+pending(d).length,0);
function chips(p){let m=match(p),v=paperVersion(p);return `<div class="chips">${m.super?'<span class="chip gold">✦ SUPER MATCH</span>':''}${v>=2?`<span class="chip">v${v}</span>`:''}${(p.categories||[]).map(c=>`<span class="chip">${esc(c)}</span>`).join('')}${p.type&&p.type!=='new'?`<span class="chip">${esc(p.type)}</span>`:''}</div>`}
function setTab(t){tab=t;render();const area=$('#appScroll');if(area)area.scrollTop=0}
function render(){cancelSwipeGesture?.();cancelSwipeGesture=null;document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));if(tab==='swipe')swipeView();if(tab==='archive')archiveView();if(tab==='saved')savedView();if(tab==='reviews')reviewView();if(tab==='settings')settingsView();if(tab==='research')researchView();if(tab==='events')eventsView();if(navigator.setAppBadge){const n=allPending();(n?navigator.setAppBadge(n):navigator.clearAppBadge()).catch(()=>{})}}
function empty(s,t,extra=''){return `<div class="panel empty"><div class="symbol">${s}</div><h2>${t}</h2>${extra}</div>`}
const swipePending=d=>pending(d).filter(p=>!state.superOnly||match(p).super);
// Keep a manually chosen date until the user asks for another one. On startup and
// automatic catch-up, resume with an actually swipeable issue if the old one is empty.
let manualDaySelection=false, cancelSwipeGesture=null, swipeGestureActive=false;
function nextOpenDay(current=date){return dates().find(d=>d!==current&&swipePending(d).length)||null}
function resumeOpenDay(){if(manualDaySelection||swipePending(date).length)return false;const next=nextOpenDay();if(!next)return false;date=state.selected=next;return true}
function selectSwipeDay(d){if(busy||backupBusy||userWritePending){toast('Lokale Daten werden gerade gespeichert – bitte erneut versuchen.');return false}if(!state.days[d])return false;manualDaySelection=true;const oldDate=date,oldSelected=state.selected;date=state.selected=d;busy=true;render();void save().catch(()=>{date=oldDate;state.selected=oldSelected;if(tab==='swipe')render()}).finally(()=>{busy=false});return true}

function dayCounts(d){const papers=dayPapers(d);return {open:papers.filter(p=>!decision(d,p)).length,no:papers.filter(p=>decision(d,p)==='no').length,yes:papers.filter(p=>decision(d,p)==='yes').length}}
// Progress is based on decisions for this announcement and the configured feeds.
// The temporary Super Match filter never marks a partially reviewed issue complete.
function issueProgress(d,counts=dayCounts(d)){
 const open=pending(d).length,filtered=Math.max(0,counts.open-open),total=dayPapers(d).length;
 if(open)return {kind:'open',label:open+' offen',open,filtered,total};
 if(filtered)return {kind:'filtered',label:filtered+' ausgefiltert',open,filtered,total};
 return {kind:'done',label:total?'Fertig gesichtet':'Keine Artikel',open,filtered,total};
}
function dayPickerButton(d){
 const p=d&&state.days[d]?issueProgress(d):null;
 return `<button id="day" type="button" class="date-picker-trigger ${p?'issue-'+p.kind:''}" aria-haspopup="dialog" aria-label="Ausgabedatum auswählen${p?', '+esc(p.label):''}" ${d?'':'disabled'}><span>Ausgaben ▾</span>${p?`<small>${esc(p.label)}</small>`:''}</button>`;
}
function issueDateRow(d){
 const p=issueProgress(d),selected=d===date;
 return `<button type="button" data-pick-date="${esc(d)}" class="issue-date-row issue-${p.kind}${selected?' issue-selected':''}" ${selected?'aria-current="date"':''}><span class="issue-symbol" aria-hidden="true">${p.kind==='open'?'●':p.kind==='done'?'✓':'–'}</span><span class="issue-date-value">${esc(fmt(d))}${selected?'<small>Aktuell ausgewählt</small>':''}</span><span class="issue-date-status">${esc(p.label)}</span></button>`;
}
function openDatePicker(){
 const rows=dates().map(issueDateRow).join('');
 show(`<div class="date-picker-toolbar"><h2>Ausgabe auswählen</h2><button id="datePickerClose" type="button" class="secondary" aria-label="Datumswahl schließen">×</button></div><p id="dateHint" class="tiny muted" role="status">Offene Artikel nach Kategorie- und Versionsfilter.</p><div id="datePickerList" class="issue-date-list">${rows||'<p class="muted">Noch keine Ausgaben geladen.</p>'}</div>`);
 const list=$('#datePickerList'),hint=$('#dateHint'),epoch=modalEpoch,origin=state;
 $('#datePickerClose').onclick=modalBack;
 let request=0;
 list.onclick=async event=>{
  const row=event.target.closest('[data-pick-date]');if(!row)return;
  const d=row.dataset.pickDate,token=++request,until=Date.now()+3500;
  list.querySelector('.choosing')?.classList.remove('choosing');row.classList.add('choosing');
  if(busy||backupBusy||userWritePending)hint.textContent='Wähle '+fmt(d)+' nach dem Speichern …';
  while((busy||backupBusy||userWritePending)&&Date.now()<until){
   await new Promise(resolve=>setTimeout(resolve,35));
   if(token!==request||epoch!==modalEpoch||!modal.open)return;
  }
  if(origin===state&&!storageUncertain&&selectSwipeDay(d)){modal.close();return}
  row.classList.remove('choosing');hint.textContent='Auswahl momentan nicht möglich. Bitte erneut versuchen.';
 };
}
// Keep the open list stable under the finger. Rebuild on the next opening.
function updateDatePicker(){
 const list=$('#datePickerList');
 if(modal.open&&list&&!list.querySelector('.choosing'))$('#dateHint').textContent='Archiv aktualisiert. Neue Ausgaben siehst du beim nächsten Öffnen.';
}
function updateDateTrigger(){
 const b=$('#day');if(!b)return;
 const p=date&&state.days[date]?issueProgress(date):null;
 b.className='date-picker-trigger '+(p?'issue-'+p.kind:'');
 b.disabled=!p;b.setAttribute('aria-label','Ausgabedatum auswählen'+(p?', '+p.label:''));
 b.innerHTML='<span>Ausgaben ▾</span>'+(p?'<small>'+esc(p.label)+'</small>':'');
}
// Day actions always cover the complete downloaded issue, regardless of view filters.
function dayTargets(d,mode){return dayPapers(d).filter(p=>mode==='discard'?!decision(d,p):mode==='restore'?decision(d,p)==='no':!!decision(d,p))}
async function applyDay(d,mode){if(busy||backupBusy||userWritePending)return false;if(!['discard','restore','reset'].includes(mode))return false;const targets=dayTargets(d,mode);if(!targets.length)return false;busy=true;const oldDecisions={...state.decisions},oldHistory=state.history.slice(),oldReswipe=reswipeKey;try{const keys=[...new Set(targets.map(p=>key(d,p)))],changed=new Set(keys);state.history=state.history.filter(k=>!changed.has(k));for(const k of keys){if(mode==='discard'){state.decisions[k]='no';state.history.push(k)}else delete state.decisions[k]}if(changed.has(reswipeKey))reswipeKey=null;await save();return true}catch{state.decisions=oldDecisions;state.history=oldHistory;reswipeKey=oldReswipe;return false}finally{busy=false}}
async function dayAction(d,mode,fromModal=false){if(busy||backupBusy){toast('Lokaler Vorgang läuft – bitte erneut versuchen.');return}const n=dayTargets(d,mode).length;if(!n)return;const message=mode==='discard'?`${fmt(d)}: Alle ${n} noch offenen Artikel verwerfen, auch ausgefilterte und revidierte Artikel? Bereits gespeicherte Matches bleiben erhalten.`:mode==='restore'?`${fmt(d)}: Alle ${n} verworfenen Artikel wieder öffnen? Matches bleiben erhalten.`:`${fmt(d)}: Wirklich alle ${n} Entscheidungen zurücksetzen, auch gespeicherte Matches?`;if(!confirm(message))return;if(!await applyDay(d,mode))return;render();if(fromModal)dayList(d);toast(mode==='discard'?`${n} Artikel verworfen`:`${n} Artikel wieder offen`)}
function dayButtons(d,reset=false){const c=dayCounts(d);return `<div class="row day-actions"><button class="secondary danger" data-discard-day="${esc(d)}" ${c.open?'':'disabled'}>× Tag verwerfen (${c.open})</button><button class="secondary" data-restore-day="${esc(d)}" ${c.no?'':'disabled'}>↶ Tag wiederherstellen (${c.no})</button>${reset?`<button class="secondary danger" data-reset-day="${esc(d)}" ${c.yes+c.no?'':'disabled'}>Alle Entscheidungen zurücksetzen (${c.yes+c.no})</button>`:''}</div>`}
function bindDayButtons(root,fromModal=false){for(const [attr,mode] of [['discard-day','discard'],['restore-day','restore'],['reset-day','reset']])root.querySelectorAll(`[data-${attr}]`).forEach(b=>b.onclick=()=>dayAction(b.getAttribute('data-'+attr),mode,fromModal))}
async function toggleSuper(){if(busy||backupBusy||userWritePending){toast('Lokale Daten werden gerade gespeichert – bitte erneut versuchen.');return}busy=true;const old=state.superOnly;state.superOnly=!old;try{await save();render()}catch{state.superOnly=old;render()}finally{busy=false}}
function bindSwipeFilters(){const b=$('#superOnly');if(b)b.onclick=toggleSuper;bindDayButtons(main)}
function swipeView(){if(!date||!state.days[date])date=dates()[0]||null;const items=swipePending(date).sort((a,b)=>Number(key(date,b)===reswipeKey)-Number(key(date,a)===reswipeKey)||match(b).score-match(a).score),total=eligible(date).length,done=total-pending(date).length,p=items[0],superCount=pending(date).filter(p=>match(p).super).length;const soon=state.reviews.filter(r=>!r.done&&r.stage!=='declined'&&reviewDeadline(r)&&reviewDeadline(r)<=new Date(Date.now()+7*86400000).toISOString().slice(0,10)).length;main.innerHTML=`${soon?`<button id="dueBanner" class="full secondary warn">${soon} Gutachten binnen 7 Tagen / überfällig ›</button>`:''}<div class="row between"><span class="eyebrow">Daily digest</span><button class="textbtn" id="archiveLink">${allPending()} offen ›</button></div><div class="row between"><h2>${date?fmt(date):'Dein Research-Radar'}</h2>${dayPickerButton(date)}</div><div class="row between muted tiny"><span>${done} / ${total} gesichtet</span><span>${navigator.onLine?'● Online':'○ Offline'}</span></div><p class="tiny muted" data-digest-status>${esc(digestStatus)}</p><p class="tiny muted" data-local-sync>${esc(status)}</p><div class="progress"><i style="width:${total?100*done/total:0}%"></i></div><div class="row swipe-filters"><button id="superOnly" class="${state.superOnly?'super-filter active':'super-filter'}" aria-pressed="${!!state.superOnly}">✦ ${state.superOnly?'Nur Super Matches · AN':'Nur Super Matches'} (${superCount})</button>${state.superOnly?`<span class="tiny muted">${pending(date).length-superCount} weitere offen</span>`:''}</div>${date?dayButtons(date):''}<div class="row"><button id="newsletterImport" class="secondary">✉ Newsletter importieren</button>${date&&dayPapers(date).some(p=>p.newsletterImported)?'<button id="newsletterEnrich" class="secondary">Metadaten ergänzen</button>':''}</div>`;newsletterControls();
if($('#dueBanner'))$('#dueBanner').onclick=()=>setTab('reviews');$('#archiveLink').onclick=()=>setTab('archive');$('#day').onclick=openDatePicker;if(!p){main.innerHTML+=empty('✓',date?(pending(date).length&&state.superOnly?'Keine offenen Super Matches':!selectedCats().length?'Keine Kategorien ausgewählt':'Alles gesichtet / ausgefiltert'):'Noch keine Ausgabe',`<p class="muted">${date?(pending(date).length&&state.superOnly?'Andere offene Artikel bleiben erhalten. Schalte den Filter aus, um sie zu sehen.':'Deine Entscheidungen bleiben im Archiv. Prüfe bei Bedarf die Filter in Setup.'):'Nach dem ersten GitHub-Import erscheint hier das tägliche Announcement.'}</p><button id="emptyAction" class="primary">${date?'Zum Archiv':'Jetzt synchronisieren'}</button>${nextOpenDay()?'<button id="nextOpenDay" class="secondary full">Nächste offene Ausgabe ›</button>':''}`);if($('#dueBanner'))$('#dueBanner').onclick=()=>setTab('reviews');$('#archiveLink').onclick=()=>setTab('archive');$('#day').onclick=openDatePicker;$('#emptyAction').onclick=()=>date?setTab('archive'):digestClick();if($('#nextOpenDay'))$('#nextOpenDay').onclick=()=>selectSwipeDay(nextOpenDay());if(state.history.length){let b=document.createElement('button');b.textContent='↶ Letzte Entscheidung rückgängig';b.className='full';b.onclick=undo;main.append(b)}rejectedControls();bindSwipeFilters();newsletterControls();return}
let m=match(p);main.insertAdjacentHTML('beforeend',`<div class="deck"><article id="paper" class="paper ${m.super?'super':''}" tabindex="0" role="button" aria-label="Abstract öffnen"><div class="stamp" id="stamp"></div><div>${chips(p)}<h2 class="tex-render math-title">${escTex(p.title)}</h2><div class="authors">${authors(p)}</div></div><div><div class="muted tiny">arXiv:${esc(p.id)}</div>${m.super?`<div class="hint warn">${esc(m.hits.slice(0,3).join(' · '))}</div>`:''}<div class="hint">Tippen für Abstract, Kommentare und PDF ↗</div></div></article></div><div class="actions"><button class="no" id="no" aria-label="Verwerfen">×</button><button class="undo" id="undo" aria-label="Rückgängig">↶</button><button class="yes" id="yes" aria-label="Merken">♡</button></div><div class="row between muted tiny"><span>← Verwerfen</span><span>Merken →</span></div><button id="sharePaperCurrent" class="secondary full paper-share">↗ Artikel teilen</button>`);
$('#sharePaperCurrent').onclick=()=>sharePaper(p);$('#no').onclick=()=>choose(p,'no');$('#yes').onclick=()=>choose(p,'yes');$('#undo').onclick=undo;$('#undo').disabled=!state.history.length;rejectedControls();bindSwipeFilters();let card=$('#paper'),stamp=$('#stamp'),gesture=null;
// Card-only pointer gestures. Lock direction once established; no menu swipes.
const resetCard=()=>{card.style.transition='';card.style.transform='';stamp.style.opacity=0};
cancelSwipeGesture=()=>{gesture=null;swipeGestureActive=false;resetCard()};
card.addEventListener('pointerdown',e=>{if(busy||backupBusy||!e.isPrimary||e.button!==0||gesture)return;swipeGestureActive=true;gesture={id:e.pointerId,x:e.clientX,y:e.clientY,dx:0,dy:0,axis:null};try{card.setPointerCapture(e.pointerId)}catch{} });
card.addEventListener('pointermove',e=>{const g=gesture;if(!g||e.pointerId!==g.id)return;g.dx=e.clientX-g.x;g.dy=e.clientY-g.y;if(!g.axis&&Math.max(Math.abs(g.dx),Math.abs(g.dy))>=12){g.axis=Math.abs(g.dx)>Math.abs(g.dy)*1.25?'x':'y'}if(g.axis!=='x')return;card.style.transition='none';const shift=Math.max(-card.offsetWidth,Math.min(card.offsetWidth,g.dx));card.style.transform=`translateX(${shift}px) rotate(${Math.max(-18,Math.min(18,shift/18))}deg)`;stamp.textContent=shift>0?'MATCH':'PASS';stamp.style.color=shift>0?'var(--mint)':'var(--pink)';stamp.style.opacity=Math.min(1,Math.abs(shift)/85)});
const end=e=>{const g=gesture;if(!g||e.pointerId!==g.id)return;gesture=null;swipeGestureActive=false;card.style.transition='';if(e.type==='pointerup'){g.dx=e.clientX-g.x;g.dy=e.clientY-g.y;if(g.axis==='x'&&Math.abs(g.dx)>85&&Math.abs(g.dx)>Math.abs(g.dy)*1.25&&!busy){choose(p,g.dx>0?'yes':'no');return}if(!g.axis&&Math.max(Math.abs(g.dx),Math.abs(g.dy))<12&&!busy){resetCard();paperDetails(p,date);return}}resetCard()};
card.addEventListener('pointerup',end);card.addEventListener('pointercancel',end);card.addEventListener('lostpointercapture',end);card.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();paperDetails(p,date)}if(e.key==='ArrowLeft')choose(p,'no');if(e.key==='ArrowRight')choose(p,'yes')};}
async function choose(p,v){
 if(busy||backupBusy||userWritePending){toast('Lokale Daten werden gerade gespeichert – bitte erneut wischen.');return}
 const d=date,k=key(d,p),card=$('#paper');if(state.decisions[k]||!dayPapers(d).some(x=>x.id===p.id))return;
 busy=true;state.decisions[k]=v;state.history.push(k);let committed=false;
 try{await save();committed=true;reswipeKey=null;
  if(card?.isConnected&&tab==='swipe'){card.style.transform=`translateX(${v==='yes'?500:-500}px) rotate(${v==='yes'?20:-20}deg)`;card.style.opacity=0;await new Promise(r=>setTimeout(r,160))}
  toast(v==='yes'?'Als Match gespeichert':'Verworfen');if(tab==='swipe')render()
 }catch{if(!committed){delete state.decisions[k];state.history=state.history.filter(x=>x!==k)}if(tab==='swipe')render()}finally{busy=false}
}

// Keep legacy decisions and chronology; no database migration required.
function rejectedRows(){const order=new Map(state.history.map((k,i)=>[k,i]));return dates().flatMap(d=>(state.days[d]?.papers||[]).filter(p=>decision(d,p)==='no').map(p=>({p,d,k:key(d,p)}))).sort((a,b)=>(order.get(b.k)??-1)-(order.get(a.k)??-1)||b.d.localeCompare(a.d));}
function rejectedCountTotal(){return Object.values(state.decisions).reduce((n,v)=>n+(v==='no'),0)}
function rejectedControls(){const count=rejectedCountTotal();main.insertAdjacentHTML('beforeend',`<div class="row recovery"><button id="lastRejected" class="secondary" ${count?'':'disabled'}>↶ Letzter verworfener Artikel</button><button id="rejectedList" class="secondary">Verworfen (${count}) ›</button></div>`);$('#lastRejected').onclick=()=>{const r=rejectedRows()[0];if(r){resetRejectedView();paperDetails(r.p,r.d,true)}};$('#rejectedList').onclick=()=>{resetRejectedView();rejectedView()}}
let rejectedLimit=60;
function resetRejectedView(){rejectedDate='all';rejectedQuery='';rejectedScroll=0;rejectedLimit=60}
function rejectedSearchText(value){return nameFold(displayTex(value))}
const rejectedTextCache=new WeakMap();
function rejectedMatches(r,query){const terms=rejectedSearchText(query).split(/\s+/).filter(Boolean);if(!terms.length)return true;const p=r.p;let text=rejectedTextCache.get(p);if(!text){text=rejectedSearchText([p.title,p.id,'arXiv:'+p.id,...(p.authors||[]),p.abstract,p.comments,...(p.categories||[]),...(p.feeds||[])].filter(Boolean).join(' '));rejectedTextCache.set(p,text)}text+=' '+rejectedSearchText(r.d+' '+fmt(r.d));return terms.every(t=>text.includes(t))}
function rejectedView({restoreScroll=false}={}){const all=rejectedRows();const days=[...new Set(all.map(r=>r.d))].sort().reverse();if(rejectedDate!=='all'&&!days.includes(rejectedDate))rejectedDate='all';show(`<div class="rejected-toolbar"><button id="backRejectedMenu" class="secondary" aria-label="Zurück zum vorherigen Menü">‹ Zurück</button><h2>Verworfene Artikel</h2></div><p class="tiny muted">Zuletzt verworfen zuerst (soweit die Entscheidungshistorie vorliegt). Alle Tage, auch offline.</p><label for="rejectedSearch">Artikel suchen</label><div class="rejected-search-row"><input id="rejectedSearch" type="search" placeholder="Titel, Autor, arXiv-ID, Abstract …" autocomplete="off" value="${esc(rejectedQuery)}"><button id="rejectedClear" class="secondary" aria-label="Suche löschen">×</button></div><label for="rejectedDay">Announcement-Tag</label><select id="rejectedDay"><option value="all">Alle Tage</option>${days.map(d=>`<option value="${esc(d)}" ${d===rejectedDate?'selected':''}>${fmt(d)}</option>`).join('')}</select><p id="rejectedCount" class="tiny muted" role="status" aria-live="polite"></p><div id="rejectedResults" class="rejected-list"></div><button id="rejectedMore" class="secondary full" hidden>Weitere anzeigen</button>`,{navigation:'rejected-list'});
 const search=$('#rejectedSearch');function updateResults(){const filtered=all.filter(r=>(rejectedDate==='all'||r.d===rejectedDate)&&rejectedMatches(r,rejectedQuery));const rows=filtered.slice(0,rejectedLimit);$('#rejectedCount').textContent=`${rows.length} von ${filtered.length} Treffern · ${all.length} verworfene Artikel`;$('#rejectedMore').hidden=rows.length>=filtered.length;$('#rejectedClear').disabled=!rejectedQuery;const results=$('#rejectedResults');results.innerHTML=rows.map(({p,d},i)=>`<div class="listitem"><div><h3 class="tex-render math-title">${escTex(p.title)}</h3><div class="authors">${authors(p)}</div><p class="muted">${fmt(d)} · arXiv:${esc(p.id)}</p></div><div class="paper-list-actions"><button data-rejected="${i}">Details</button><button data-share-paper="${i}" aria-label="Artikel teilen">Teilen ↗</button></div></div>`).join('')||(all.length?'<p class="muted">Keine Artikel für diese Suche oder diesen Tag.</p>':'<p class="muted">Keine verworfenen Artikel.</p>');results.querySelectorAll('[data-rejected]').forEach(b=>b.onclick=()=>{const r=rows[+b.dataset.rejected];rejectedScroll=modal.scrollTop;paperDetails(r.p,r.d,true)});bindPaperShares(results,rows.map(r=>r.p))}
 $('#backRejectedMenu').onclick=modalBack;let searchTimer;search.oninput=()=>{rejectedQuery=search.value;rejectedScroll=0;rejectedLimit=60;clearTimeout(searchTimer);searchTimer=setTimeout(()=>{if(search.isConnected)updateResults()},120)};$('#rejectedClear').onclick=()=>{clearTimeout(searchTimer);search.value='';rejectedQuery='';rejectedScroll=0;rejectedLimit=60;updateResults();search.focus()};$('#rejectedDay').onchange=e=>{clearTimeout(searchTimer);rejectedDate=e.target.value;rejectedScroll=0;rejectedLimit=60;updateResults()};$('#rejectedMore').onclick=()=>{rejectedLimit+=60;updateResults()};updateResults();if(restoreScroll){const top=rejectedScroll;modal.scrollTop=top;requestAnimationFrame(()=>{if(modalNavigation==='rejected-list'&&$('#rejectedSearch')===search){modal.scrollTop=top;const pendingMath=mathQueue;pendingMath.then(()=>{if(modalNavigation==='rejected-list'&&$('#rejectedSearch')===search&&Math.abs(modal.scrollTop-top)<25)modal.scrollTop=top})}})}}
async function changeDecision(d,p,v){if(busy||backupBusy||userWritePending){toast('Lokaler Vorgang läuft – bitte erneut versuchen.');return false}busy=true;const k=key(d,p),old=state.decisions[k],history=state.history.slice(),selected=state.selected,oldDate=date,oldReswipe=reswipeKey,oldSuper=state.superOnly;try{state.history=state.history.filter(x=>x!==k);if(v){state.decisions[k]=v;state.history.push(k)}else{delete state.decisions[k];date=d;state.selected=d;reswipeKey=k;if(state.superOnly&&!match(p).super)state.superOnly=false}await save();return true}catch{if(old===undefined)delete state.decisions[k];else state.decisions[k]=old;state.history=history;state.selected=selected;date=oldDate;reswipeKey=oldReswipe;state.superOnly=oldSuper;return false}finally{busy=false}}
async function clearDecision(d,p,button){const k=key(d,p),old=state.decisions[k],history=state.history;
 return privateChange(()=>{delete state.decisions[k];state.history=state.history.filter(x=>x!==k)},()=>{if(old!==undefined)state.decisions[k]=old;state.history=history},{button})
}
async function restoreRejected(d,p){if(!await changeDecision(d,p,null))return;manualDaySelection=true;if(modal.open)modal.close();setTab('swipe');toast(eligible(d).some(x=>x.id===p.id)?'Artikel wieder offen – erneut entscheiden':'Artikel wieder offen; wegen aktueller Feed-Filter nur im Tagesarchiv sichtbar')}
async function undo(){const k=[...state.history].reverse().find(x=>state.decisions[x]);if(!k){toast('Keine Entscheidung zum Rückgängigmachen');return}const d=k.split('|')[0],p=(state.days[d]?.papers||[]).find(x=>key(d,x)===k);if(!p){toast('Artikel nicht mehr im lokalen Archiv verfügbar');return}await restoreRejected(d,p)}
function archiveView(){main.innerHTML=`<h2>Tagesarchiv</h2><p class="tiny muted" data-local-sync>${esc(status)}</p><button id="newsletterImport" class="primary full">✉ Newsletter importieren</button><button id="archiveRejected" class="secondary full">Verworfene Artikel (${rejectedCountTotal()}) ›</button><p class="muted">${allPending()} offene Artikel in ${dates().length} Ausgaben. Nicht gelesene Tage bleiben erhalten.</p><div class="panel">${dates().map(d=>{const c=dayCounts(d),p=issueProgress(d,c);return `<div class="archive-day issue-${p.kind}"><div class="listitem"><div><strong class="archive-date-title">${fmt(d)}</strong><span class="archive-issue-status">${esc(p.label)}</span><p class="muted">${dayPapers(d).length} Artikel · ${c.open} offen (${p.open} im Feed-Filter) · ${c.yes} Matches · ${c.no} verworfen</p></div><button data-day="${d}">Öffnen</button><button data-all="${d}">Liste</button></div>${dayButtons(d)}</div>`}).join('')||'<p class="muted">Noch keine Ausgaben geladen.</p>'}</div>`;bindDayButtons(main);newsletterControls();$('#archiveRejected').onclick=()=>{resetRejectedView();rejectedView()};main.querySelectorAll('[data-day]').forEach(b=>b.onclick=()=>{if(busy||backupBusy){toast('Lokaler Vorgang läuft – bitte erneut versuchen.');return}tab='swipe';selectSwipeDay(b.dataset.day);const area=$('#appScroll');if(area)area.scrollTop=0});main.querySelectorAll('[data-all]').forEach(b=>b.onclick=()=>dayList(b.dataset.all))}
function dayList(d){show(`<h2>${fmt(d)}</h2>${dayButtons(d,true)}<p class="tiny muted">Die Tagesaktionen umfassen die gesamte Ausgabe, unabhängig von Filtern.</p>${(state.days[d]?.papers||[]).map((p,i)=>`<div class="listitem"><div><strong class="tex-render math-title">${escTex(p.title)}</strong><div class="authors">${authors(p)}</div><p class="muted">${decision(d,p)==='yes'?'♡ Match':decision(d,p)==='no'?'× Verworfen':'Offen'} · ${esc(p.id)}</p></div><div class="paper-list-actions"><button data-paper="${i}">Details</button><button data-share-paper="${i}" aria-label="Artikel teilen">Teilen ↗</button><button data-reset="${i}">↶</button></div></div>`).join('')||'<p>Keine Artikel.</p>'}`);bindDayButtons(mb,true);bindPaperShares(mb,dayPapers(d));mb.querySelectorAll('[data-paper]').forEach(b=>b.onclick=()=>paperDetails((state.days[d]?.papers||[])[+b.dataset.paper],d));mb.querySelectorAll('[data-reset]').forEach(b=>b.onclick=async()=>{const p=dayPapers(d)[+b.dataset.reset];if(!p)return;if(await clearDecision(d,p,b))dayList(d)})}
let savedDate='all',savedLimit=60;function savedRows(){return dates().filter(d=>savedDate==='all'||d===savedDate).flatMap(d=>(state.days[d].papers||[]).filter(p=>decision(d,p)==='yes').map(p=>({p,d})))}
function paperShareText(p){const link=safeLink(p.link);return [displayTex(p.title),(p.authors||[]).map(cleanName).join(', '),[...(p.categories||[]),`arXiv:${p.id}`].join(' · '),link!=='#'?link:`https://arxiv.org/abs/${p.id}`].filter(Boolean).join('\n')}
function exportText(rows){let seen=new Set(),out=[];for(let {p} of rows){if(seen.has(p.id))continue;seen.add(p.id);out.push(paperShareText(p))}return `arXiv recommendations${savedDate==='all'?'':' · '+savedDate}\n\n`+out.join('\n\n')}
async function sharePaper(p){const text=paperShareText(p);if(navigator.share){try{await navigator.share({text});return}catch(e){if(e.name==='AbortError')return}}try{await navigator.clipboard.writeText(text);toast('Artikel kopiert – in Telegram oder Mail einfügen')}catch{download('arxiv-'+String(p.id).replace(/[^a-zA-Z0-9._-]/g,'-')+'.txt',text);toast('Artikel als TXT bereitgestellt')}}
function bindPaperShares(root,papers){root.querySelectorAll('[data-share-paper]').forEach(b=>b.onclick=()=>sharePaper(papers[+b.dataset.sharePaper]))}
function download(name,data,type='text/plain'){const b=data instanceof Blob?data:new Blob([data],{type});const url=URL.createObjectURL(b),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)}
async function share(rows){let text=exportText(rows);try{if(navigator.share){await navigator.share({text});return}await navigator.clipboard.writeText(text);toast('Text kopiert')}catch(e){if(e.name!=='AbortError')toast('Teilen fehlgeschlagen. TXT verwenden.')}}
function savedView(){let all=savedRows(),rows=all.slice(0,savedLimit);main.innerHTML=`<h2>Matches <span class="accent">${all.length}</span></h2><button id="savedRejected" class="secondary full">Verworfene Artikel (${rejectedCountTotal()}) ›</button><select id="savedDay"><option value="all">Alle Tage</option>${dates().map(d=>`<option ${d===savedDate?'selected':''} value="${d}">${fmt(d)}</option>`).join('')}</select><div class="row" style="margin-top:12px"><button id="share" class="primary">Teilen / Telegram</button><button id="txt">↓ TXT</button><button id="copy">Kopieren</button></div><p class="muted tiny">Links zu den Artikeln, Titel und Autoren · ohne automatische Veröffentlichung.</p><div class="panel">${rows.map(({p,d},i)=>`<div class="listitem"><div>${chips(p)}<h3 class="tex-render math-title">${escTex(p.title)}</h3><div class="authors">${authors(p)}</div><p class="muted">${d}</p></div><div class="paper-list-actions"><button data-detail="${i}">Details</button><button data-share-paper="${i}" aria-label="Artikel teilen">Teilen ↗</button><button data-remove="${i}">×</button></div></div>`).join('')||'<p class="muted">Noch keine Matches.</p>'}</div>${all.length>rows.length?'<button id="savedMore" class="secondary full">Weitere anzeigen ('+(all.length-rows.length)+')</button>':''}`;if($('#savedMore'))$('#savedMore').onclick=()=>{savedLimit+=60;render()};$('#savedRejected').onclick=()=>{resetRejectedView();rejectedView()};$('#savedDay').onchange=e=>{savedDate=e.target.value;savedLimit=60;render()};bindPaperShares(main,rows.map(r=>r.p));$('#share').onclick=()=>share(all);$('#txt').onclick=()=>download(`arxiv-${savedDate==='all'?today():savedDate}.txt`,exportText(all));$('#copy').onclick=async()=>{try{await navigator.clipboard.writeText(exportText(all));toast('Kopiert')}catch{toast('Bitte TXT verwenden')}};main.querySelectorAll('[data-detail]').forEach(b=>b.onclick=()=>{let r=rows[+b.dataset.detail];paperDetails(r.p,r.d)});main.querySelectorAll('[data-remove]').forEach(b=>b.onclick=async()=>{let r=rows[+b.dataset.remove];if(await clearDecision(r.d,r.p,b))render()})}
let modalNavigation=null,modalEpoch=0,eventsDirty=false;
function modalBack(){if(modalNavigation==='rejected-detail'){rejectedView({restoreScroll:true});return}modal.close()}
function show(html,{navigation=null}={}){modalEpoch++;if(pdfURL){URL.revokeObjectURL(pdfURL);pdfURL=null}modalNavigation=navigation;modal.classList.toggle('rejected-navigation',!!navigation);$('#close').textContent=navigation==='rejected-detail'?'‹ Zurück zu verworfenen Artikeln':navigation==='rejected-list'?'‹ Zurück zum Menü':'Schließen';mb.innerHTML=html;
 modal.classList.toggle('paper-dialog',!!mb.querySelector('#sharePaperDetail'));
 modal.classList.toggle('dates-dialog',!!mb.querySelector('#datePickerList'));
 if(!modal.open)modal.showModal();modal.scrollTop=0;mb.scrollTop=0}$('#close').onclick=modalBack;
modal.addEventListener('cancel',e=>{if(modalNavigation==='rejected-detail'){e.preventDefault();modalBack()}});
modal.addEventListener('close',()=>{if(modal.open)return;modalEpoch++;modalNavigation=null;modal.classList.remove('rejected-navigation');$('#close').textContent='Schließen';if(pdfURL){URL.revokeObjectURL(pdfURL);pdfURL=null}});
function safeLink(u){try{let x=new URL(u);return ['https:','http:'].includes(x.protocol)?x.href:'#'}catch{return '#'}}
// Observe newly inserted math regions. Queue MathJax work so rapid swipes or
// modal changes cannot overlap, and clear removed math items to limit memory use.
let mathQueue=Promise.resolve();const mathSeen=new WeakSet();
function mathRegions(node){if(node.nodeType!==1)return [];return [...(node.matches('.tex-render')?[node]:[]),...node.querySelectorAll('.tex-render')]}
const mathObserver=new MutationObserver(records=>{const added=new Set(),removed=new Set();for(const r of records){for(const n of r.addedNodes)for(const el of mathRegions(n))added.add(el);for(const n of r.removedNodes)for(const el of mathRegions(n))removed.add(el)}if(!added.size&&!removed.size)return;mathQueue=mathQueue.then(async()=>{if(!window.MathJax?.startup?.promise)return;await MathJax.startup.promise;const gone=[...removed].filter(el=>!el.isConnected&&mathSeen.has(el));if(gone.length)MathJax.typesetClear(gone);const fresh=[...added].filter(el=>el.isConnected&&!mathSeen.has(el));if(!fresh.length)return;for(let i=0;i<fresh.length;i+=8){const batch=fresh.slice(i,i+8).filter(el=>el.isConnected);if(batch.length){batch.forEach(el=>mathSeen.add(el));await MathJax.typesetPromise(batch)}if(i+8<fresh.length)await new Promise(r=>setTimeout(r,0))}}).catch(e=>console.warn('Math rendering unavailable',e))});
mathObserver.observe(main,{childList:true,subtree:true});mathObserver.observe(mb,{childList:true,subtree:true});
function paperDetails(p,d,fromRejected=false){const id='paper:'+p.id;show(`${fromRejected?'<div class="rejected-toolbar"><button id="backRejected" class="secondary">‹ Verworfene Artikel</button></div>':''}${chips(p)}<h2 class="tex-render math-title">${escTex(p.title)}</h2><div class="authors">${authors(p)}</div><p class="muted">arXiv:${esc(p.id)} · ${esc(d)}</p>${decision(d,p)==='no'?'<div class="panel recovery-panel"><p class="tiny muted">Dieser Artikel wurde verworfen.</p><div class="row"><button id="restorePaper" class="secondary">↶ Wieder offen</button><button id="matchPaper" class="primary">♡ Als Match speichern</button></div></div>':''}<button id="sharePaperDetail" class="secondary full paper-share">↗ Artikel teilen</button><h3>Abstract</h3><div class="abstract tex-render">${escTex(p.abstract||'Kein Abstract verfügbar.')}</div><h3>Comments</h3><p>${esc(p.comments||(p.metadataComplete?'Keine Kommentare hinterlegt.':'Kommentare noch nicht vom arXiv-API abgerufen.'))}</p><p><a href="${esc(safeLink(p.link))}" target="_blank" rel="noopener">arXiv-Original öffnen ↗</a></p><div id="pdfcontrols" class="row"></div><p class="tiny muted">Relevanz: ${esc(match(p).hits.join(' · ')||'Kein Schlüsselworttreffer')}</p>`,{navigation:fromRejected?'rejected-detail':null});$('#sharePaperDetail').onclick=()=>sharePaper(p);if($('#restorePaper'))$('#restorePaper').onclick=()=>restoreRejected(d,p);if($('#matchPaper'))$('#matchPaper').onclick=async()=>{if(await changeDecision(d,p,'yes')){modal.close();render();toast('Als Match gespeichert')}};if($('#backRejected'))$('#backRejected').onclick=modalBack;pdfControls(id,p.pdf||`https://arxiv.org/pdf/${p.id}`)}
async function boundedFetch(url,options={},consume=r=>r,ms=20000){
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),ms);
 try{const response=await fetch(url,{...options,signal:ctrl.signal});return await consume(response)}
 finally{clearTimeout(timer)}
}
async function pdfControls(id,url){
 const c=$('#pdfcontrols');if(!c)return;c.dataset.pdfKey=id;
 c.innerHTML=`${url?'<a href="'+esc(safeLink(url))+'" target="_blank" rel="noopener">PDF öffnen ↗</a>':''}<span class="tiny muted">Lokale PDF wird geprüft …</span>`;
 let local;try{local=await db('pdf',id)}catch(e){if(c.isConnected)c.innerHTML='<p class="tiny warn">PDF-Speicher nicht erreichbar. Erneut öffnen.</p>';return}
 if(!c.isConnected||c.dataset.pdfKey!==id)return;
 c.innerHTML=`${url?`<a href="${esc(safeLink(url))}" target="_blank" rel="noopener">PDF öffnen ↗</a>${id.startsWith('review:')?'':'<button id="pdfFetch">↓ Offline speichern</button>'}`:''}<button id="pdfImport">PDF importieren</button>${local?'<button id="pdfLocal" class="primary">Lokales PDF ansehen</button><button id="pdfDelete">Löschen</button>':''}`;
 const stillHere=()=>c.isConnected&&c.dataset.pdfKey===id;
 c.querySelector('#pdfImport').onclick=()=>{pdfTarget={id,url,origin:state};$('#pdfinput').click()};
 const fetchButton=c.querySelector('#pdfFetch');if(fetchButton)fetchButton.onclick=async()=>{
  fetchButton.disabled=true;fetchButton.textContent='PDF wird geladen …';const origin=state;
  try{
   const blob=await boundedFetch(url,{credentials:'omit',referrerPolicy:'no-referrer'},async r=>{if(!r.ok)throw Error('HTTP '+r.status);return r.blob()},30000);
   if(!blob.type.includes('pdf')&&(await blob.slice(0,5).text())!=='%PDF-')throw Error('Keine gültige PDF');
   if(state!==origin||backupBusy)throw Error('Lokaler Datenbestand wurde gewechselt');
   if(!await privateChange(()=>{},()=>{},{pdfChanges:[[id,blob]]}))return;
   toast('PDF offline gespeichert');if(stillHere())pdfControls(id,url)
  }catch{toast('Direktdownload nicht möglich. PDF öffnen, in Dateien sichern und importieren.')}
  finally{fetchButton.disabled=false;fetchButton.textContent='↓ Offline speichern'}
 };
 if(local){c.querySelector('#pdfLocal').onclick=()=>{const u=URL.createObjectURL(local);const w=window.open(u,'_blank');if(!w)download('document.pdf',local,'application/pdf');setTimeout(()=>URL.revokeObjectURL(u),120000)};c.querySelector('#pdfDelete').onclick=async ev=>{if(confirm('Lokale PDF-Datei löschen?')&&await privateChange(()=>{},()=>{},{button:ev.currentTarget,pdfChanges:[[id,null]]})){if(stillHere())pdfControls(id,url)}}}
}
$('#pdfinput').onchange=async e=>{const f=e.target.files[0],t=pdfTarget;e.target.value='';pdfTarget=null;if(!f||!t)return;
 try{if((await f.slice(0,5).text())!=='%PDF-'){toast('Keine gültige PDF-Datei');return}if(state!==t.origin){toast('Datenbestand wurde gewechselt. PDF bitte erneut auswählen.');return}
 if(await privateChange(()=>{},()=>{},{pdfChanges:[[t.id,f]]})){toast('PDF lokal gespeichert');if($('#pdfcontrols')?.dataset.pdfKey===t.id)pdfControls(t.id,t.url)}}catch{toast('PDF konnte nicht gespeichert werden')}};
function reviewDeadline(r){return (r.stage==='invited'?r.invitationDue:r.due)||''}
function reviewStatus(r){return r.stage==='declined'?'Abgelehnt':r.done?'Erledigt':r.stage==='invited'?'Anfrage':'Angenommen'}
function reviewView(){let list=[...state.reviews].sort((a,b)=>Number(a.done)-Number(b.done)||(reviewDeadline(a)||'9999').localeCompare(reviewDeadline(b)||'9999')),open=list.filter(r=>!r.done&&r.stage!=='declined');main.innerHTML=`<div class="row between"><h2>Reviews & Reports</h2><div class="row"><button id="mailReview" class="primary">✉ E-Mail</button><button id="addReview">+ Neu</button></div></div><p class="muted">${open.length} offen · ${open.filter(r=>reviewDeadline(r)&&reviewDeadline(r)<today()).length} überfällig. Nur lokal gespeichert.</p><div class="panel">${list.map(r=>`<div class="listitem"><div><span class="chip ${!r.done&&reviewDeadline(r)&&reviewDeadline(r)<=today()?'gold':''}">${esc(reviewStatus(r))} · ${reviewDeadline(r)?fmt(reviewDeadline(r)):'Frist offen'}</span><h3 class="tex-render math-title">${esc(r.title)}</h3><p class="muted">${esc(r.journal)} ${r.manuscript?' · '+esc(r.manuscript):''}</p></div><button data-review="${esc(r.id)}">Öffnen</button></div>`).join('')||'<p class="muted">Keine Gutachten eingetragen.</p>'}</div><p class="tiny muted">E-Mail-Import lokal; erkannte Felder vor Speicherung prüfen. Kalenderdatei für Erinnerungen exportieren.</p>`;$('#addReview').onclick=()=>reviewForm();$('#mailReview').onclick=mailForm;main.querySelectorAll('[data-review]').forEach(b=>b.onclick=()=>reviewDetails(state.reviews.find(r=>r.id===b.dataset.review)))}
function mailForm(){show(`<h2>Gutachten aus E-Mail</h2><p class="muted">Nachricht aus Mail kopieren oder eine .eml-Datei öffnen. Die Verarbeitung erfolgt ausschließlich auf diesem Gerät.</p><label>Originaldatei (optional)</label><input id="emlFile" type="file" accept=".eml,message/rfc822"><label>Nachrichtentext</label><textarea id="mailText" rows="9" placeholder="Subject: ...\nJournal: ...\nManuscript title: ..."></textarea><p id="mailInfo" class="tiny muted"></p><button id="parseMail" class="primary full">Informationen erkennen</button>`);let imported={pdfs:[]};$('#emlFile').onchange=async e=>{let f=e.target.files[0];if(!f)return;try{if(f.size>50*1024*1024)throw Error('E-Mail größer als 50 MB; bitte Text und PDF separat importieren.');imported=ReviewMail.parseEml(ReviewMail.binaryString(new Uint8Array(await f.arrayBuffer())));$('#mailText').value=imported.text;$('#mailInfo').textContent=(imported.subject||'E-Mail geladen')+' · '+imported.pdfs.length+' PDF-Anhänge'}catch(err){toast(err.message)}};$('#parseMail').onclick=()=>{let text=$('#mailText').value;if(!text.trim()){toast('Bitte Nachrichtentext einfügen');return}let r=enhancedReviewExtract(text,imported);let duplicate=state.reviews.find(x=>r.manuscript&&x.manuscript&&norm(x.manuscript)===norm(r.manuscript)&&(!r.journal||!x.journal||norm(x.journal)===norm(r.journal)));if(duplicate){if(confirm('Manuskript-ID bereits vorhanden. Vorhandenes Gutachten aktualisieren?')){let values=Object.fromEntries(Object.entries(r).filter(([k,v])=>v&&typeof v==='string'&&!['stage','kind'].includes(k)));r={...r,...duplicate,...values}}else return}reviewForm(r,imported.pdfs,text)}}
function reviewForm(r={},pdfs=[],sourceText=''){let warnings=r.warnings||[],urls=r.urls||[];show(`<h2>${r.id?'Gutachten bearbeiten':'Neues Gutachten'}</h2>${warnings.length?`<div class="panel warn tiny">${warnings.map(esc).join('<br>')}</div>`:''}<form id="reviewForm">${sourcePanel(r.link)}<label>Titel</label><input name="title" required value="${esc(r.title)}"><label>Typ</label><select name="kind"><option>Referee report</option><option ${r.kind==='Review'?'selected':''}>Review</option><option ${r.kind==='Revision'?'selected':''}>Revision</option></select><label>Status</label><select name="stage">${[['invited','Anfrage offen'],['accepted','Angenommen'],['declined','Abgelehnt']].map(([v,l])=>`<option value="${v}" ${(r.stage||'invited')===v?'selected':''}>${l}</option>`).join('')}</select><label>Journal / Auftraggeber</label><input name="journal" value="${esc(r.journal)}"><label>Manuskript-ID</label><input name="manuscript" value="${esc(r.manuscript)}"><label>Autoren</label><input name="authors" value="${esc(r.authors)}"><label>Editor</label><input name="editor" value="${esc(r.editor)}"><label>Antwortfrist der Einladung</label><input name="invitationDue" type="date" value="${esc(r.invitationDue)}"><label>Abgabefrist Gutachten (leer, falls unbekannt)</label><input name="due" type="date" value="${esc(r.due)}"><label>Editorial-Link</label><input name="link" type="url" value="${esc(r.link)}"><label>PDF-Link (optional)</label><input name="pdf" type="url" value="${esc(r.pdf)}">${urls.length?`<details class="panel"><summary>Erkannte Links prüfen</summary>${urls.map(u=>`<div class="break tiny">${esc(u)}</div>`).join('')}</details>`:''}<label>Betreff der E-Mail</label><input name="subject" value="${esc(r.subject)}"><label>Absender</label><input name="sender" value="${esc(r.sender)}"><label>Notizen</label><textarea name="notes">${esc(r.notes)}</textarea>${pdfs.length?`<label>PDF-Anhang lokal übernehmen</label><select name="attachment"><option value="">Keinen</option>${pdfs.map((p,i)=>`<option value="${i}">${esc(p.name)}</option>`).join('')}</select>`:''}<button class="primary full" style="margin-top:14px">Speichern</button></form>`);bindSource($('#reviewForm'),'review',null);if(sourceText){const panel=$('#reviewForm').querySelector('.source-import');panel.querySelector('[data-source-text]').value=sourceText;panel.open=true;}$('#reviewForm').onsubmit=async e=>{e.preventDefault();let data=Object.fromEntries(new FormData(e.target)),attachment=data.attachment;delete data.attachment;let {warnings,urls,...old}=r,v={...old,...data,id:r.id||crypto.randomUUID(),done:data.stage==='declined'?true:r.stage==='declined'?false:r.done||false};const previous=state.reviews,form=e.target,changes=attachment!==undefined&&attachment!==''?[['review:'+v.id,new Blob([pdfs[+attachment].bytes],{type:'application/pdf'})]]:[];if(await privateChange(()=>{state.reviews=[...previous.filter(a=>a.id!==v.id),v]},()=>{state.reviews=previous},{button:form.querySelector(':scope > button.primary'),pdfChanges:changes})){if(form.isConnected&&modal.open)modal.close();if(tab==='reviews')render();toast('Gutachten gespeichert')}}}
function calendar(r){const deadline=reviewDeadline(r);if(!deadline){toast('Bitte zuerst eine Frist eintragen');return}let dt=deadline.replaceAll('-',''),now=new Date().toISOString().replace(/[-:]|\.\d{3}/g,''),enc=s=>String(s||'').replace(/\\/g,'\\\\').replace(/\n/g,'\\n').replace(/,/g,'\\,').replace(/;/g,'\\;');download('review-reminder.ics',['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//arXiv Swipe//Review//DE','BEGIN:VEVENT','UID:'+r.id+'@arxiv-swipe','DTSTAMP:'+now,'DTSTART;VALUE=DATE:'+dt,'SUMMARY:'+enc(r.stage==='invited'?'Gutachtenanfrage beantworten':'Gutachten fällig'), 'DESCRIPTION:'+enc('Frist in arXiv Swipe prüfen.'),'BEGIN:VALARM','TRIGGER:-P7D','ACTION:DISPLAY','DESCRIPTION:Review due in 7 days','END:VALARM','BEGIN:VALARM','TRIGGER:-P2D','ACTION:DISPLAY','DESCRIPTION:Review due in 2 days','END:VALARM','END:VEVENT','END:VCALENDAR',''].join('\r\n'),'text/calendar')}
function reviewDetails(r){show(`<h2 class="tex-render math-title">${esc(r.title)}</h2><p>${esc(r.kind)} · ${esc(r.journal)}</p><p>Status: <strong>${esc(reviewStatus(r))}</strong></p><p>Antwortfrist: <strong>${fmt(r.invitationDue)}</strong> · Abgabe: <strong>${fmt(r.due)}</strong></p>${r.manuscript?`<p>Manuskript-ID: ${esc(r.manuscript)}</p>`:''}${r.authors?`<p>Autoren: ${esc(r.authors)}</p>`:''}${r.editor?`<p>Editor: ${esc(r.editor)}</p>`:''}${r.subject?`<p class="tiny muted">E-Mail: ${esc(r.subject)} · ${esc(r.sender)}</p>`:''}<p class="abstract">${esc(r.notes)}</p>${r.link?`<p><a href="${esc(safeLink(r.link))}" target="_blank" rel="noopener">Editorial-System ↗</a></p>`:''}<div id="pdfcontrols" class="row"></div><hr><div class="row"><button id="reviewEdit">✎ Gutachten / Journal bearbeiten</button><button id="reviewDone" class="primary">${r.done?'Wieder öffnen':'Erledigt'}</button><button id="calendar">↓ Kalender-Erinnerung</button><button id="reviewDelete" class="danger">Löschen</button></div>`);pdfControls('review:'+r.id,r.pdf);$('#reviewEdit').onclick=()=>reviewForm(r);$('#reviewDone').onclick=async ev=>{const stage=r.stage,done=r.done,b=ev.currentTarget;if(await privateChange(()=>{if(r.stage==='declined'){r.stage='invited';r.done=false}else r.done=!r.done},()=>{r.stage=stage;r.done=done},{button:b})){if(b.isConnected&&modal.open)modal.close();if(tab==='reviews')render();toast('Status gespeichert')}};$('#calendar').onclick=()=>calendar(r);$('#reviewDelete').onclick=async ev=>{if(!confirm('Gutachten samt lokaler PDF löschen?'))return;const old=state.reviews,b=ev.currentTarget;if(await privateChange(()=>{state.reviews=old.filter(a=>a.id!==r.id)},()=>{state.reviews=old},{button:b,pdfChanges:[['review:'+r.id,null]]})){if(b.isConnected&&modal.open)modal.close();if(tab==='reviews')render()}}}
// Public status file is distinct from the private database and from the GitHub run conclusion.
let syncHealth=null,healthLive=false,healthError='',lastLocalSync=null;
function publishedManualStatus(h){const at=h?.lastManualAt||(h?.event==='workflow_dispatch'?h.finishedAt:null);const id=h?.lastManualRunId||(h?.event==='workflow_dispatch'?h.runId:null);if(!at)return '';const result=h.lastManualResult||(h.event==='workflow_dispatch'?h.result:null);return 'Letzter veröffentlichter manueller Abruf: '+syncTime(at)+(id?' · #'+id:'')+' · '+({ok:'RSS erfolgreich',partial:'RSS teilweise erfolgreich',failed:'RSS fehlgeschlagen'}[result]||'RSS-Status unbekannt');}
function adoptPublishedStatus(){if(digestBusy)return;const message=publishedManualStatus(syncHealth);if(message){digestRunId=syncHealth.lastManualRunId||(syncHealth.event==='workflow_dispatch'?syncHealth.runId:null);digestSetStatus(message+(healthLive?'':' (gespeichert)'));}else if(!digestRunId)digestSetStatus('Manueller Abruf: kein veröffentlichter Nachweis verfügbar');}
const syncTime=x=>x&&Number.isFinite(Date.parse(x))?new Date(x).toLocaleString('de-DE'):'–';
function syncHealthHTML(){const h=syncHealth;const result=v=>({ok:'Alle Feeds erfolgreich',partial:'Teilweise / unterschiedliche Ausgaben',failed:'Abruf fehlgeschlagen'})[v]||'Unbekannt';const rows=[['Letzter veröffentlichter Abruf',syncTime(h?.finishedAt)],['Auslöser',({schedule:'Automatisch',workflow_dispatch:'Manuell',local:'Lokal'})[h?.event]||'–'],['Ergebnis',result(h?.result)],['Letzter manueller Abruf',syncTime(h?.lastManualAt||(h?.event==='workflow_dispatch'?h.finishedAt:null))],['Letzter lokaler Archivabgleich',syncTime(lastLocalSync)],['Letzter vollständiger Abruf',syncTime(h?.lastSuccessfulAt)],['Letzter automatischer Abruf',syncTime(h?.lastScheduledAt)],['Automatischer Abruf: Ergebnis',result(h?.lastScheduledResult)],['Neueste Ausgabe (GitHub)',h?.latestDay||'–'],['Neueste lokale Ausgabe',dates()[0]||'–']];return `<p class="tiny muted">${healthLive?'Live-Status vom veröffentlichten Archiv.':'Kein aktueller Live-Status; ggf. gespeicherter Stand.'} GitHub-Deployment und RSS-Erfolg sind getrennt.${healthError?' Statusdatei: '+esc(healthError):''}</p><div class="sync-status">${rows.map(([k,v])=>`<div><span class="tiny muted">${esc(k)}</span><strong>${esc(v)}</strong></div>`).join('')}${CATEGORY_OPTIONS.map(([c,n])=>{const f=h?.feeds?.[c];return `<div><span class="tiny muted">${esc(n)}</span><strong class="${f&&!f.ok?'sync-error':''}">${!f?'–':f.ok?esc(f.date+' · '+f.count+' Einträge'):'Fehler: '+esc(f.error||'unbekannt')}</strong></div>`}).join('')}</div>${h?.metadataErrors?`<p class="tiny warn">Metadaten-Ergänzung: ${esc(h.metadataErrors)} fehlgeschlagene Abfragen; RSS-Daten bleiben verfügbar.</p>`:''}<p class="tiny muted">Geplant (UTC): 02:37 · 05:37 · 08:37 · 11:37 · 17:37 · 23:37. GitHub kann verzögern.</p><a href="${DIGEST_WEB}?query=event%3Aschedule" target="_blank" rel="noopener noreferrer">Automatische Durchläufe auf GitHub ↗</a>`}
function paintSyncHealth(){const el=$('#syncHealth');if(el)el.innerHTML=syncHealthHTML();document.querySelectorAll('[data-local-sync]').forEach(x=>x.textContent=status)}
async function refreshSyncHealth(){healthLive=false;healthError='';if(!navigator.onLine){healthError='Offline';adoptPublishedStatus();paintSyncHealth();return}try{const h=await json('data/sync-status.json',true);if(!h||!['ok','partial','failed'].includes(h.result)||!h.feeds)throw Error('Kein gültiger Status');syncHealth=h;healthLive=true;await db('kv','syncHealth',h)}catch(e){healthError=e.message||String(e)}finally{adoptPublishedStatus();paintSyncHealth()}}
async function reloadAppVersion(){if(!navigator.onLine){toast('Offline – bitte später aktualisieren');return}try{const reg=await navigator.serviceWorker?.getRegistration();if(reg){await Promise.race([reg.update(),new Promise((_,reject)=>setTimeout(()=>reject(Error('Update-Zeitlimit')),15000))]);const w=reg.waiting||reg.installing;if(w&&w.state!=='activated'){await new Promise((resolve,reject)=>{let timer;const check=()=>{if(w.state==='installed'){w.postMessage({type:'activate-update'});}if(w.state==='activated'){clearTimeout(timer);w.removeEventListener('statechange',check);resolve()}else if(w.state==='redundant'){clearTimeout(timer);w.removeEventListener('statechange',check);reject(Error('Neue App-Version konnte nicht installiert werden'))}};timer=setTimeout(()=>{w.removeEventListener('statechange',check);reject(Error('Update noch nicht bereit'))},20000);w.addEventListener('statechange',check);check()})}}location.reload()}catch(e){toast('Update nicht abgeschlossen: '+e.message+' – bisherige Version bleibt erhalten.')}}
function settingsView(){main.innerHTML=`<h2>Einstellungen <span class="tiny muted">${APP_VERSION}</span></h2>${storageNotice?'<p class="warn tiny">'+esc(storageNotice)+'</p>':''}${backupPanel()}<div class="panel"><h3>Synchronisierung</h3><p class="muted tiny" data-local-sync>${esc(status)}</p><div id="syncHealth">${syncHealthHTML()}</div><button id="digestNow" class="primary full">↻ Jetzt arXiv abrufen</button><button id="sync2" class="secondary full">Archiv synchronisieren</button><p class="tiny muted" data-digest-status>${esc(digestStatus)}</p><button id="newsletterImport" class="secondary full">✉ Newsletter importieren</button><label class="check"><input type="checkbox" id="replacements" ${state.replacements?'checked':''}> Auch revidierte Artikel anzeigen</label><label class="check"><input type="checkbox" id="hideHigherVersions" ${state.hideHigherVersions?'checked':''}> Höhere Versionen (v2+) ausblenden</label><p class="tiny muted">Blendet auch v2+ bei Cross-Listings aus. Alle Artikel bleiben im Tagesarchiv erhalten.</p><button id="persist">Dauerhaften Speicher anfragen</button><button id="reloadApp">App-Version neu laden</button><p class="tiny muted">Kein neues Homescreen-Symbol nötig. Vor dem Update extern sichern.</p></div><div class="panel"><h3>arXiv-Kategorien</h3><p class="muted tiny">Nur ausgewählte Kategorien erscheinen im Swipe-Stapel. Alle vier Feeds werden weiterhin archiviert; Cross-Listings erscheinen nur einmal.</p><div class="category-options">${CATEGORY_OPTIONS.map(([c,label])=>`<div class="category-option"><label class="check"><input type="checkbox" data-category="${c}" ${selectedCats().includes(c)?'checked':''}><span>${label}<small class="muted">${c}</small></span></label><a href="https://arxiv.org/list/${c}/recent" target="_blank" rel="noopener" aria-label="${label} auf arXiv öffnen">↗</a></div>`).join('')}</div></div><div class="panel"><h3>Research Radar</h3><p class="muted tiny">Super Match anhand Titel und Abstract. Die Kriterien sind lokal editierbar.</p><label>Signalwörter · eine Zeile pro Begriff, Groß-/Kleinschreibung egal</label><textarea id="keywords" rows="8">${esc(state.keywords.join('\n'))}</textarea><p class="tiny muted">Netzwerk: ${coauthorIndex().groups[0].length} direkte · ${coauthorIndex().groups[1].length} indirekte Namenseinträge. Fett = Koautor, violett = Ko-Koautor, ? = möglicher Treffer nur über Nachnamen.</p><button id="networkView" class="secondary full">Koautorennetzwerk ansehen / exportieren ›</button><details class="panel"><summary>Namensliste oder BibTeX importieren</summary><p class="tiny muted">Aus zbMATH oder einer anderen Quelle einfügen. Pro Zeile ein Name, auch „Nachname, Vorname“. Bei BibTeX werden nur gemeinsame Arbeiten mit der Bezugsperson berücksichtigt.</p><label>Direkter Koautor für indirekte Liste</label><input id="graphVia" placeholder="Leer lassen für meine Koautoren"><label>Namen oder BibTeX</label><textarea rows="5" id="graphText"></textarea><p class="tiny" id="graphPreview" role="status"></p><button class="secondary full" id="graphAdd" disabled>In die Liste übernehmen</button></details><label>Weitere Koautoren</label><textarea id="direct">${esc(state.extraDirect.join('\n'))}</textarea><label>Weitere Ko-Koautoren</label><textarea id="second">${esc(state.extraSecond.join('\n'))}</textarea><button id="savePrefs" class="primary">Speichern</button></div><div class="panel"><h3>Push-Mitteilungen</h3><p class="muted tiny">Einmalig auf dem Home-Bildschirm installieren. Subscription als GitHub Secret hinterlegen (siehe README).</p><button id="push">Push aktivieren / Subscription exportieren</button></div>`;main.querySelectorAll('[data-category]').forEach(b=>b.onchange=async()=>{const old=state.selectedCategories,next=[...main.querySelectorAll('[data-category]:checked')].map(x=>x.dataset.category);if(await privateChange(()=>{state.selectedCategories=next},()=>{state.selectedCategories=old},{button:b}))toast('Kategorieauswahl gespeichert');else main.querySelectorAll('[data-category]').forEach(x=>x.checked=selectedCats().includes(x.dataset.category))});$('#sync2').onclick=async()=>{if(await sync(true))toast('Archiv synchronisiert');};$('#digestNow').onclick=digestClick;newsletterControls();$('#reloadApp').onclick=async()=>{if(busy||backupBusy){toast('Bitte nach dem laufenden Vorgang erneut versuchen');return}if(!confirm('App neu laden? Zuvor persönliche Daten extern sichern.'))return;await reloadAppVersion()};$('#replacements').onchange=async e=>{const b=e.target,old=state.replacements,value=b.checked;if(await privateChange(()=>{state.replacements=value},()=>{state.replacements=old},{button:b}))toast('Filter gespeichert');else b.checked=old};$('#hideHigherVersions').onchange=async e=>{const b=e.target,old=!!state.hideHigherVersions,value=b.checked;if(await privateChange(()=>{state.hideHigherVersions=value},()=>{state.hideHigherVersions=old},{button:b}))toast('Versionsfilter gespeichert');else b.checked=old};$('#persist').onclick=async()=>{let ok=await navigator.storage?.persist?.();toast(ok?'Dauerhafter Speicher gewährt':'Browser garantiert keinen dauerhaften Speicher; Backup empfohlen')};bindAuthorImport();$('#networkView').onclick=coauthorView;$('#savePrefs').onclick=async()=>{let lines=s=>[...new Set(s.split('\n').map(x=>x.trim()).filter(Boolean))];const old={keywords:state.keywords,extraDirect:state.extraDirect,extraSecond:state.extraSecond},next={keywords:uniqueSignals(lines($('#keywords').value)),extraDirect:lines($('#direct').value),extraSecond:lines($('#second').value)};if(await privateChange(()=>Object.assign(state,next),()=>Object.assign(state,old),{button:$('#savePrefs')}))toast('Einstellungen gespeichert')};bindBackup();$('#push').onclick=activatePush}
async function activatePush(){try{if(!('serviceWorker'in navigator)||!('PushManager'in window))throw Error('Push benötigt eine installierte Web-App mit HTTPS.');const perm=await Notification.requestPermission();if(perm!=='granted')throw Error('Benachrichtigungen nicht erlaubt');const cfg=await json('data/config.json');if(!cfg.vapidPublicKey)throw Error('VAPID-Schlüssel fehlt in data/config.json');let reg=await navigator.serviceWorker.ready,sub=await reg.pushManager.getSubscription();if(!sub){let s=cfg.vapidPublicKey.replace(/-/g,'+').replace(/_/g,'/');let b=Uint8Array.from(atob(s+'='.repeat((4-s.length%4)%4)),c=>c.charCodeAt(0));sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:b})}const str=JSON.stringify(sub.toJSON());show('<h2>Push-Subscription</h2><p>Als GitHub Secret <strong>PUSH_SUBSCRIPTION</strong> hinterlegen. Nicht öffentlich posten.</p><textarea id="subtext" readonly rows="7">'+esc(str)+'</textarea><button id="subcopy">Kopieren</button><button id="subdl">JSON speichern</button>');$('#subcopy').onclick=async()=>{await navigator.clipboard.writeText(str);toast('Kopiert')};$('#subdl').onclick=()=>download('push-subscription.json',str,'application/json')}catch(e){toast(e.message)}}
// Network reads never hold the global local-write lock. Commit small batches against
// the current state (not a stale snapshot), and never replace decisions or attachments.
let archiveSyncPromise=null,lastArchiveAttempt=0;
function archiveStatus(message){status=message;paintSyncHealth()}
function refreshArchiveUI(){
 if(busy||backupBusy||document.hidden)return;
 if(modal.open){updateDatePicker();return;}
 if(tab==='swipe'){
  // Do not replace a card the user is reading or dragging. Update its surrounding
  // controls; the next decision renders the newly merged archive.
  if($('#paper')){
   updateDateTrigger();
   const link=$('#archiveLink');if(link)link.textContent=allPending()+' offen ›';
   return;
  }
  resumeOpenDay();render();
 }
}
async function archiveCommit(initial,days,publications=null){
 // A pending restore or decision gets priority. No background network wait occurs
 // under busy; a suspended/abandoned restore cannot silently receive old results.
 const ends=Date.now()+10000;
 while(busy||backupBusy||swipeGestureActive||userWritePending){
  if(state!==initial||Date.now()>=ends)throw Error('Lokaler Vorgang läuft – Archiv später erneut synchronisieren');
  await new Promise(r=>setTimeout(r,60));
 }
 if(state!==initial)throw Error('Lokaler Datenbestand wurde gewechselt – bitte erneut synchronisieren');
 busy=true;
 const previous=days.map(d=>[d.date,state.days[d.date]]),oldDate=date,oldSelected=state.selected;
 let oldResearch=null;
 try{
  for(const day of days){state.days[day.date]=mergeNewsletterDay(state.days[day.date],day).day}
  if(publications&&tab!=='research'&&(!modal.open||$('#digestRunLink'))){
   oldResearch={publications:state.publications,manuscripts:structuredClone(state.manuscripts),hiddenPreprints:structuredClone(state.hiddenPreprints)};
   mergeResearch(publications);researchDirty=true;
  }
  if(!date||!state.days[date]){date=dates()[0]||null;state.selected=date}
  if(!$('#paper')&&!modal.open&&tab==='swipe')resumeOpenDay();
  await save();
 }catch(e){
  for(const [d,old] of previous){if(old===undefined)delete state.days[d];else state.days[d]=old}
  date=oldDate;state.selected=oldSelected;if(oldResearch)Object.assign(state,oldResearch);
  throw e;
 }finally{busy=false}
 refreshArchiveUI();
}
function sync(fresh=false){
 if(!initialized)return Promise.resolve(false);
 if(archiveSyncPromise)return archiveSyncPromise;
 if(fresh&&!navigator.onLine){toast('Offline – lokale Ausgaben bleiben erhalten');return Promise.resolve(false)}
 lastArchiveAttempt=Date.now();
 archiveStatus('Archiv wird im Hintergrund abgeglichen · App bleibt bedienbar');
 archiveSyncPromise=runArchiveSync(fresh===true).finally(()=>{archiveSyncPromise=null;lastArchiveAttempt=Date.now();if(resumePending)scheduleResumeSync()});
 return archiveSyncPromise;
}
async function runArchiveSync(fresh){
 const initial=state,errors=[];
 // Optional resources are fetched alongside the index, rather than delaying the first card.
 const health=refreshSyncHealth().catch(()=>{});
 const pub=json('data/publications.json',fresh).catch(()=>null);
 const net=Promise.all([json('data/network.json',fresh).catch(()=>null),json('data/zbnetwork.json',fresh).catch(()=>null)]).then(([n,z])=>{
   const base=Array.isArray(n?.direct)&&Array.isArray(n?.second)?n:network;
   if(typeof validZb!=='function')return n;
   const zb=validZb(z)&&(!validZb(network.zb)||z.date>=network.zb.date)?z:network.zb;
   return base===network&&zb===network.zb?null:{...base,zb}
 });
 try{
  const idx=await json('data/index.json',fresh);
  if(!Array.isArray(idx.days))throw Error('Ungültiger Archivindex');
  const indexed=[...new Set(idx.days.filter(eventDateValid))].sort().reverse();
  const wanted=indexed.filter((d,i)=>!state.days[d]||i<2||state.days[d].papers.some(p=>p.newsletterImported&&newsletterNeeds(p)&&!p.metadataComplete));
  // The newest issue is fetched first. Remaining missed days are loaded in parallel
  // in bounded batches; existing local days and all their decisions remain intact.
  let done=0;
  for(let i=0;i<wanted.length;){
   const batch=wanted.slice(i,i===0?1:i+4);i+=batch.length;
   const loaded=(await Promise.all(batch.map(async d=>{
    try{const day=await json('data/days/'+d+'.json',fresh);if(!Array.isArray(day.papers)||day.date!==d||day.papers.some(p=>!p||typeof p.id!=='string'||typeof p.title!=='string'||!Array.isArray(p.authors)))throw Error('Ungültige Ausgabe');return day}
    catch(e){errors.push(d);return null}
   }))).filter(Boolean);
   if(loaded.length)await archiveCommit(initial,loaded);
   done+=batch.length;archiveStatus('Archiv: '+done+' / '+wanted.length+' Ausgaben abgeglichen · Du kannst weiter swipen');
  }
  const publications=await pub,n=await net;await health;
  if(state!==initial)throw Error('Lokaler Datenbestand wurde gewechselt – bitte erneut synchronisieren');
  if(Array.isArray(publications?.entries)&&publications.entries.length&&tab!=='research'&&(!modal.open||$('#digestRunLink'))){
   try{await archiveCommit(initial,[],publications)}catch(e){console.warn('Public bibliography not updated',e)}
  }
  if(Array.isArray(n?.direct)&&Array.isArray(n?.second)&&!backupBusy&&!busy&&!userWritePending&&!swipeGestureActive&&state===initial){busy=true;try{await db('kv','network',n);network=n}catch(e){console.warn('Network not updated',e)}finally{busy=false}}
  if(!errors.length){const at=new Date().toISOString();await db('kv','lastLocalSync',at);lastLocalSync=at}
  archiveStatus(errors.length?'Teilweise geladen – fehlende Ausgaben: '+errors.join(', '):'Letzter Archivabgleich: '+new Date().toLocaleString('de-DE'));
  refreshArchiveUI();if(tab==='archive'&&!modal.open&&!busy&&!backupBusy)render();
  if(errors.length)toast('Einige Ausgaben fehlen – lokale Artikel bleiben verfügbar');
  return !errors.length;
 }catch(e){
  archiveStatus('Archivabgleich nicht vollständig – lokale Artikel bleiben verfügbar: '+(e.message||e));
  refreshArchiveUI();if(fresh)toast(status);return false;
 }
}

// Portable backup format v2: complete private state + network + PDFs. No server upload.
const BACKUP_FORMAT='arxiv-swipe-backup';
const objectRecord=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const textArray=x=>Array.isArray(x)&&x.every(y=>typeof y==='string');
function validateBackupState(v){
 if(v?.hideHigherVersions!=null&&typeof v.hideHigherVersions!=='boolean')throw Error('Ungültiger Versionsfilter');
 if(!objectRecord(v)||!objectRecord(v.days)||!objectRecord(v.decisions)||!textArray(v.history)||!textArray(v.keywords)||!Array.isArray(v.reviews))throw Error('Ungültige Backup-Metadaten');
 for(const k of ['extraDirect','extraSecond','hiddenPreprints','selectedCategories'])if(v[k]!=null&&!textArray(v[k]))throw Error('Ungültige Einstellung: '+k);
 if(v.manuscripts!=null&&(!Array.isArray(v.manuscripts)||v.manuscripts.some(m=>!objectRecord(m)||typeof m.id!=='string'||typeof m.title!=='string'||!Array.isArray(m.submissions)||m.submissions.some(s=>!objectRecord(s)||!Array.isArray(s.events)||s.events.some(e=>!objectRecord(e))))))throw Error('Ungültige Manuskripthistorie');
 if(v.reviews.some(r=>!objectRecord(r)||typeof r.id!=='string'||typeof r.title!=='string'))throw Error('Ungültige Gutachten');
 if(Object.entries(v.days).some(([d,x])=>!/^\d{4}-\d{2}-\d{2}$/.test(d)||!objectRecord(x)||!Array.isArray(x.papers)||x.papers.some(p=>!objectRecord(p)||typeof p.id!=='string'||typeof p.title!=='string'||!textArray(p.authors))))throw Error('Ungültiges Tagesarchiv');
 if(Object.values(v.decisions).some(x=>!['yes','no'].includes(x)))throw Error('Ungültige Swipe-Entscheidung');
 if(v.publications!=null&&(!objectRecord(v.publications)||!Array.isArray(v.publications.entries)))throw Error('Ungültige Publikationen');
 if(v.events!=null&&(!Array.isArray(v.events)||v.events.some(e=>!eventValid(e))||new Set(v.events.map(e=>e.id)).size!==v.events.length))throw Error('Ungültige Veranstaltungsdaten');
 if(v.grants!=null&&(!Array.isArray(v.grants)||v.grants.some(g=>!grantValid(g))||new Set(v.grants.map(g=>g.id)).size!==v.grants.length))throw Error('Ungültige Antragsdaten');
 return {...structuredClone(freshState),...v,events:v.events||[],grants:v.grants||[]};
}
function snapshotCounts(s,pdfs){return {days:Object.keys(s.days||{}).length,decisions:Object.keys(s.decisions||{}).length,matches:Object.values(s.decisions||{}).filter(x=>x==='yes').length,reviews:(s.reviews||[]).length,grants:(s.grants||[]).length,events:(s.events||[]).length,participants:(s.events||[]).reduce((n,e)=>n+e.people.length,0),manuscripts:(s.manuscripts||[]).length,submissions:(s.manuscripts||[]).reduce((n,m)=>n+(m.submissions||[]).length,0),pdfs:pdfs.length,bytes:pdfs.reduce((n,p)=>n+(p.blob?.size??p.size??0),0)}}
function countHTML(c){return `<p class="tiny">${c.days} Tage · ${c.decisions} Entscheidungen (${c.matches} Matches)<br>${c.reviews} Gutachten · ${c.manuscripts} Manuskripte · ${c.submissions} Einreichungen<br>${c.events} Events · ${c.participants} Teilnahmen · ${c.grants} Anträge<br>${c.pdfs} PDF-Dateien (${(c.bytes/1048576).toFixed(2)} MB)</p>`}
function readSnapshot(){return runTx(['kv','pdf'],'readonly',(t,done,fail)=>{
 const kv=t.objectStore('kv'),pdf=t.objectStore('pdf'),n=kv.get('network'),k=pdf.getAllKeys(),v=pdf.getAll();
 let old,ready=0;
 const finish=()=>{if(++ready===4)done({state:old||structuredClone(freshState),network:n.result||{direct:[],second:[]},pdfs:k.result.map((key,i)=>({key,blob:v.result[i]}))})};
 storedStateInTx(t,r=>{old=r.state;finish()},fail);n.onsuccess=k.onsuccess=v.onsuccess=finish;
 },90000)}
async function sha256(s){const a=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));return Array.from(new Uint8Array(a),x=>x.toString(16).padStart(2,'0')).join('')}
function blobBase64(b){return new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(String(r.result).split(',')[1]);r.onerror=()=>rej(r.error);r.readAsDataURL(b)})}
async function encodeBackup(snap){const pdfs=[];for(const p of snap.pdfs){if(typeof p.key!=='string'||!(p.blob instanceof Blob))throw Error('Unbekannter PDF-Datensatz');pdfs.push({key:p.key,size:p.blob.size,data:await blobBase64(p.blob)})}const payload={createdAt:new Date().toISOString(),appVersion:APP_VERSION,state:snap.state,network:snap.network,pdfs};return JSON.stringify({format:BACKUP_FORMAT,version:2,checksum:await sha256(JSON.stringify(payload)),payload})}
async function decodeBackup(raw){const v=JSON.parse(raw);if(v?.format!==BACKUP_FORMAT){return {legacy:true,createdAt:null,state:validateBackupState(v),network:null,pdfs:[]}}
 if(v.version!==2||!objectRecord(v.payload)||typeof v.checksum!=='string')throw Error('Unbekannte Backup-Version');const p=v.payload;
 if(await sha256(JSON.stringify(p))!==v.checksum)throw Error('Prüfsumme stimmt nicht – Datei beschädigt oder verändert');
 const s=validateBackupState(p.state);if(!objectRecord(p.network)||!textArray(p.network.direct)||!textArray(p.network.second)||!Array.isArray(p.pdfs)||!Number.isFinite(Date.parse(p.createdAt)))throw Error('Ungültige Backup-Struktur');
 const pdfs=[],seen=new Set();for(const x of p.pdfs){if(!objectRecord(x)||typeof x.key!=='string'||!x.key||seen.has(x.key)||typeof x.data!=='string'||!Number.isSafeInteger(x.size)||x.size<5)throw Error('Ungültiger PDF-Eintrag');const binary=atob(x.data);if(binary.length!==x.size||!binary.startsWith('%PDF-'))throw Error('PDF beschädigt: '+x.key);seen.add(x.key);const bytes=Uint8Array.from(binary,c=>c.charCodeAt(0));pdfs.push({key:x.key,blob:new Blob([bytes],{type:'application/pdf'})})}return {legacy:false,createdAt:p.createdAt,state:s,network:p.network,pdfs}}
// Replace state, network and attachments atomically. Keep previous snapshot in the same transaction.
async function restoreSnapshot(next){
 // A restore is guarded by backupBusy. Read the actual committed state and PDFs
 // together, then atomically publish the new archive, private data and attachments.
 const previous=await readSnapshot();let refs;
 await runTx(['kv','pdf'],'readwrite',t=>{
  const kv=t.objectStore('kv'),pdf=t.objectStore('pdf');
  kv.put({...previous,createdAt:new Date().toISOString()},'restoreRollback');
  if(splitStorage)refs=writeSplitState(kv,next.state,storedDayRefs,true);else kv.put(next.state,'state');
  if(next.network)kv.put(next.network,'network');
  if(!next.legacy){pdf.clear();for(const p of next.pdfs)pdf.put(p.blob,p.key)}
  kv.delete('backupVerified');
 },120000);
 if(refs)storedDayRefs=refs;
}
function backupPanel(){const old=!backupVerified||Date.now()-Date.parse(backupVerified.createdAt)>7*86400000;return `<section class="panel backup-panel"><h3>Backup &amp; Gerätewechsel</h3><p class="${old?'warn':'muted'} tiny">${backupVerified?'Letzte geprüfte Sicherung vom '+esc(new Date(backupVerified.createdAt).toLocaleString('de-DE')):'Noch keine externe Sicherungsdatei geprüft.'}${old?' Bitte vor Updates und regelmäßig sichern.':''}</p><p class="tiny muted">Vollbackup inklusive PDFs, Events, Archiv, Swipe-Entscheidungen, Einstellungen und privater Forschungsdaten. Datei in „Dateien“ außerhalb der App speichern. Nicht auf GitHub oder Telegram teilen; Inhalt ist unverschlüsselt.</p><div class="row"><button class="primary" id="backup">↓ Vollbackup erstellen</button><button id="restore">Backup importieren</button><button id="verifyBackup">Datei prüfen</button></div>${rollbackAvailable?'<button id="rollbackBackup" class="secondary full">Stand vor letztem Import wiederherstellen</button>':''}<p class="tiny muted">Vor neuer Homescreen-Installation: sichern → Datei prüfen → neue App öffnen → importieren → Daten kontrollieren. Push separat neu registrieren.</p></section>`}
function backupError(e){toast(e?.message||String(e))}
async function withBackupLock(fn){if(!initialized||busy||backupBusy||userWritePending){toast('Bitte nach dem laufenden Vorgang erneut versuchen');return}backupBusy=true;try{await fn()}catch(e){backupError(e)}finally{backupBusy=false}}
function bindBackup(){
 $('#backup').onclick=()=>withBackupLock(async()=>{show('<h2>Vollbackup erstellen</h2><p>Lokale Daten werden gelesen …</p>');const snap=await readSnapshot(),raw=await encodeBackup(snap),name='arxiv-swipe-'+APP_VERSION+'-'+new Date().toISOString().replace(/[:.]/g,'-')+'.json',file=new File([raw],name,{type:'application/json'});if(!modal.open)return;show('<h2>Vollbackup bereit</h2>'+countHTML(snapshotCounts(snap.state,snap.pdfs))+'<p class="tiny warn">Vertraulich und unverschlüsselt. In der Dateien-App (z. B. „Auf meinem iPhone“ oder einem zulässigen privaten iCloud-Ordner) speichern. Nicht im GitHub-Repository ablegen.</p><button id="backupShare" class="primary full">Teilen → In Dateien sichern</button><button id="backupDownload" class="full">Datei herunterladen</button><p class="tiny muted">Anschließend unter Setup → Datei prüfen die tatsächlich gespeicherte Datei auswählen.</p>');$('#backupShare').onclick=async()=>{try{if(navigator.canShare?.({files:[file]})&&navigator.share){await navigator.share({files:[file]});toast('Bitte gespeicherte Datei anschließend prüfen')}else{download(name,file,'application/json');toast('Datei anschließend prüfen')}}catch(e){if(e.name!=='AbortError')backupError(e)}};$('#backupDownload').onclick=()=>download(name,file,'application/json')});
 $('#restore').onclick=()=>{backupMode='restore';$('#backupinput').click()};$('#verifyBackup').onclick=()=>{backupMode='verify';$('#backupinput').click()};if($('#rollbackBackup'))$('#rollbackBackup').onclick=()=>withBackupLock(async()=>{const v=await db('kv','restoreRollback');if(!v)throw Error('Kein vorheriger Stand vorhanden');if(!confirm('Den Stand vor dem letzten Import wiederherstellen? Der aktuelle Stand wird als neue Rückgängig-Sicherung abgelegt.'))return;await finishRestore({...v,legacy:false})})
}
async function finishRestore(v){await restoreSnapshot(v);state=v.state;if(v.network)network=v.network;date=state.selected||dates()[0]||null;manualDaySelection=false;reswipeKey=null;savedDate='all';rejectedDate='all';rollbackAvailable=true;backupVerified=null;if(modal.open)modal.close();tab='settings';render();toast('Daten erfolgreich wiederhergestellt – bitte kontrollieren')}
$('#backupinput').onchange=async e=>{const f=e.target.files[0],mode=backupMode;e.target.value='';if(!f)return;await withBackupLock(async()=>{show('<h2>Backup prüfen</h2><p>Datei und Anhänge werden geprüft …</p>');let v;try{v=await decodeBackup(await f.text())}catch(err){show('<h2>Backup nicht verwendbar</h2><p>'+esc(err.message)+'</p><p>Keine lokalen Daten geändert.</p>');return}if(!modal.open)return;const counts=snapshotCounts(v.state,v.pdfs);if(mode==='verify'){if(!v.legacy){backupVerified={checkedAt:new Date().toISOString(),createdAt:v.createdAt};await db('kv','backupVerified',backupVerified);settingsView()}show('<h2>'+ (v.legacy?'Altes Backup lesbar':'✓ Vollbackup geprüft')+'</h2>'+countHTML(counts)+'<p class="tiny">'+(v.legacy?'Altes Format enthält keine PDF-Dateien und keine Prüfsumme.':'Prüfsumme und PDF-Inhalte sind intakt. Sicherungszeit: '+esc(new Date(v.createdAt).toLocaleString('de-DE'))+'.')+'</p>');return}
 show('<h2>Backup übernehmen?</h2>'+countHTML(counts)+'<p class="tiny warn">'+(v.legacy?'Altes Backup: Metadaten werden ersetzt. Bereits lokal vorhandene PDFs bleiben erhalten; fehlende PDFs werden nicht wiederhergestellt.':'Der aktuelle Datenbestand einschließlich PDFs wird ersetzt. Eine lokale Rückgängig-Sicherung wird vor dem Import atomar angelegt.')+'</p><p>Bei bereits vorhandenen wichtigen Daten zuerst auch diese extern sichern.</p><button id="confirmBackup" class="primary full">Daten wiederherstellen</button>');$('#confirmBackup').onclick=()=>withBackupLock(async()=>{if(!confirm('Backup jetzt übernehmen?'))return;await finishRestore(v)})})};
// Events: local-only records; PDF attachments use the existing PDF store and backup.
const EVENT_GROUPS=[['Current group',['Marcus Waurick','Marianna Porfido','Joseline Doriane Simo Tekeu','Herimamy Theogenie Rafenomanantsoa']],['Former group members',['Bernhard Aigner','Andreas Buchinger','Nathanael Skrepek','Michael Doherty']]];
const EVENT_TYPES=['Conference','Workshop','Seminar'];
let eventFilter='upcoming';
const eventId=()=>crypto.randomUUID();
function eventDateValid(d){return typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d}
function eventDateRange(a,b){return eventDateValid(a)&&eventDateValid(b)&&a<=b}
function eventPdfKey(e,p){return 'event:'+e.id+':'+p.id}
function eventTravel(e,p){return p.sameDates?[e.start,e.end]:[p.travelStart,p.travelEnd]}
function eventValid(e){return objectRecord(e)&&typeof e.id==='string'&&typeof e.title==='string'&&e.title.trim()&&EVENT_TYPES.includes(e.type)&&typeof e.location==='string'&&eventDateRange(e.start,e.end)&&typeof e.proceedings==='boolean'&&typeof e.series==='string'&&typeof e.url==='string'&&typeof e.notes==='string'&&Array.isArray(e.people)&&new Set(e.people.map(p=>p?.id)).size===e.people.length&&e.people.every(p=>objectRecord(p)&&['id','name','talk','abstract','travelStart','travelEnd','pdfName'].every(k=>typeof p[k]==='string')&&p.name.trim()&&typeof p.sameDates==='boolean'&&(p.sameDates||eventDateRange(p.travelStart,p.travelEnd)))}
function eventList(){return state.events||[]}
function eventRange(a,b){return a===b?fmt(a):fmt(a)+' – '+fmt(b)}
function eventFind(id){return eventList().find(e=>e.id===id)}
function eventTitle(e){const url=safeLink(e.url);return url==='#'?escTex(e.title):`<a class="event-website-title" href="${esc(url)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(displayTex(e.title))} – Veranstaltungswebsite öffnen">${escTex(e.title)} <span class="event-link-icon" aria-hidden="true">↗</span></a>`}
function eventsView(){eventsDirty=false;const all=eventList().slice().sort((a,b)=>a.start.localeCompare(b.start)||a.title.localeCompare(b.title)),up=all.filter(e=>e.end>=today()),past=all.filter(e=>e.end<today()),rows=eventFilter==='all'?all:eventFilter==='past'?past.reverse():up;main.innerHTML=`<div class="row between"><h2>Events</h2><button class="primary" id="eventNew">+ Event</button></div><p class="muted tiny">Conferences · Workshops · Seminars</p><div class="row event-summary"><div><strong>${up.length}</strong><small>Upcoming</small></div><div><strong>${all.filter(e=>e.proceedings).length}</strong><small>Proceedings</small></div><div><strong>${all.length}</strong><small>All events</small></div></div><div class="row event-tabs">${[['upcoming','Upcoming'],['past','Past'],['all','All']].map(([v,l])=>`<button data-event-filter="${v}" class="${eventFilter===v?'primary':'secondary'}">${l}</button>`).join('')}</div>${rows.map((e,i)=>`<section class="panel event-card"><div class="chips"><span class="chip">${esc(e.type)}</span>${e.proceedings?'<span class="chip gold">Proceedings</span>':''}</div><h3 class="tex-render math-title">${eventTitle(e)}</h3><p class="event-date">${esc(eventRange(e.start,e.end))}</p><p class="muted">${esc(e.location||'Location not specified')}</p><p class="tiny">${e.people.length?esc(e.people.map(p=>p.name).join(' · ')):'No participants yet'}</p><button class="secondary full" data-event-open="${i}">Details ›</button></section>`).join('')||empty('▦','No events in this view','<p class="muted">Add a conference, workshop or seminar.</p>')}`;$('#eventNew').onclick=()=>conferenceForm();main.querySelectorAll('[data-event-filter]').forEach(b=>b.onclick=()=>{eventFilter=b.dataset.eventFilter;eventsView()});main.querySelectorAll('[data-event-open]').forEach(b=>b.onclick=()=>eventDetails(rows[+b.dataset.eventOpen].id))}
const eventInput=(label,name,value='',type='text',required=false)=>`<label class="event-field">${label}<input name="${name}" type="${type}" value="${esc(value)}" ${required?'required':''}></label>`;
const eventText=(label,name,value='',rows=3)=>`<label class="event-field">${label}<textarea name="${name}" rows="${rows}">${esc(value)}</textarea></label>`;
function conferenceForm(id){const old=eventFind(id),e=old||{id:eventId(),type:'Conference',title:'',location:'',start:'',end:'',url:'',notes:'',proceedings:false,series:'',people:[]};show(`<h2>${old?'Edit event':'New event'}</h2><form id="conferenceForm" class="event-form">${sourcePanel(e.url)}<label class="event-field">Type<select name="type">${EVENT_TYPES.map(t=>`<option ${t===e.type?'selected':''}>${t}</option>`).join('')}</select></label>${eventInput('Title','title',e.title,'text',true)}${eventInput('Location / venue','location',e.location)}<div class="event-dates">${eventInput('Start date','start',e.start,'date',true)}${eventInput('End date (inclusive)','end',e.end,'date',true)}</div>${eventInput('Event website','url',e.url,'url')}${eventText('Notes','notes',e.notes)}${eventText('Additional confirmed participants (one per line; optional)','importPeople','',2)}<p class="tiny muted">Only confirmed attendees, not a list of invited speakers. Existing participants are retained.</p><div class="panel"><label class="check"><input type="checkbox" name="proceedings" ${e.proceedings?'checked':''}> Proceedings volume planned</label><div id="eventSeries">${eventInput('Series / publisher','series',e.series)}</div></div><button class="primary full" type="submit">Save event</button></form>`);const f=$('#conferenceForm');bindSource(f,'conference');const toggle=()=>{$('#eventSeries').hidden=!f.elements.proceedings.checked};toggle();f.elements.proceedings.onchange=toggle;f.elements.start.onchange=()=>{if(f.elements.end.value<f.elements.start.value)f.elements.end.value=f.elements.start.value};f.onsubmit=async ev=>{ev.preventDefault();const x={...e,...Object.fromEntries(new FormData(f)),proceedings:f.elements.proceedings.checked};for(const k of ['title','location','url','notes','series'])x[k]=x[k].trim();const names=String(x.importPeople||'').split('\n').map(n=>n.trim()).filter(Boolean);delete x.importPeople;x.people=e.people.slice();for(const n of names)if(!x.people.some(y=>norm(y.name)===norm(n)))x.people.push({id:eventId(),name:n,sameDates:true,travelStart:'',travelEnd:'',talk:'',abstract:'',pdfName:''});if(!eventValid(x)||x.url&&safeLink(x.url)==='#'){toast('Please check title, dates and website (http/https).');return}if(await eventCommit(x)){eventFilter=x.end>=today()?'upcoming':'past';eventsView();eventDetails(x.id)}}}
async function eventCommit(e,remove=false,pdfDeletes=[]){
 const previous=state.events,epoch=modalEpoch;
 const ok=await privateChange(()=>{state.events=remove?eventList().filter(x=>x.id!==e.id):[...eventList().filter(x=>x.id!==e.id),e]},()=>{state.events=previous},{button:modal.querySelector('form button[type="submit"],form button.primary'),pdfChanges:pdfDeletes.map(k=>[k,null])});
 if(ok){eventsDirty=true;if(epoch!==modalEpoch||!modal.open||tab!=='events'){if(tab==='events'&&!modal.open){eventsDirty=false;eventsView()}toast('Event gespeichert');return false}}return ok
}
function eventDetails(id){const e=eventFind(id);if(!e)return;show(`<div class="chips"><span class="chip">${esc(e.type)}</span>${e.proceedings?'<span class="chip gold">Proceedings</span>':''}</div><h2 class="tex-render math-title">${esc(e.title)}</h2><p class="event-date">${esc(eventRange(e.start,e.end))}</p><p>${esc(e.location)}</p>${e.url?`<a href="${esc(safeLink(e.url))}" target="_blank" rel="noopener">Event website ↗</a>`:''}${e.notes?`<p class="abstract">${esc(e.notes)}</p>`:''}${e.proceedings?`<p>Proceedings series: <strong>${esc(e.series||'To be determined')}</strong></p>`:''}<div class="row"><button id="eventEdit">Edit event</button><button id="eventCal" class="secondary">Calendar export</button></div><hr><div class="row between"><h3>Participants (${e.people.length})</h3><button class="primary" id="eventAddPerson">+ Participants</button></div>${e.people.map((p,i)=>{const [a,b]=eventTravel(e,p);return `<section class="panel event-person"><h3>${esc(p.name)}</h3><p class="tiny muted">Travel: ${esc(eventRange(a,b))}${p.sameDates?' · same as event':''}</p>${p.talk?`<p class="tex-render math-title">${esc(p.talk)}</p>`:''}<p class="tiny muted">${[p.abstract?'Abstract':'',p.pdfName?'PDF: '+p.pdfName:''].filter(Boolean).map(esc).join(' · ')}</p><button class="secondary full" data-person-open="${i}">Talk, travel &amp; paper ›</button></section>`}).join('')||'<p class="muted">Choose group members or add external participants.</p>'}<button id="eventDelete" class="danger secondary full">Delete event</button>`);$('#eventEdit').onclick=()=>conferenceForm(id);$('#eventCal').onclick=()=>eventCalendar(id);$('#eventAddPerson').onclick=()=>eventPeopleForm(id);mb.querySelectorAll('[data-person-open]').forEach(b=>b.onclick=()=>eventPersonDetails(id,e.people[+b.dataset.personOpen].id));$('#eventDelete').onclick=async()=>{if(confirm('Delete this event and all its participant PDFs?'))if(await eventCommit(e,true,e.people.map(p=>eventPdfKey(e,p)))){modal.close();eventsView()}}}
function eventPeopleForm(id){const e=eventFind(id);if(!e)return;const present=new Set(e.people.map(p=>norm(p.name)));show(`<button id="eventBack" class="textbtn">‹ Event</button><h2>Add participants</h2><form id="eventPeopleForm" class="event-form">${EVENT_GROUPS.map(([l,names])=>`<div class="panel"><h3>${l}</h3>${names.map(n=>`<label class="check event-person-check"><input type="checkbox" name="person" value="${esc(n)}" ${present.has(norm(n))?'checked disabled':''}> ${esc(n)}${present.has(norm(n))?' (added)':''}</label>`).join('')}</div>`).join('')}${eventText('External people (one name per line)','external','',3)}<button class="primary full" type="submit">Add selected people</button></form><p class="tiny muted">Group list: <a href="https://www.marcus-waurick.de/" target="_blank" rel="noopener">homepage</a> snapshot. Former members listed separately.</p>`);$('#eventBack').onclick=()=>eventDetails(id);const f=$('#eventPeopleForm');f.onsubmit=async ev=>{ev.preventDefault();const data=new FormData(f),names=[...data.getAll('person'),...String(data.get('external')||'').split('\n')].map(n=>n.trim()).filter(Boolean),people=e.people.slice();for(const n of names)if(!present.has(norm(n))){present.add(norm(n));people.push({id:eventId(),name:n,sameDates:true,travelStart:'',travelEnd:'',talk:'',abstract:'',pdfName:''})}if(await eventCommit({...e,people})){eventsView();eventDetails(id)}}}
function eventPersonDetails(id,pid){const e=eventFind(id),p=e?.people.find(x=>x.id===pid);if(!p)return;const [a,b]=eventTravel(e,p);show(`<button id="eventBack" class="textbtn">‹ Event</button><h2>${esc(p.name)}</h2><p class="muted">${esc(e.title)}</p><p>Travel: ${esc(eventRange(a,b))}${p.sameDates?' · same as event':''}</p>${p.talk?`<h3 class="tex-render math-title">${esc(p.talk)}</h3>`:'<p class="muted">No talk title yet.</p>'}${p.abstract?`<h3>Abstract</h3><div class="abstract tex-render">${esc(p.abstract)}</div>`:''}<div class="panel"><h3>Submitted paper / PDF</h3><div id="eventPdfControls">Loading …</div></div><div class="row"><button class="primary" id="eventPersonEdit">Edit participant</button><button id="eventPersonCal">Calendar export</button><button id="eventPersonDelete" class="danger">Remove</button></div>`);$('#eventBack').onclick=()=>eventDetails(id);$('#eventPersonEdit').onclick=()=>eventPersonForm(id,pid);$('#eventPersonCal').onclick=()=>eventCalendar(id,pid);$('#eventPersonDelete').onclick=async()=>{if(confirm('Remove participant and attached PDF?'))if(await eventCommit({...e,people:e.people.filter(x=>x.id!==pid)},false,[eventPdfKey(e,p)])){eventsView();eventDetails(id)}};eventPdfControls(e,p)}
function eventPersonForm(id,pid){const e=eventFind(id),p=e?.people.find(x=>x.id===pid);if(!p)return;show(`<button id="eventBack" class="textbtn">‹ Participant</button><h2>Edit participant</h2><form id="eventPersonForm" class="event-form">${sourcePanel(e.url)}${eventInput('Name','name',p.name,'text',true)}<div class="panel"><label class="check"><input type="checkbox" name="sameDates" ${p.sameDates?'checked':''}> Travel dates same as event</label><div class="event-dates" id="eventTravelDates">${eventInput('Outbound date','travelStart',p.travelStart||e.start,'date',true)}${eventInput('Return date','travelEnd',p.travelEnd||e.end,'date',true)}</div></div>${eventInput('Talk title (optional)','talk',p.talk)}${eventText('Abstract (optional; LaTeX supported)','abstract',p.abstract,7)}<button class="primary full" type="submit">Save participant</button></form>`);$('#eventBack').onclick=()=>eventPersonDetails(id,pid);const f=$('#eventPersonForm');bindSource(f,'participant');const toggle=()=>{const same=f.elements.sameDates.checked;$('#eventTravelDates').hidden=same;f.elements.travelStart.disabled=same;f.elements.travelEnd.disabled=same};toggle();f.elements.sameDates.onchange=toggle;f.onsubmit=async ev=>{ev.preventDefault();const x={...p,...Object.fromEntries(new FormData(f)),sameDates:f.elements.sameDates.checked};x.name=x.name.trim();const updated={...e,people:e.people.map(y=>y.id===pid?x:y)};if(!eventValid(updated)||e.people.some(y=>y.id!==pid&&norm(y.name)===norm(x.name))){toast('Check participant name and travel dates.');return}if(await eventCommit(updated)){eventsView();eventPersonDetails(id,pid)}}}
async function eventPdfControls(e,p){const c=$('#eventPdfControls'),key=eventPdfKey(e,p);try{const blob=await db('pdf',key);if(!c.isConnected)return;c.innerHTML=`<p class="tiny muted">${blob?esc(p.pdfName||'Paper.pdf')+' · '+(blob.size/1048576).toFixed(2)+' MB':'No local PDF attached.'}</p><div class="row"><button id="eventPdfPick">${blob?'Replace PDF':'Attach PDF'}</button>${blob?'<button id="eventPdfOpen" class="primary">Open PDF</button><button id="eventPdfRemove" class="danger">Remove PDF</button>':''}</div><input id="eventPdfInput" type="file" accept="application/pdf,.pdf" hidden>`;c.querySelector('#eventPdfPick').onclick=()=>c.querySelector('#eventPdfInput').click();c.querySelector('#eventPdfInput').onchange=async ev=>{const f=ev.target.files[0];if(!f)return;if(await f.slice(0,5).text()!=='%PDF-'){toast('Not a valid PDF.');return}await eventChangePdf(e.id,p.id,f)};if(blob){c.querySelector('#eventPdfOpen').onclick=()=>{const url=URL.createObjectURL(blob);if(!window.open(url,'_blank'))download(p.pdfName||'paper.pdf',blob,'application/pdf');setTimeout(()=>URL.revokeObjectURL(url),120000)};c.querySelector('#eventPdfRemove').onclick=()=>{if(confirm('Remove the attached PDF?'))eventChangePdf(e.id,p.id,null)}}}catch(err){if(c.isConnected)c.textContent='PDF storage unavailable: '+err.message}}
async function eventChangePdf(id,pid,file){const e=eventFind(id),p=e?.people.find(x=>x.id===pid);if(!p)return;const old=state.events;
 const ok=await privateChange(()=>{const next={...e,people:e.people.map(x=>x.id===pid?{...x,pdfName:file?file.name:''}:x)};state.events=eventList().map(x=>x.id===id?next:x)},()=>{state.events=old},{button:$('#eventPdfPick'),pdfChanges:[[eventPdfKey(e,p),file||null]]});
 if(ok){toast(file?'PDF saved locally':'PDF removed');if(modal.open&&$('#eventPdfControls'))eventPersonDetails(id,pid)}
}

// All-day calendar events: end dates in RFC 5545 and Google Calendar are exclusive.
function eventNextDay(d){const t=new Date(d+'T00:00:00Z');t.setUTCDate(t.getUTCDate()+1);return t.toISOString().slice(0,10)}
function eventCalendarItems(e,includeEvent,ids){const rows=[];if(includeEvent)rows.push({uid:e.id+'-event',title:e.title,start:e.start,end:e.end,location:e.location});for(const p of e.people.filter(p=>ids.includes(p.id))){const [start,end]=eventTravel(e,p);rows.push({uid:e.id+'-'+p.id+'-travel',title:p.name+' · Travel: '+e.title,start,end,location:e.location})}return rows}
const eventICSEscape=s=>String(s||'').replace(/\\/g,'\\\\').replace(/\r\n|\r|\n/g,'\\n').replace(/;/g,'\\;').replace(/,/g,'\\,');
function eventICSFold(s){const enc=new TextEncoder();let lines=[],line='',bytes=0;for(const c of s){const n=enc.encode(c).length;if(bytes+n>75){lines.push(line);line=' ';bytes=1}line+=c;bytes+=n}lines.push(line);return lines.join('\r\n')}
function eventICS(rows,stamp=new Date()){const dt=stamp.toISOString().replace(/[-:]|\.\d{3}/g,''),lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//arXiv Swipe//Events//EN','CALSCALE:GREGORIAN'];for(const r of rows)lines.push('BEGIN:VEVENT','UID:'+r.uid+'@arxiv-swipe.local','DTSTAMP:'+dt,'DTSTART;VALUE=DATE:'+r.start.replaceAll('-',''),'DTEND;VALUE=DATE:'+eventNextDay(r.end).replaceAll('-',''),'SUMMARY:'+eventICSEscape(r.title),'LOCATION:'+eventICSEscape(r.location),'END:VEVENT');return [...lines,'END:VCALENDAR'].map(eventICSFold).join('\r\n')+'\r\n'}
function eventGoogleURL(r){return 'https://calendar.google.com/calendar/render?'+new URLSearchParams({action:'TEMPLATE',text:r.title,dates:r.start.replaceAll('-','')+'/'+eventNextDay(r.end).replaceAll('-',''),location:r.location}).toString()}
function eventCalendar(id,pid){const e=eventFind(id);if(!e)return;show(`<button id="eventBack" class="textbtn">‹ ${pid?'Participant':'Event'}</button><h2>Calendar export</h2><p class="tiny muted">Choose all-day dates to export. Only event title, location, dates and selected participant names are included; no abstracts, notes or PDFs.</p><div class="panel"><label class="check"><input type="checkbox" id="eventCalMain" ${pid?'':'checked'}> Conference / workshop / seminar dates</label>${e.people.map((p,i)=>{const [a,b]=eventTravel(e,p);return `<label class="check event-person-check"><input type="checkbox" data-cal-person="${i}" ${p.id===pid?'checked':''}> ${esc(p.name)} · ${esc(eventRange(a,b))}</label>`}).join('')}</div><div id="eventCalLinks"></div><button class="primary full" id="eventICS">Download calendar (.ics)</button><p class="tiny muted">Google Calendar: open an individual entry below, then Save; or import the .ics file on a computer via Settings → Import &amp; export. Repeated imports may create duplicates; edits here do not automatically update Google Calendar.</p>`);$('#eventBack').onclick=()=>pid?eventPersonDetails(id,pid):eventDetails(id);const items=()=>eventCalendarItems(e,$('#eventCalMain').checked,[...mb.querySelectorAll('[data-cal-person]:checked')].map(b=>e.people[+b.dataset.calPerson].id));const update=()=>{const rows=items();$('#eventICS').disabled=!rows.length;$('#eventCalLinks').innerHTML=rows.map(r=>`<p><a href="${esc(eventGoogleURL(r))}" target="_blank" rel="noopener">Google Calendar ↗ ${esc(r.title)}</a></p>`).join('')};mb.querySelectorAll('input[type=checkbox]').forEach(b=>b.onchange=update);$('#eventICS').onclick=async()=>{const rows=items();if(!rows.length)return;const name='arxiv-events-'+e.start+'.ics',file=new File([eventICS(rows)],name,{type:'text/calendar'});try{if(navigator.canShare?.({files:[file]})&&navigator.share)await navigator.share({files:[file]});else download(name,file,'text/calendar')}catch(err){if(err.name!=='AbortError')download(name,file,'text/calendar')}};update()}

// Newsletter import: plain-text arXiv mail, no network required.
const newsletterIdPattern='(?:\\d{4}\\.\\d{4,5}|[a-zA-Z][a-zA-Z.\\-]*/\\d{7})(?:v\\d+)?';
const newsletterBase=id=>String(id).replace(/v\d+$/i,'');
const newsletterClean=s=>String(s||'').replace(/\s+/g,' ').trim();
const newsletterCats=s=>[...new Set((String(s||'').match(/\b(?:[a-z-]+\.[A-Z]{2}|math-ph|astro-ph|cond-mat|gr-qc|hep-(?:ex|lat|ph|th)|nucl-(?:ex|th)|quant-ph|nlin|cs|math|physics)\b/g)||[]).filter(c=>c.includes('.')||c.includes('-')).map(c=>c==='math.MP'?'math-ph':c))];
function newsletterDate(header){
 // Only issue-level headers; never infer the announcement from a paper's submission date.
 const lines=header.split('\n').filter(l=>/^\s*(?:Date:|Sent:|Gesendet:|Datum:|(?:New |Cross |Replacement )?submissions?\s+for|(?:arXiv.*)?announcement\s*(?:for|date:))/i.test(l));
 for(const l of lines){let m=l.match(/\b(\d{4}-\d{2}-\d{2})\b/);if(m&&eventDateValid(m[1]))return m[1];m=l.match(/\b(\d{1,2})\s+(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+(\d{4})\b/i);if(m){const mo=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'].indexOf(m[2].slice(0,3).toLowerCase())+1;const d=`${m[3]}-${String(mo).padStart(2,'0')}-${m[1].padStart(2,'0')}`;if(eventDateValid(d))return d}m=l.match(/\b(Jan\w*|Feb\w*|Mar\w*|Apr\w*|May|Jun\w*|Jul\w*|Aug\w*|Sep\w*|Oct\w*|Nov\w*|Dec\w*)\s+(\d{1,2}),?\s+(\d{4})\b/i);if(m){const mo=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'].indexOf(m[1].slice(0,3).toLowerCase())+1;const d=`${m[3]}-${String(mo).padStart(2,'0')}-${m[2].padStart(2,'0')}`;if(mo&&eventDateValid(d))return d}}
 return '';
}
function mergeNewsletterPaper(old,incoming,sameAnnouncement=false){
 const result={...incoming,...old,newsletterImported:!!(old.newsletterImported||incoming.newsletterImported)}; // Preserve existing id, hence every decision and PDF key.
 for(const k of ['title','abstract','comments','link','pdf'])if(!old[k]|| (k==='title'&&old[k]==='arXiv:'+old.id))result[k]=incoming[k]||old[k]||'';
 if(!old.authors?.length||(!old.metadataComplete&&incoming.metadataComplete&&incoming.authors?.length))result.authors=incoming.authors||[];
 if(!old.newsletterImported&&!incoming.newsletterImported){for(const k of ['title','abstract','comments'])if(incoming[k])result[k]=incoming[k];}
 for(const k of ['categories','feeds'])result[k]=[...new Set([...(old[k]||[]),...(incoming[k]||[])])];
 const rank=t=>({new:0,cross:1,replace:2,'replace-cross':3,unknown:4}[t]??4);
 if(sameAnnouncement&&rank(incoming.type)<rank(old.type))result.type=incoming.type;
 else result.type=old.type;
 const version=paperVersion(old)??(sameAnnouncement?paperVersion(incoming):null);
 if(version!==null)result.announcedVersion=version;else delete result.announcedVersion;
 if(!sameAnnouncement){result.link=old.link||('https://arxiv.org/abs/'+old.id);result.pdf=old.pdf||('https://arxiv.org/pdf/'+old.id)}
 result.metadataComplete=!!(old.metadataComplete||incoming.metadataComplete);return result;
}
function mergeNewsletterDay(old,incoming){
 const papers=(old?.papers||[]).slice();let added=0,merged=0;
 for(const p of incoming.papers||[]){let i=papers.findIndex(x=>x.id===p.id);if(i<0)i=papers.findIndex(x=>newsletterBase(x.id)===newsletterBase(p.id)&&(!/v\d+$/i.test(x.id)||!/v\d+$/i.test(p.id))&&(paperVersion(x)===null||paperVersion(p)===null||paperVersion(x)===paperVersion(p))); if(i<0){papers.push(p);added++}else{papers[i]=mergeNewsletterPaper(papers[i],p,true);merged++}}
 return {day:{...old,...incoming,papers},added,merged};
}
function parseNewsletter(raw,feed=''){
 const text=String(raw||'').replace(/\r\n?/g,'\n').replace(/^\s*> ?/gm,'').replace(/\u00a0/g,' ');
 const idRE=new RegExp('^\\s*arXiv\\s*:\\s*('+newsletterIdPattern+')(?=\\s|$|\\[|\\))','i');
 const lines=text.split('\n');let starts=[];for(let i=0;i<lines.length;i++){const m=lines[i].match(idRE);if(m)starts.push({i,id:m[1]})}
 // Some email clients remove arXiv: headers; use standalone abstract links when there are no headers.
 if(!starts.length){const re=new RegExp('^\\s*(?:https?://(?:www\\.)?arxiv\\.org/abs/)('+newsletterIdPattern+')(?:\\s|$)','i');for(let i=0;i<lines.length;i++){const m=lines[i].match(re);if(m)starts.push({i,id:m[1]})}}
 const header=lines.slice(0,starts[0]?.i??lines.length).join('\n');const inferred=feed?[feed]:[...new Set([...newsletterCats(header),...CATEGORY_OPTIONS.filter(([c,n])=>header.toLowerCase().includes(n.toLowerCase())).map(([c])=>c)])];let type='unknown',cursor=0,papers=[];
 for(let j=0;j<starts.length;j++){
  const {i,id}=starts[j];for(const l of lines.slice(cursor,i)){if(/^\s*(?:new submissions|new papers|new articles|new submissions for)/i.test(l))type='new';else if(/^\s*(?:cross[- ]?(?:list(?:ings|s)?|submissions)|cross submissions)/i.test(l))type='cross';else if(/^\s*(?:replacements?|replacement submissions|revised submissions)/i.test(l))type='replace'}cursor=i+1;
  const block=lines.slice(i+1,starts[j+1]?.i??lines.length);let fields={},field='',abstract=[],inAbstract=false,seenHeader=false;
  for(let l of block){l=l.trim();if(!l)continue;if(/^[-_=]{5,}$|^%{5,}$/.test(l)){if(seenHeader||inAbstract)break;continue}if(/^\\{2}$/.test(l)){if(inAbstract)break;if(seenHeader){inAbstract=true;field=''}continue}if(/^\(?https?:\/\/(?:www\.)?arxiv\.org\/(?:abs|pdf)\//i.test(l)){if(inAbstract||seenHeader)break;continue}if(/^(?:New submissions|Cross submissions|Cross-listings|Replacement submissions|Replacements|To unsubscribe|Unsubscribe)\b/i.test(l))break;
   const f=l.match(/^(Title|Authors?|Categories|Subjects|Subj-class|Comments?|Abstract|Date(?: \([^)]*\))?|Journal-ref|DOI|Report-no|MSC-class|ACM-class|License|From|Submitter):\s*(.*)$/i);if(f&&!inAbstract){field=f[1].toLowerCase();seenHeader=true;if(field==='abstract'){inAbstract=true;abstract.push(f[2])}else fields[field]=f[2];continue}if(inAbstract)abstract.push(l);else if(field)fields[field]+=' '+l;
  }
  const subjectText=[fields.categories,fields.subjects,fields['subj-class'],lines[i]].join(' ');const cats=new Set([...newsletterCats(subjectText),...CATEGORY_OPTIONS.filter(([c,n])=>subjectText.toLowerCase().includes(n.toLowerCase())).map(([c])=>c),...inferred]);const authors= newsletterClean(fields.authors||fields.author).split(/\s*,\s*|\s+and\s+/i).filter(Boolean);let typ=type;if(typ==='unknown')typ=(idVersion(id)||0)>=2?'replace':'new';
  const linkedVersion=block.map(l=>l.trim().replace(/^\(|\)$/g,'')).map(l=>paperVersion({id,link:l})).find(v=>v!==null);
  const announcedVersion=idVersion(id)??linkedVersion??null;papers.push({id,...(announcedVersion!==null?{announcedVersion}:{}),title:newsletterClean(fields.title)||'arXiv:'+id,authors,abstract:newsletterClean(abstract.join(' ')),comments:newsletterClean(fields.comments||fields.comment),categories:[...cats],feeds:feed?[feed]:inferred,type:typ,link:'https://arxiv.org/abs/'+id,pdf:'https://arxiv.org/pdf/'+id,metadataComplete:false,newsletterImported:true});
 }
 return {date:newsletterDate(header),papers:mergeNewsletterDay(null,{papers}).day.papers};
}
function newsletterNeeds(p){return !p.abstract||!p.authors?.length||!p.title||p.title==='arXiv:'+p.id||!p.comments||!p.categories?.length}
function newsletterArchiveMatch(p,days){for(const day of Object.values(days)){const match=day.papers?.find(q=>q.id===p.id||newsletterBase(q.id)===newsletterBase(p.id)&&(!/v\d+$/.test(p.id)||!/v\d+$/.test(q.id)));if(match)return match}return null}
let newsletterEnriching=false;
async function newsletterEnrich(d){
 // First use the same-origin GitHub archive. No proxy and no e-mail text leaves the phone.
 if(!navigator.onLine){toast('Offline – gespeicherte Artikel bleiben verfügbar');return}if(busy||backupBusy||newsletterEnriching||!state.days[d])return;newsletterEnriching=true;const initialState=state,old=state.days[d];let revised=old,found=0,apiError=false,locked=false,previous=null;
 try{try{const remote=await json('data/days/'+d+'.json');if(remote.date===d&&Array.isArray(remote.papers))revised=mergeNewsletterDay(revised,remote).day}catch{}
 let papers=revised.papers.map(p=>{if(!p.newsletterImported||!newsletterNeeds(p))return p;const q=newsletterArchiveMatch(p,state.days);return q?mergeNewsletterPaper(p,q):p});
 const todo=papers.filter(p=>p.newsletterImported&&newsletterNeeds(p)&&!p.metadataComplete);
 for(let i=0;i<todo.length;i+=25){if(i)await new Promise(r=>setTimeout(r,3200));const batch=todo.slice(i,i+25);const ctrl=new AbortController(),timeout=setTimeout(()=>ctrl.abort(),10000);try{const url='https://export.arxiv.org/api/query?'+new URLSearchParams({id_list:batch.map(p=>p.id).join(','),max_results:String(batch.length)});const r=await fetch(url,{signal:ctrl.signal,credentials:'omit',referrerPolicy:'no-referrer'});if(!r.ok)throw Error('HTTP '+r.status);const doc=new DOMParser().parseFromString(await r.text(),'application/xml');const entries=[...doc.getElementsByTagNameNS('http://www.w3.org/2005/Atom','entry')];for(const e of entries){const ns='http://www.w3.org/2005/Atom',field=n=>newsletterClean(e.getElementsByTagNameNS(ns,n)[0]?.textContent);const id=field('id').split('/abs/').pop();const p=batch.find(x=>x.id===id||(!/v\d+$/.test(x.id)&&newsletterBase(x.id)===newsletterBase(id)));if(!p)continue;const q={id,title:field('title'),abstract:field('summary'),authors:[...e.getElementsByTagNameNS(ns,'author')].map(a=>newsletterClean(a.getElementsByTagNameNS(ns,'name')[0]?.textContent)).filter(Boolean),categories:[...e.getElementsByTagNameNS(ns,'category')].map(a=>a.getAttribute('term')).filter(Boolean),comments:newsletterClean(e.getElementsByTagNameNS('http://arxiv.org/schemas/atom','comment')[0]?.textContent),metadataComplete:true};if(q.title&&q.authors.length){papers=papers.map(x=>x.id===p.id?mergeNewsletterPaper(x,q):x);found++}}}catch{apiError=true;break}finally{clearTimeout(timeout)}}
 if(state!==initialState||busy||backupBusy){toast('Metadaten später erneut ergänzen; lokale Ausgabe bleibt erhalten.');return}busy=true;locked=true;previous=state.days[d];state.days[d]=mergeNewsletterDay(previous,{...revised,papers}).day;await save();toast(apiError?'Lokales Archiv abgeglichen; arXiv-API nicht erreichbar. E-Mail-Daten bleiben erhalten.':`Metadaten abgeglichen (${found} API-Treffer)`);if(!modal.open)render();
 }catch{if(locked)state.days[d]=previous;toast('Abgleich konnte nicht gespeichert werden; lokale Ausgabe erhalten')}finally{if(locked)busy=false;newsletterEnriching=false}
}
function newsletterForm(){if(!initialized||backupBusy)return;show(`<h2>arXiv-Newsletter importieren</h2><p class="muted">Kopiere den kompletten Newsletter aus Mail. Alle Angaben werden zunächst offline gelesen. Auch ältere Ausgaben sind möglich.</p><label>Newsletter-Text</label><textarea id="newsletterText" rows="10" placeholder="arXiv:...&#10;Title: ...&#10;Authors: ..."></textarea><label>Newsletter-Kategorie (falls im Text nicht eindeutig)</label><select id="newsletterFeed"><option value="">Automatisch erkennen</option>${CATEGORY_OPTIONS.map(([c,n])=>`<option value="${c}">${n}</option>`).join('')}</select><button id="newsletterParse" class="primary full">Artikel erkennen</button><div id="newsletterPreview"></div>`);
 const input=$('#newsletterText'),feed=$('#newsletterFeed'),preview=$('#newsletterPreview');let parsed=null;
 const invalidate=()=>{parsed=null;preview.innerHTML=''};input.oninput=invalidate;feed.onchange=invalidate;
 $('#newsletterParse').onclick=()=>{parsed=parseNewsletter(input.value,feed.value);if(!parsed.papers.length){preview.innerHTML='<p class="warn">Keine arXiv-Artikel erkannt. Bitte den Originaltext mit arXiv-IDs und Titelzeilen kopieren.</p>';return}const missing=parsed.papers.filter(newsletterNeeds).length;preview.innerHTML=`<div class="panel"><h3>${parsed.papers.length} Artikel erkannt</h3><label>Announcement-Datum bestätigen</label><input id="newsletterDate" type="date" value="${esc(parsed.date||today())}"><p class="tiny muted">${parsed.date?'Datum aus dem E-Mail-Kopf vorgeschlagen.':'Kein eindeutiges Announcement-Datum gefunden; heute ist nur ein Vorschlag.'} Bitte mit dem Newsletter abgleichen (nicht Einreichungsdatum).</p><p class="tiny muted">${missing} Artikel mit möglicherweise fehlenden Metadaten. Vorhandene Entscheidungen bleiben unverändert.</p><details><summary>Erkannte Artikel anzeigen</summary>${parsed.papers.map(p=>`<div class="listitem"><div><strong class="tex-render math-title">${escTex(p.title)}</strong><p class="tiny muted">${esc(p.id)} · ${esc(p.categories.join(', ')||'Kategorie unbekannt')} · ${esc(p.authors.join(', '))}</p></div></div>`).join('')}</details><label class="check"><input type="checkbox" id="newsletterAuto" checked> Fehlende Angaben online ergänzen, falls möglich</label><button id="newsletterSave" class="primary full">Lokal importieren</button></div>`;if(typeof renderMath==='function')renderMath(preview);
 $('#newsletterSave').onclick=async()=>{if(busy||backupBusy){toast('Bitte nach laufender Synchronisierung erneut versuchen');return}const d=$('#newsletterDate').value,auto=$('#newsletterAuto').checked;if(!eventDateValid(d)||!parsed){toast('Bitte ein gültiges Ausgabedatum wählen');return}if(!confirm(`Import in Ausgabe ${d}?`))return;busy=true;const old=state.days[d],oldSelected=state.selected,oldDate=date;const result=mergeNewsletterDay(old,{date:d,papers:parsed.papers});let saved=false;try{state.days[d]=result.day;manualDaySelection=true;date=d;state.selected=d;await save();saved=true;modal.close();setTab('swipe');toast(`${result.added} neu · ${result.merged} zusammengeführt. Offline gespeichert.`)}catch{if(old)state.days[d]=old;else delete state.days[d];state.selected=oldSelected;date=oldDate}finally{busy=false}if(saved&&auto&&navigator.onLine&&result.day.papers.some(p=>p.newsletterImported&&newsletterNeeds(p)))void newsletterEnrich(d)};
 };
}
function newsletterControls(){const b=$('#newsletterImport');if(b)b.onclick=newsletterForm;const e=$('#newsletterEnrich');if(e)e.onclick=()=>newsletterEnrich(date)}

// Manual GitHub dispatch. Never persist the credential or include it in backup/state.
const DIGEST_REPO='elmoppinho/ArxivSwipe';
const DIGEST_API='https://api.github.com/repos/'+DIGEST_REPO+'/actions';
const DIGEST_WEB='https://github.com/'+DIGEST_REPO+'/actions/workflows/digest.yml';
let digestToken='',digestBusy=false,digestStatus='Manueller Abruf: veröffentlichter Status wird geprüft',digestRunId=null;
function digestSetStatus(message){digestStatus=message;document.querySelectorAll('[data-digest-status]').forEach(n=>n.textContent=message);const a=$('#digestRunLink');if(a){a.href=digestRunId?'https://github.com/'+DIGEST_REPO+'/actions/runs/'+digestRunId:DIGEST_WEB;a.textContent=digestRunId?'Diesen Workflow-Durchlauf auf GitHub ansehen ↗':'Daily arXiv digest auf GitHub ansehen ↗'}const b=$('#digestStart');if(b)b.disabled=digestBusy}
function digestHeaders(token){const h={'Accept':'application/vnd.github+json','X-GitHub-Api-Version':'2026-03-10'};if(token)h.Authorization='Bearer '+token;return h}
function digestError(code){return ({401:'GitHub-Token ungültig oder abgelaufen.',403:'Keine Berechtigung oder GitHub-Limit erreicht. Actions: Read and write prüfen.',404:'Repository oder Workflow nicht gefunden, oder Token hat keinen Zugriff.',422:'Workflow oder Branch nicht akzeptiert. Prüfe, ob digest.yml in main liegt.',429:'GitHub-Limit erreicht. Später erneut versuchen.'})[code]||'GitHub HTTP '+code}
async function digestDispatch(token,request=(url,options)=>boundedFetch(url,options,r=>r,15000)){const r=await request(DIGEST_API+'/workflows/digest.yml/dispatches',{method:'POST',headers:{...digestHeaders(token),'Content-Type':'application/json'},body:JSON.stringify({ref:'main'}),cache:'no-store',credentials:'omit',redirect:'error'});if(!r.ok)throw Error(digestError(r.status));if(r.status===204)return null;let x;try{x=await r.json()}catch{return null}return Number.isSafeInteger(x?.workflow_run_id)&&x.workflow_run_id>0?x.workflow_run_id:null}
async function digestGetRun(id,token,request=(url,options)=>boundedFetch(url,options,r=>r,15000)){const r=await request(DIGEST_API+'/runs/'+id,{headers:digestHeaders(token),cache:'no-store',credentials:'omit',redirect:'error'});if(!r.ok)throw Error(digestError(r.status));return r.json()}
const digestDelay=ms=>new Promise(r=>setTimeout(r,ms));
function digestClick(){if(!initialized)return; if(digestBusy){digestDialog();return}if(digestToken&&navigator.onLine&&!backupBusy){void digestStartRun();return}digestDialog()}
function digestDialog(){show(`<h2>arXiv aktualisieren</h2><p class="muted tiny" data-digest-status>${esc(digestStatus)}</p><button id="digestStart" class="primary full" ${digestBusy?'disabled':''}>↻ Jetzt arXiv abrufen</button><p class="tiny muted">Startet den GitHub-Workflow, der die vier Feeds neu abruft. Kein persönlicher Datensatz wird an GitHub gesendet.</p>${digestToken?'<p class="tiny">GitHub-Token für diese Sitzung aktiv.</p><button id="digestForget" class="secondary full">Token aus Sitzung entfernen</button>':'<label>GitHub-Zugriffstoken (optional)</label><input id="digestToken" type="password" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="Fine-grained GitHub token"><p class="tiny muted">Nur für dieses Repository, Actions: Read and write. Der Token bleibt nur im Arbeitsspeicher, niemals im Backup oder im GitHub-Quellcode. Nach vollständigem Schließen erneut eingeben.</p><a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener noreferrer">Zugriffstoken auf GitHub erstellen ↗</a>'}<p><a id="digestRunLink" href="${DIGEST_WEB}" target="_blank" rel="noopener noreferrer">Daily arXiv digest auf GitHub ansehen ↗</a></p><button id="digestArchive" class="secondary full">Nur Archiv synchronisieren</button><p class="tiny muted">Ohne Token: Workflow auf GitHub öffnen und dort Run workflow wählen. Nach dem Deployment das Archiv synchronisieren.</p>`);digestSetStatus(digestStatus);$('#digestStart').onclick=()=>{const input=$('#digestToken');if(input){const t=input.value.trim();if(!t){window.open(DIGEST_WEB,'_blank','noopener,noreferrer');return}if(!/^github_pat_[A-Za-z0-9_]+$/.test(t)){toast('Bitte einen Fine-grained Personal Access Token verwenden');return}digestToken=t;input.value=''}void digestStartRun()};const forget=$('#digestForget');if(forget)forget.onclick=()=>{digestToken='';digestDialog()};$('#digestArchive').onclick=async()=>{if(busy||backupBusy){toast('Bitte nach dem laufenden Vorgang erneut versuchen');return}modal.close();const ok=await sync(true);if(ok)toast('Archiv synchronisiert');if(tab==='settings')render()}}
async function digestStartRun(){if(digestBusy||backupBusy||!initialized)return;if(!navigator.onLine){toast('Offline – neuer arXiv-Abruf nicht möglich');return}if(!digestToken){digestDialog();return}digestBusy=true;digestRunId=null;const token=digestToken;let submitted=false;digestSetStatus('GitHub-Workflow wird angefordert …');toast('Neuer arXiv-Abruf wird angefordert');try{digestRunId=await digestDispatch(token);submitted=true;if(!digestRunId){digestSetStatus('Workflow angefordert. GitHub hat keine Lauf-ID geliefert. Nach Abschluss Archiv synchronisieren.');return}digestSetStatus('Workflow #'+digestRunId+' angefordert – warte auf GitHub …');const deadline=Date.now()+8*60*1000;while(Date.now()<deadline){await digestDelay(8000);const run=await digestGetRun(digestRunId,token);if(run.status!=='completed'){digestSetStatus('Workflow #'+digestRunId+': '+(run.status==='queued'?'in Warteschlange':run.status==='in_progress'?'läuft – Abruf und Deployment':run.status||'ausstehend'));continue}if(run.conclusion!=='success'){digestSetStatus('Workflow #'+digestRunId+' beendet: '+(run.conclusion||'unbekannt')+'. Details auf GitHub prüfen.');return}digestSetStatus('Workflow erfolgreich – neues Archiv wird geladen …');while((busy||backupBusy)&&Date.now()<deadline)await digestDelay(1000);if(busy||backupBusy){digestSetStatus('Workflow erfolgreich. Archiv bitte nach dem laufenden Vorgang synchronisieren.');return}if(archiveSyncPromise)await archiveSyncPromise;const ok=await sync(true);const complete=ok&&syncHealth?.result==='ok'&&String(syncHealth.runId)===String(digestRunId);digestSetStatus(complete?'Workflow erfolgreich · Archiv geladen '+new Date().toLocaleString('de-DE')+(dates()[0]?' · Neueste Ausgabe: '+dates()[0]:' · Noch keine Ausgabe'):ok?'Deployment erfolgreich · RSS-Status in Setup prüfen (ggf. unvollständig oder noch nicht aktuell).':'Workflow erfolgreich, Archivabgleich fehlgeschlagen. Bitte erneut synchronisieren.');if(ok)toast(complete?'arXiv-Abruf und Archivabgleich erfolgreich':'Archiv synchronisiert · Feed-Status in Setup prüfen');return}digestSetStatus('Workflow noch nicht abgeschlossen. Lauf auf GitHub prüfen und später Archiv synchronisieren.')}catch(e){if(!submitted&&/Token ungültig|Keine Berechtigung/.test(e.message))digestToken='';digestSetStatus((submitted?'Workflow wurde angefordert, Statusabfrage fehlgeschlagen: ':'Start nicht bestätigt – vor erneutem Start GitHub prüfen: ')+e.message)}finally{digestBusy=false;digestSetStatus(digestStatus);refreshArchiveUI()}}
modal.addEventListener('close',()=>{if($('#digestRunLink')&&!modal.open&&!busy&&!backupBusy){refreshArchiveUI();scheduleResumeSync()}});
let resumeTimer=null,resumePending=false;
function scheduleResumeSync(){if(!navigator.onLine||document.hidden)return;clearTimeout(resumeTimer);resumeTimer=setTimeout(async()=>{
 if(!initialized||backupBusy||busy){resumePending=true;scheduleResumeSync();return}
 if(modal.open&&!$('#digestRunLink')){resumePending=true;return}
 resumePending=false;
 if(tab==='swipe'&&!modal.open)refreshArchiveUI();
 if(archiveSyncPromise||Date.now()-lastArchiveAttempt<30000)return;
 await sync(true);
 },450)}
$('#sync').onclick=digestClick;$('#sync').title='Jetzt arXiv abrufen';$('#sync').setAttribute('aria-label','Jetzt arXiv abrufen');document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>setTab(b.dataset.tab));window.addEventListener('online',scheduleResumeSync);window.addEventListener('pageshow',scheduleResumeSync);window.addEventListener('focus',scheduleResumeSync);document.addEventListener('visibilitychange',()=>{if(document.hidden)cancelSwipeGesture?.();else scheduleResumeSync()});window.addEventListener('pagehide',()=>cancelSwipeGesture?.());modal.addEventListener('close',()=>{if(tab==='swipe')refreshArchiveUI();if(tab==='research')refreshResearchAfterClose();if(tab==='events'&&eventsDirty&&!modal.open){eventsDirty=false;eventsView()}if(resumePending)scheduleResumeSync()});if('serviceWorker'in navigator){navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(e=>console.warn(e));navigator.serviceWorker.addEventListener('message',e=>{if(e.data?.type==='refresh')scheduleResumeSync()})}
(async()=>{try{state=await loadLocalState();network=await db('kv','network')||network;backupVerified=await db('kv','backupVerified')||null;syncHealth=await db('kv','syncHealth')||null;lastLocalSync=await db('kv','lastLocalSync')||null;if(lastLocalSync)status='Letzter Archivabgleich: '+syncTime(lastLocalSync);rollbackAvailable=!!(await db('kv','restoreRollback'));date=state.selected||dates()[0];resumeOpenDay();adoptPublishedStatus();initialized=true;render();window.arxivBootOK=true;if(storageNotice)toast(storageNotice);if(navigator.onLine)await sync(true)}catch(e){console.error(e);window.arxivBootOK=false;window.arxivBootFailure?.(e.message||String(e))}})();
