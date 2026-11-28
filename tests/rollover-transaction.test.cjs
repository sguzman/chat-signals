const test=require('node:test');
const assert=require('node:assert/strict');
const transaction=require('../src/rollover-transaction.js');
const policy=require('../src/rollover-policy.js');
function suite(transaction,policy,eq){
 let n=0;const check=(a,b,l)=>{eq(a,b,l);n++};
 const source={chat:'a'.repeat(16),kind:'project',scope:'b'.repeat(16),raw:'synthetic private field'},dest={chat:'c'.repeat(16),kind:'project',scope:source.scope};
 const proof={current:true,historical:false,manualInterference:false,otherBlockingNotice:false,epoch:4,freshTerminal:true,exactFinalMarker:true,stopVisible:false};
 const input={optIn:true,trigger:'CONTEXT_LIMIT',source,budget:{max:30,used:12,rollovers:1},proof};
 const reserve={liveSource:source,sourceEpoch:4,sourceCurrent:true,destination:dest,sourcePreserved:true,verifiedDestination:true,explicitHandoff:true,emptyComposer:true,attachmentFree:true};
 const commit={liveDestination:dest,sourcePreserved:true,confirmed:true,composerSafe:true};
 const confirmation={liveDestination:dest,freshSubmission:true,sourcePreserved:true,manualInterference:false};
 function fixture(){
   let now=200000,issued=0;
   const t=transaction.create({policy,clock:()=>now,ticketFactory:()=>{issued++;return 'd'.repeat(32)}});
   return {t,advance:ms=>{now+=ms},issued:()=>issued};
 }
 const {t,issued}=fixture();
 check(t.snapshot().phase,'idle','idle');
 check(t.commit(commit),null,'no reservation');
 check(t.begin(input).phase,'offered','offer');
 check(t.begin(input),null,'duplicate offer');check(issued(),1,'single ticket');
 check('ticket' in t.snapshot(),false,'ticket hidden');
 check(t.reserve(reserve).phase,'reserved','reserved');check(t.snapshot().budget.used,13,'precharged');
 check(t.reserve(reserve),null,'no duplicate reserve');
 const grant=t.commit(commit);check(grant.kind,'submit-once','grant');check(t.snapshot().phase,'committed','latched first');
 check('ticket' in grant,false,'grant contains no ticket');check('raw' in grant.destination,false,'bounded destination');
 check(t.commit(commit),null,'no repeat grant');
 check(t.confirm(confirmation).phase,'completed','fresh confirmation');
 check(t.snapshot().budget.used,13,'no reset');check(t.snapshot().budget.rollovers,2,'rollover count');
 check(t.snapshot().expiresAt,null,'clear deadline');check(t.begin(input),null,'no reuse');
 check(t.confirm(confirmation),null,'duplicate confirmation');
 check(t.stop('disposed').phase,'completed','terminal immutable');
 for(const [name,change,expected] of [
 ['source epoch',{sourceEpoch:5},'source-changed'],['source identity',{liveSource:dest},'source-changed'],
 ['source no longer current',{sourceCurrent:false},'source-changed'],['wrong scope',{destination:{...dest,scope:'f'.repeat(16)}},'destination-unverified'],
 ['draft',{emptyComposer:false},'handoff-not-authorized'],['no consent',{explicitHandoff:false},'handoff-not-authorized']]){
   const x=fixture().t;x.begin(input);check(x.reserve({...reserve,...change}),null,name);check(x.snapshot().reason,expected,name+' stop');check(x.begin(input),null,name+' no reuse');
 }
 const x=fixture();x.t.begin(input);x.advance(policy.TTL);check(x.t.expire().reason,'expired','expiry');check(x.t.reserve(reserve),null,'expired offer');
 const y=fixture();y.t.begin(input);y.t.reserve(reserve);y.advance(policy.TTL);check(y.t.commit(commit),null,'expired reservation');check(y.t.snapshot().budget.used,13,'expired charge retained');
 const z=fixture().t;z.begin(input);z.reserve(reserve);z.stop('manual-interference');check(z.commit(commit),null,'manual cancellation');check(z.snapshot().budget.used,13,'cancel charge retained');
 const w=fixture().t;w.begin(input);w.reserve(reserve);check(w.commit({...commit,composerSafe:false}),null,'composer changed');check(w.snapshot().reason,'destination-changed','unsafe commit stops');
 const u=fixture().t;u.begin(input);u.reserve(reserve);u.commit(commit);check(u.confirm({...confirmation,freshSubmission:false}),null,'ambiguous delivery');check(u.snapshot().reason,'uncertain-delivery','uncertain stop');check(u.commit(commit),null,'no retry');
 const v=fixture().t;check(v.begin({...input,optIn:false}),null,'default disabled');check(v.snapshot().reason,'not-enabled','explicit opt-in');
 return n;
}
test('single-use rollover transaction',()=>assert.equal(suite(transaction,policy,assert.equal),52));
