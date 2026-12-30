const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const source=fs.readFileSync('app.js','utf8');
const slice=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)));
let responseGate, requestStarted, requestSignal, stored, renders=0, card, failSave=false;
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const OLD='2026-12-10',NEW='2026-12-23',MID='2026-12-22',MISSING='2026-12-21';
function paper(id){return {id,title:'Test paper',authors:[],categories:['math.FA'],feeds:['math.FA'],type:'new',metadataComplete:true}}
function issue(date,...papers){return {date,papers}}
const local=issue(OLD,paper('2612.10001'),paper('2612.10002'),paper('2612.10003')),latest=issue(NEW,paper('2612.20001')),middle=issue(MID,paper('2612.20002'));
const ctx=vm.createContext({console,structuredClone,setTimeout,clearTimeout,Date,navigator:{onLine:true},document:{hidden:false},modal:{open:false},toast:()=>{},paintSyncHealth:()=>{},refreshSyncHealth:async()=>{},mergeResearch:()=>{},db:async()=>{},esc:x=>x,eventDateValid:d=>/^\d{4}-\d{2}-\d{2}$/.test(d),newsletterNeeds:()=>false,match:()=>({super:false}),mergeNewsletterDay:(old,incoming)=>({day:{date:incoming.date,papers:[...new Map([...(old?.papers||[]),...incoming.papers].map(p=>[p.id,p])).values()]}}),$:s=>s==='#paper'?card:null});
vm.runInContext(`
let state={days:{},history:[],decisions:{},reviews:[{title:'Private review'}],events:[{title:'Private event'}],selected:null,superOnly:false};
let network={},date=null,tab='swipe',busy=false,backupBusy=false,initialized=true,status='',lastLocalSync=null,reswipeKey=null,resumePending=false,userWritePending=0,researchDirty=false;
const dates=()=>Object.keys(state.days).sort().reverse(),key=(d,p)=>d+'|'+p.id,decision=(d,p)=>state.decisions[key(d,p)],dayPapers=d=>state.days[d]?.papers||[],pending=d=>dayPapers(d).filter(p=>!decision(d,p)),allPending=()=>dates().reduce((s,d)=>s+pending(d).length,0);
function scheduleResumeSync(){}
function updateDatePicker(){}
function updateDateTrigger(){}
`,ctx);
vm.runInContext(slice('const swipePending=','function dayCounts'),ctx);
vm.runInContext(slice('async function choose(','function rejectedRows'),ctx);
vm.runInContext(slice('let archiveSyncPromise=','// Portable backup format'),ctx);
const evaljs=s=>vm.runInContext(s,ctx);
ctx.local=local;ctx.latest=latest;ctx.middle=middle;
ctx.render=()=>{renders++;card=evaljs('swipePending(date).length')?{style:{},isConnected:true}:null};
ctx.save=async()=>{if(failSave)throw Error('simulated quota');stored=structuredClone(evaljs('state'))};
ctx.json=async path=>{
 if(path==='data/index.json')return {days:[NEW,MID,MISSING,OLD]};
 if(path.includes('publications')||path.includes('network'))return {};
 if(path.endsWith(NEW+'.json')){requestSignal();await requestStarted;return latest}
 if(path.endsWith(MID+'.json'))return middle;
 if(path.endsWith(OLD+'.json'))return local;
 throw Error('simulated offline issue');
};
(async()=>{
 requestStarted=new Promise(r=>responseGate=r);const requested=new Promise(r=>requestSignal=r);
 evaljs('state.days[local.date]=local;date=state.selected=local.date;render()');
 const running=evaljs('sync(true)');await requested;
 assert.equal(evaljs('busy'),false);assert.equal(evaljs('!!archiveSyncPromise'),true);
 // Both real decision paths remain available while the network is stalled.
 await evaljs("choose(local.papers[0],'yes')");await evaljs("choose(local.papers[1],'no')");
 assert.equal(stored.decisions[OLD+'|2612.10001'],'yes');assert.equal(stored.decisions[OLD+'|2612.10002'],'no');
 // Background merge waits for a drag, without holding the decision lock or replacing a card.
 evaljs('swipeGestureActive=true');const before=renders;
 responseGate();await delay(120);
 assert.equal(evaljs('busy'),false);assert.equal(renders,before);assert.equal(evaljs('!!state.days[latest.date]'),false);
 evaljs('swipeGestureActive=false');await evaljs("choose(local.papers[2],'no')");
 assert.equal(await running,false,'one unavailable day is a partial sync');
 assert.equal(evaljs('date'),NEW);assert.equal(evaljs('state.days[middle.date].papers.length'),1);
 assert.match(evaljs('status'),/Teilweise geladen/);
 assert.equal(stored.reviews[0].title,'Private review');assert.equal(stored.events[0].title,'Private event');
 assert.equal(stored.decisions[OLD+'|2612.10003'],'no');
 // A manual selection is respected, and the next open day is discoverable.
 evaljs('selectSwipeDay(local.date)');await delay(5);
 assert.equal(evaljs('resumeOpenDay()'),false);assert.equal(evaljs('nextOpenDay()'),NEW);
 // Commit failure rolls back only the public issue and retains private decisions.
 ctx.badDay=issue('2026-12-25',paper('2612.25001'));failSave=true;
 await assert.rejects(evaljs('archiveCommit(state,[badDay])'),/quota/);
 assert.equal(evaljs('!!state.days[badDay.date]'),false);assert.equal(evaljs('state.decisions[local.date+"|2612.10001"]'),'yes');
 assert.equal(evaljs('busy'),false);failSave=false;
 // A stale async request must not overwrite an explicitly restored state.
 evaljs('let oldState=state;state=structuredClone(state)');
 await assert.rejects(evaljs('archiveCommit(oldState,[badDay])'),/gewechselt/);
 console.log('Resume logic simulation passed: delayed network, swipe decisions, active drag, partial failures, next open day, rollback, restored-state protection.');
})().catch(e=>{console.error(e);process.exitCode=1});
