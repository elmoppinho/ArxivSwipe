const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const src=fs.readFileSync('app.js','utf8');
const slice=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)));
const d='2026-12-29';
function p(id,type='new',extra={}){return {id,type,categories:['math.FA'],title:id,...extra}}
const originals=[p('2612.11111v1'),p('2612.22222v2','cross'),p('2612.33333v3','replace'),
 p('2612.44444','cross',{announcedVersion:4}),p('math/0601234','cross',{pdf:'https://arxiv.org/pdf/math/0601234v5.pdf?download=1'}),
 p('2612.55555','replace-cross'),p('2612.66666','new'),p('2612.77777','cross',{link:'https://arxiv.org/abs/2612.99999v9'})];
const state={days:{[d]:{papers:originals}},decisions:{[d+'|2612.11111v1']:'yes',[d+'|2612.22222v2']:'no'},selectedCategories:['math.FA'],replacements:true,hideHigherVersions:false};
const ctx=vm.createContext({state,date:d,esc:String,fmt:String,match:()=>({super:false}),eventDateValid:()=>true});
vm.runInContext(slice('const dates=','const matchCache='),ctx);
vm.runInContext(slice('function dayCounts(','// Day actions always cover'),ctx);
vm.runInContext(slice('const newsletterIdPattern','function newsletterNeeds'),ctx);
const e=s=>vm.runInContext(s,ctx),eligible=()=>Array.from(e(`eligible('${d}').map(p=>p.id)`));
assert.deepEqual(eligible(),originals.map(x=>x.id));
state.hideHigherVersions=true;
assert.deepEqual(eligible(),['2612.11111v1','2612.66666','2612.77777']);
assert.equal(e(`issueProgress('${d}').open`),2);
assert.equal(e(`issueProgress('${d}').filtered`),4);
state.decisions[d+'|2612.66666']='no';state.decisions[d+'|2612.77777']='no';
assert.equal(e(`issueProgress('${d}').kind`),'filtered');
state.replacements=false;assert.equal(eligible().length,3);
state.hideHigherVersions=false;assert.equal(eligible().length,6);
state.replacements=true;assert.equal(eligible().length,8);
assert.equal(e(`pending('${d}').length`),4);
assert.equal(state.decisions[d+'|2612.22222v2'],'no');
assert.equal(state.days[d].papers.length,8);
ctx.old=p('2612.12345','cross');ctx.latest=p('2612.12345v3','replace',{announcedVersion:3,link:'https://arxiv.org/abs/2612.12345v3'});
assert.equal(e('higherVersion(mergeNewsletterPaper(old,latest))'),false);
assert.equal(e('higherVersion(mergeNewsletterPaper(old,latest,true))'),true);
assert.equal(e('mergeNewsletterDay({papers:[old]},{papers:[latest]}).day.papers[0].id'),'2612.12345');
assert.equal(e('mergeNewsletterDay({papers:[{...old,announcedVersion:1}]},{papers:[latest]}).day.papers.length'),2);
const newsletters=['Cross-listings\narXiv:2612.12345v2\nTitle: Example\nAuthors: A. Author\nCategories: math.FA','Cross-listings\narXiv:2612.12345\nTitle: Example\nAuthors: A. Author\nhttps://arxiv.org/abs/2612.12345v3','Replacements\narXiv:2612.12345\nTitle: Example\nAuthors: A. Author'];
for(const text of newsletters){ctx.newsletter=text;assert.equal(e('higherVersion(parseNewsletter(newsletter,"math.FA").papers[0])'),true)}
assert.match(src,/id="hideHigherVersions"/);assert.match(src,/\$\('#hideHigherVersions'\)\.onchange/);
console.log('Version filter: explicit and RSS/URL versions, replacement fallback, cross-listings, cache invalidation, old decisions, date status, newsletter parsing and historical enrichment passed.');
