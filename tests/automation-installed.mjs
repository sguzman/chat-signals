// Actual MV3 automation smoke, using a staged manifest and a disposable profile.
// Never loads authenticated ChatGPT, even if the browser requests another URL.
import assert from 'node:assert/strict';
import {mkdtemp,cp,readFile,writeFile,rm,mkdir} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const temp=await mkdtemp(path.join(os.tmpdir(),'chat-signals-automation-e2e-'));
const staged=path.join(temp,'extension');
const profile=path.join(temp,'profile');
const names=['core','settings','hud','observer','controller','dom','runtime','bridge','alerts'];
const route='https://chatgpt.com/c/synthetic-automation-installed';
const newRoute='https://chatgpt.com/';
const newAssigned='https://chatgpt.com/c/synthetic-first-chat';
const paramRoute='https://chatgpt.com/?model=synthetic';
const paramAssigned='https://chatgpt.com/c/synthetic-first-chat?model=synthetic#view';
const transientRoute='https://chatgpt.com/?model=transient';
const transientAssigned='https://chatgpt.com/c/synthetic-transient-chat';
const mismatchRoute='https://chatgpt.com/?model=mismatch';
const dualMainRoute='https://chatgpt.com/?model=dualmain';
const dualMainAssigned='https://chatgpt.com/c/synthetic-dualmain-chat';
const shellRoute='https://chatgpt.com/g/g-p-shellqa/project';
const shellAssigned='https://chatgpt.com/g/g-p-shellqa/c/synthetic-first-chat';
const newProject='https://chatgpt.com/g/g-p-freshqa/project';
const projectAssigned='https://chatgpt.com/g/g-p-freshqa/c/synthetic-first-chat';
const qolRoute='https://chatgpt.com/c/synthetic-qol-installed';
const handoffRoute='https://chatgpt.com/g/g-p-synthetic/c/synthetic-handoff';
const landing='https://chatgpt.com/g/g-p-synthetic/project';
const assigned='https://chatgpt.com/g/g-p-synthetic/c/synthetic-handoff-destination';
const noticeRoutes=['strict','ambiguous','mixed'].map(kind=>'https://chatgpt.com/g/g-p-synthetic/c/synthetic-notice-'+kind);
const html=`<!doctype html><html><head><title>Synthetic automation</title></head><body>
<nav><a aria-label="New chat in project" href="/g/g-p-synthetic/project">New chat in project</a></nav><main><section id="turns">
<article data-testid="conversation-turn-old-user"><div data-message-author-role="user" data-message-id="old-user">Synthetic old user</div></article>
<article data-testid="conversation-turn-old-assistant"><div data-message-author-role="assistant" data-message-id="old-assistant"><div class="markdown"><p>[[CONTINUE]]</p></div></div><button type="button" aria-label="Copy">Copy</button></article>
</section>
<form><div id="prompt-textarea" contenteditable="true" style="min-height:36px;border:1px solid gray"><p><br></p></div><button type="button" data-testid="send-button" disabled>Send</button></form>
</main><script>
window.syntheticSends=[];window.syntheticPreFooterPhase=[];
const shell=location.pathname==='/g/g-p-shellqa/project';
const transitional=new URL(location.href).searchParams.get('model')==='transient';
const mismatched=new URL(location.href).searchParams.get('model')==='mismatch';
const dualMain=new URL(location.href).searchParams.get('model')==='dualmain';
if(location.pathname==='/'||location.pathname==='/g/g-p-freshqa/project'||shell)document.querySelector('#turns').replaceChildren();
let editor=document.querySelector('#prompt-textarea');
const send=document.querySelector('[data-testid="send-button"]'),turns=document.querySelector('#turns');
const bindEditor=()=>editor.addEventListener('input',()=>{send.disabled=!editor.textContent.trim();});
bindEditor();
window.syntheticRemount=()=>{const next=editor.cloneNode(true);editor.replaceWith(next);editor=next;bindEditor();};
send.addEventListener('click',()=>{
 const text=editor.textContent.trim();if(!text||send.disabled)return;
 window.syntheticSends.push(text);
 if(transitional&&window.syntheticSends.length===1){
   history.replaceState({},'', '/c'); // deliberately unassigned synthetic intermediate
   setTimeout(()=>history.replaceState({},'', '/c/synthetic-transient-chat'),750);
 }else if(dualMain&&window.syntheticSends.length===1){
   const landmark=document.createElement('main');landmark.textContent='Other landmark';document.body.prepend(landmark);
   history.replaceState({},'', '/c/synthetic-dualmain-chat');
   // The assigned composer uses the alternate editor attributes and
   // coexists with an inactive hidden composer, rather than a fixed ID.
   const form=editor.closest('form');form.setAttribute('data-chatgpt-composer','');
   editor.removeAttribute('id');editor.setAttribute('role','textbox');editor.setAttribute('data-composer-markdown','');
   const inactive=form.cloneNode(true);inactive.hidden=true;form.after(inactive);
 }else if(mismatched&&window.syntheticSends.length===1){
   history.replaceState({},'', '/g/g-p-otherqa/c/synthetic-mismatch');
 }else if(location.pathname==='/'||location.pathname==='/g/g-p-freshqa/project'){
   const destination=location.pathname==='/'?'/c/synthetic-first-chat':'/g/g-p-freshqa/c/synthetic-first-chat';
   history.pushState({},'',destination+(location.search?'?model=synthetic#view':''));window.dispatchEvent(new PopStateEvent('popstate'));
 }
 const n=window.syntheticSends.length;
 if(shell&&n===1)setTimeout(()=>history.pushState({},'', '/g/g-p-shellqa/c/synthetic-first-chat'),700);
 editor.innerHTML='<p><br></p>';send.disabled=true;
 const u=document.createElement('article');u.dataset.testid='conversation-turn-user-'+n;
 u.innerHTML='<div data-message-author-role="user" data-message-id="synthetic-u'+n+'">Synthetic user</div>';
 if(shell){u.dataset.turnKey='synthetic-u'+n;u.firstElementChild.removeAttribute('data-message-id');}turns.append(u);
 const a=document.createElement('article');a.dataset.testid='conversation-turn-assistant-'+n;
 a.innerHTML='<div data-message-author-role="assistant" data-message-id="synthetic-a'+n+'"><div class="markdown"></div></div>';
 if(shell){a.dataset.turnKey='synthetic-a'+n;a.firstElementChild.removeAttribute('data-message-id');}turns.append(a);
 if(dualMain){
   const pair=document.createElement('article');pair.dataset.turnKey='synthetic-pair-'+n;
   const user=u.firstElementChild,assistant=a.firstElementChild;
   user.removeAttribute('data-message-author-role');user.removeAttribute('data-message-id');
   assistant.removeAttribute('data-message-author-role');assistant.removeAttribute('data-message-id');
   user.dataset.contentSearchUnitKey='synthetic-pair-'+n+':user';
   assistant.dataset.contentSearchUnitKey='synthetic-pair-'+n+':assistant';
   const userCopy=document.createElement('button');userCopy.type='button';userCopy.setAttribute('aria-label','Copy');userCopy.textContent='User copy';
   pair.append(user,userCopy,assistant);turns.append(pair);u.remove();a.remove();
   const render=assistant.querySelector('.markdown');render.setAttribute('data-dil-response','');
   const body=document.createElement('div');body.setAttribute('data-response-body','');render.replaceWith(body);body.append(render);
 }
 const stop=document.createElement('button');stop.type='button';stop.dataset.testid='stop-button';stop.textContent='Stop';document.querySelector('form').append(stop);
 setTimeout(()=>{
   if(location.pathname.includes('synthetic-notice-')){
     const notice=document.createElement('div');notice.setAttribute('role','alert');
     notice.textContent=location.pathname.endsWith('-ambiguous')?'You have reached its limit':'This conversation is too long.';
     document.querySelector('main').append(notice);
     if(location.pathname.endsWith('-mixed')){
       const second=document.createElement('div');second.setAttribute('role','alert');second.textContent='Usage limit reached.';document.querySelector('main').append(second);
     }
     stop.remove();return;
   }
   const activeAssistant=dualMain?turns.querySelector('[data-content-search-unit-key="synthetic-pair-'+n+':assistant"]'):a;
   activeAssistant.querySelector('.markdown').innerHTML='<p>'+ (location.pathname.includes('synthetic-handoff')?'[[CONTEXT_LIMIT]]':n===1?'[[CONTINUE]]':'[[ALL_DONE]]') +'</p>';
   const copy=document.createElement('button');copy.type='button';copy.setAttribute('aria-label','Copy');copy.textContent='Copy';
   if(dualMain){
     stop.remove();
     // A preceding user Copy must not finish the assistant's epoch while
     // its own trailing footer is absent, even when Stop has disappeared.
     setTimeout(()=>{window.syntheticPreFooterPhase.push(document.documentElement.dataset.chatSignalsState);activeAssistant.closest('[data-turn-key]').append(copy);},700);
   }else{activeAssistant.append(copy);stop.remove();}
 },1500);
});
</script></body></html>`;

let context;
try{
 await mkdir(staged,{recursive:true});
 for(const dir of ['src','icons'])await cp(path.join(root,dir),path.join(staged,dir),{recursive:true});
 await cp(path.join(root,'dashboard.html'),path.join(staged,'dashboard.html'));
 const manifest=JSON.parse(await readFile(path.join(root,'manifest.json'),'utf8'));
 const scripts=manifest.content_scripts[0].js;
 const modules=names.map(n=>'src/automation-'+n+'.js');
 if(!modules.every(p=>scripts.includes(p))){
   assert.ok(modules.every(p=>!scripts.includes(p)),'partial activation');
   scripts.splice(scripts.indexOf('src/content.js'),0,...modules);
 }
 await writeFile(path.join(staged,'manifest.json'),JSON.stringify(manifest));
 context=await chromium.launchPersistentContext(profile,{channel:'chromium',headless:true,
   args:['--disable-extensions-except='+staged,'--load-extension='+staged,'--host-resolver-rules=MAP chatgpt.com ~NOTFOUND'],viewport:{width:1280,height:850}});
 await context.route(/^https?:\/\//,r=>[route,newRoute,paramRoute,transientRoute,mismatchRoute,dualMainRoute,newProject,shellRoute,qolRoute,handoffRoute,landing,...noticeRoutes].includes(r.request().url())?r.fulfill({status:200,contentType:'text/html',body:html}):r.abort());
 async function clickActiveComposerSend(page){
   const activeForm=page.locator('form:visible').filter({has:page.locator('[contenteditable="true"]:visible')});
   assert.equal(await activeForm.count(),1,'exactly one visible active composer form');
   const send=activeForm.locator('[data-testid="send-button"]');
   assert.equal(await send.count(),1,'exactly one Send control in active composer');
   await send.click();
 }
 async function visit(target=route){
   const page=await context.newPage();await page.goto(target);
   await page.waitForSelector('#chat-signals-automation-hud');
   await page.waitForFunction(()=>['idle','unknown'].includes(document.documentElement.dataset.chatSignalsState));
   const cdp=await context.newCDPSession(page);
   return {page,cdp};
 }
 // CDP observes closed shadow DOM for test purposes only. The extension
 // does not expose any page-controlled automation command or test hook.
 function attr(node,key){const a=node.attributes||[];for(let i=0;i<a.length;i+=2)if(a[i]===key)return a[i+1];return null;}
 function flatten(node){return [node,...[...(node.children||[]),...(node.shadowRoots||[])].flatMap(flatten)];}
 async function hud(tab){
   const {root}=await tab.cdp.send('DOM.getDocument',{depth:-1,pierce:true});
   const host=flatten(root).find(n=>attr(n,'id')==='chat-signals-automation-hud');
   assert.ok(host,'HUD host missing');
   return flatten(host);
 }
 function label(node){return flatten(node).filter(n=>n.nodeName==='#text').map(n=>n.nodeValue).join('');}
 async function waitFor(tab,condition,description){
   for(let i=0;i<100;i++){
     if(await condition())return;
     await tab.page.waitForTimeout(100);
   }
   throw Error('Timed out: '+description+'; HUD='+await status(tab)+'; observer='+await tab.page.evaluate(()=>document.documentElement.dataset.chatSignalsState));
 }
 async function status(tab){return label((await hud(tab)).find(n=>attr(n,'id')==='status')||{children:[]});}
 // The HUD details now have their own scroll container. CDP box
 // coordinates alone can identify a clipped control. Scroll the specific
 // closed-shadow element into view and verify its actual hit target.
 async function clickHudNode(tab,node,description){
   await tab.cdp.send('DOM.scrollIntoViewIfNeeded',{nodeId:node.nodeId});
   const {object}=await tab.cdp.send('DOM.resolveNode',{nodeId:node.nodeId});
   try{
     const {result}=await tab.cdp.send('Runtime.callFunctionOn',{
       objectId:object.objectId,returnByValue:true,functionDeclaration:`function(){
         const r=this.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
         const hit=this.getRootNode().elementFromPoint(x,y);
         return {x,y,visible:r.width>0&&r.height>0&&x>=0&&y>=0&&x<innerWidth&&y<innerHeight,
           hit:hit===this||this.contains(hit)};
       }`
     });
     const p=result.value;
     assert.ok(p?.visible&&p.hit,description+' must be visible and hit-testable: '+JSON.stringify(p));
     await tab.page.mouse.click(p.x,p.y);
   }finally{await tab.cdp.send('Runtime.releaseObject',{objectId:object.objectId});}
 }
 async function press(tab,name){
   await tab.page.bringToFront();
   let button;
   await waitFor(tab,async()=>{
     button=(await hud(tab)).find(n=>n.nodeName==='BUTTON'&&label(n)===name);
     return button&&attr(button,'disabled')===null&&attr(button,'hidden')===null;
   },name+' enabled');
   await clickHudNode(tab,button,name);
 }
 const a=await visit(),b=await visit();
 let worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker');
 const slots=()=>worker.evaluate(async()=> (await chrome.storage.session.get('chatSignalsSessionAllocationsV1')).chatSignalsSessionAllocationsV1||{});
 await waitFor(a,async()=>Object.values(await slots()).filter(x=>x.automation?.state.phase==='idle').length===2,'initial idle registry');
 async function openDashboard(){
   const page=await context.newPage(),errors=[];
   page.on('pageerror',e=>errors.push(e.name));
   await page.goto(new URL('/dashboard.html',worker.url()).href,{waitUntil:'load'});
   // Fail with bounded synthetic diagnostics rather than an opaque timeout.
   try{
     await page.waitForFunction(()=>typeof globalThis.ChatSignalsDashboardModel==='object'&&document.querySelector('#status')?.textContent!=='Loading registered tabs…',{},{timeout:5000});
     await page.waitForFunction(()=>document.querySelectorAll('#agents .agent').length===2,{},{timeout:5000});
   }catch{
     const diagnostic=await page.evaluate(async()=>{
       const model=typeof globalThis.ChatSignalsDashboardModel==='object';
       const api=Boolean(globalThis.chrome?.runtime?.sendMessage);
       let response=null;
       if(api)try{
         response=await new Promise(resolve=>chrome.runtime.sendMessage({type:'chat-signals-dashboard-list/v1'},r=>resolve({error:Boolean(chrome.runtime.lastError),ok:r?.ok===true,count:Array.isArray(r?.rows)?r.rows.length:null,valid:model&&Array.isArray(r?.rows)?Boolean(ChatSignalsDashboardModel.rows(r.rows)):null})));
       }catch{}
       return {model,api,response,status:document.querySelector('#status')?.textContent||null,rows:document.querySelectorAll('#agents .agent').length};
     });
     throw Error('Dashboard fixture initialization: '+JSON.stringify({diagnostic,errors}));
   }
   return page;
 }
 const dashboardPage=await openDashboard();
 assert.equal(await dashboardPage.locator('#running').textContent(),'0','dashboard no running agents');
 assert.equal(await dashboardPage.locator('#agents .focus').count(),2,'two focus controls');
 await dashboardPage.locator('#agents .focus').first().click();
 await dashboardPage.waitForFunction(()=>document.querySelector('#status').textContent==='Focus requested.');
 await dashboardPage.close();
 console.log('PASS: installed dashboard lists registered conversations and focuses a registered tab');
 const initial=await slots();
 assert.equal(Object.values(initial).filter(x=>x.automation?.state.lease).length,0);
 assert.ok(Object.values(initial).every(x=>Object.keys(x.automation.state).sort().join(',')==='count,dueAt,lease,max,phase,reason,scope,sequence,source,v'),'metadata allowlist');
 await a.page.waitForTimeout(500);
 assert.deepEqual(await a.page.evaluate(()=>window.syntheticSends),[],'historical marker must never send');
 await press(a,'Start');
 await waitFor(a,async()=> (await status(a)).startsWith('Armed'),'armed');
 await waitFor(a,async()=>Object.values(await slots()).some(x=>x.automation?.state.phase==='armed'),'registry armed');
 const armed=Object.values(await slots()).find(x=>x.automation?.state.phase==='armed');
 assert.equal(armed.automation.state.lease,true);
 assert.equal(armed.automation.state.count,0);
 assert.equal(armed.automation.state.max,30);
 await press(b,'Start');
 await waitFor(b,async()=> (await status(b)).startsWith('Automation stopped'),'same conversation lease denial');
 await waitFor(b,async()=>Object.values(await slots()).some(x=>x.automation?.state.reason==='lease-unavailable'),'registry lease denial');
 assert.ok(!(await status(b)).includes('Saved intent;'),'denied tab does not claim saved intent');
 const deniedSlots=await slots();
 const deniedId=Object.keys(deniedSlots).find(id=>deniedSlots[id].automation?.state.reason==='lease-unavailable');
 const holderId=Object.keys(deniedSlots).find(id=>deniedSlots[id].automation?.state.phase==='armed');
 assert.ok(deniedId&&holderId&&deniedId!==holderId,'distinct registered tabs');
 await waitFor(a,async()=>worker.evaluate(async id=>!!(await chrome.storage.session.get('chatSignalsManualIntentV1')).chatSignalsManualIntentV1?.[id],holderId),'confirmed owner intent persisted');
 const savedIntents=await worker.evaluate(async()=> (await chrome.storage.session.get('chatSignalsManualIntentV1')).chatSignalsManualIntentV1||{});
 assert.ok(!Object.prototype.hasOwnProperty.call(savedIntents,deniedId),'denied lock request never persists intent');
 await a.page.bringToFront();
 await a.page.locator('#prompt-textarea').fill('synthetic start');
 await clickActiveComposerSend(a.page);
 await waitFor(a,async()=> (await status(a)).startsWith('Ready'),'unsent draft ready');
 assert.deepEqual(await a.page.evaluate(()=>window.syntheticSends),['synthetic start'],'no automatic submission');
 assert.equal(await a.page.locator('#prompt-textarea').innerText(),'continue');
 await clickActiveComposerSend(a.page);
 await waitFor(a,async()=> (await status(a)).includes('Project completed'),'terminal stop');
 await waitFor(a,async()=>Object.values(await slots()).some(x=>x.automation?.state.reason==='ALL_DONE'),'terminal registry report');
 const terminal=Object.values(await slots()).find(x=>x.automation?.state.reason==='ALL_DONE');
 assert.equal(terminal.automation.state.count,1);assert.equal(terminal.automation.state.lease,false);
 assert.ok(terminal.automation.state.sequence>armed.automation.state.sequence);
 assert.equal(terminal.automation.state.scope,armed.automation.state.scope);
 assert.equal(JSON.stringify(terminal.automation).includes('synthetic start'),false);
 assert.deepEqual(await a.page.evaluate(()=>window.syntheticSends),['synthetic start','continue']);
 await a.page.waitForTimeout(2000);
 assert.equal(await a.page.evaluate(()=>window.syntheticSends.length),2,'no repeat after terminal marker');
 assert.deepEqual(await b.page.evaluate(()=>window.syntheticSends),[],'second tab never sends');
 await a.page.reload();await a.page.waitForSelector('#chat-signals-automation-hud');
 await waitFor(a,async()=> (await status(a)).startsWith('Idle'),'reload disarms');
 assert.deepEqual(await a.page.evaluate(()=>window.syntheticSends),[],'reload never resumes');
 await waitFor(a,async()=>Object.values(await slots()).some(x=>x.automation?.state.phase==='idle'&&x.documentToken!==terminal.documentToken),'new document idle registry');
 assert.ok(Object.values(await slots()).every(x=>x.documentToken!==terminal.documentToken),'old registration cleared');
 await press(a,'Start');
 await waitFor(a,async()=>Object.values(await slots()).some(x=>x.automation?.state.phase==='armed'),'rearmed after explicit Start');
 const pausePage=await openDashboard();
 await pausePage.waitForFunction(()=>document.querySelector('#running').textContent==='1');
 await pausePage.locator('#pause').click();
 await pausePage.waitForFunction(()=>document.querySelector('#status').textContent.includes('2 confirmed inactive'));
 await waitFor(a,async()=> (await status(a)).startsWith('Automation stopped'),'dashboard pause stopped armed run');
 assert.deepEqual(await a.page.evaluate(()=>window.syntheticSends),[],'pause never submits');
 await pausePage.close();
 await press(a,'Start');
 await waitFor(a,async()=>Object.values(await slots()).some(x=>x.automation?.state.phase==='armed'),'explicit restart after pause');
 console.log('PASS: dashboard stop-only global pause and explicit restart');
 const beforeRoute=Object.values(await slots()).find(x=>x.automation?.state.phase==='armed');
 await a.page.evaluate(()=>{history.pushState({},'', '/c/synthetic-automation-next');window.dispatchEvent(new PopStateEvent('popstate'));});
 await waitFor(a,async()=>Object.values(await slots()).some(x=>x.documentToken===beforeRoute.documentToken&&x.key!==beforeRoute.key&&x.automation?.state.phase==='idle'),'route scope reset');
 const afterRoute=Object.values(await slots()).find(x=>x.documentToken===beforeRoute.documentToken);
 assert.equal(afterRoute.automation.state.lease,false);
 assert.ok(afterRoute.automation.state.scope>beforeRoute.automation.state.scope);
 assert.equal(afterRoute.automation.state.sequence,1);
 await a.page.close();await waitFor(b,async()=>Object.values(await slots()).every(x=>x.documentToken!==beforeRoute.documentToken),'closed tab cleanup');
 console.log('PASS: installed session registry idle, arm, denial, terminal, reload, SPA scope and close');
 // New offer fixture uses a project-scoped synthetic route. No actual
 // conversation content is copied, opened or sent by rollover.
 await b.page.close();
 const h=await visit(handoffRoute);
 async function submitMarker(tab){
   await press(tab,'Start');
   await waitFor(tab,async()=> (await status(tab)).startsWith('Armed'),'handoff armed');
   await tab.page.locator('#prompt-textarea').fill('synthetic handoff request');
   await clickActiveComposerSend(tab.page);
   await waitFor(tab,async()=> (await status(tab)).includes('Context handoff required'),'context terminal');
 }
 await submitMarker(h);
 assert.equal((await status(h)).includes('handoff available'),false,'default off');
 assert.deepEqual(await h.page.evaluate(()=>window.syntheticSends),['synthetic handoff request']);
 await h.page.reload();await h.page.waitForSelector('#chat-signals-automation-hud');
 await waitFor(h,async()=> (await status(h)).startsWith('Idle'),'reload idle');
 await h.page.waitForFunction(()=>['idle','finished'].includes(document.documentElement.dataset.chatSignalsState));
 await press(h,'⚙');
 const labelNode=(await hud(h)).find(n=>n.nodeName==='LABEL'&&label(n)==='Offer context handoff (manual)');
 assert.ok(labelNode,'handoff setting exists');
 const checkbox=flatten(labelNode).find(n=>n.nodeName==='INPUT');
 assert.ok(checkbox,'handoff checkbox exists');
 await clickHudNode(h,checkbox,'handoff opt-in');
 await waitFor(h,async()=>worker.evaluate(async()=> (await chrome.storage.local.get('chatSignalsAutomationV1.rolloverOffer'))['chatSignalsAutomationV1.rolloverOffer']===true),'opt-in saved');
 await press(h,'⚙');
 await waitFor(h,async()=> (await hud(h)).some(n=>attr(n,'id')==='settings'&&attr(n,'hidden')!==null),'settings closed');
 await h.page.waitForFunction(()=>['idle','finished'].includes(document.documentElement.dataset.chatSignalsState));
 const pageCount=context.pages().length;
 await submitMarker(h);
 await waitFor(h,async()=> (await status(h)).includes('handoff available'),'manual offer visible');
 assert.ok((await hud(h)).some(n=>n.nodeName==='SMALL'&&label(n).includes('Remaining manual follow-ups: 30')));
 assert.equal(context.pages().length,pageCount,'no automatic new tab');
 // Use CDP to locate the closed-shadow textarea; all interactions are
 // trusted browser input, no page-accessible production test hook.
 const inputNode=(await hud(h)).find(n=>attr(n,'id')==='checkpoint-input');
 assert.ok(inputNode,'checkpoint input');
 await clickHudNode(h,inputNode,'checkpoint input');
 await h.page.keyboard.insertText('Synthetic repo checkpoint: finish test gate.');
 await press(h,'Prepare resume prompt');
 const preview=(await hud(h)).find(n=>attr(n,'id')==='checkpoint-preview');
 assert.ok(preview&&attr(preview,'hidden')===null,'preview available');
 const previewBounds=await h.page.locator('#chat-signals-automation-hud').boundingBox();
 const viewport=h.page.viewportSize();
 assert.ok(previewBounds&&previewBounds.y>=0&&previewBounds.y+previewBounds.height<=viewport.height+1,
   'expanding handoff preview keeps HUD inside viewport: '+JSON.stringify(previewBounds));
 const {object}=await h.cdp.send('DOM.resolveNode',{nodeId:preview.nodeId});
 const {result:previewValue}=await h.cdp.send('Runtime.callFunctionOn',{objectId:object.objectId,functionDeclaration:'function(){return this.value;}',returnByValue:true});
 assert.ok(previewValue.value.endsWith('Synthetic repo checkpoint: finish test gate.'),'exact explicit checkpoint');
 assert.equal(JSON.stringify(await worker.evaluate(async()=>chrome.storage.local.get(null))).includes('Synthetic repo checkpoint'),false,'checkpoint not persisted');
 assert.deepEqual(await h.page.evaluate(()=>window.syntheticSends),['synthetic handoff request'],'no rollover send');
 // A mismatched project link must not open a tab.
 await h.page.evaluate(()=>document.querySelector('nav a').href='/g/g-p-other/project');
 await press(h,'Open project / new chat');
 assert.equal(context.pages().length,pageCount,'wrong scope refused');
 await h.page.evaluate(()=>document.querySelector('nav a').href='/g/g-p-synthetic/project');
 // A failed click must not become an unhandled event rejection during
 // context teardown; report the original failure with synthetic status.
 const opened=context.waitForEvent('page',{timeout:15000}).then(page=>({page}),error=>({error}));
 await press(h,'Open project / new chat');
 const outcome=await opened;
 assert.ok(outcome.page,'matching handoff must open one tab; '+String(outcome.error||'')+'; HUD='+await status(h));
 const next=outcome.page;
 // Extension-created navigation can precede Playwright's route attachment.
 // DNS for the real host is blocked in this disposable fixture. Once the
 // exact browser-created tab is attached, explicitly load the intercepted
 // landing document in that same tab (not a replacement tab).
 // Wait for the source-side worker acknowledgement, not the initial
 // browser navigation (which may have failed against the DNS guard).
 await waitFor(h,async()=> (await hud(h)).some(n=>n.nodeName==='SMALL'&&label(n).startsWith('Opening requested.')),'background handoff acknowledgement');
 assert.equal(context.pages().length,pageCount+1,'exactly one destination created');
 await next.route(landing,r=>r.fulfill({status:200,contentType:'text/html',body:html}));
 await next.goto(landing,{waitUntil:'domcontentloaded'});
 await next.waitForFunction(()=>Array.isArray(window.syntheticSends),{},{timeout:10000});
 await next.waitForSelector('#chat-signals-automation-hud');
 assert.equal(h.page.url(),handoffRoute,'source route preserved');
 assert.deepEqual(await next.evaluate(()=>window.syntheticSends),[],'destination has no submitted text');
 await h.page.bringToFront();
 const openButton=(await hud(h)).find(n=>n.nodeName==='BUTTON'&&label(n)==='Open project / new chat');
 assert.ok(openButton&&attr(openButton,'disabled')!==null,'one-shot navigation disabled');
 const destination={page:next,cdp:await context.newCDPSession(next)};
 assert.ok((await hud(destination)).some(n=>attr(n,'id')==='received-checkpoint'&&attr(n,'hidden')!==null),'landing cannot expose checkpoint');
 await next.evaluate(url=>{document.querySelector('#turns').replaceChildren();history.pushState({},'',url);window.dispatchEvent(new PopStateEvent('popstate'));},assigned);
 await waitFor(destination,async()=>await next.evaluate(()=>document.documentElement.dataset.chatSignalsState==='idle'),'destination observer idle');
 await waitFor(destination,async()=>Object.values(await slots()).some(x=>x.automation?.state.phase==='idle'&&x.documentToken!==undefined&&x.key!==undefined)&& (await hud(destination)).some(n=>n.nodeName==='BUTTON'&&label(n)==='Receive checkpoint'&&attr(n,'hidden')===null&&attr(n,'disabled')===null),'destination review ready');
 await press(destination,'Receive checkpoint');
 await waitFor(destination,async()=> (await hud(destination)).some(n=>attr(n,'id')==='received-checkpoint'&&attr(n,'hidden')===null),'destination review received');
 const received=(await hud(destination)).find(n=>attr(n,'id')==='received-checkpoint');
 const {object:receivedObject}=await destination.cdp.send('DOM.resolveNode',{nodeId:received.nodeId});
 const {result:receivedValue}=await destination.cdp.send('Runtime.callFunctionOn',{objectId:receivedObject.objectId,functionDeclaration:'function(){return this.value;}',returnByValue:true});
 assert.equal(receivedValue.value,previewValue.value,'one-use exact checkpoint delivery');
 assert.deepEqual(await next.evaluate(()=>window.syntheticSends),[],'review never submits');
 assert.equal(JSON.stringify(await slots()).includes('Synthetic repo checkpoint'),false,'no session checkpoint storage');
 await next.close();
 console.log('PASS: source-preserving destination opening and one-use review-only checkpoint delivery');
 await h.page.locator('#prompt-textarea').click();
 await waitFor(h,async()=>!(await status(h)).includes('handoff available'),'manual intervention clears offer');
 const cleared=(await hud(h)).find(n=>attr(n,'id')==='checkpoint-preview');
 assert.ok(cleared&&attr(cleared,'hidden')!==null,'preview cleared on cancellation');
 await h.page.reload();await h.page.waitForSelector('#chat-signals-automation-hud');
 await waitFor(h,async()=> (await status(h)).startsWith('Idle'),'reload cannot restore offer');
 assert.deepEqual(await h.page.evaluate(()=>window.syntheticSends),[]);
 console.log('PASS: installed context marker opt-in, default off, remaining budget, no transfer, manual cancellation and reload');
 await h.page.close();
 for(const [i,target] of noticeRoutes.entries()){
   const tab=await visit(target);
   const pages=context.pages().length;
   await press(tab,'Start');
   await waitFor(tab,async()=> (await status(tab)).startsWith('Armed'),'length fixture armed');
   await tab.page.locator('#prompt-textarea').fill('synthetic length request');
   await clickActiveComposerSend(tab.page);
   await waitFor(tab,async()=> (await status(tab)).startsWith('Automation stopped'),'length fixture stopped');
   assert.equal((await status(tab)).includes('handoff available'),i===0,'strict vs ambiguous or mixed status');
   assert.deepEqual(await tab.page.evaluate(()=>window.syntheticSends),['synthetic length request'],'no length rollover send');
   assert.equal(context.pages().length,pages,'no rollover tab');
   await tab.page.close();
 }
 console.log('PASS: installed strict length notice offers guidance, ambiguous and mixed notices do not, no rollover send');
 // Fresh unassigned chat: arm before first manual Send, then assign a
 // conversation in the same document. No first prompt is automated.
 for(const [landingURL,assignedURL] of [[newRoute,newAssigned],[newProject,projectAssigned],[shellRoute,shellAssigned],[paramRoute,paramAssigned],[transientRoute,transientAssigned],[dualMainRoute,dualMainAssigned]]){
   const fresh=await visit(landingURL);
   await press(fresh,'Start');
   await waitFor(fresh,async()=> (await status(fresh)).includes('first message in this new chat'),'new chat armed');
   assert.deepEqual(await fresh.page.evaluate(()=>window.syntheticSends),[]);
   if(landingURL===paramRoute)await fresh.page.evaluate(()=>{window.syntheticRemount();history.replaceState({},'', '/?model=synthetic&view=qa');});
   await fresh.page.locator('#prompt-textarea').fill('synthetic first prompt');
   await clickActiveComposerSend(fresh.page);
   await waitFor(fresh,async()=>fresh.page.url()===assignedURL,'first conversation assigned');
   await waitFor(fresh,async()=> (await status(fresh)).startsWith('Ready'),'new chat unsent draft ready');
   assert.deepEqual(await fresh.page.evaluate(()=>window.syntheticSends),['synthetic first prompt'],'no automatic submission');
   await clickActiveComposerSend(fresh.page);
   await waitFor(fresh,async()=> (await status(fresh)).includes('Project completed'),'new chat terminal');
   assert.deepEqual(await fresh.page.evaluate(()=>window.syntheticSends),['synthetic first prompt','continue']);
   if(landingURL===dualMainRoute){const phases=await fresh.page.evaluate(()=>window.syntheticPreFooterPhase);assert.equal(phases.length,2);assert.ok(phases.every(p=>p&&p!=='finished'),'user Copy cannot finish either epoch before assistant footer');}
   await fresh.page.close();
 }
 console.log('PASS: root and project empty chat, intermediate unassigned route, dual-main role-qualified shell, manual first send, assigned conversation lock and single continuation');
 const mismatch=await visit(mismatchRoute);
 await press(mismatch,'Start');
 await waitFor(mismatch,async()=> (await status(mismatch)).includes('first message in this new chat'),'mismatch fixture armed');
 await mismatch.page.locator('#prompt-textarea').fill('synthetic first prompt');
 await clickActiveComposerSend(mismatch.page);
 await waitFor(mismatch,async()=> (await status(mismatch)).includes('Assigned conversation scope did not match'),'different project scope rejected');
 await mismatch.page.waitForTimeout(6000);
 assert.deepEqual(await mismatch.page.evaluate(()=>window.syntheticSends),['synthetic first prompt']);
 await mismatch.page.close();
 console.log('PASS: provisional new chat refuses assigned conversation in another scope');
 for(const mode of ['stop','reload']){
   const fresh=await visit(newRoute);
   await press(fresh,'Start');
   await waitFor(fresh,async()=> (await status(fresh)).includes('first message in this new chat'),'new chat armed for cancellation');
   if(mode==='stop')await press(fresh,'Stop');
   else {await fresh.page.reload();await fresh.page.waitForSelector('#chat-signals-automation-hud');}
   await fresh.page.locator('#prompt-textarea').fill('synthetic canceled arm');
   await clickActiveComposerSend(fresh.page);
   await waitFor(fresh,async()=>fresh.page.url()===newAssigned,'manual chat assignment');
   await fresh.page.waitForTimeout(6000);
   assert.deepEqual(await fresh.page.evaluate(()=>window.syntheticSends),['synthetic canceled arm'],mode+' cancels new chat automation');
   await fresh.page.close();
 }
 console.log('PASS: new chat stop and reload cancel provisional arming');
 // QoL tests run in their own synthetic chat, after the automation gates.
 const qtab=await visit(qolRoute);
 await qtab.page.evaluate(()=>{
   const main=document.querySelector('main'),turns=document.querySelector('#turns'),form=document.querySelector('form');
   document.querySelector('nav').style.display='none';
   document.body.style.margin='0';
   main.style.paddingBottom='100px';
   form.style.cssText='position:fixed;bottom:0;left:0;width:100%;height:80px;background:white';
   turns.firstElementChild.style.height='1000px';
   const body=turns.lastElementChild.querySelector('.markdown');
   const block=document.createElement('div');block.style.height='1200px';
   const copy=document.createElement('button');copy.type='button';copy.setAttribute('aria-label','Copy code');copy.textContent='Copy code';
   const pre=document.createElement('pre');pre.textContent='Synthetic code';block.append(copy,pre);body.append(block);
   window.syntheticCopies=0;copy.addEventListener('click',()=>window.syntheticCopies++);
   const input=document.createElement('input');input.type='file';input.accept='.txt';input.hidden=true;form.append(input);
   window.syntheticUploads=[];
   input.addEventListener('change',async()=>{const file=input.files[0];window.syntheticUploads.push({type:file.type,text:await file.text(),name:file.name});});
 });
 for(const name of ['↑ Previous message','↓ Next message','Copy visible block','Attach clipboard as .txt']){
   const node=(await hud(qtab)).find(n=>n.nodeName==='BUTTON'&&label(n)===name);
   assert.ok(node,'QoL button exists');
   // Navigation buttons are hidden by their shared parent.
   if(name.includes('message'))assert.ok((await hud(qtab)).some(n=>attr(n,'id')==='message-jump'&&attr(n,'hidden')!==null));
   else assert.notEqual(attr(node,'hidden'),null,'default off');
 }
 await press(qtab,'⚙');
 async function enable(labelText,key){
   const node=(await hud(qtab)).find(n=>n.nodeName==='LABEL'&&label(n)===labelText);
   assert.ok(node,'QoL setting exists');
   const input=flatten(node).find(n=>n.nodeName==='INPUT');
   await clickHudNode(qtab,input,'QoL preference');
   await waitFor(qtab,async()=>worker.evaluate(async k=>(await chrome.storage.local.get(k))[k]===true,'chatSignalsAutomationV1.'+key),'QoL preference saved');
 }
 await enable('Current-message navigation','messageJump');
 await enable('Sticky copy (visible block)','stickyCopy');
 await enable('Clipboard text attachment','textAttachment');
 await press(qtab,'⚙');
 await qtab.page.evaluate(()=>window.scrollTo(0,0));
 await press(qtab,'↓ Next message');
 await qtab.page.waitForFunction(()=>window.scrollY>800);
 await press(qtab,'Copy visible block');
 await qtab.page.waitForFunction(()=>window.syntheticCopies===1);
 await press(qtab,'↑ Previous message');
 await qtab.page.waitForFunction(()=>window.scrollY<50);
 await context.grantPermissions(['clipboard-read','clipboard-write'],{origin:'https://chatgpt.com'});
 await qtab.page.locator('#prompt-textarea').fill('synthetic draft');
 await qtab.page.evaluate(()=>navigator.clipboard.writeText('Synthetic clipboard attachment'));
 await press(qtab,'Attach clipboard as .txt');
 await qtab.page.waitForFunction(()=>window.syntheticUploads.length===1);
 const upload=await qtab.page.evaluate(()=>window.syntheticUploads[0]);
 assert.equal(upload.text,'Synthetic clipboard attachment');assert.equal(upload.type,'text/plain');assert.match(upload.name,/^clipboard-.*\.txt$/);
 assert.equal(await qtab.page.locator('#prompt-textarea').textContent(),'synthetic draft');
 assert.deepEqual(await qtab.page.evaluate(()=>window.syntheticSends),[],'QoL never submits');
 await press(qtab,'Attach clipboard as .txt');
 assert.equal(await qtab.page.evaluate(()=>window.syntheticUploads.length),1,'existing file prevents second upload');
 assert.equal(JSON.stringify(await worker.evaluate(async()=>chrome.storage.local.get(null))).includes('Synthetic clipboard attachment'),false);
 await qtab.page.close();
 console.log('PASS: installed opt-in QoL navigation, native copy and one-shot clipboard attachment without submit');
 console.log('PASS: staged installed automation, trusted arm, conversation lock, fresh completion, single continuation, terminal stop and reload');
}finally{
 if(context)await context.close();
 await rm(temp,{recursive:true,force:true});
}
