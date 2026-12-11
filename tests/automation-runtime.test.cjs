const test=require('node:test');
const assert=require('node:assert/strict');
const runtime=require('../src/automation-runtime.js');
const controller=require('../src/automation-controller.js');
const core=require('../src/automation-core.js');
async function suite(runtime,controller,core,eq){
  let n=0;const check=(a,b,l)=>{eq(a,b,l);n++};
  const route='test-route',document='test-document',leaseKey='chatgpt-auto-continue:synthetic';
  function fixture(opts={}){
    let now=0,id=0,jobs=new Map(),clicks=0,inserts=0,releases=0,legacy=false,enabled=true,attachmentFree=true,notice=false,noticeKind=null,editor={},send={},draft='',view;
    let state={route,document,epoch:1,revision:1,phase:'finished',reason:'restored-finished-unverified',historical:true,freshTerminal:false,seenActivity:false,user:'u1',assistant:'a1',afterUser:true,confidence:'inferred'};
    let marker=opts.marker||'[[CONTINUE]]';
    const emitted=[],offers=[],lengthOffers=[],leaseEvents=[];
    const c=controller.create(core);
    let lockCallback=null;
    const locks={request(key,options,fn){
      check(key,leaseKey,'same lock namespace');check(options.ifAvailable,true,'nonblocking lock');
      if(opts.defer){lockCallback=fn;return new Promise(()=>{});}
      if(opts.rejectBefore)return Promise.reject(Error('synthetic failure'));
      const result=fn(opts.denied?null:{});
      if(opts.rejectAfter)return Promise.reject(Error('Permission denied to access property "then"'));
      if(opts.requireWindowPromise&&!(result instanceof opts.holdPromise))return Promise.reject(Error('Permission denied to access property "then"'));
      return Promise.resolve(result).then(()=>{releases++;});
    }};
    const r=runtime.create({controller:c,locks,holdPromise:opts.holdPromise||Promise,reminderOnly:opts.reminderOnly===true,leaseEvent:v=>leaseEvents.push(v),read:()=>({evidence:state,body:{},stopVisible:state.phase==='generating',notice,noticeKind,leaseKey}),
      blocks:()=>[...(opts.milestone?[{kind:'candidate',text:'[[MILESTONE]]'}]:[]),{kind:'candidate',text:marker}],composer:({expectedEditor})=>({unique:true,empty:draft==='',attachmentFree,manualInterference:false,stopVisible:false,legacyHUD:legacy,
        editor,send,sameEditor:expectedEditor===editor,exactText:draft==='continue',enabledSend:enabled&&draft==='continue'}),
      insert:(e,t)=>{inserts++;draft=opts.insertThrows?'cont':t;if(opts.insertThrows)throw Error('synthetic');return !opts.insertFails},click:()=>{clicks++;if(opts.clickFails)throw Error('synthetic');return !opts.clickReturnsFalse;},
      legacy:()=>legacy,update:v=>{view=v},onContextLimit:(e,v)=>offers.push({e,v}),onLengthLimit:(e,v)=>lengthOffers.push({e,v}),alert:(kind)=>{emitted.push(kind);if(opts.alertFails)throw Error('synthetic alert failure');},clock:()=>now,
      schedule:(fn,ms)=>{jobs.set(++id,{fn,at:now+ms});return id},cancel:i=>jobs.delete(i)});
    function advance(to){
      let limit=200;
      while(limit--){
        const next=[...jobs.entries()].sort((a,b)=>a[1].at-b[1].at)[0];
        if(!next||next[1].at>to)break;
        now=next[1].at;jobs.delete(next[0]);next[1].fn();
      }
      if(limit<=0)throw Error('timer loop');now=to;
    }
    function live(){state={...state,epoch:2,revision:2,phase:'generating',historical:false,seenActivity:true,reason:'stop-visible',confidence:'observed',user:'u2',assistant:'a2'};r.wake();advance(now);}
    function nextManual(){draft='';state={...state,epoch:3,revision:4,user:'u3',assistant:'a3',phase:'generating',freshTerminal:false,confidence:'observed',reason:'stop-visible'};r.manual();r.wake();advance(now);}
    function finish(){state={...state,revision:3,phase:'finished',freshTerminal:true,reason:'fresh-assistant-terminal-action',confidence:'inferred'};r.wake();advance(now);}
    return {r,advance,live,finish,nextManual,emitted,offers,lengthOffers,leaseEvents,baseline:()=>({leaseKey,evidence:{...state}}),limit:()=>{notice=true;noticeKind='limit';state={...state,phase:'limit',revision:3};r.wake();advance(now);},counts:()=>({clicks,inserts,releases,jobs:jobs.size}),view:()=>view,
      draft:()=>draft,edit:value=>{draft=value},attach:()=>{attachmentFree=false},disableSend:()=>{enabled=false},legacy:()=>{legacy=true},notice:()=>{notice=true},replace:()=>{editor={}},changeMarker:()=>{marker='[[WAITING]]'},
      lateLock:()=>lockCallback?.({}),navigate:()=>{state={...state,route:'other'}},setEvidence:patch=>{state={...state,...patch}}};
  }
  const a=fixture();a.r.start({});check(a.view().phase,'armed','armed');a.advance(0);a.r.manual();check(a.r.snapshot().phase,'armed','initial manual allowed');
  a.live();a.finish();a.advance(1000);check(a.r.snapshot().phase,'delay','schedule');a.advance(3999);check(a.counts().inserts,0,'no early insert');
  a.advance(4000);check(a.counts().inserts,1,'one insert');check(a.counts().clicks,0,'no click before confirmation');
  a.advance(4250);check(a.r.snapshot().phase,'ready','unsent draft ready');check(a.counts().clicks,0,'never clicks');check(a.r.snapshot().count,0,'no count for draft');
  a.advance(49250);check(a.r.snapshot().phase,'ready','ready remains armed');check(a.counts().inserts,1,'no duplicate insertion');
  a.nextManual();check(a.r.snapshot().phase,'active','manual turn allowed');check(a.r.snapshot().count,1,'manual turn charged');a.r.stop();await Promise.resolve();check(a.counts().releases,1,'lease released');check(a.counts().jobs,0,'timer cleaned');
  for(const fault of ['manual','legacy','notice','navigate','replace','changeMarker']){
    const b=fixture();b.r.start({});b.live();b.finish();b.advance(4000);
    if(fault==='manual')b.r.manual();else b[fault]();
    b.advance(4250);check(b.counts().clicks,0,fault+' never clicks');check(b.r.snapshot().phase,'stopped',fault+' stops');
  }
  const readonly=fixture();readonly.r.start({prepareDraft:false});readonly.live();readonly.finish();readonly.advance(4000);
  check(readonly.r.snapshot().phase,'ready','read-only ready');check(readonly.counts().inserts,0,'read-only never inserts');check(readonly.counts().clicks,0,'read-only never sends');
  readonly.nextManual();check(readonly.r.snapshot().count,1,'read-only manual turn counted');readonly.r.stop();
  const cancelled=fixture();cancelled.r.start({});cancelled.r.manual({explicitCancel:true});check(cancelled.r.snapshot().phase,'stopped','explicit cancel disarms initial armed state');cancelled.advance(6000);check(cancelled.counts().clicks,0,'no send after explicit cancellation');
  const denied=fixture({denied:true});let armed=0;denied.r.start({},{onArmed:()=>armed++});check(denied.r.snapshot().reason,'lease-unavailable','lock denied');check(armed,0,'denied request cannot save intent');
  const late=fixture({defer:true});late.r.start({},{onArmed:()=>armed++});check(late.view().phase,'acquiring','pending lock');check(armed,0,'pending lock cannot save intent');late.r.stop();late.lateLock();check(late.r.snapshot().phase,'stopped','late acquisition cannot rearm');check(late.counts().jobs,0,'no timer after cancellation');check(armed,0,'cancelled request cannot save intent');
  const confirmed=fixture({defer:true});confirmed.r.start({},{onArmed:()=>armed++});check(armed,0,'not saved while waiting');confirmed.lateLock();check(armed,1,'save only on confirmed lock and arm');confirmed.r.stop();
  const changed=fixture({defer:true});changed.r.start({},{onArmed:()=>armed++});changed.navigate();changed.lateLock();check(armed,1,'changed route cannot save intent');check(changed.r.snapshot().reason,'identity-changed','changed route rejected at acquisition');
  for(const option of ['insertFails','insertThrows']){
    const f=fixture({[option]:true});f.r.start({});f.live();f.finish();f.advance(4000);
    check(f.r.snapshot().reason,'insertion-failed',option+' diagnosis');
    check(f.counts().inserts,1,'one insertion attempt');check(f.counts().clicks,0,'no send on insertion failure');
    check(f.r.snapshot().count,0,'no send charged before click');
    const preserved=f.draft();f.advance(10000);check(f.draft(),preserved,'partial draft preserved');
    check(f.counts().inserts,1,'no automatic reinsertion');check(f.counts().jobs,0,'no remaining timer');
  }
  for(const change of ['draft','attachment']){
    const f=fixture();f.r.start({});f.live();f.finish();f.advance(1000);
    if(change==='draft')f.edit('synthetic human draft');else f.attach();
    f.advance(4000);check(f.r.snapshot().phase,'ready',change+' falls back to reminder-only');check(f.r.snapshot().count,0,'no manual turn charged');
    check(f.counts().inserts,0,'no overwrite');check(f.counts().clicks,0,'no click');
    check(f.draft(),change==='draft'?'synthetic human draft':'','draft preserved');
  }
  for(const change of ['draft','attachment']){
    const f=fixture();f.r.start({});f.live();f.finish();f.advance(4000);
    if(change==='draft')f.edit('synthetic changed draft');else if(change==='attachment')f.attach();else f.disableSend();
    f.advance(4250);check(f.r.snapshot().reason,'composer-unsafe',change+' vetoes confirmed send');
    check(f.counts().clicks,0,'no click');check(f.r.snapshot().count,0,'no send charged');
    check(f.draft(),change==='draft'?'synthetic changed draft':'continue','draft retained');
  }
  const noButton=fixture();noButton.r.start({});noButton.live();noButton.finish();noButton.advance(4000);noButton.disableSend();noButton.advance(4250);
  check(noButton.r.snapshot().phase,'ready','draft needs no enabled Send');check(noButton.counts().clicks,0,'no send effect');
  const afterReady=fixture();afterReady.r.start({rolloverOffer:true});afterReady.live();afterReady.finish();afterReady.advance(4250);
  afterReady.limit();check(afterReady.r.snapshot().reason,'observer-limit','limit stops ready');check(afterReady.r.snapshot().count,0,'draft not charged');check(afterReady.lengthOffers.length,0,'no handoff from ready');
  const milestone=fixture({milestone:true});milestone.r.start({});milestone.live();milestone.finish();milestone.advance(1000);
  check(milestone.emitted.join(','),'milestone,iteration','milestone before continuation alert');
  milestone.advance(3000);check(milestone.emitted.join(','),'milestone,iteration','no countdown alert replay');
  milestone.r.stop();check(milestone.emitted.at(-1),'stopped','manual stop alert');
  const terminal=fixture({milestone:true,marker:'[[ALL_DONE]]'});terminal.r.start({});terminal.live();terminal.finish();terminal.advance(1000);
  check(terminal.emitted.join(','),'milestone,ALL_DONE','milestone before terminal alert');
  terminal.advance(6000);check(terminal.counts().clicks,0,'terminal never sends');check(terminal.emitted.length,2,'no repeated terminal alerts');
  const waiting=fixture({marker:'[[WAITING: 5s]]'});waiting.r.start({});waiting.live();waiting.finish();waiting.advance(1000);
  check(waiting.emitted.join(','),'WAITING','waiting alert');waiting.advance(4000);check(waiting.emitted.length,1,'no waiting alert replay');
  const brokenAlert=fixture({alertFails:true});brokenAlert.r.start({});brokenAlert.live();brokenAlert.finish();brokenAlert.advance(4250);
  check(brokenAlert.r.snapshot().phase,'ready','alert failure isolated from readiness');check(brokenAlert.counts().clicks,0,'no send even after alert failure');
  for(const [marker,enabled,expected] of [['[[CONTEXT_LIMIT]]',true,1],['[[CONTEXT_LIMIT]]',false,0],['[[ALL_DONE]]',true,0],['[[QA_REQUIRED]]',true,0]]){
    const f=fixture({marker});f.r.start({rolloverOffer:enabled});f.live();f.finish();f.advance(1000);
    check(f.offers.length,expected,'context offer '+marker+' '+enabled);check(f.counts().clicks,0,'terminal no send');
    f.advance(3000);check(f.offers.length,expected,'one-shot offer');
  }
  for(const enabled of [true,false]){const f=fixture();f.r.start({rolloverOffer:enabled});f.live();f.limit();check(f.lengthOffers.length,enabled?1:0,'limit hook opt-in');check(f.r.snapshot().reason,'observer-limit','limit always stops');check(f.counts().clicks,0,'no limit send');}
  const noActivity=fixture();noActivity.r.start({rolloverOffer:true});noActivity.limit();check(noActivity.lengthOffers.length,0,'no active epoch');
  const resumed=fixture();const baseline=resumed.baseline();
  check(resumed.r.start({}, {manualBaseline:baseline}),false,'historical baseline cannot resume');
  resumed.live();
  check(resumed.r.start({}, {manualBaseline:baseline}),true,'fresh epoch may resume reminder');
  resumed.finish();resumed.advance(4250);
  check(resumed.r.snapshot().phase,'ready','restored reminder ready');
  check(resumed.counts().inserts,0,'restored intent never inserts');
  check(resumed.counts().clicks,0,'restored intent never submits');
  resumed.r.stop();
  const mismatch=fixture();const old=mismatch.baseline();mismatch.live();mismatch.navigate();
  check(mismatch.r.start({}, {manualBaseline:old}),false,'changed route rejected');
  const lateResume=fixture({defer:true});const before=lateResume.baseline();lateResume.live();
  check(lateResume.r.start({}, {manualBaseline:before}),true,'fresh resume lock pending');
  lateResume.r.stop();lateResume.lateLock();
  check(lateResume.r.snapshot().phase,'stopped','late resume lock cannot rearm');
  check(lateResume.counts().jobs,0,'no resumed timer after stop');
  // Recovered first-turn ownership is rechecked after asynchronous lock grant.
  for(const fault of ['none','identity','terminal','assistant','proof']){
    const f=fixture({defer:true});let ok=true,armed=0;
    f.setEvidence({epoch:1,phase:'finished',historical:false,seenActivity:true,freshTerminal:true,afterUser:true});
    check(f.r.start({}, {firstSubmission:true,completedFirst:true,verifyFirst:()=>ok,onArmed:()=>armed++}),true,'request recovered terminal lock');
    if(fault==='identity')f.setEvidence({user:'other'});
    if(fault==='terminal')f.setEvidence({freshTerminal:false});
    if(fault==='assistant')f.setEvidence({assistant:'other'});
    if(fault==='proof')ok=false;
    f.lateLock();
    check(armed,fault==='none'?1:0,'completed proof after lease '+fault);
    if(fault==='none')check(f.r.snapshot().phase,'settling','valid first reply enters strict settling');
    else check(f.r.snapshot().reason,fault==='proof'?'new-chat-first-user':'new-chat-unsafe','recovery veto '+fault);
    f.r.stop();
    check(f.counts().clicks,0,'no submit');
  }
  // Proof invalidation after acquisition must stop before any draft.
  for(const fault of ['settling','delay','none']){
    const f=fixture({defer:true});let proof=true;
    f.setEvidence({epoch:1,phase:'finished',historical:false,seenActivity:true,freshTerminal:true,afterUser:true,reason:'fresh-assistant-terminal-action'});
    check(f.r.start({}, {firstSubmission:true,completedFirst:true,verifyFirst:()=>proof}),true,'first proof at request');
    f.lateLock();
    if(fault==='settling')proof=false;
    f.advance(1000);
    if(fault==='delay')proof=false;
    f.advance(4250);
    check(f.r.snapshot().phase,fault==='none'?'ready':'stopped','post-acquisition proof '+fault+' '+f.r.snapshot().reason);
    check(f.counts().inserts,fault==='none'?1:0,'no draft on changed proof');
    if(fault==='none'){proof=false;f.live();check(f.r.snapshot().phase,'active','first proof retired after Ready');}
    f.r.stop();check(f.counts().clicks,0,'no submit');
  }
  // Distinguish actual contention (null lock) from a rejected request,
  // including the Firefox privileged-Promise rejection after grant.
  class WindowPromise extends Promise {}
  const native=fixture({holdPromise:WindowPromise,requireWindowPromise:true});
  native.r.start({});await Promise.resolve();
  check(native.r.snapshot().phase,'armed','native lifetime Promise retains lease');
  native.live();native.finish();native.advance(4250);
  check(native.r.snapshot().phase,'ready','native Promise reaches Ready');native.r.stop();
  for(const [fault,reason,stage] of [['rejectBefore','lease-api-error','rejected-before-grant'],['rejectAfter','lease-api-after-grant','rejected-after-grant']]){
    const f=fixture({[fault]:true});f.r.start({});
    await Promise.resolve();await Promise.resolve();
    check(f.r.snapshot().reason,reason,'API failure is not contention');
    check(f.leaseEvents.at(-1).stage,stage,'failure stage');
    check(f.leaseEvents.at(-1).category,fault==='rejectAfter'?'promise-permission':'other','finite failure category');
    check(f.counts().jobs,0,'no stale timer');check(f.counts().inserts,0,'no draft after failed lock');
  }
  const reminder=fixture({reminderOnly:true,milestone:true});
  reminder.r.start({prepareDraft:true,rolloverOffer:true});reminder.live();reminder.finish();reminder.advance(4250);
  check(reminder.r.snapshot().phase,'ready','Firefox reminder reaches ready');
  check(reminder.counts().inserts,0,'extension-private lease cannot insert even if preference enabled');
  check(reminder.counts().clicks,0,'no send');reminder.r.stop();
  const limitReminder=fixture({reminderOnly:true});limitReminder.r.start({rolloverOffer:true});
  limitReminder.live();limitReminder.limit();check(limitReminder.lengthOffers.length,0,'no automatic handoff offer from reminder lease');
  return n;
}
test('runtime lease, timer and effect sequencing',async()=>{assert.ok(await suite(runtime,controller,core,assert.equal)>=40);});
