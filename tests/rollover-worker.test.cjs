const test=require('node:test');
const assert=require('node:assert/strict');
const api=require('../src/rollover-worker.js');
const broker=require('../src/rollover-broker.js');
const cp=require('../src/rollover-checkpoint.js');
const colors=require('../src/color.js');
const evidence=require('../src/rollover-evidence.js');
const nav=require('../src/rollover-navigation.js');
async function suite(api,brokerAPI,cp,colors,evidence,nav,eq){
 let n=0;const check=(a,b,l)=>{eq(a,b,l);n++};
 const sourceURL='https://chatgpt.com/g/g-p-synthetic/c/synthetic-source',landing='https://chatgpt.com/g/g-p-synthetic/project',destURL='https://chatgpt.com/g/g-p-synthetic/c/synthetic-destination';
 const sourceDoc='a'.repeat(32),targetDoc='b'.repeat(32),key=url=>colors.hash(colors.identity(url).key);
 const urls={1:sourceURL,2:landing},slots={1:{key:key(sourceURL),documentToken:sourceDoc}};
 let opens=0,proof=true,context=true;
 const broker=brokerAPI.create({checkpoint:cp,clock:()=>1000,schedule:()=>1,cancel:()=>{}});
 const worker=api.create({broker,colors,evidence,navigation:nav,checkpoint:cp,registered:async id=>slots[id],
   liveURL:async id=>urls[id],createTab:async (url,id)=>{check(id,1,'source tab context');opens++;urls[2]=url;return 2;},sameContext:async()=>context,sourceProof:async()=>proof,clock:()=>1000});
 const open={type:api.TYPES.open,key:key(sourceURL),documentToken:sourceDoc,url:landing,checkpoint:'synthetic checkpoint',epoch:2,expiresAt:2000,budget:{max:30,used:4,rollovers:0}};
 check((await worker.handle(1,{...open,url:'https://chatgpt.com/'})).ok,false,'wrong scope');
 check((await worker.handle(1,{...open,documentToken:targetDoc})).ok,false,'wrong document');
 proof=false;check((await worker.handle(1,open)).ok,false,'live source proof required');proof=true;
 check((await worker.handle(1,open)).ok,true,'open exact tab');check(opens,1,'one tab');
 check((await worker.handle(1,open)).ok,false,'no duplicate open');check(opens,1,'no retry');
 const claim={type:api.TYPES.claim,key:key(destURL),documentToken:targetDoc,fresh:true,uiScopeConfirmed:true,composerSafe:true};
 check((await worker.handle(2,claim)).ok,false,'landing cannot claim');
 urls[2]=destURL;slots[2]={key:key(destURL),documentToken:targetDoc};
 check((await worker.handle(3,claim)).ok,false,'unbound tab');
 check((await worker.handle(2,{...claim,fresh:false})).ok,false,'historical target');
 check((await worker.handle(2,{...claim,uiScopeConfirmed:false})).ok,false,'UI scope');
 context=false;check((await worker.handle(2,claim)).ok,false,'changed browser context');context=true;
 proof=false;check((await worker.handle(2,claim)).ok,false,'source revoked');proof=true;
 const r=await worker.handle(2,claim);
 check(r.ok,true,'one review claim');check(r.review.kind,'review-only','no grant');check(r.review.budget.used,4,'original count');
 check(r.review.text.endsWith('synthetic checkpoint'),true,'explicit text');
 check((await worker.handle(2,claim)).ok,false,'no replay');
 return n;
}
test('worker handoff transport gates',async()=>assert.equal(await suite(api,broker,cp,colors,evidence,nav,assert.equal),19));
