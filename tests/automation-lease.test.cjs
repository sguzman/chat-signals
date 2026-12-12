const test=require('node:test');
const assert=require('node:assert/strict');
const lease=require('../src/automation-lease.js');
const scope={key:'0123456789abcdef',documentToken:'0123456789abcdef0123456789abcdef',scope:1};
const options={ifAvailable:true,mode:'exclusive'};
const flush=async()=>{for(let i=0;i<20;i++)await Promise.resolve();};
function fixture(authorize=async(sender,p)=>sender.allowed===true&&p.scope===1){
 const broker=lease.broker({authorize}),ports=[],timers=new Map();
 let serial=0;
 const event=()=>{const listeners=[];return {addListener:fn=>listeners.push(fn),fire:value=>{for(const fn of listeners)fn(value);}};};
 function connect(name,allowed){
  let closed=false;
  const a={name,onMessage:event(),onDisconnect:event()},b={name,sender:{allowed},onMessage:event(),onDisconnect:event()};
  a.disconnect=b.disconnect=()=>{if(closed)return;closed=true;a.onDisconnect.fire();b.onDisconnect.fire();};
  a.postMessage=value=>{if(closed)throw Error('closed');b.onMessage.fire(value);};
  b.postMessage=value=>{if(closed)throw Error('closed');a.onMessage.fire(value);};
  ports.push({a,b});broker.attach(b);return a;
 }
 const client=(payload=scope,allowed=true)=>lease.client({connect:name=>connect(name,allowed),identity:()=>payload,
  schedule:fn=>{timers.set(++serial,fn);return serial;},cancel:id=>timers.delete(id)});
 return {client,ports,timers,expire:()=>{for(const fn of [...timers.values()])fn();}};
}
test('one conversation reminder lease, independent scopes and explicit release',async()=>{
 const f=fixture();let release,granted=0;
 const first=f.client().request('not transmitted',options,lock=>{assert.ok(lock);granted++;return new Promise(resolve=>release=resolve);});
 await flush();assert.equal(granted,1);assert.equal(f.timers.size,0);
 await f.client().request('not transmitted',options,lock=>assert.equal(lock,null));
 await f.client({...scope,key:'1111111111111111'}).request('other',options,lock=>assert.ok(lock));
 release();await first;await flush();
 await f.client().request('not transmitted',options,lock=>assert.ok(lock));
 assert.equal(f.timers.size,0);
});
test('invalid sender, malformed registration, and asynchronous disconnect fail closed',async()=>{
 const f=fixture();
 await f.client(scope,false).request('x',options,()=>{throw Error('unexpected grant');}).then(()=>{throw Error('expected rejection');},()=>{});
 await f.client({...scope,scope:0}).request('x',options,()=>{throw Error('unexpected grant');}).then(()=>{throw Error('expected rejection');},()=>{});
 let callback=0;const held=f.client().request('x',options,()=>{callback++;return new Promise(()=>{});}).then(()=>{throw Error('expected disconnect rejection');},()=>{});
 await flush();assert.equal(callback,1);f.ports.at(-1).b.disconnect();await held;
 await f.client().request('x',options,lock=>assert.ok(lock));
 assert.equal(f.timers.size,0);
});
test('handshake timeout releases ungranted client and ignores late authorizer',async()=>{
 let allow;const f=fixture(()=>new Promise(resolve=>allow=resolve));
 let calls=0;const pending=f.client().request('x',options,()=>{calls++;}).then(()=>{throw Error('expected timeout rejection');},()=>{});
 await flush();assert.equal(f.timers.size,1);f.expire();await pending;allow(true);await flush();
 assert.equal(calls,0);assert.equal(f.timers.size,0);
});


test('transport selection does not require Firefox-only content API',()=>{
 const choose=(userAgent,hasBrowserInfo=false)=>lease.transport({userAgent,hasBrowserInfo});
 assert.equal(choose('Mozilla/5.0 (X11; Linux x86_64; rv:160.0) Gecko/20100101 Firefox/160.0'),'extension-reminder');
 assert.equal(choose('Mozilla/5.0 Firefox/161.0 Chrome/141.0'),'extension-reminder');
 assert.equal(choose('Mozilla/5.0 Chrome/141.0',true),'extension-reminder');
 assert.equal(choose('Mozilla/5.0 Chrome/141.0'),'shared-web-lock');
 assert.equal(choose('Mozilla/5.0 Chromium/141.0'),'shared-web-lock');
 assert.equal(choose('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/141.0.7390.37 Safari/537.36'),'shared-web-lock');
 assert.equal(choose('Mozilla/5.0 Firefox/160.0 HeadlessChrome/141.0'),'extension-reminder');
 assert.equal(choose('Mozilla/5.0 AppleWebKit/605.1.15 Safari/605.1.15'),'extension-reminder');
 assert.equal(choose(''),'extension-reminder');
 assert.equal(lease.transport(),'extension-reminder');
});
