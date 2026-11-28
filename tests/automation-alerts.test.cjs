const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const api=require('../src/automation-alerts.js');
function alertSuite(api,eq){
 let n=0;const check=(a,b,l)=>{eq(a,b,l);n++};
 for(const [r,e] of [['observer-limit','limit'],['observer-interrupted','interrupted'],['observer-failed','failed'],['budget-exhausted','budget'],['manual-interference','stopped'],['disposed',null],['QA_REQUIRED','QA_REQUIRED'],['unknown-reason','invalid'],['milestone','milestone'],['WAITING','WAITING'],['iteration','iteration']])check(api.stopEvent(r),e,r);
 const seen=[],effects={desktop:k=>seen.push('desktop:'+k),sound:k=>seen.push('sound:'+k)};
 check(api.dispatch('milestone',{alerts:{milestone:[true,false]}},effects),true,'milestone');
 check(seen.join(','),'desktop:milestone','desktop only');
 api.dispatch('ALL_DONE',{alerts:{ALL_DONE:[false,true]}},effects);check(seen.at(-1),'sound:success','sound only');
 api.dispatch('WAITING',{alerts:{WAITING:[false,false]}},effects);check(seen.length,2,'disabled');
 check(api.dispatch('unknown',{alerts:{}},effects),false,'unknown rejected');
 check(api.dispatch('failed',{alerts:{failed:[true,true]}},{desktop(){throw Error('fixture');},sound:k=>seen.push(k)}),true,'desktop failure isolated');
 check(seen.at(-1),'error','error sound');check(Object.keys(api.labels).length,14,'vocabulary');return n;
}
async function backgroundSuite(load,eq){
 const listeners={},notifications=[],session={},local={};let url='https://chatgpt.com/c/synthetic-conversation';
 const area=store=>({get(key,cb){cb({[key]:store[key]});},set(values,cb){Object.assign(store,values);cb();}});
 const chrome={storage:{session:area(session),local:area(local)},runtime:{onMessage:{addListener(fn){listeners.message=fn;}},onMessageExternal:{addListener(){}},getURL:p=>'extension:///'+p},tabs:{get(id,cb){cb({id,url,windowId:1});},onRemoved:{addListener(){}}},notifications:{create(id,options,cb){notifications.push({id,options});cb();},onClicked:{addListener(){}}}};
 const g=load(chrome),key=g.ChatSignalsColor.hash(g.ChatSignalsColor.identity(url).key),documentToken='a'.repeat(32),sender={tab:{id:7,url},url};
 const request=(type,extra={})=>new Promise((resolve,reject)=>{const ok=listeners.message({type,key,documentToken,...extra},sender,resolve);if(!ok)reject(Error('message rejected'));});
 let n=0;const check=(a,b,l)=>{eq(a,b,l);n++};await request('chat-signals-register');
 const alert=(event,epoch,extra={})=>request('chat-signals-automation-alert',{event,epoch,...extra});
 check((await alert('milestone',1,{message:'not used'})).created,true,'registered alert');
 check(notifications[0].options.message,'Milestone reached','fixed message');
 check((await alert('milestone',1)).created,false,'same epoch dedup');
 check((await alert('QA_REQUIRED',1)).created,true,'different event');
 check((await alert('milestone',2)).created,true,'new epoch');
 check((await alert('unknown',2)).created,false,'unknown event');
 check((await alert('milestone',-1)).created,false,'invalid epoch');
 check((await alert('failed',2,{documentToken:'b'.repeat(32)})).created,false,'wrong document');
 url='https://chatgpt.com/c/other-conversation';check((await alert('failed',2)).created,false,'route changed');
 url='https://chatgpt.com/c/synthetic-conversation';await request('chat-signals-register');
 check((await alert('milestone',2)).created,false,'registration preserves dedup');
 check(notifications.length,3,'only eligible notifications');return n;
}
test('automation alert policy',()=>assert.equal(alertSuite(api,assert.equal),19));
test('registered background automation alerts',async()=>{const load=chrome=>{const context=vm.createContext({chrome,URL});for(const file of ['color.js','queue-publisher.js','background.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../src',file),'utf8'),context);return context;};assert.equal(await backgroundSuite(load,assert.equal),11);});
