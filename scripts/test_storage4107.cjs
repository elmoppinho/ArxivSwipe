const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const src=fs.readFileSync('app.js','utf8');
const slice=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)));
const copy=x=>structuredClone(x);
let commits=[],failKey=null,stalled=false,aborted=0;
// Deterministic in-memory stand-in for IndexedDB. Requests run asynchronously,
// transaction completion happens only after callbacks have enqueued all reads/writes.
const stores={kv:new Map(),pdf:new Map()};
const fakeDB={transaction(names,mode){
 const ns=Array.isArray(names)?names:[names],working=Object.fromEntries(ns.map(n=>[n,new Map(stores[n])])),ops=[];
 let pending=0,ended=false,scheduled=false;
 const t={error:null,abort(){if(ended)throw Error('finished');ended=true;aborted++;queueMicrotask(()=>t.onabort?.())},objectStore(n){
  const m=working[n];const enqueue=(f)=>{let r={result:undefined};pending++;queueMicrotask(()=>{if(ended)return;if(stalled)return;try{r.result=f();r.onsuccess?.()}catch(e){t.error=e;t.abort();return}pending--;check()});return r};
  return {get:k=>enqueue(()=>copy(m.get(k))),getAllKeys:()=>enqueue(()=>[...m.keys()]),getAll:()=>enqueue(()=>[...m.values()].map(copy)),put:(v,k)=>enqueue(()=>{if(mode!=='readwrite')throw Error('readonly');if(k===failKey)throw Error('simulated quota');ops.push([n,'put',k]);m.set(k,copy(v));return k}),delete:k=>enqueue(()=>{ops.push([n,'delete',k]);m.delete(k)}),clear:()=>enqueue(()=>{ops.push([n,'clear']);m.clear()})}
 }};
 function check(){if(pending||ended||scheduled)return;scheduled=true;queueMicrotask(()=>{scheduled=false;if(pending||ended||stalled)return;ended=true;if(mode==='readwrite'){for(const n of ns)stores[n]=working[n];commits.push(ops)}t.oncomplete?.()})}
 check();return t
}};
const issue=d=>({date:d,papers:[{id:d,title:'Paper '+d,authors:['A. Author'],abstract:'x'.repeat(10000)}]});
const days={};for(let i=1;i<=27;i++){const d='2026-12-'+String(i).padStart(2,'0');days[d]=issue(d)}
const legacy={days,decisions:{'2026-12-01|2026-12-01':'yes'},history:['2026-12-01|2026-12-01'],reviews:[{id:'review',title:'Private review'}],events:[{id:'event',title:'Private event'}],grants:[{id:'grant',title:'Private grant'}],manuscripts:[{id:'m',title:'Private paper',published:false,submissions:[]}],selected:'2026-12-02',keywords:[],hiddenPreprints:[]};
stores.kv.set('state',copy(legacy));stores.kv.set('network',{direct:['A. Author'],second:[]});stores.pdf.set('review:review',new Blob(['%PDF-1.4\n%%EOF']));
const messages=[];
const ctx=vm.createContext({console,structuredClone,Date,setTimeout,clearTimeout,Promise,getDB:()=>Promise.resolve(fakeDB),resetDb:()=>{},$:()=>null,toast:m=>messages.push(m)});
vm.runInContext('let state={},freshState={},initialized=true,busy=false,backupBusy=false;',ctx);
vm.runInContext(slice('// All IndexedDB operations','let state='),ctx);
vm.runInContext(slice('const save=','let timer;'),ctx);
vm.runInContext(slice('function readSnapshot()','async function sha256'),ctx);
vm.runInContext(slice('async function restoreSnapshot(','function backupPanel'),ctx);
const run=s=>vm.runInContext(s,ctx);
async function main(){
 // A failed migration keeps the original state readable and does not publish an incomplete manifest.
 failKey='state-split-day:2026-12-15';await run('loadLocalState().then(x=>state=x)');assert.equal(run('splitStorage'),false);
 assert.equal(stores.kv.has('state-split-v1'),false);assert.deepEqual(stores.kv.get('state'),legacy);
 // A later reload can migrate successfully.
 failKey=null;run('splitStorage=true');await run('loadLocalState().then(x=>state=x)');
 assert.equal(run('splitStorage'),true);assert.equal(run('storedDayRefs.size'),27);
 assert.deepEqual(stores.kv.get('state'),legacy);assert.equal(stores.kv.get('state-split-v1').meta.days,undefined);
 assert.equal(stores.kv.get('state-split-day:2026-12-15').papers.length,1);
 // A publication status change should write ONLY metadata, never all archive issues.
 run('state.manuscripts[0].published=true');await run('save()');
 assert.deepEqual(commits.at(-1),[['kv','put','state-split-v1']]);
 // All personal modules share that same path. Atomic PDF + metadata writes.
 await run('privateChange(()=>{state.reviews[0].title="Updated review";state.events[0].title="Updated event";state.grants[0].title="Updated grant"},()=>{})');
 ctx.pdf=new Blob(['%PDF-1.7\n%%EOF']);
 assert.equal(await run('privateChange(()=>{state.manuscripts[0].published=false},()=>{state.manuscripts[0].published=true},{pdfChanges:[["manuscript:m",pdf]]})'),true);
 assert.deepEqual(commits.at(-1),[['kv','put','state-split-v1'],['pdf','put','manuscript:m']]);
 // A failed atomic write restores the previous memory and persisted state.
 failKey='manuscript:m';assert.equal(await run('privateChange(()=>{state.manuscripts[0].published=true},()=>{state.manuscripts[0].published=false},{pdfChanges:[["manuscript:m",pdf]]})'),false);
 assert.equal(run('state.manuscripts[0].published'),false);assert.equal(run('busy'),false);assert.equal(stores.kv.get('state-split-v1').meta.manuscripts[0].published,false);
 failKey=null;
 // Foreground edit waits for a short occupied local lock, then proceeds.
 run('busy=true');setTimeout(()=>run('busy=false'),70);
 assert.equal(await run('privateChange(()=>{state.manuscripts[0].published=true},()=>{state.manuscripts[0].published=false})'),true);
 assert.equal(run('busy'),false);
 // Only a changed day's record is written.
 ctx.freshIssue=issue('2026-12-28');run('state.days["2026-12-28"]=freshIssue');await run('save()');
 assert.deepEqual(commits.at(-1),[['kv','put','state-split-day:2026-12-28'],['kv','put','state-split-v1']]);
 // Reload + portable backup use the partitioned database, not the stale original.
 await run('loadLocalState().then(x=>state=x)');
 const snap=await run('readSnapshot()');assert.equal(Object.keys(snap.state.days).length,28);
 assert.equal(snap.state.reviews[0].title,'Updated review');assert.equal(snap.state.events[0].title,'Updated event');assert.equal(snap.state.grants[0].title,'Updated grant');
 assert.equal(snap.state.manuscripts[0].published,true);assert.equal(snap.pdfs.length,2);
 // Restore data and both PDF sets together, with a full previous-state rollback.
 ctx.next={state:{...copy(legacy),days:{'2026-12-01':copy(legacy.days['2026-12-01'])}},network:{direct:[],second:[]},pdfs:[],legacy:false};
 await run('restoreSnapshot(next)');let after=await run('readSnapshot()');assert.equal(Object.keys(after.state.days).length,1);assert.equal(after.pdfs.length,0);
 const rollback=stores.kv.get('restoreRollback');assert.equal(Object.keys(rollback.state.days).length,28);assert.equal(rollback.pdfs.length,2);
 ctx.rollback={...rollback,legacy:false};await run('restoreSnapshot(rollback)');after=await run('readSnapshot()');
 assert.equal(Object.keys(after.state.days).length,28);assert.equal(after.pdfs.length,2);assert.equal(after.state.manuscripts[0].published,true);
 // Stalled IndexedDB transaction times out and is aborted rather than locking UI indefinitely.
 stalled=true;await assert.rejects(run("runTx('kv','readwrite',t=>t.objectStore('kv').put('never','test'),15)"),/zu lange/);
 stalled=false;assert(!stores.kv.has('test'));assert(aborted>=2);
 console.log('Storage tests: legacy migration/failure, metadata-only edits, all personal modules, PDF atomic failure/rollback, delayed write, per-day update, restart, backup + rollback, watchdog passed.');
}
main().catch(e=>{console.error(e);process.exitCode=1});
