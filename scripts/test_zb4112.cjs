const vm=require('vm'),fs=require('fs'),assert=require('node:assert/strict'),src=fs.readFileSync('app.js','utf8');
const slice=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)));
const zb=JSON.parse(fs.readFileSync('data/zbnetwork.json'));
const network={direct:[],second:[],zb},state={extraDirect:[],extraSecond:[],days:{}};
const ctx=vm.createContext({state,network,esc:String});
vm.runInContext(slice('const core=','// iOS')+slice('const matchCache=','function coauthorView'),ctx);
assert(ctx.validZb(zb));assert(!ctx.validZb({}));
const d=new Set(zb.direct.map(x=>x.code));assert(!d.has(zb.owner));
assert(zb.direct.every(x=>x.via[zb.owner]));
assert(zb.second.every(x=>x.code!==zb.owner&&!d.has(x.code)&&Object.keys(x.via).every(k=>d.has(k))));
console.time('index');const idx=ctx.coauthorIndex();console.timeEnd('index');
assert.equal(ctx.coauthorIndex(),idx);
for(const [name,code] of [['J. Voigt','voigt.jurgen'],['Bruce Watson','watson.bruce-a'],['Anke Kalauch','kalauch.anke'],['A. Buchinger','buchinger.andreas'],['Sahiba Arora','arora.sahiba']]){
 const m=ctx.authorMatch(name);assert.equal(m.level,1);assert.equal(m.row.zb.code,code);assert(ctx.zbEvidence(m.row).includes('Gemeinsame Arbeit'))
}
for(const name of ['Marius Mitrea','Sebastian Bauer']){const hit=ctx.authorMatch(name);assert.equal(hit.level,2);assert(hit.row.zb);console.log(name,hit.row.sources)}
for(const [i,g] of [zb.direct,zb.second].entries()){
 const visible=new Set(idx.groups[i].map(r=>r.zb?.code));
 console.log(g.length,'IDs',visible.size,'incl local',g.filter(r=>!visible.has(r.code)).map(r=>r.code).slice(0,30))
}
