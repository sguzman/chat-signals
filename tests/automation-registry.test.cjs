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

test('dashboard probes only registered reports and hides changed routes',async()=>{
 const now=200000,key='a'.repeat(16),other='b'.repeat(16),documentToken='c'.repeat(32);
 const entry=(phase,count,max,receivedAt=now)=>({receivedAt,state:metadata.project({phase,count,max},{scope:1,sequence:1,now:receivedAt})});
 const slots={
   1:{key,documentToken,hex:'#abcdef',automation:entry('idle',0,0)},
   2:{key,documentToken,automation:entry('active',2,30)},
   3:{key,documentToken,automation:entry('idle',0,0,now-120001)},
   4:{key,documentToken,automation:entry('idle',0,0)},
   5:{key,documentToken},
   6:{key,documentToken,automation:entry('idle',0,0)}
 };
 const probes=[];
 const rows=await registry.dashboard(slots,now,metadata,async id=>{
   probes.push(id);if(id===6)throw Error('closed');
   return id===4?other:key;
 });
 assert.deepEqual(probes,[1,2,3,4,6],'no scan of unregistered tabs');
 assert.deepEqual(rows.map(r=>r.tabId),[2,1,3],'active first, changed/closed omitted');
 assert.equal(rows[2].phase,'unknown');
 assert.equal(rows[2].lease,false);
 assert.equal(rows[0].count,2);
 assert.equal('documentToken' in rows[0],false);
 assert.equal('title' in rows[0],false);
 assert.equal('url' in rows[0],false);
 assert.equal(Object.isFrozen(rows),true);
});

// Exercise the actual background message handler and session storage, not
// merely the pure registry. Synthetic URLs and payloads only.
test('background accepts only registered current automation reports',async()=>{
 const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
 const listeners={},session={},local={},focusCalls=[],stopCalls=[];let url='https://chatgpt.com/c/synthetic-registry';
 let failRead=null,failWrite=null;
 const area=store=>({get(key,cb){
   if(store===session&&key===failRead){chrome.runtime.lastError={message:'synthetic storage failure'};try{cb({});}finally{chrome.runtime.lastError=null;}return;}
   cb({[key]:store[key]});
 },set(values,cb){
   if(store===session&&failWrite&&Object.hasOwn(values,failWrite)){chrome.runtime.lastError={message:'synthetic storage failure'};try{cb();}finally{chrome.runtime.lastError=null;}return;}
   Object.assign(store,values);cb();
 }});
 const chrome={storage:{session:area(session),local:area(local)},runtime:{id:'synthetic-extension',onMessage:{addListener(fn){listeners.message=fn;}},onMessageExternal:{addListener(){}},getURL:p=>'extension:///'+p},tabs:{get(id,cb){cb({id,url,windowId:1});},sendMessage(id,request,options,cb){stopCalls.push({id,request,options});cb({stopped:true});},update(id,options,cb){focusCalls.push(['tab',id,options]);cb({id,url,windowId:1});},onRemoved:{addListener(fn){listeners.remove=fn;}}},windows:{update(id,options,cb){focusCalls.push(['window',id,options]);cb({id});}},notifications:{onClicked:{addListener(){}}}};
 const context=vm.createContext({chrome,URL,setTimeout,clearTimeout});
 for(const name of ['color','queue-publisher','automation-metadata','automation-registry','automation-intent','background'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../src',name+'.js'),'utf8'),context);
 const color=context.ChatSignalsColor,token='a'.repeat(32),tabId=7;
 const key=()=>color.hash(color.identity(url).key);
 const request=(type,extra={})=>new Promise((resolve,reject)=>{
   if(!listeners.message({type,key:key(),documentToken:token,...extra},{id:'synthetic-extension',frameId:0,tab:{id:tabId,url},url},resolve))reject(Error('message rejected'));
 });
 const wire=(scope,sequence,view={phase:'armed',count:0,max:30})=>metadata.project(view,{scope,sequence,now:Date.now()});
 const send=(state,extra={})=>request(metadata.INTERNAL,{state,...extra});
 const slot=()=>session.chatSignalsSessionAllocationsV1?.[String(tabId)];
 assert.equal((await send(wire(1,1))).saved,false,'unregistered');
 assert.equal((await request('chat-signals-register',{automationScope:1})).automationRegistered,true);
 const intent=(action,scope=1,extra={})=>request('chat-signals-manual-intent/v1',{action,scope,...extra});
 assert.equal((await intent('read')).intent,'disarmed');
 failWrite='chatSignalsManualIntentV1';
 assert.equal((await intent('arm')).ok,false,'failed arm is not acknowledged');
 assert.equal((await intent('read')).intent,'disarmed');
 failWrite=null;
 assert.equal((await intent('arm')).intent,'await-manual');
 assert.equal(Object.keys(session.chatSignalsManualIntentV1[tabId]).length,2);
 failRead='chatSignalsSessionAllocationsV1';
 assert.equal((await intent('clear')).ok,false,'registration storage failure rejects operation');
 failRead='chatSignalsManualIntentV1';
 assert.equal((await intent('read')).ok,false,'intent storage read failure');
 failRead=null;
 failWrite='chatSignalsManualIntentV1';
 assert.equal((await intent('clear')).ok,false,'failed clear is not acknowledged');
 failWrite=null;
 assert.equal((await intent('read')).intent,'await-manual','failed clear leaves stored record');
 assert.equal(listeners.message({type:'chat-signals-manual-intent/v1',key:key(),documentToken:token,scope:1,action:'clear'},{id:'other',frameId:0,tab:{id:tabId,url},url},()=>{}),false,'foreign sender rejected');
 assert.equal(listeners.message({type:'chat-signals-manual-intent/v1',key:key(),documentToken:token,scope:1,action:'clear'},{id:'synthetic-extension',frameId:1,tab:{id:tabId,url},url},()=>{}),false,'subframe rejected');
 const second=(type,extra={})=>new Promise((resolve,reject)=>{
   if(!listeners.message({type,key:key(),documentToken:'d'.repeat(32),...extra},{id:'synthetic-extension',frameId:0,tab:{id:8,url},url},resolve))reject(Error('message rejected'));
 });
 assert.equal((await second('chat-signals-register',{automationScope:1})).intent,'disarmed','duplicate tab never inherits intent');
 assert.equal((await second('chat-signals-manual-intent/v1',{scope:1,action:'read'})).intent,'disarmed','duplicate tab isolated');

 assert.equal((await intent('arm',2)).ok,false,'wrong scope');
 assert.equal((await intent('arm',1,{documentToken:'b'.repeat(32)})).ok,false,'wrong document');
 assert.equal((await intent('arm',1,{epoch:2})).ok,false,'extra field');
 assert.equal((await request('chat-signals-register',{automationScope:1})).intent,'await-manual');

 assert.equal((await send(wire(1,1))).saved,true,'registered');
 assert.equal(slot().automation.state.phase,'armed');
 const list=()=>new Promise((resolve,reject)=>{
   if(!listeners.message({type:'chat-signals-dashboard-list/v1'},{id:'synthetic-extension',url:'extension:///dashboard.html'},resolve))reject(Error('dashboard rejected'));
 });
 assert.equal(listeners.message({type:'chat-signals-dashboard-list/v1'},{id:'synthetic-extension',url,tab:{id:tabId,url}},()=>{}),false,'content caller denied');
 assert.equal(listeners.message({type:'chat-signals-dashboard-list/v1'},{id:'other',url:'extension:///dashboard.html'},()=>{}),false,'wrong extension denied');
 const dashboard=await list();assert.equal(dashboard.ok,true);assert.equal(dashboard.rows.length,1);assert.equal(dashboard.rows[0].phase,'armed');
 const focus=(id=tabId,k=key())=>new Promise((resolve,reject)=>{
   if(!listeners.message({type:'chat-signals-dashboard-focus/v1',tabId:id,key:k},{id:'synthetic-extension',url:'extension:///dashboard.html'},resolve))reject(Error('focus rejected'));
 });
 assert.equal(listeners.message({type:'chat-signals-dashboard-focus/v1',tabId,key:key()},{id:'synthetic-extension',url,tab:{id:tabId,url}},()=>{}),false,'content focus denied');
 assert.equal((await focus(99)).ok,false,'unregistered target denied');
 assert.equal((await focus(tabId,'f'.repeat(16))).ok,false,'wrong identity denied');
 assert.equal((await focus()).ok,true,'registered focus');
 assert.equal(focusCalls.length,2,'one tab and one window activation');
 const pause=()=>new Promise((resolve,reject)=>{
   if(!listeners.message({type:'chat-signals-dashboard-pause/v1'},{id:'synthetic-extension',url:'extension:///dashboard.html'},resolve))reject(Error('pause rejected'));
 });
 assert.equal(listeners.message({type:'chat-signals-dashboard-pause/v1'},{id:'synthetic-extension',url,tab:{id:tabId,url}},()=>{}),false,'content pause denied');
 failWrite='chatSignalsManualIntentV1';
 const failedPause=await pause();assert.equal(failedPause.intentCleared,false,'global pause reports storage failure');
 assert.equal((await intent('read')).intent,'await-manual');
 failWrite=null;stopCalls.length=0;
 const paused=await pause();assert.equal(paused.confirmed,1);assert.equal(paused.unconfirmed,0);
 assert.equal(paused.intentCleared,true);assert.equal((await intent('read')).intent,'disarmed');
 assert.equal(stopCalls.length,1);assert.equal(stopCalls[0].request.documentToken,token);
 assert.equal(stopCalls[0].request.scope,1);assert.equal(stopCalls[0].options.frameId,0);
 assert.equal((await send(wire(1,1))).saved,false,'duplicate');
 assert.equal((await send(wire(2,1))).saved,false,'unregistered scope');
 assert.equal((await send(wire(1,2),{documentToken:'b'.repeat(32)})).saved,false,'wrong document');
 assert.equal((await intent('arm')).intent,'await-manual');
 const oldKey=key();url='https://chatgpt.com/c/synthetic-other';
 assert.equal((await list()).rows.length,0,'dashboard omits changed route before registration');
 assert.equal((await focus(tabId,oldKey)).ok,false,'changed route denied');
 assert.equal(focusCalls.length,2,'no activation on mismatch');
 assert.equal((await intent('read')).ok,false,'unregistered route');
 assert.equal((await pause()).changed,1,'changed route skipped');assert.equal(stopCalls.length,1,'no stop of changed route');
 assert.equal((await send(wire(1,2),{key:oldKey})).saved,false,'browser route mismatch');
 assert.equal((await request('chat-signals-register',{automationScope:2})).intent,'disarmed','global pause clears suspended intent');
 assert.equal((await intent('arm',2)).intent,'await-manual');
 assert.equal(slot().automation,undefined,'new route clears report');
 assert.equal((await send(wire(2,1,{phase:'idle'}))).saved,true,'new scope idle');
 assert.equal((await request('chat-signals-register',{automationScope:1})).automationRegistered,false,'old registration rejected');
 assert.equal(slot().automation.state.scope,2);
 assert.equal((await request('chat-signals-register',{automationScope:1,documentToken:'c'.repeat(32)})).intent,'await-manual','reload retains intent only');
 assert.equal((await intent('clear',2)).ok,false,'old document cannot clear');
 assert.equal(slot().automation,undefined,'new document clears report');
 assert.equal((await send(wire(2,2))).saved,false,'old document update rejected');
 listeners.remove(tabId);
 // A queued message is a serialization barrier after removal.
 await send(wire(2,3));assert.equal(slot(),undefined,'closed tab cleanup');assert.equal(session.chatSignalsManualIntentV1[tabId],undefined,'closed tab intent cleanup');
});
