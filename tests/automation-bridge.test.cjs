const test=require('node:test');
const assert=require('node:assert/strict');
const api=require('../src/automation-bridge.js');
const observer=require('../src/automation-observer.js');
function suite(api,observer,assert){
 const state=(phase,reason,epoch,changed,confidence='observed')=>({phase,reason,epoch,changed,confidence});
 // Keep this minimal adapter without a browser location: missing navigation
 // context must fail closed without breaking ordinary observation.
 const doc={getElementById:()=>null},win={removeEventListener(){}};
 let live={route:'test-route',document:'test-document',leaseKey:'test-lock',main:{},assistant:{},assistantToken:1,actionToken:2,stop:false,notice:false};
 const body={};
 const bridge=api.create({doc,win,owner:{live:()=>live},modules:{Observer:observer,DOM:{pair:()=>({user:'u',assistant:'a',afterUser:true,body})}}});
 const pub=(s,observed=null,restoredEpoch=null)=>bridge.publish({route:'test-route',document:'test-document',state:s,ready:true,restoredEpoch},observed);
 let n=0;const eq=(a,b,label)=>{assert(a,b,label);n++};
 eq(bridge.read(),null,'no observation');
 pub(state('finished','restored-finished-unverified',1,1,'inferred'),null,1);
 eq(bridge.read().evidence.freshTerminal,false,'restored');
 pub(state('submitted','user-submit-intent',2,2));
 eq(bridge.read().evidence.freshTerminal,false,'submission');
 pub(state('generating','stop-visible',2,3));
 eq(bridge.read().evidence.freshTerminal,false,'generation');
 pub(state('finished','fresh-assistant-terminal-action',2,4,'inferred'),{assistantToken:1,actionToken:2});
 eq(bridge.read().evidence.freshTerminal,true,'fresh pair');
 live={...live,actionToken:3};eq(bridge.read().evidence.freshTerminal,false,'changed control');
 pub(state('finished','fresh-assistant-terminal-action',2,4,'inferred'),{assistantToken:1,actionToken:3});
 eq(bridge.read().evidence.freshTerminal,false,'same revision cannot replace witness');
 live={...live,actionToken:2};eq(bridge.read().evidence.freshTerminal,true,'original control');
 pub(state('finished','finished-viewed',2,5,'inferred'));
 eq(bridge.read().evidence.freshTerminal,true,'view preserves witness');
 live={...live,stop:true};eq(bridge.read().evidence.freshTerminal,false,'stop veto');
 live={...live,stop:false,notice:true};eq(bridge.read().evidence.freshTerminal,false,'notice veto');
 live={...live,notice:false,assistantToken:9};eq(bridge.read().evidence.freshTerminal,false,'changed reply');
 live={...live,assistantToken:1,document:'other'};eq(bridge.read(),null,'changed document');
 live={...live,document:'test-document'};
 pub(state('failed','visible-input-stream-error',2,6));eq(bridge.read().evidence.freshTerminal,false,'failure');
 pub(state('submitted','user-submit-intent',3,7));
 pub(state('generating','stop-visible',3,8));
 pub(state('finished','fresh-assistant-terminal-action',3,9,'inferred'));
 eq(bridge.read().evidence.freshTerminal,false,'missing original witness');
 pub(state('finished','fresh-assistant-terminal-action',3,9,'inferred'),{assistantToken:1,actionToken:2});
 eq(bridge.read().evidence.freshTerminal,false,'late witness cannot authorize');
 bridge.dispose();eq(bridge.read(),null,'disposed');
 return n;
}
test('bridge requires an unchanged live terminal witness',()=>{assert.equal(suite(api,observer,assert.equal),17);});


test('intent acknowledgments never start or resurrect a monitored cycle',async()=>{
 const previousColor=globalThis.ChatSignalsColor;
 globalThis.ChatSignalsColor={identity:url=>url.includes('/c/')?{key:url}:null};
 try{
   let handlers,view,starts=0,stops=0,disposed=false;
   const requests=[],listeners=new Map();
   const doc={getElementById:id=>id==='chat-signals-automation-hud'?{}:null};
   const win={location:{href:'https://chatgpt.com/c/synthetic-one'},navigator:{locks:{}},
     addEventListener:(name,fn)=>listeners.set(name,fn),removeEventListener:name=>listeners.delete(name)};
   const owner={intentStatus:()=> 'await-manual',intentMessage:action=>new Promise(resolve=>requests.push({action,resolve})),
     live:()=>null,metadata(){}};
   const Runtime={create:({update})=>({
     start(prefs,options){starts++;update({phase:'armed',count:0,max:30});options.onArmed?.();return true;},
     stop(reason='stopped'){stops++;update({phase:'stopped',reason});},
     dispose(){disposed=true;},wake(){},manual(){}
   })};
   const HUD={mount:async options=>{handlers=options;return {update:v=>{view=v;},dispose(){}};}};
   const bridge=api.create({doc,win,owner,storage:{},modules:{Observer:observer,DOM:{},
     Controller:{create:()=>({})},Core:{},Runtime,HUD,Settings:{createStore:()=>({})}}});
   const flush=async()=>{await Promise.resolve();await Promise.resolve();};
   await bridge.mount();
   assert.equal(view.intentStatus,'await-manual');
   assert.equal(view.phase,'idle');
   assert.equal(starts,0,'restoration alone is advisory');
   handlers.onStart({max:30});
   assert.equal(requests[0].action,'arm');
   assert.equal(view.intentStatus,'saving');
   handlers.onStop();
   assert.equal(stops,1,'stop is synchronous');
   assert.equal(requests[1].action,'clear');
   requests[0].resolve({ok:true,intent:'await-manual'});await flush();
   assert.equal(view.intentStatus,'clearing','late arm cannot override Stop');
   requests[1].resolve({ok:true,intent:'disarmed'});await flush();
   assert.equal(view.intentStatus,'disarmed');
   handlers.onStart({max:30});
   assert.equal(bridge.pause(true),true);
   requests[2].resolve({ok:true,intent:'await-manual'});await flush();
   assert.equal(view.intentStatus,'disarmed','late arm cannot override global pause');
   assert.equal(view.phase,'stopped');
   handlers.onStart({max:30});
   win.location.href='https://chatgpt.com/c/synthetic-two';
   bridge.routeChanged(win.location.href);
   requests[3].resolve({ok:true,intent:'await-manual'});await flush();
   assert.equal(view.intentStatus,'unavailable','late old-route ack ignored');
   assert.equal(view.phase,'idle');
   bridge.registeredIntent('suspended');
   assert.equal(view.intentStatus,'suspended');
   handlers.onStop();
   requests[4].resolve({ok:false});await flush();
   assert.equal(view.intentStatus,'unavailable','failed clear not claimed');
   handlers.onStart({max:30});
   bridge.dispose();
   const last=view;
   requests[5].resolve({ok:true,intent:'await-manual'});await flush();
   assert.equal(view,last,'disposed bridge ignores late reply');
   assert.equal(disposed,true);
   assert.equal(starts,4,'only explicit Start calls runtime');
 }finally{globalThis.ChatSignalsColor=previousColor;}
});

test('restored intent only monitors a new trusted manual epoch after rechecking storage',async()=>{
 let callbacks,view,started=[],requests=[],user='u1',assistant='a1';
 const editor={contains:()=>false},send={};
 const doc={getElementById:id=>id==='chat-signals-automation-hud'?{}:null};
 const win={location:{href:'https://chatgpt.com/c/synthetic-resume'},navigator:{locks:{}},addEventListener(){},removeEventListener(){}};
 const live={route:'r',document:'d',leaseKey:'lock',main:{},assistant:{},assistantToken:1,actionToken:2,stop:false,notice:false};
 const owner={live:()=>live,intentStatus:()=> 'await-manual',intentMessage:action=>new Promise(resolve=>requests.push({action,resolve}))};
 const runtime={start(prefs,options){started.push({prefs,options});return true;},wake(){},stop(){},dispose(){}};
 const bridge=api.create({doc,win,owner,storage:{},modules:{Observer:observer,
   DOM:{pair:()=>({user,assistant,afterUser:true,body:{}}),composer:()=>({unique:true,editor,send,enabledSend:true})},
   Controller:{create:()=>({})},Core:{},Runtime:{create:()=>runtime},
   HUD:{mount:async x=>{callbacks=x;return {update:v=>{view=v},dispose(){}}}},
   Settings:{createStore:()=>({read:async()=>({})}),runSettings:()=>({max:30,prepareDraft:true,rolloverOffer:true})}}});
 const pub=(phase,reason,epoch,changed,restoredEpoch=null)=>bridge.publish({route:'r',document:'d',ready:true,restoredEpoch,state:{phase,reason,epoch,changed,confidence:'observed'}});
 const event={type:'click',isTrusted:true,target:{closest:()=>send}};
 const flush=async()=>{for(let i=0;i<8;i++)await Promise.resolve();};
 await bridge.mount();pub('finished','restored-finished-unverified',1,1,1);
 assert.equal(started.length,0);
 assert.equal(bridge.manualIntentSubmit({...event,isTrusted:false}),false);
 assert.equal(bridge.manualIntentSubmit(event),true);
 assert.equal(requests[0].action,'read');
 requests[0].resolve({ok:true,intent:'await-manual'});await flush();
 assert.equal(started.length,0,'no new epoch');
 assert.equal(bridge.manualIntentSubmit(event),true);
 user='u2';pub('submitted','user-submit-intent',2,2);
 requests[1].resolve({ok:true,intent:'await-manual'});await flush();
 assert.equal(started.length,1);
 assert.equal(started[0].prefs.prepareDraft,false);
 assert.equal(started[0].prefs.rolloverOffer,false);
 assert.equal(started[0].options.manualBaseline.evidence.epoch,1);
 pub('finished','fresh-assistant-terminal-action',2,3);
 assert.equal(bridge.manualIntentSubmit(event),true);
 pub('submitted','user-submit-intent',3,4);
 bridge.pause(true);requests[2].resolve({ok:true,intent:'await-manual'});await flush();
 assert.equal(started.length,1,'global pause invalidates pending read');
 bridge.dispose();
});


test('new chat saves intent only after trusted assignment and registration',async()=>{
 const oldColor=globalThis.ChatSignalsColor,oldNav=globalThis.ChatSignalsRolloverNavigation,oldEvidence=globalThis.ChatSignalsRolloverEvidence;
 globalThis.ChatSignalsColor={identity:url=>url.includes('/c/')?{key:url}:null};
 globalThis.ChatSignalsRolloverNavigation={};
 globalThis.ChatSignalsRolloverEvidence={scopeFromURL:()=>({kind:'chat',scope:null}),create:()=>({clear(){}})};
 try{
   for(const scenario of ['registered','unavailable','stop','pause','navigate']){
     let handlers,view,registration='pending',starts=0,requests=[],live=null,user=null,serial=0;
     const editor={},send={},main={querySelector:()=>null};
     const doc={getElementById:id=>id==='chat-signals-automation-hud'?{}:null};
     const win={location:{href:'https://chatgpt.com/'},navigator:{locks:{}},
       setTimeout:()=>++serial,clearTimeout(){},addEventListener(){},removeEventListener(){}};
     const owner={live:()=>live,intentStatus:()=> 'unavailable',intentRegistration:()=>registration,
       intentMessage:action=>{requests.push(action);return Promise.resolve({ok:true,intent:'await-manual'});}};
     const Runtime={create:({update})=>({start(prefs,options){starts++;assert.equal(options.firstSubmission,true);assert.equal(options.verifyFirst({evidence:{user}}),true);update({phase:'active',count:0,max:prefs.max});options.onArmed?.();return true;},stop(reason){update({phase:'stopped',reason});},wake(){},dispose(){}})};
     const bridge=api.create({doc,win,owner,storage:{},modules:{Observer:observer,DOM:{
       mainScope:()=>main,composer:()=>({unique:true,editor,send,enabledSend:true}),
       pair:()=>({user,assistant:null,afterUser:false,body:null}),firstUser:()=>user},
       Controller:{create:()=>({})},Core:{},Runtime,HUD:{mount:async x=>{handlers=x;return {update:v=>{view=v},dispose(){}}}},
       Settings:{createStore:()=>({})}}});
     await bridge.mount();
     assert.equal(handlers.onStart({max:30}),true,scenario+' Start');
     assert.equal(requests.length,0,'no landing persistence');
     assert.equal(bridge.newChatSubmit({type:'click',isTrusted:false,target:{closest:()=>send}}),false);
     assert.equal(bridge.newChatSubmit({type:'click',isTrusted:true,target:{closest:()=>send}}),true);
     win.location.href='https://chatgpt.com/c/synthetic-assigned';
     assert.equal(bridge.routeChanged(win.location.href),true);
     live={route:win.location.href,document:'synthetic-doc',leaseKey:'synthetic-lock',main,stop:false,notice:false};
     user='u1';
     const pub=changed=>bridge.publish({route:live.route,document:live.document,ready:true,state:{phase:'submitted',reason:'user-submit-intent',epoch:1,changed,confidence:'observed'}});
     pub(1);
     assert.equal(view.newChatCheck,'registration');
     assert.equal(starts,0);assert.equal(requests.length,0);
     if(scenario==='stop')handlers.onStop();
     if(scenario==='pause')bridge.pause(true);
     if(scenario==='navigate'){win.location.href='https://chatgpt.com/c/synthetic-other';bridge.routeChanged(win.location.href);}
     registration=scenario==='unavailable'?'unavailable':'registered';
     pub(2);await Promise.resolve();await Promise.resolve();
     assert.equal(starts,['registered','unavailable'].includes(scenario)?1:0,scenario);
     assert.equal(requests.filter(x=>x==='arm').length,scenario==='registered'?1:0,scenario+' arm count');
     if(scenario==='registered')assert.equal(view.intentStatus,'await-manual');
     bridge.dispose();
   }
 }finally{globalThis.ChatSignalsColor=oldColor;globalThis.ChatSignalsRolloverNavigation=oldNav;globalThis.ChatSignalsRolloverEvidence=oldEvidence;}
});


test('first-turn uncertainty preserves the narrow assignment gates and times out without arming',async()=>{
 const oldColor=globalThis.ChatSignalsColor,oldNav=globalThis.ChatSignalsRolloverNavigation,oldEvidence=globalThis.ChatSignalsRolloverEvidence;
 globalThis.ChatSignalsColor={identity:url=>url.includes('/c/')?{key:url}:null};
 globalThis.ChatSignalsRolloverNavigation={};
 globalThis.ChatSignalsRolloverEvidence={scopeFromURL:url=>url.includes('synthetic-foreign')?{kind:'project',scope:'other'}:{kind:'chat',scope:null},create:()=>({clear(){}})};
 try{
   for(const scenario of ['unseen','foreign-scope','live-snapshot','notice','historical','epoch','user-identity','first-user-missing','first-user-unresolved','first-user-ambiguous','first-user-role-budget','first-user-explicit-conflict','first-user-separate-turns','first-user-mismatch','phase','registration']){
     let handlers,view,starts=0,writes=0,live=null,serial=0;
     const timers=new Map(),editor={},send={},main={querySelector:()=>null};
     const doc={getElementById:id=>id==='chat-signals-automation-hud'?{}:null};
     const win={location:{href:'https://chatgpt.com/'},navigator:{locks:{}},addEventListener(){},removeEventListener(){},
       setTimeout(fn,delay){timers.set(++serial,{fn,delay});return serial;},clearTimeout(id){timers.delete(id);}};
     const owner={live:()=>live,intentStatus:()=> 'unavailable',intentRegistration:()=>scenario==='registration'?'pending':'registered',
       intentMessage:()=>{writes++;return Promise.resolve({ok:true,intent:'await-manual'});}};
     const bridge=api.create({doc,win,owner,storage:{},modules:{Observer:observer,
       DOM:{mainScope:()=>main,composer:()=>({unique:true,editor,send,enabledSend:true}),
         pair:()=>({user:scenario==='user-identity'?null:'u1',assistant:null,afterUser:false,body:null}),
         firstUserEvidence:()=>scenario.startsWith('first-user-')&&scenario!=='first-user-mismatch'?{kind:['first-user-role-budget','first-user-explicit-conflict','first-user-same-turn-conflict','first-user-separate-turns'].includes(scenario)?'ambiguous':scenario.slice('first-user-'.length),id:null,detail:scenario.slice('first-user-'.length)}:{kind:'unique',id:scenario==='first-user-mismatch'?'u-other':'u1'}},
       Controller:{create:()=>({})},Core:{},
       Runtime:{create:()=>({start(){starts++;return true;},stop(){},wake(){},dispose(){}})},
       HUD:{mount:async x=>{handlers=x;return {update:v=>{view=v},dispose(){}}}},
       Settings:{createStore:()=>({})}}});
     await bridge.mount();assert.equal(handlers.onStart({max:30}),true,scenario);
     if(scenario!=='unseen')assert.equal(bridge.newChatSubmit({type:'click',isTrusted:true,target:{closest:()=>send}}),true);
     win.location.href='https://chatgpt.com/c/'+(scenario==='foreign-scope'?'synthetic-foreign':'synthetic-assigned');
     const assigned=bridge.routeChanged(win.location.href);
     if(['unseen','foreign-scope'].includes(scenario)){
       assert.equal(assigned,false,scenario);
       assert.equal(view.reason,scenario==='unseen'?'new-chat-submit-unseen':'new-chat-scope-mismatch');
     }else{
       assert.equal(assigned,true,scenario);
       const route=win.location.href,document='synthetic-document';
       if(scenario!=='live-snapshot')live={route,document,leaseKey:'synthetic-lock',main,stop:false,notice:scenario==='notice'};
       const epoch=scenario==='epoch'?2:1;
       bridge.publish({route,document,ready:true,restoredEpoch:scenario==='historical'?epoch:null,
         state:{phase:scenario==='phase'?'idle':'submitted',reason:'user-submit-intent',epoch,changed:1,confidence:'observed'}});
       if(scenario==='first-user-mismatch'||scenario==='phase'){
         assert.equal(view.reason,scenario==='phase'?'new-chat-phase':'new-chat-first-user');
       }else{
         assert.equal(view.newChatCheck,scenario,scenario+' diagnostic');
         assert.equal(view.phase,'armed');
         const deadline=[...timers.entries()].find(([,timer])=>timer.delay===30000);
         assert.ok(deadline,scenario+' bounded deadline exists');
         timers.delete(deadline[0]);deadline[1].fn();
         assert.equal(view.reason,'new-chat-evidence-timeout');
         assert.equal(view.newChatCheck,scenario,'preserve last predicate');
       }
     }
     assert.equal(starts,0,scenario+' no runtime start');
     assert.equal(writes,0,scenario+' no intent persistence');
     assert.equal(timers.size,0,scenario+' no remaining startup timer');
     bridge.dispose();
   }
 }finally{globalThis.ChatSignalsColor=oldColor;globalThis.ChatSignalsRolloverNavigation=oldNav;globalThis.ChatSignalsRolloverEvidence=oldEvidence;}
});


test('explicit Start saves intent only after confirmed arming and rejects late callbacks',async()=>{
 const old=globalThis.ChatSignalsColor;globalThis.ChatSignalsColor={identity:()=>({key:'synthetic'})};
 try{
   for(const scenario of ['denied','confirmed','stop','pause','route','dispose']){
     let handlers,view,confirm,requests=[];
     const doc={getElementById:id=>id==='chat-signals-automation-hud'?{}:null};
     const win={location:{href:'https://chatgpt.com/c/synthetic'},navigator:{locks:{}},addEventListener(){},removeEventListener(){}};
     const bridge=api.create({doc,win,storage:{},owner:{live:()=>null,intentStatus:()=> 'disarmed',intentMessage:action=>{requests.push(action);return Promise.resolve({ok:true,intent:action==='arm'?'await-manual':'disarmed'});}},modules:{Observer:observer,DOM:{},Controller:{create:()=>({})},Core:{},Settings:{createStore:()=>({})},Runtime:{create:({update})=>({start(prefs,options){confirm=options.onArmed;update({phase:'acquiring'});if(scenario==='denied')update({phase:'stopped',reason:'lease-unavailable'});return true;},stop(){update({phase:'stopped'});},wake(){},dispose(){}})},HUD:{mount:async x=>{handlers=x;return {update:v=>{view=v},dispose(){}}}}}});
     await bridge.mount();handlers.onStart({max:30});assert.equal(requests.length,0,scenario+' no premature save');
     if(scenario==='stop')handlers.onStop();
     if(scenario==='pause')bridge.pause(true);
     if(scenario==='route')bridge.routeChanged('https://chatgpt.com/c/synthetic-other');
     if(scenario==='dispose')bridge.dispose();
     if(scenario!=='denied')confirm();
     assert.equal(requests.filter(x=>x==='arm').length,scenario==='confirmed'?1:0,scenario+' arm writes');
     bridge.dispose();
   }
 }finally{globalThis.ChatSignalsColor=old;}
});


test('same-turn ambiguity observes only independently witnessed first completion without continuation authority',async()=>{
 const oldColor=globalThis.ChatSignalsColor,oldNav=globalThis.ChatSignalsRolloverNavigation,oldEvidence=globalThis.ChatSignalsRolloverEvidence;
 globalThis.ChatSignalsColor={identity:url=>url.includes('/c/')?{key:url}:null};globalThis.ChatSignalsRolloverNavigation={};
 globalThis.ChatSignalsRolloverEvidence={scopeFromURL:()=>({kind:'chat',scope:null}),create:()=>({clear(){}})};
 try{
  for(const scenario of ['complete','body-unavailable','hydrated','hydrated-mismatch','hydrated-no-body','hydrated-registration-pending','wrong-witness','new-epoch','historical','notice','stop','site-stop','site-retry','navigate','timeout']){
   let handlers,view,live=null,serial=0,starts=0,writes=0,parses=0,resamples=0,metadata=[],body=scenario==='body-unavailable'?null:{},hydrated=false,user='u1',registration='registered';
   const timers=new Map(),listeners=new Map(),editor={},send={},main={querySelector:()=>null};
   const doc={getElementById:id=>id==='chat-signals-automation-hud'?{}:null};
   const win={location:{href:'https://chatgpt.com/'},navigator:{locks:{}},addEventListener:(name,fn)=>listeners.set(name,fn),removeEventListener:name=>listeners.delete(name),
    setTimeout(fn,delay){timers.set(++serial,{fn,delay});return serial;},clearTimeout(id){timers.delete(id);}};
   const owner={live:()=>live,intentStatus:()=> 'disarmed',intentRegistration:()=> registration,metadata:v=>metadata.push(v),resample:()=>resamples++,intentMessage:action=>{if(action==='arm')writes++;return Promise.resolve({ok:true,intent:'disarmed'});}};
   const bridge=api.create({doc,win,owner,storage:{},modules:{Observer:observer,
    DOM:{mainScope:()=>main,composer:()=>({unique:true,editor,send,enabledSend:true}),pair:()=>({user,assistant:'a1',afterUser:true,body}),firstUserEvidence:()=>hydrated?{kind:'unique',id:scenario==='hydrated-mismatch'?'other':user}:{kind:'ambiguous',id:null,detail:'same-turn-conflict'},classifyBlocks(){parses++;throw Error('unexpected parse');}},Controller:{create:()=>({})},Core:{},
    Runtime:{create:()=>({start(prefs,options){starts++;assert.equal(options.completedFirst,true);assert.equal(options.firstSubmission,true);assert.equal(options.verifyFirst({evidence:{user}}),true);options.onArmed?.();return true;},stop(){},wake(){},dispose(){},manual(){}})},HUD:{mount:async x=>{handlers=x;return {update:v=>view=v,dispose(){}}}},Settings:{createStore:()=>({})}}});
   await bridge.mount();assert.equal(handlers.onStart({max:30}),true);
   assert.equal(bridge.newChatSubmit({type:'click',isTrusted:true,target:{closest:()=>send}}),true);
   win.location.href='https://chatgpt.com/c/synthetic-review';assert.equal(bridge.routeChanged(win.location.href),true);
   const route=win.location.href,document='synthetic-document';live={route,document,leaseKey:'synthetic-lock',main,assistantToken:11,actionToken:22,stop:true,notice:false};
   const pub=(phase,epoch,changed,observed=null,restoredEpoch=null)=>bridge.publish({route,document,ready:true,restoredEpoch,state:{phase,reason:phase==='finished'?'fresh-assistant-terminal-action':'stop-visible',epoch,changed,confidence:phase==='finished'?'inferred':'observed'}},observed);
   pub('generating',1,1);
   assert.equal(view.newChatReviewOnly,true,scenario+' local observation');assert.equal(metadata.at(-1).phase,'idle','no dashboard lease');
   assert.equal(timers.size,1,'only bounded deadline; no poll');assert.equal([...timers.values()][0].delay,3600000);
   if(scenario==='stop')handlers.onStop();
   else if(['site-stop','site-retry'].includes(scenario)){
    listeners.get('click')({type:'click',isTrusted:true,composedPath:()=>[],target:{closest:selector=>selector.includes(scenario==='site-stop'?'stop-button':'retry-button')?{}:null}});
    assert.equal(view.reason,'manual-interference');assert.equal(timers.size,0,'site cancellation clears provisional deadline');
   }
   else if(scenario==='navigate'){win.location.href='https://chatgpt.com/c/synthetic-other';bridge.routeChanged(win.location.href);}
   else if(scenario==='timeout'){const [id,timer]=[...timers.entries()][0];timers.delete(id);timer.fn();assert.equal(view.reason,'first-reply-review-timeout');}
   else{
    live.stop=false;
    if(scenario.startsWith('hydrated')){hydrated=true;user='server-user';}
    if(scenario==='hydrated-no-body')body=null;
    if(scenario==='hydrated-registration-pending')registration='pending';
    if(scenario==='notice')live.notice=true;
    const observed={assistantToken:11,actionToken:scenario==='wrong-witness'?99:22};
    pub('finished',scenario==='new-epoch'?2:1,2,observed,scenario==='historical'?1:null);
    if(['complete','body-unavailable','hydrated-mismatch','hydrated-no-body','hydrated-registration-pending'].includes(scenario))assert.equal(view.reason,'first-reply-review-complete');
    else if(scenario==='hydrated')assert.equal(starts,1,'resolved only at terminal');
    else if(scenario==='wrong-witness')assert.equal(view.newChatReviewOnly,true,'unverified completion not certified');
    else assert.equal(view.reason,'first-reply-review-interrupted');
   }
   assert.equal(starts,scenario==='hydrated'?1:0,'only proven completed first turn starts runtime');assert.equal(writes,scenario==='hydrated'?1:0,'only proven completed first turn saves intent');assert.equal(parses,0,'no marker parse');assert.equal(resamples,0,'no probe after transition');
   bridge.dispose();assert.equal(timers.size,0,'deadline cleared');
  }
 }finally{globalThis.ChatSignalsColor=oldColor;globalThis.ChatSignalsRolloverNavigation=oldNav;globalThis.ChatSignalsRolloverEvidence=oldEvidence;}
});


test('diagnostics are explicit, bounded, export stops recording and never expose route or arbitrary state',async()=>{
 const old=globalThis.ChatSignalsColor;globalThis.ChatSignalsColor={identity:()=>null};
 try{
   let handlers,metadata=[],view;
   const doc={getElementById:id=>id==='chat-signals-automation-hud'?{}:null};
   const win={location:{href:'https://chatgpt.com/'},navigator:{locks:{}},addEventListener(){},removeEventListener(){}};
   const bridge=api.create({doc,win,storage:{},owner:{live:()=>null,metadata:v=>metadata.push(v),intentStatus:()=> 'disarmed'},
     modules:{Observer:observer,DOM:{},Controller:{create:()=>({})},Core:{},Runtime:{create:()=>({wake(){},stop(){},dispose(){}})},Settings:{createStore:()=>({})},HUD:{mount:async x=>{handlers=x;return {update:v=>view=v,dispose(){}}}}}});
   await bridge.mount();
   assert.equal(handlers.onExportDiagnostics(),null,'no capture before consent');
   assert.equal(handlers.onBeginDiagnostics(),true);
   for(let i=0;i<150;i++)bridge.publish({route:'private-route',document:'private-document',ready:true,state:{phase:i%2?'generating':'submitted',reason:'private-reason',epoch:1,changed:i,confidence:'observed'}});
   const raw=handlers.onExportDiagnostics(),r=JSON.parse(raw);
   assert.equal(r.schema,'chat-signals-first-turn-diagnostics/v1');
   assert.equal(r.events.length,96);assert.ok(r.dropped>0);
   assert.equal(r.events[0].sequence,1,'first event preserved');
   assert.ok(r.events.at(-1).sequence>96,'last event preserved');
   assert.ok(!raw.includes('private-'),'no raw state or route');
   bridge.publish({route:'different-private-route',document:'private-document',ready:true,state:{phase:'finished',reason:'private-reason',epoch:1,changed:151,confidence:'inferred'}});
   assert.equal(handlers.onExportDiagnostics(),raw,'export stops recording');
   assert.equal(handlers.onBeginDiagnostics(),true);
   assert.equal(JSON.parse(handlers.onExportDiagnostics()).events.length,1,'explicit restart discards old report');
   bridge.dispose();assert.equal(handlers.onExportDiagnostics(),null);
 }finally{globalThis.ChatSignalsColor=old;}
});
