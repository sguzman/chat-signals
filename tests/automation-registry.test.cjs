const test=require('node:test');
const assert=require('node:assert/strict');
const registry=require('../src/automation-registry.js');
const publisher=require('../src/automation-publisher.js');
const metadata=require('../src/automation-metadata.js');
function suite(registry,publisher,metadata,eq){
 let n=0;const check=(a,b,l)=>{eq(a,b,l);n++};
 let now=200000;const key='a'.repeat(16),documentToken='b'.repeat(32),slots={7:{key,documentToken,hex:'#abcdef',automationScope:1}};
 const sent=[],p=publisher.create({metadata,clock:()=>now,send:x=>sent.push(x)});
 const idle={phase:'idle'},active={phase:'active',count:1,max:5};
 check(p.publish(idle,1),true,'first idle');
 check(p.publish(idle,1),false,'idle dedup');
 now+=60000;check(p.publish(idle,1),false,'no idle heartbeat');
 check(p.publish(active,1),true,'transition');
 check(p.publish(active,1),false,'active dedup');
 now+=29999;check(p.publish(active,1),false,'heartbeat bounded');
 now++;check(p.publish(active,1),true,'heartbeat');
 check(sent.at(-1).sequence,3,'monotone sequence');
 const req=state=>({type:metadata.INTERNAL,key,documentToken,state});
 const accept=(request,identity=key)=>registry.accept(slots,7,request,identity,now,metadata);
 check(accept(req(sent.at(-1))),true,'registered update');
 check(accept(req(sent[1])),false,'out of order');
 check(accept(req(sent.at(-1))),false,'duplicate');
 check(accept({...req(sent.at(-1)),documentToken:'c'.repeat(32)}),false,'wrong document');
 check(accept(req(sent.at(-1)),'c'.repeat(16)),false,'wrong route');
 check(accept({...req(sent.at(-1)),text:'synthetic'}),false,'extra envelope');
 let row=registry.list(slots,now,metadata)[0];
 check(row.phase,'active','live phase');check(row.lease,true,'reported lease');check(row.count,1,'count');
 check('documentToken' in row,false,'hide document token');check('sequence' in row,false,'hide sequence');
 now+=120001;row=registry.list(slots,now,metadata)[0];check(row.phase,'unknown','stale phase');check(row.lease,false,'stale lease');check(row.count,null,'stale count');
 check(p.publish(idle,2),true,'new route scope');
 check(sent.at(-1).sequence,1,'sequence reset');
 check(p.publish(active,1),false,'old scope rejected');
 check(accept(req(sent.at(-1))),false,'unregistered scope');
 slots[7].automationScope=2;delete slots[7].automation;
 check(accept(req(sent.at(-1))),true,'new scope accepted');
 check(registry.list(slots,now,metadata)[0].phase,'idle','new scope disarmed');
 for(let i=8;i<270;i++){slots[i]={key,documentToken,automationScope:2};registry.accept(slots,i,req(sent.at(-1)),key,now,metadata);}
 check(registry.list(slots,now,metadata).length,256,'bounded registry');
 check(Object.keys(slots).length,263,'color slots preserved');
 return n;
}
test('bounded registered metadata and publisher lifecycle',()=>assert.equal(suite(registry,publisher,metadata,assert.equal),30));

// Exercise the actual background message handler and session storage, not
// merely the pure registry. Synthetic URLs and payloads only.
test('background accepts only registered current automation reports',async()=>{
 const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
 const listeners={},session={},local={};let url='https://chatgpt.com/c/synthetic-registry';
 const area=store=>({get(key,cb){cb({[key]:store[key]});},set(values,cb){Object.assign(store,values);cb();}});
 const chrome={storage:{session:area(session),local:area(local)},runtime:{onMessage:{addListener(fn){listeners.message=fn;}},onMessageExternal:{addListener(){}},getURL:p=>'extension:///'+p},tabs:{get(id,cb){cb({id,url,windowId:1});},onRemoved:{addListener(fn){listeners.remove=fn;}}},notifications:{onClicked:{addListener(){}}}};
 const context=vm.createContext({chrome,URL});
 for(const name of ['color','queue-publisher','automation-metadata','automation-registry','background'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../src',name+'.js'),'utf8'),context);
 const color=context.ChatSignalsColor,token='a'.repeat(32),tabId=7;
 const key=()=>color.hash(color.identity(url).key);
 const request=(type,extra={})=>new Promise((resolve,reject)=>{
   if(!listeners.message({type,key:key(),documentToken:token,...extra},{tab:{id:tabId,url},url},resolve))reject(Error('message rejected'));
 });
 const wire=(scope,sequence,view={phase:'armed',count:0,max:30})=>metadata.project(view,{scope,sequence,now:Date.now()});
 const send=(state,extra={})=>request(metadata.INTERNAL,{state,...extra});
 const slot=()=>session.chatSignalsSessionAllocationsV1?.[String(tabId)];
 assert.equal((await send(wire(1,1))).saved,false,'unregistered');
 assert.equal((await request('chat-signals-register',{automationScope:1})).automationRegistered,true);
 assert.equal((await send(wire(1,1))).saved,true,'registered');
 assert.equal(slot().automation.state.phase,'armed');
 assert.equal((await send(wire(1,1))).saved,false,'duplicate');
 assert.equal((await send(wire(2,1))).saved,false,'unregistered scope');
 assert.equal((await send(wire(1,2),{documentToken:'b'.repeat(32)})).saved,false,'wrong document');
 const oldKey=key();url='https://chatgpt.com/c/synthetic-other';
 assert.equal((await send(wire(1,2),{key:oldKey})).saved,false,'browser route mismatch');
 await request('chat-signals-register',{automationScope:2});
 assert.equal(slot().automation,undefined,'new route clears report');
 assert.equal((await send(wire(2,1,{phase:'idle'}))).saved,true,'new scope idle');
 assert.equal((await request('chat-signals-register',{automationScope:1})).automationRegistered,false,'old registration rejected');
 assert.equal(slot().automation.state.scope,2);
 await request('chat-signals-register',{automationScope:1,documentToken:'c'.repeat(32)});
 assert.equal(slot().automation,undefined,'new document clears report');
 assert.equal((await send(wire(2,2))).saved,false,'old document update rejected');
 listeners.remove(tabId);
 // A queued message is a serialization barrier after removal.
 await send(wire(2,3));assert.equal(slot(),undefined,'closed tab cleanup');
});
