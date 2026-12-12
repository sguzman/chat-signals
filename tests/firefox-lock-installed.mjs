// Installed Firefox MV3 test, not page-world script injection.
// Loopback synthetic page only; no authenticated account or ChatGPT requests.
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,copyFile,readFile,writeFile,rm} from 'node:fs/promises';
import {createServer} from 'node:http';
import {spawn,execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const temp=await mkdtemp(path.join(tmpdir(),'chat-signals-firefox-lock-'));
const extension=path.join(temp,'extension');
const server=createServer((req,res)=>{res.writeHead(200,{'Content-Type':'text/html'});res.end('<!doctype html><title>Local lock fixture</title><body>Local lock fixture</body>');});
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
let driver=null,session=null,driverFailed=false;
const port=4444;
async function command(method,route,body,timeout=30000){
  const response=await fetch('http://127.0.0.1:'+port+route,{method,headers:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(timeout)});
  const result=await response.json();
  if(!response.ok)throw Error('WebDriver '+method+' failed: '+(result.value?.error||response.status));
  return result.value;
}
const probe=`(async()=>{
  const status=value=>document.documentElement.setAttribute('data-fixture-result',value);
  const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const check=(condition,code)=>{if(!condition)throw Error(code);};
  const until=async fn=>{for(let i=0;i<100;i++){if(await fn())return true;await sleep(50);}return false;};
  let first,second;
  const observations=[];
  const failureKind=error=>{
    try{
      const message=String(error?.message||'');
      if(message.includes('Permission denied')&&message.includes('then'))return 'promise-permission';
      if(message.includes('Permission denied'))return 'permission-other';
      return ['TypeError','SecurityError','AbortError','NotSupportedError','InvalidStateError'].includes(error?.name)?error.name:'other';
    }catch{return 'unreadable';}
  };
  // Isolate callback assimilation from the application runtime. Every
  // request uses a different synthetic key and is released explicitly.
  async function probeLock(kind){
    const key='synthetic-probe-'+kind;
    const result={kind,callback:false,grant:false,outcome:'pending',held:null,category:null};
    observations.push(result);
    let resolveHold=null;
    try{
      const C=kind==='sandbox'?Promise:window.Promise;
      const makeHold=()=>new C(resolve=>{resolveHold=resolve;});
      const prebuilt=kind==='window-prebuilt'?makeHold():null;
      const request=navigator.locks.request(key,{ifAvailable:true,mode:'exclusive'},lock=>{
        result.callback=true;result.grant=Boolean(lock);
        if(!lock||kind==='void')return undefined;
        return prebuilt||makeHold();
      });
      const completion=Promise.resolve(request).then(()=>{result.outcome='fulfilled';},error=>{
        result.outcome='rejected';result.category=failureKind(error);
      });
      await until(()=>result.callback||result.outcome!=='pending');
      if(kind!=='void'){
        await sleep(150);
        try{result.held=Boolean((await navigator.locks.query()).held?.some(x=>x.name===key));}
        catch(error){result.queryError=failureKind(error);}
      }
      const beforeRelease=result.outcome;
      resolveHold?.();
      await Promise.race([completion,sleep(1000)]);
      result.beforeRelease=beforeRelease;
    }catch(error){result.category=failureKind(error);result.outcome='threw';}
    finally{resolveHold?.();}
  }
  try{
    const runtime=globalThis.ChatSignalsAutomationRuntime,controller=globalThis.ChatSignalsAutomationController,core=globalThis.ChatSignalsAutomationCore;
    const leaseKey='synthetic-firefox-isolated-lock';
    const identity=()=>({key:ChatSignalsColor.hash('chat:synthetic-chat'),documentToken:'0123456789abcdef0123456789abcdef',scope:1});
    const evidence={route:'fixture-route',document:'fixture-document',epoch:0,revision:0,phase:'idle',reason:'route-observed',confidence:'observed',historical:false,seenActivity:false,freshTerminal:false,user:null,assistant:null,afterUser:false};
    const policy=globalThis.ChatSignalsAutomationLease;
    const hasBrowserInfo=typeof browser?.runtime?.getBrowserInfo==='function'||typeof globalThis.chrome?.runtime?.getBrowserInfo==='function';
    const transport=policy.transport({userAgent:navigator.userAgent,hasBrowserInfo});
    observations.push({kind:'production-transport',hasBrowserInfo,transport});
    check(transport==='extension-reminder','production-transport');
    check(policy.transport({userAgent:navigator.userAgent,hasBrowserInfo:false})==='extension-reminder','without-browser-info');
    const make=()=>{
      const events=[];
      const reminderOnly=transport==='extension-reminder';
      const locks=reminderOnly?policy.client({connect:name=>browser.runtime.connect({name}),identity}):navigator.locks;
      const r=runtime.create({controller:controller.create(core),locks,reminderOnly,holdPromise:Promise,
        read:()=>({leaseKey,evidence,stopVisible:false,notice:false,body:null}),blocks:()=>[],composer:()=>null,
        insert:()=>{throw Error('unexpected-insertion');},legacy:()=>false,update:()=>{},leaseEvent:e=>events.push(e)});
      return {r,events};
    };
    for(const kind of ['void','sandbox','window','window-prebuilt'])await probeLock(kind);
    // Actual background registration and browser-owned tab URL checks.
    const options={ifAvailable:true,mode:'exclusive'};
    const rejected=async payload=>{
      let called=false;
      const client=policy.client({connect:name=>browser.runtime.connect({name}),identity:()=>payload});
      const result=await client.request(leaseKey,options,()=>{called=true;}).then(()=>false,()=>true);
      return result&&!called;
    };
    check(await rejected(identity()),'unregistered-rejected');
    const {key,documentToken,scope}=identity();
    const register=await browser.runtime.sendMessage({type:'chat-signals-register',key,documentToken,automationScope:scope});
    check(register?.automationRegistered===true,'production-register');
    check(register?.intent==='disarmed','production-session');
    check(await rejected({...identity(),scope:2}),'wrong-scope-rejected');
    check(await rejected({...identity(),documentToken:'f'.repeat(32)}),'wrong-document-rejected');
    check(await rejected({...identity(),key:'f'.repeat(16)}),'wrong-key-rejected');
    history.pushState({},'','/c/synthetic-other');
    await sleep(300);
    check(await rejected(identity()),'wrong-live-route-rejected');
    history.replaceState({},'','/c/synthetic-chat');
    await sleep(300);
    observations.push({kind:'production-registration',accepted:true,invalidScopesRejected:true});
    first=make();second=make();
    check(first.r.start({prepareDraft:false}),'first-start');
    check(await until(()=>['armed','stopped'].includes(first.r.snapshot().phase))&&first.r.snapshot().phase==='armed','first-arm');
    await sleep(300);
    check(first.r.snapshot().phase==='armed','first-lifetime');
    check(second.r.start({prepareDraft:false}),'second-request');
    check(await until(()=>second.r.snapshot().phase==='stopped'),'second-denial');
    check(second.r.snapshot().reason==='lease-unavailable','second-reason');
    check(first.r.snapshot().phase==='armed','first-survives-denial');
    check(first.events.some(x=>x.stage==='granted')&&!first.events.some(x=>x.stage.startsWith('rejected')),'first-event');
    first.r.stop();
    await sleep(300);
    check(second.r.start({prepareDraft:false}),'second-reacquire');
    check(await until(()=>second.r.snapshot().phase==='armed'),'second-arm');
    await sleep(300);
    check(second.r.snapshot().phase==='armed','second-held');
    second.r.stop();
    await sleep(300);
    check(first.r.start({prepareDraft:true}),'first-reacquire');
    check(await until(()=>first.r.snapshot().phase==='armed'),'first-rearmed');
    first.r.stop();
    status('PASS');
  }catch(error){
    const allowed=['unregistered-rejected','production-register','production-session','wrong-scope-rejected','wrong-document-rejected','wrong-key-rejected','wrong-live-route-rejected','production-transport','without-browser-info','first-start','first-arm','first-lifetime','first-held','second-request','second-denial','second-reason','first-survives-denial','first-event','release','second-reacquire','second-arm','second-held','second-release','first-reacquire','first-rearmed'];
    status('FAIL:'+ (allowed.includes(error?.message)?error.message:'unexpected'));
  }finally{
    // Only fixed test codes, booleans and the runtime's finite diagnostic
    // categories are written to the synthetic fixture. No exception text.
    const summary=instance=>instance?{phase:instance.r.snapshot().phase,reason:instance.r.snapshot().reason,events:instance.events}:null;
    document.documentElement.setAttribute('data-fixture-diagnostics',JSON.stringify({observations,first:summary(first),second:summary(second)}));
    first?.r.dispose();second?.r.dispose();
  }
})();`;
try{
  await mkdir(extension);
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin='http://127.0.0.1:'+server.address().port;
  const manifest=JSON.parse(await readFile(path.join(root,'manifest.json'),'utf8'));
  const backgroundScripts=manifest.background.scripts.map(p=>path.basename(p));
  for(const name of new Set([...backgroundScripts,'automation-core.js','automation-controller.js','automation-runtime.js','automation-lease.js'])){
    if(name==='background.js')continue;
    await copyFile(path.join(root,'src',name),path.join(extension,name));
  }
  // Test-only origin substitution. Production registration, strict session
  // reads, sender/frame checks, key/document/scope checks and broker remain
  // unchanged. No access to a real ChatGPT page or account.
  let background=await readFile(path.join(root,'src','background.js'),'utf8');
  const replaceOnce=(oldValue,newValue)=>{
    assert.equal(background.split(oldValue).length,2,'expected origin check');
    background=background.replace(oldValue,newValue);
  };
  replaceOnce("url.protocol==='https:'&&url.hostname==='chatgpt.com'","url.origin==="+JSON.stringify(origin));
  replaceOnce(String.raw`!/^https:\/\/chatgpt\.com\//.test(sender.url||'')`,"!(sender.url||'').startsWith("+JSON.stringify(origin+'/')+")");
  replaceOnce(String.raw`!/^https:\/\/chatgpt\.com\//.test(sender.url||sender.tab.url||'')`,"!(sender.url||sender.tab.url||'').startsWith("+JSON.stringify(origin+'/')+")");
  await writeFile(path.join(extension,'background.js'),background);
  await writeFile(path.join(extension,'probe.js'),probe);
  await writeFile(path.join(extension,'manifest.json'),JSON.stringify({manifest_version:3,name:'Synthetic Firefox lock fixture',version:'1.0',browser_specific_settings:{gecko:{id:'lock-fixture@example.invalid'}},permissions:manifest.permissions,host_permissions:['http://127.0.0.1/*'],background:{scripts:backgroundScripts},content_scripts:[{matches:['http://127.0.0.1/*'],js:['color.js','automation-core.js','automation-controller.js','automation-runtime.js','automation-lease.js','probe.js'],run_at:'document_idle'}]}));
  const xpi=path.join(temp,'fixture.xpi');
  execFileSync('zip',['-q','-r',xpi,'.'],{cwd:extension});
  driver=spawn('geckodriver',['--host','127.0.0.1','--port',String(port)],{stdio:'ignore'});
  driver.on('error',()=>{driverFailed=true;});
  let ready=false;
  for(let i=0;i<80&&!driverFailed;i++){try{ready=(await command('GET','/status',undefined,1000)).ready===true;}catch{}if(ready)break;await sleep(100);}
  assert.ok(ready,'geckodriver ready');
  const created=await command('POST','/session',{capabilities:{alwaysMatch:{browserName:'firefox','moz:firefoxOptions':{args:['-headless'],prefs:{'app.update.enabled':false,'datareporting.healthreport.uploadEnabled':false,'toolkit.telemetry.enabled':false}}}}},60000);
  session=created.sessionId;
  assert.ok(session,'disposable Firefox session');
  console.log('Installed Firefox version:',created.capabilities?.browserVersion||'unknown');
  await command('POST','/session/'+session+'/moz/addon/install',{path:xpi,temporary:true});
  await command('POST','/session/'+session+'/url',{url:origin+'/c/synthetic-chat'});
  let result=null;
  for(let i=0;i<100;i++){
    result=await command('POST','/session/'+session+'/execute/sync',{script:"return document.documentElement.getAttribute('data-fixture-result');",args:[]});
    if(result)break;
    await sleep(150);
  }
  const diagnostics=await command('POST','/session/'+session+'/execute/sync',{script:"return document.documentElement.getAttribute('data-fixture-diagnostics');",args:[]});
  console.log('Synthetic Firefox lock diagnostics:',diagnostics||'unavailable');
  assert.equal(result,'PASS','actual isolated Firefox extension port holds, denies and releases reminder lease');
  console.log('PASS: installed Firefox MV3 production registration, private reminder lease, contention and reacquisition');
}finally{
  if(session)try{await command('DELETE','/session/'+session,undefined,10000);}catch{}
  if(driver)driver.kill();
  server.close();
  await rm(temp,{recursive:true,force:true});
}
