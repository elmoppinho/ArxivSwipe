const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const src=fs.readFileSync('app.js','utf8');
const slice=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)));
const a='2026-12-29',b='2026-12-28',c='2026-12-23',d='2026-12-22',e='2026-12-21';
function paper(id,type='new',categories=['math.FA']){return {id,type,categories,feeds:categories,title:id,authors:[]}}
const state={days:{[a]:{papers:[paper('one'),paper('two'),paper('revision','replace')]},[b]:{papers:[paper('b')]},[c]:{papers:[paper('c','replace')]},[d]:{papers:[]},[e]:{papers:[paper('e','new',['math.AP'])]}},decisions:{[a+'|one']:'yes',[b+'|b']:'no'},selectedCategories:['math.FA'],superOnly:true,replacements:false};
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
const ctx=vm.createContext({state,date:a,esc,fmt:d=>d,match:()=>({super:false})});
vm.runInContext(slice('const dates=','function match(').split('const matchCache=')[0],ctx);
vm.runInContext(slice('function dayCounts(','// Day actions always cover'),ctx);
const evaljs=s=>vm.runInContext(s,ctx);
const progress=(d)=>evaljs(`issueProgress("${d}")`);
assert.equal(progress(a).kind,'open');assert.equal(progress(a).label,'1 offen');
assert.equal(progress(a).filtered,1);
assert.equal(progress(b).kind,'done');assert.equal(progress(b).label,'Fertig gesichtet');
assert.equal(progress(c).kind,'filtered');assert.equal(progress(c).label,'1 ausgefiltert');
assert.equal(progress(d).label,'Keine Artikel');assert.equal(progress(e).kind,'filtered');
assert.match(evaljs(`issueDateRow("${a}")`),/issue-open issue-selected.*aria-current="date".*1 offen/);
assert.match(evaljs(`issueDateRow("${b}")`),/issue-done.*✓.*Fertig gesichtet/);
assert.match(evaljs(`dayPickerButton("${a}")`),/aria-haspopup="dialog".*1 offen/);
// Super-only is a presentation filter; class does not change.
state.superOnly=false;assert.equal(progress(a).kind,'open');
// Decisions and whole-day rejection/restoration immediately change status.
state.decisions[a+'|two']='no';assert.equal(progress(a).kind,'filtered');
state.decisions[a+'|revision']='no';assert.equal(progress(a).kind,'done');
delete state.decisions[a+'|two'];assert.equal(progress(a).kind,'open');
// Show newly enabled revisions and categories, without changing old decisions.
state.replacements=true;assert.equal(progress(c).kind,'open');
state.selectedCategories=['math.FA','math.AP'];assert.equal(progress(e).kind,'open');
assert.match(src,/<div class="archive-day issue-\$\{p.kind\}">/);
assert.match(src,/\$\('#day'\)\.onclick=openDatePicker/);
assert.match(fs.readFileSync('style.css','utf8'),/\.issue-open\{--issue-color:var\(--gold\)/);
console.log('Date picker: status counts, current selection, complete/filtered/empty days, Super Match independence, restored and reconfigured days, shared archive styles passed.');
