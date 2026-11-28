const test=require('node:test');
const assert=require('node:assert/strict');
const api=require('../src/rollover-broker.js');
const checkpoint=require('../src/rollover-checkpoint.js');
function suite(api,checkpoint,eq){
 let n=0;const check=(a,b,l)=>{eq(a,b,l);n++};
 let now=1000;let timers=new Map(),next=0;
 const make=()=>api.create({checkpoint,clock:()=>now,schedule:(fn,ms)=>{timers.set(++next,{fn,ms});return next},cancel:id=>timers.delete(id)});
 const source={chat:'a'.repeat(16),kind:'project',scope:'b'.repeat(16)};
 const destination={...source,chat:'c'.repeat(16)};
 const sourceDocument='d'.repeat(32),targetDocument='e'.repeat(32);
 const input={sourceTab:1,targetTab:2,source,sourceDocument,budget:{max:30,used:12,rollovers:1},checkpoint:'Synthetic checkpoint',expiresAt:now+api.TTL,explicitInput:true,sourceCurrent:true,createdByExtension:true};
 const claim={sourceTab:1,targetTab:2,sourceDocument,targetDocument,liveSource:source,destination,explicitClaim:true,destinationRegistered:true,destinationFresh:true,uiScopeConfirmed:true,sourcePreserved:true,composerSafe:true};
 const a=make();check(a.offer({...input,explicitInput:false}),false,'consent');check(a.offer({...input,createdByExtension:false}),false,'unbound tab');check(a.offer(input),true,'offer');check(a.offer(input),false,'duplicate target');check(a.offer({...input,targetTab:3}),false,'duplicate source');
 check(a.claim({...claim,targetTab:3}),null,'wrong tab');check(a.claim({...claim,destination:null}),null,'landing not assigned');check(a.claim({...claim,destination:{...destination,scope:'f'.repeat(16)}}),null,'scope mismatch');
 check(a.claim({...claim,destination:source}),null,'source not destination');check(a.claim({...claim,sourceDocument:'f'.repeat(32)}),null,'source document changed');
 for(const flag of ['explicitClaim','destinationRegistered','destinationFresh','uiScopeConfirmed','sourcePreserved','composerSafe'])check(a.claim({...claim,[flag]:false}),null,flag);
 const r=a.claim(claim);check(r.kind,'review-only','not send authority');check(r.text.endsWith('Synthetic checkpoint'),true,'bounded explicit checkpoint');check(r.budget.used,12,'used preserved');check(r.budget.max,30,'cap preserved');check(r.budget.rollovers,1,'lineage preserved');check(a.claim(claim),null,'one use');check(a.size(),0,'cleared');
 const b=make();b.offer(input);b.removeTab(1);check(b.claim(claim),null,'source closed');
 const c=make();c.offer(input);c.removeTab(2);check(c.size(),0,'destination closed');
 const d=make();d.offer(input);now+=api.TTL;check(d.claim(claim),null,'expired');check(d.size(),0,'expiry clears');
 now=1000;const e=make();e.offer(input);const t=[...timers.values()].at(-1);t.fn();check(e.size(),0,'timer cleanup');
 const f=make();for(let i=0;i<api.CAP;i++)check(f.offer({...input,sourceTab:100+i,targetTab:200+i}),true,'bounded slot '+i);
 check(f.offer({...input,sourceTab:999,targetTab:1000}),false,'capacity cap');
 check(f.size(),api.CAP,'bounded memory');
 return n;
}
test('ephemeral destination-bound handoff broker',()=>assert.equal(suite(api,checkpoint,assert.equal),46));
