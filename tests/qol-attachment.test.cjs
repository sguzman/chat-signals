const test=require('node:test'),assert=require('node:assert/strict');
const a=require('../src/qol-attachment.js');
test('compatible file accept list',()=>{
 for(const s of ['', '.txt','image/png,text/plain','text/*','*/*'])assert.equal(a.accepts(s),true);
 for(const s of ['image/*','.pdf','text/html',null])assert.equal(a.accepts(s),false);
});
test('attachment one-shot effect, route and composer revalidation',async()=>{
 function fixture({value='synthetic text',reject=false,change=false,throwEffect=false,legacy=false,existing=false,ambiguous=false}={}){
   let reads=0,assigns=0,events=0,revision=0,file=null;
   const input={isConnected:true,accept:'.txt',disabled:false,getAttribute:()=>null,get files(){return existing?[{}]:[];},set files(v){assigns++;file=v[0];},dispatchEvent(e){events++;assert.equal(e.type,'change');if(throwEffect)throw Error('synthetic');}};
   const form={querySelectorAll:()=>ambiguous?[input,{}]:[input]};
   const editor={isConnected:true,closest:()=>form};
   const main={isConnected:true,contains:n=>n===form||n===editor};
   const doc={getElementById:()=>legacy?{}:null};
   const win={navigator:{clipboard:{readText:async()=>{reads++;if(reject)throw Error('denied');if(change)revision++;return value;}}},
     TextEncoder:class{encode(s){return {byteLength:s.length};}},File:class{constructor(parts,name,opts){Object.assign(this,{parts,name,type:opts.type});}},
     crypto:{randomUUID:()=> 'synthetic'},DataTransfer:class{constructor(){this.files=[];this.items={add:f=>this.files.push(f)};}},
     Event:class{constructor(type){this.type=type;}}};
   return {run:()=>a.attach({doc,win,readContext:()=>({main,editor,route:'synthetic-route',document:'synthetic-doc',revision})}),counts:()=>[reads,assigns,events],file:()=>file};
 }
 for(const [options,result,counts] of [
   [{},'requested',[1,1,1]],[{change:true},'changed',[1,0,0]],[{reject:true},'clipboard',[1,0,0]],
   [{value:''},'empty',[1,0,0]],[{value:'x'.repeat(a.MAX_BYTES+1)},'too-large',[1,0,0]],
   [{throwEffect:true},'uncertain',[1,1,1]],[{legacy:true},'legacy',[0,0,0]],
   [{existing:true},'unavailable',[0,0,0]],[{ambiguous:true},'unavailable',[0,0,0]]
 ]){
   const f=fixture(options);assert.equal(await f.run(),result);assert.deepEqual(f.counts(),counts);
   if(result==='requested'){assert.equal(f.file().parts[0],'synthetic text');assert.equal(f.file().type,'text/plain');assert.equal(f.file().name,'clipboard-synthetic.txt');}
 }
});
