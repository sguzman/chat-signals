const test=require('node:test');
const assert=require('node:assert/strict');
const runtime=require('../src/automation-runtime.js');
const controller=require('../src/automation-controller.js');
const core=require('../src/automation-core.js');
async function suite(runtime,controller,core,eq){
  let n=0;const check=(a,b,l)=>{eq(a,b,l);n++};
  const route='test-route',document='test-document',leaseKey='chatgpt-auto-continue:synthetic';
  function fixture(opts={}){
    let now=0,id=0,jobs=new Map(),clicks=0,inserts=0,releases=0,legacy=false,enabled=true,notice=false,editor={},send={},draft='',view;
    let state={route,document,epoch:1,revision:1,phase:'finished',reason:'restored-finished-unverified',historical:true,freshTerminal:false,seenActivity:false,user:'u1',assistant:'a1',afterUser:true,confidence:'inferred'};
    let marker='[[CONTINUE]]';
    const c=controller.create(core);
    let lockCallback=null;
    const locks={request(key,options,fn){
      check(key,leaseKey,'same lock namespace');check(options.ifAvailable,true,'nonblocking lock');
      if(opts.defer){lockCallback=fn;return new Promise(()=>{});}
      return Promise.resolve(fn(opts.denied?null:{})).then(()=>{releases++;});
    }};
    const r=runtime.create({controller:c,locks,read:()=>({evidence:state,body:{},stopVisible:state.phase==='generating',notice,leaseKey}),
      blocks:()=>[{kind:'candidate',text:marker}],composer:({expectedEditor})=>({unique:true,empty:draft==='',attachmentFree:true,manualInterference:false,stopVisible:false,legacyHUD:legacy,
        editor,send,sameEditor:expectedEditor===editor,exactText:draft==='continue',enabledSend:enabled&&draft==='continue'}),
      insert:(e,t)=>{inserts++;draft=t;return !opts.insertFails},click:()=>{clicks++;if(opts.clickFails)throw Error('synthetic');return true;},
      legacy:()=>legacy,update:v=>{view=v},clock:()=>now,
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
    function finish(){state={...state,revision:3,phase:'finished',freshTerminal:true,reason:'fresh-assistant-terminal-action',confidence:'inferred'};r.wake();advance(now);}
    return {r,advance,live,finish,counts:()=>({clicks,inserts,releases,jobs:jobs.size}),view:()=>view,
      legacy:()=>{legacy=true},notice:()=>{notice=true},replace:()=>{editor={}},changeMarker:()=>{marker='[[WAITING]]'},
      lateLock:()=>lockCallback?.({}),navigate:()=>{state={...state,route:'other'}}};
  }
  const a=fixture();a.r.start({});check(a.view().phase,'armed','armed');a.advance(0);a.r.manual();check(a.r.snapshot().phase,'armed','initial manual allowed');
  a.live();a.finish();a.advance(1000);check(a.r.snapshot().phase,'delay','schedule');a.advance(3999);check(a.counts().inserts,0,'no early insert');
  a.advance(4000);check(a.counts().inserts,1,'one insert');check(a.counts().clicks,0,'no click before confirmation');
  a.advance(4250);check(a.counts().clicks,1,'single click');a.advance(10000);check(a.counts().clicks,1,'no blind retry');
  a.advance(49250);check(a.r.snapshot().phase,'stopped','unconfirmed send expires');await Promise.resolve();check(a.counts().releases,1,'lease released');check(a.counts().jobs,0,'timer cleaned');
  for(const fault of ['manual','legacy','notice','navigate','replace','changeMarker']){
    const b=fixture();b.r.start({});b.live();b.finish();b.advance(4000);
    if(fault==='manual')b.r.manual();else b[fault]();
    b.advance(4250);check(b.counts().clicks,0,fault+' blocks click');check(b.r.snapshot().phase,'stopped',fault+' stops');
  }
  const denied=fixture({denied:true});denied.r.start({});check(denied.r.snapshot().reason,'lease-unavailable','lock denied');
  const late=fixture({defer:true});late.r.start({});check(late.view().phase,'acquiring','pending lock');late.r.stop();late.lateLock();check(late.r.snapshot().phase,'stopped','late acquisition cannot rearm');check(late.counts().jobs,0,'no timer after cancellation');
  const fail=fixture({clickFails:true});fail.r.start({});fail.live();fail.finish();fail.advance(4250);check(fail.counts().clicks,1,'click attempted');check(fail.r.snapshot().phase,'stopped','uncertain effect stops');fail.advance(10000);check(fail.counts().clicks,1,'no retry');
  return n;
}
test('runtime lease, timer and effect sequencing',async()=>{assert.ok(await suite(runtime,controller,core,assert.equal)>=40);});
