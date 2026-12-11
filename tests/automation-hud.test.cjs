const test=require('node:test');
const assert=require('node:assert/strict');
const settings=require('../src/automation-settings.js');
const hud=require('../src/automation-hud.js');
async function suite(settings,hud,assert){
  let count=0;
  const eq=(a,b,label)=>{assert(a,b,label);count++};
  const data={},writes=[];
  const store=settings.createStore({async get(keys){return Object.fromEntries(keys.filter(k=>k in data).map(k=>[k,data[k]]));},async set(values){writes.push(values);Object.assign(data,values);}});
  const initial=await store.read();
  eq(initial.rolloverOffer,false,'handoff disabled by default');
  eq(initial.messageJump,false,'jump disabled by default');
  eq(initial.stickyCopy,false,'copy disabled by default');
  eq(initial.textAttachment,false,'attachment disabled by default');
  eq(settings.normalize({textAttachment:true}).textAttachment,true,'independent attachment preference');
  eq(settings.normalize({textAttachment:'true'}).textAttachment,false,'reject nonboolean attachment preference');
  eq(settings.normalize({stickyCopy:true}).stickyCopy,true,'independent copy preference');
  eq(settings.normalize({stickyCopy:'true'}).stickyCopy,false,'reject nonboolean copy preference');
  eq(settings.normalize({messageJump:true}).messageJump,true,'independent jump preference');
  eq(settings.normalize({messageJump:'true'}).messageJump,false,'reject nonboolean jump preference');
  eq(settings.runSettings({rolloverOffer:true}).rolloverOffer,true,'explicit handoff preference');
  eq(settings.runSettings({rolloverOffer:'true'}).rolloverOffer,false,'invalid preference rejected');
  eq(initial.max,30,'max default');eq(initial.delay,3,'delay default');eq(initial.waitMinutes,3,'wait default');
  eq(Object.keys(settings.events).length,15,'event parity');
  eq(initial['desktop.iteration'],false,'iteration silent');
  eq(initial['sound.ALL_DONE'],true,'done sound');
  eq(initial['sound.WAITING'],false,'wait sound');
  for(const [key,value] of [['max',0],['max',101],['delay',1.5],['waitMinutes','5'],['desktop.WAITING',1],['unknown',true],['__proto__',true]])
    eq(settings.valid(key,value),false,'reject '+key);
  for(const [key,value] of [['max',1],['max',100],['delay',60],['waitMinutes',1],['sound.WAITING',true]])
    eq(settings.valid(key,value),true,'accept '+key);
  await store.write('max',2);await store.write('sound.WAITING',true);
  eq(Object.keys(writes[0]).length,1,'one key per write');
  eq(Object.keys(writes[1]).length,1,'independent preference');
  const next=await store.read();eq(next.max,2,'saved');eq(next['sound.WAITING'],true,'second saved');
  eq(initial.max,30,'previous snapshot unchanged');
  const run=settings.runSettings(next);
  eq(run.alerts.WAITING[1],true,'run sound');
  eq(Object.isFrozen(run.alerts.WAITING),true,'immutable alerts');
  eq(Object.isFrozen(run),true,'immutable run');
  let rejected=false;try{await store.write('max',101);}catch{rejected=true;}eq(rejected,true,'bad write rejected');
  eq(writes.length,2,'no invalid writes');
  data['chatSignalsAutomationV1.max']='bad';eq((await store.read()).max,30,'bad stored value defaults');
  eq(hud.presentation({phase:'unavailable'},false).canStart,false,'not wired');
  eq(hud.presentation({phase:'idle'},false).canStart,true,'idle');
  eq(hud.presentation({phase:'active'},false).canStop,true,'running stop');
  eq(hud.presentation({phase:'active'},false).canStart,false,'running start disabled');
  eq(hud.presentation({phase:'idle'},true).canStart,false,'legacy conflict');
  eq(hud.presentation({phase:'active'},true).canStop,true,'conflict still permits stop');
  eq(hud.presentation({phase:'waiting',seconds:86400,source:'agent',count:2,max:30},false).detail,'Waiting for dependency — 24:00:00 (agent) — 2/30 manual follow-ups','wait display');
  eq(hud.presentation({phase:'waiting',seconds:61,source:'default'},false).detail,'Waiting for dependency — 1:01 (default)','fallback display');
  eq(hud.presentation({phase:'waiting',seconds:-1},false).detail,'Waiting for dependency','invalid duration');
  eq(hud.presentation({phase:'stopped',reason:'QA_REQUIRED'},false).detail,'Automation stopped: QA required','terminal reason');
  eq(hud.presentation({phase:'stopped',reason:'CONTEXT_LIMIT',handoff:true},false).detail,'Automation stopped: Context handoff required — handoff available','opt-in handoff presentation');
  eq(hud.presentation({phase:'unexpected'},false).canStart,false,'unknown phase fail closed');
  for(const [reason,label] of [['send-uncertain','Submission uncertain'],['insertion-failed','Draft insertion failed'],['observer-interrupted','Connection interrupted'],['observer-failed','Response failed'],['composer-unsafe','Composer changed'],['lease-unavailable','Conversation already locked'],['manual-interference','Manual interaction detected'],['budget-exhausted','Iteration budget reached']]){
    const v=hud.presentation({phase:'stopped',reason},false);
    eq(v.detail,'Automation stopped: '+label,reason+' diagnosis');
    eq(v.guidance.length>0,true,reason+' guidance');
    eq(v.canStop,false,reason+' stopped');
  }
  eq(hud.presentation({phase:'stopped',reason:'send-uncertain'},false).guidance.includes('No automatic retry'),true,'no blind retry guidance');
  eq(hud.presentation({phase:'stopped',reason:'observer-limit',handoff:true},false).detail,'Automation stopped: Conversation length limit — handoff available','length offer preserved');
  eq(hud.presentation({phase:'stopped',reason:'private exception content'},false).detail,'Automation stopped','no arbitrary text');
  eq(hud.presentation({phase:'stopped',reason:'private exception content'},false).guidance.includes('private'),false,'fixed fallback only');
  eq(hud.presentation({phase:'stopped',reason:'send-uncertain'},true).guidance,'','legacy conflict overrides diagnostics');
  eq(hud.presentation({phase:'active'},false).guidance,'','no active guidance');
  eq(hud.presentation({phase:'armed',newChat:true,newChatAssigned:true,newChatCheck:'user-identity'},false).detail,'Armed — verifying first user turn — Current user identity not resolved','specific first-turn predicate');
  eq(hud.presentation({phase:'stopped',reason:'new-chat-evidence-timeout',newChatCheck:'epoch'},false).detail,'Automation stopped: First reply ownership could not be verified — First response epoch not established','preserve timeout predicate');
  eq(hud.presentation({phase:'armed',newChat:true,newChatAssigned:true,newChatCheck:'private content'},false).detail,'Armed — verifying first user turn','fixed diagnostics only');
  return count;
}
test('native HUD preferences and presentation',async()=>{assert.ok(await suite(settings,hud,assert.equal)>=40);});

test('reasoning advice is allowlisted and shown only in unblocked Ready',()=>{
 for(const [level,label] of [['MEDIUM','Recommended reasoning: Medium'],['HIGH','Recommended reasoning: High'],['KEEP','Keep current reasoning']]){
   assert.equal(hud.presentation({phase:'ready',reasoning:level},false).detail.endsWith(label),true);
   assert.equal(hud.presentation({phase:'active',reasoning:level},false).detail.includes(label),false);
   assert.equal(hud.presentation({phase:'ready',reasoning:level},true).detail.includes(label),false);
 }
 assert.equal(hud.presentation({phase:'ready',reasoning:'unknown'},false).detail,'Ready — review draft and send manually');
});

test('native selection verification is advisory and never assumes an unknown effort',()=>{
 const show=(reasoning,selectedReasoning,phase='ready',blocked=false)=>hud.presentation({phase,reasoning,selectedReasoning},blocked).detail;
 assert.equal(show('MEDIUM','MEDIUM').endsWith('Selection matches'),true);
 assert.equal(show('HIGH','MEDIUM').endsWith('Currently Medium; select manually'),true);
 assert.equal(show('MEDIUM','HIGH').endsWith('Currently High; select manually'),true);
 assert.equal(show('HIGH',null).endsWith('Current effort not verified; check manually'),true);
 assert.equal(show('HIGH','unexpected').endsWith('Current effort not verified; check manually'),true);
 assert.equal(show('KEEP','HIGH').endsWith('Keep current reasoning'),true);
 assert.equal(show('HIGH','HIGH','active').includes('Selection matches'),false);
 assert.equal(show('HIGH','HIGH','ready',true).includes('Selection matches'),false);
});

test('persisted intent is advisory and remains explicitly clearable',()=>{
 const view=(intentStatus,phase='idle',blocked=false)=>hud.presentation({phase,intentStatus},blocked);
 assert.equal(view('await-manual').canStart,true);
 assert.equal(view('await-manual').canStop,true);
 assert.equal(view('await-manual').active,false);
 assert.equal(view('await-manual').detail.includes('send a fresh manual turn for reminders, or Start'),true);
 assert.equal(view('suspended').canStart,false);
 assert.equal(view('suspended').canStop,true);
 assert.equal(view('saving').canStop,true);
 assert.equal(view('clearing').canStart,false);
 assert.equal(view('unavailable','stopped').canStop,true);
 assert.equal(view('await-manual','idle',true).canStart,false);
});


test('compact HUD keeps current status and Stop available without changing runtime',async()=>{
 // A minimal shadow-DOM fixture: only extension-owned UI calls are modeled.
 class Node{
   constructor(tag){this.tag=tag;this.children=[];this.attrs={};this.events={};this.hidden=false;this.disabled=false;this.textContent='';this.style={};this.capture=null;}
   append(...nodes){this.children.push(...nodes);}
   setAttribute(k,v){this.attrs[k]=v;}
   removeAttribute(k){delete this.attrs[k];}
   addEventListener(k,fn){this.events[k]=fn;}
   remove(){this.removed=true;}
   attachShadow(){return this.shadow=new Node('shadow');}
   getBoundingClientRect(){const preview=this.shadow&&walk(this.shadow,n=>n.id==='checkpoint-preview');return {left:parseFloat(this.style.left)||0,top:parseFloat(this.style.top)||0,width:330,height:preview&&!preview.hidden?420:220};}
   setPointerCapture(id){this.capture=id;}
   hasPointerCapture(id){return this.capture===id;}
   releasePointerCapture(id){if(this.capture===id)this.capture=null;}
   focus(){this.focused=true;}
 }
 const body=new Node('body'),listeners={},win={innerWidth:1000,innerHeight:700,addEventListener(k,fn){listeners[k]=fn;},removeEventListener(k,fn){if(listeners[k]===fn)delete listeners[k];}};
 const walk=(node,predicate)=>predicate(node)?node:node.children.map(x=>walk(x,predicate)).find(Boolean);
 const doc={body,defaultView:win,createElement:tag=>new Node(tag),getElementById:id=>walk(body,n=>n.id===id&&!n.removed)||null,querySelector:()=>null};
 let starts=0,stops=0,writes=0;
 const store={read:async()=>settings.normalize(),write:async()=>{writes++;}};
 const instance=await hud.mount({document:doc,store,onStart:()=>{starts++;},onStop:()=>{stops++;},onPrepareCheckpoint:value=>value?'Synthetic preview '+value:null,onOpenDestination:async()=> 'unavailable'});
 assert.ok(instance);
 const host=body.children[0],shadow=host.shadow;
 const button=label=>walk(shadow,n=>n.tag==='button'&&n.textContent===label);
 const details=walk(shadow,n=>n.id==='hud-details'),status=walk(shadow,n=>n.id==='status');
 const compact=button('−'),stop=button('Stop'),start=button('Start');
 instance.update({phase:'active',count:1,max:30});
 assert.equal(stop.disabled,false);
 compact.events.click({isTrusted:false});assert.equal(details.hidden,false);
 compact.events.click({isTrusted:true});assert.equal(details.hidden,true);
 assert.equal(compact.attrs['aria-expanded'],'false');
 assert.equal(button('×').hidden,true,'compact view omits dismiss control');
 assert.equal(compact.attrs['aria-label'],'Expand Chat Signals');
 assert.equal(stop.hidden,false);assert.equal(stop.disabled,false);
 assert.equal(start.disabled,true);
 instance.update({phase:'waiting',seconds:42,source:'agent'});
 assert.equal(status.textContent.includes('0:42'),true);
 assert.equal(details.hidden,true,'runtime update does not expand');
 stop.events.click({isTrusted:true});assert.equal(stops,1);
 compact.events.click({isTrusted:true});assert.equal(details.hidden,false);
 assert.equal(compact.attrs['aria-expanded'],'true');
 assert.equal(starts,0);assert.equal(writes,0,'layout is document-local');
 assert.equal(await hud.mount({document:doc,store}),null,'no duplicate HUD');
 const move=button('↔'),reset=button('Reset HUD position');
 const initial=host.style.left;assert.equal(initial,'658px');assert.equal(host.style.top,'384px');
 const event=(extra={})=>({isTrusted:true,isPrimary:true,button:0,pointerId:1,clientX:700,clientY:400,preventDefault(){},...extra});
 move.events.pointerdown(event({isTrusted:false}));assert.equal(move.capture,null);
 move.events.pointerdown(event());assert.equal(move.capture,1);
 move.events.pointermove(event({pointerId:2,clientX:10,clientY:10}));assert.equal(host.style.left,initial);
 move.events.pointermove(event({clientX:-1000,clientY:-1000}));assert.equal(host.style.left,'8px');assert.equal(host.style.top,'8px');
 move.events.pointermove(event({clientX:5000,clientY:5000}));assert.equal(host.style.left,'662px');assert.equal(host.style.top,'472px');
 move.events.pointercancel(event());assert.equal(move.capture,null);
 move.events.pointermove(event({clientX:1,clientY:1}));assert.equal(host.style.left,'662px');
 reset.events.click({isTrusted:false});assert.equal(host.style.left,'662px');
 reset.events.click({isTrusted:true});assert.equal(host.style.left,initial);
 const title=walk(shadow,n=>n.tag==='strong');
 title.events.pointerdown(event());assert.equal(title.capture,1);
 title.events.pointermove(event({clientX:600,clientY:300}));assert.equal(host.style.left,'558px');assert.equal(host.style.top,'284px');
 title.events.pointerup(event());assert.equal(title.capture,null);
 reset.events.click({isTrusted:true});
 let prevented=0;const key=(key,extra={})=>({isTrusted:true,type:'keydown',key,composedPath:()=>[host],stopImmediatePropagation(){},preventDefault(){prevented++;},...extra});
 shadow.activeElement=stop;listeners.keydown(key('ArrowLeft'));assert.equal(host.style.left,initial);assert.equal(prevented,0);
 shadow.activeElement=move;listeners.keydown(key('ArrowLeft'));assert.equal(host.style.left,'642px');assert.equal(prevented,1);
 listeners.keydown(key('ArrowUp',{shiftKey:true}));assert.equal(host.style.top,'336px');
 listeners.keydown(key('Home'));assert.equal(host.style.left,initial);assert.equal(host.style.top,'384px');
 win.innerWidth=400;win.innerHeight=300;listeners.resize();assert.equal(host.style.left,'58px');assert.equal(host.style.top,'8px');
 assert.equal(starts,0);assert.equal(stops,1);assert.equal(writes,0,'movement cannot change run or storage');
 const dismiss=button('×'),restore=button('Restore HUD'),section=walk(shadow,n=>n.id==='hud-panel');
 assert.equal(dismiss.disabled,true,'active run cannot hide Stop');
 dismiss.events.click({isTrusted:true});assert.equal(section.hidden,false);
 instance.update({phase:'idle',intentStatus:'await-manual'});assert.equal(dismiss.disabled,true,'saved intent cannot hide Stop');
 instance.update({phase:'idle',intentStatus:'disarmed'});assert.equal(dismiss.disabled,false);
 dismiss.events.click({isTrusted:false});assert.equal(section.hidden,false);
 dismiss.events.click({isTrusted:true});assert.equal(section.hidden,true);assert.equal(restore.hidden,false);assert.equal(restore.focused,true);
 assert.equal(host.style.top,'56px','restore has independent bottom-right anchor');
 restore.events.click({isTrusted:false});assert.equal(section.hidden,true);
 restore.events.click({isTrusted:true});assert.equal(section.hidden,false);assert.equal(restore.hidden,true);assert.equal(dismiss.focused,true);
 dismiss.events.click({isTrusted:true});assert.equal(section.hidden,true);
 instance.update({phase:'active'});assert.equal(section.hidden,false,'active state restores Stop');assert.equal(restore.hidden,true);
 assert.equal(stop.disabled,false);
 assert.equal(starts,0);assert.equal(stops,1);assert.equal(writes,0,'dismissal only changes UI');
 win.innerWidth=1000;win.innerHeight=700;listeners.resize();
 instance.update({phase:'stopped',reason:'CONTEXT_LIMIT',handoff:true,remaining:30,intentStatus:'disarmed'});
 const checkpoint=walk(shadow,n=>n.id==='checkpoint-input'),preview=walk(shadow,n=>n.id==='checkpoint-preview'),prepare=button('Prepare resume prompt');
 checkpoint.value='Synthetic checkpoint';
 assert.equal(host.style.top,'384px');
 prepare.events.click({isTrusted:true});
 assert.equal(preview.hidden,false);
 assert.equal(host.style.top,'184px','preview growth immediately reclamps without runtime update');
 checkpoint.events.input({isTrusted:true});
 assert.equal(preview.hidden,true);
 assert.equal(host.style.top,'384px','preview shrink restores default anchor');
 instance.dispose();assert.equal(host.removed,true);assert.equal(listeners.resize,undefined);assert.equal(listeners.keydown,undefined);
});


test('first-reply review status does not claim continuation readiness',()=>{
 const watching=hud.presentation({phase:'armed',newChat:true,newChatAssigned:true,newChatReviewOnly:true,count:0,max:30},false);
 assert.equal(watching.detail,'Watching first reply — read-only; identity ambiguous');assert.equal(watching.canStart,false);assert.equal(watching.canStop,true);
 const complete=hud.presentation({phase:'stopped',reason:'first-reply-review-complete'},false);
 assert.equal(complete.detail,'First reply finished — review manually');assert.equal(complete.canStart,true);assert.equal(complete.active,false);assert.ok(complete.guidance.includes('No marker was acted on'));
});
