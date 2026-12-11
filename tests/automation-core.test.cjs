const test=require('node:test');
const assert=require('node:assert/strict');
const api=require('../src/automation-core.js');
function suite(api,assert){
  const p=text=>({kind:'candidate',text});
  const blocks=text=>[{kind:'plain'},p(text)];
  const run={armed:true,inFlight:false,lease:true,route:'synthetic-route',document:'synthetic-document',epoch:3,
    user:'synthetic-user',priorAssistant:'synthetic-older',count:0,deadline:100000,settings:api.settings()};
  const evidence={route:run.route,document:run.document,epoch:3,phase:'finished',confidence:'inferred',
    reason:'fresh-assistant-terminal-action',historical:false,freshTerminal:true,user:run.user,assistant:'synthetic-new',afterUser:true};
  const composer={unique:true,empty:true,attachmentFree:true,manualInterference:false,stopVisible:false,legacyHUD:false};
  let count=0;
  const eq=(actual,expected,label)=>{assert(actual,expected,label);count++};
  for(const [text,seconds] of [['[[WAITING: 1s]]',1],['[[WAITING: 5m]]',300],['[[WAITING: 24h]]',86400],['[[WAITING: 86400s]]',86400]])
    eq(api.parseLine(text)?.seconds,seconds,text);
  for(const text of ['[[WAITING: 0s]]','[[WAITING: 01s]]','[[WAITING: 25h]]','[[WAITING: 86401s]]','[[WAITING: 1.5m]]','[[WAITING: 1d]]','[[WAITING:  1s]]','[[waiting]]','[[CONTINUE]] extra','[[MILESTONE]]','[[WAITING: 1441m]]'])
    eq(api.parseLine(text),null,text);
  for(const status of ['CONTINUE','WAITING','ALL_DONE','QA_REQUIRED','INPUT_REQUIRED','BLOCKED','CONTEXT_LIMIT'])
    eq(api.parseReply(blocks(`[[${status}]]`)).status,status,status);
  eq(api.parseReply([{kind:'other',text:'[[CONTINUE]]'}]).reason,'missing-status','quoted/code');
  eq(api.parseReply([p('[[CONTINUE]]'),{kind:'other'}]).reason,'nonfinal-status','nonfinal');
  eq(api.parseReply([p('[[CONTINUE]]'),p('[[WAITING]]')]).kind,'stop','multiple statuses');
  eq(api.parseReply([p('[[MILESTONE]]'),p('[[CONTINUE]]')]).milestone,true,'milestone');
  eq(api.parseReply([p('[[MILESTONE]]'),{kind:'plain'},p('[[CONTINUE]]')]).reason,'misplaced-milestone','misplaced milestone');
  eq(api.parseReply([p('[[MILESTONE]]'),p('[[MILESTONE]]'),p('[[CONTINUE]]')]).reason,'multiple-milestones','duplicate milestone');
  eq(api.parseReply([p('[[WAITING: 0s]]')]).reason,'invalid-marker','malformed candidate');
  eq(api.parseReply(Array(513).fill({kind:'plain'})).reason,'invalid-blocks','bounded scan');
  eq(api.countdown(86400),'24:00:00','day countdown');
  eq(api.countdown(61),'1:01','minute countdown');
  eq(api.countdown(-1),null,'invalid countdown');
  eq(api.settings({max:101,delay:0,waitMinutes:61}).max,30,'settings bounds');
  for(const status of ['ALL_DONE','QA_REQUIRED','INPUT_REQUIRED','BLOCKED','CONTEXT_LIMIT'])
    eq(api.planNext(run,evidence,blocks(`[[${status}]]`),1000).reason,status,'terminal '+status);
  const wait=api.planNext(run,evidence,blocks('[[WAITING: 24h]]'),1000);
  eq(wait.seconds,86400,'explicit wait');
  eq(wait.source,'agent','agent wait');
  eq(wait.deadline,86461000,'deadline extended');
  const fallback=api.planNext(run,evidence,blocks('[[WAITING]]'),1000);
  eq(fallback.seconds,180,'default wait');
  eq(fallback.source,'default','default source');
  const pending=api.planNext(run,evidence,blocks('[[CONTINUE]]'),1000);
  eq(pending.dueAt,4000,'continue delay');
  const ready={...run,deadline:pending.deadline};
  const send=(r=ready,e=evidence,b=blocks('[[CONTINUE]]'),p=pending,c=composer,n=4000)=>api.authorizeSend(r,e,b,p,c,n);
  eq(send().kind,'prepare','safe preparation only');
  eq(send().nextCount,1,'budget increment proposal');
  eq(send(ready,evidence,blocks('[[CONTINUE]]'),pending,composer,3999).kind,'wait','not early');
  eq(send({...ready,armed:false}).reason,'not-authorized','manual stop');
  eq(send({...ready,inFlight:true}).reason,'not-authorized','in flight');
  eq(send({...ready,lease:false}).reason,'not-authorized','lease lost');
  eq(send({...ready,count:1}).reason,'schedule-mismatch','count changed');
  eq(send(ready,{...evidence,epoch:4}).reason,'epoch-changed','epoch changed');
  eq(send(ready,{...evidence,route:'other'}).reason,'identity-changed','route changed');
  eq(send(ready,{...evidence,document:'other'}).reason,'identity-changed','document changed');
  eq(send(ready,{...evidence,historical:true}).reason,'not-fresh-completion','restored');
  eq(send(ready,{...evidence,freshTerminal:false,reason:'finished-viewed'}).reason,'not-fresh-completion','viewed without fresh evidence');
  eq(send(ready,{...evidence,reason:'finished-viewed'}).kind,'prepare','viewed with fresh evidence');
  eq(send(ready,{...evidence,user:'other'}).reason,'reply-mismatch','user changed');
  eq(send(ready,{...evidence,assistant:'other'}).reason,'schedule-mismatch','assistant changed');
  eq(send(ready,{...evidence,assistant:run.priorAssistant}).reason,'reply-mismatch','stale assistant');
  eq(send(ready,evidence,blocks('[[WAITING]]')).reason,'marker-changed','marker changed');
  for(const [key,value] of [['unique',false],['empty',false],['attachmentFree',false],['manualInterference',true],['stopVisible',true],['legacyHUD',true]])
    eq(send(ready,evidence,blocks('[[CONTINUE]]'),pending,{...composer,[key]:value}).reason,'composer-unsafe',key);
  for(const phase of ['unknown','failed','interrupted','limit'])
    eq(send(ready,{...evidence,phase}).reason,'observer-'+phase,phase);
  eq(api.planNext({...run,count:30},evidence,blocks('[[CONTINUE]]'),1000).reason,'budget-exhausted','budget exhausted');
  eq(send(ready,evidence,blocks('[[CONTINUE]]'),pending,composer,ready.deadline).reason,'expired','deadline');
  return count;
}
test('automation policy and fail-closed cases',()=>{assert.ok(suite(api,assert.equal)>=60);});

test('reasoning footer is optional, strict, and bound to the pending draft',()=>{
  const p=text=>({kind:'candidate',text});
  const status=p('[[CONTINUE]]'), milestone=p('[[MILESTONE]]');
  const marker=level=>p('[['+'REASONING: '+level+']]');
  for(const level of ['MEDIUM','HIGH','KEEP']){
    assert.equal(api.parseReply([marker(level),status]).reasoning,level);
    assert.equal(api.parseReply([marker(level),milestone,status]).reasoning,level);
  }
  assert.equal(api.parseReply([status]).reasoning,null);
  assert.equal(api.parseReply([{kind:'other',text:'[[REASONING: HIGH]]'},status]).reasoning,null);
  for(const level of ['INSTANT','EXTRA HIGH','high',' HIGH','HIGH '])
    assert.equal(api.parseReply([marker(level),status]).reason,'invalid-reasoning');
  assert.equal(api.parseReply([marker('HIGH'),marker('KEEP'),status]).reason,'multiple-reasoning');
  assert.equal(api.parseReply([marker('HIGH'),{kind:'plain'},status]).reason,'misplaced-reasoning');
  assert.equal(api.parseReply([milestone,marker('HIGH'),status]).kind,'stop');
  assert.equal(api.parseReply([marker('HIGH'),status,{kind:'other'}]).kind,'stop');
  const run={armed:true,inFlight:false,lease:true,route:'synthetic-route',document:'synthetic-document',epoch:3,
    user:'synthetic-user',priorAssistant:'synthetic-older',count:0,deadline:100000,settings:api.settings()};
  const evidence={route:run.route,document:run.document,epoch:3,phase:'finished',confidence:'inferred',
    reason:'fresh-assistant-terminal-action',historical:false,freshTerminal:true,user:run.user,assistant:'synthetic-new',afterUser:true};
  const composer={unique:true,empty:true,attachmentFree:true,manualInterference:false,stopVisible:false,legacyHUD:false};
  const blocks=[marker('HIGH'),status];
  const pending=api.planNext(run,evidence,blocks,1000);
  const ready={...run,deadline:pending.deadline};
  assert.equal(pending.reasoning,'HIGH');
  assert.equal(api.authorizeSend(ready,evidence,blocks,pending,composer,4000).reasoning,'HIGH');
  assert.equal(api.authorizeSend(ready,evidence,blocks,pending,null,4000,true).reasoning,'HIGH');
  for(const changed of [[marker('MEDIUM'),status],[marker('KEEP'),status],[status]])
    assert.equal(api.authorizeSend(ready,evidence,changed,pending,composer,4000).reason,'marker-changed');
});

test('only positively classified trailing attachments are neutral',()=>{
 const p=text=>({kind:'candidate',text}), a={kind:'attachment'}, s=p('[[CONTINUE]]'), r=p('[[REASONING: HIGH]]'), m=p('[[MILESTONE]]');
 assert.equal(api.parseReply([r,m,s,a,a]).reasoning,'HIGH');
 assert.equal(api.parseReply([r,m,s,a]).milestone,true);
 assert.equal(api.parseReply([p('[[ALL_DONE]]'),a]).status,'ALL_DONE');
 assert.equal(api.parseReply([s,a,{kind:'plain'}]).kind,'stop');
 assert.equal(api.parseReply([s,a,p('[[ALL_DONE]]')]).kind,'stop');
 assert.equal(api.parseReply([a]).kind,'stop');
 assert.equal(api.parseReply([r,a,s]).kind,'stop');
});
