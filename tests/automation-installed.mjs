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
const html=`<!doctype html><html><head><title>Synthetic automation</title></head><body>
<main><section id="turns">
<article data-testid="conversation-turn-old-user"><div data-message-author-role="user" data-message-id="old-user">Synthetic old user</div></article>
<article data-testid="conversation-turn-old-assistant"><div data-message-author-role="assistant" data-message-id="old-assistant"><div class="markdown"><p>[[CONTINUE]]</p></div></div><button type="button" aria-label="Copy">Copy</button></article>
</section>
<form><div id="prompt-textarea" contenteditable="true" style="min-height:36px;border:1px solid gray"><p><br></p></div><button type="button" data-testid="send-button" disabled>Send</button></form>
</main><script>
window.syntheticSends=[];
const editor=document.querySelector('#prompt-textarea'),send=document.querySelector('[data-testid="send-button"]'),turns=document.querySelector('#turns');
editor.addEventListener('input',()=>{send.disabled=!editor.textContent.trim();});
send.addEventListener('click',()=>{
 const text=editor.textContent.trim();if(!text||send.disabled)return;
 window.syntheticSends.push(text);
 const n=window.syntheticSends.length;
 editor.innerHTML='<p><br></p>';send.disabled=true;
 const u=document.createElement('article');u.dataset.testid='conversation-turn-user-'+n;
 u.innerHTML='<div data-message-author-role="user" data-message-id="synthetic-u'+n+'">Synthetic user</div>';turns.append(u);
 const a=document.createElement('article');a.dataset.testid='conversation-turn-assistant-'+n;
 a.innerHTML='<div data-message-author-role="assistant" data-message-id="synthetic-a'+n+'"><div class="markdown"></div></div>';turns.append(a);
 const stop=document.createElement('button');stop.type='button';stop.dataset.testid='stop-button';stop.textContent='Stop';document.querySelector('form').append(stop);
 setTimeout(()=>{
   a.querySelector('.markdown').innerHTML='<p>'+ (n===1?'[[CONTINUE]]':'[[ALL_DONE]]') +'</p>';
   const copy=document.createElement('button');copy.type='button';copy.setAttribute('aria-label','Copy');copy.textContent='Copy';a.append(copy);stop.remove();
 },1500);
});
</script></body></html>`;

let context;
try{
 await mkdir(staged,{recursive:true});
 for(const dir of ['src','icons'])await cp(path.join(root,dir),path.join(staged,dir),{recursive:true});
 const manifest=JSON.parse(await readFile(path.join(root,'manifest.json'),'utf8'));
 const scripts=manifest.content_scripts[0].js;
 const modules=names.map(n=>'src/automation-'+n+'.js');
 if(!modules.every(p=>scripts.includes(p))){
   assert.ok(modules.every(p=>!scripts.includes(p)),'partial activation');
   scripts.splice(scripts.indexOf('src/content.js'),0,...modules);
 }
 await writeFile(path.join(staged,'manifest.json'),JSON.stringify(manifest));
 context=await chromium.launchPersistentContext(profile,{channel:'chromium',headless:true,
   args:['--disable-extensions-except='+staged,'--load-extension='+staged],viewport:{width:1280,height:850}});
 await context.route('**/*',r=>r.request().url()===route?r.fulfill({status:200,contentType:'text/html',body:html}):r.abort());
 async function visit(){
   const page=await context.newPage();await page.goto(route);
   await page.waitForSelector('#chat-signals-automation-hud');
   await page.waitForFunction(()=>document.documentElement.dataset.chatSignalsState==='idle');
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
   throw Error('Timed out: '+description);
 }
 async function status(tab){return label((await hud(tab)).find(n=>attr(n,'id')==='status')||{children:[]});}
 async function press(tab,name){
   let button;
   await waitFor(tab,async()=>{
     button=(await hud(tab)).find(n=>n.nodeName==='BUTTON'&&label(n)===name);
     return button&&attr(button,'disabled')===null;
   },name+' enabled');
   const {model}=await tab.cdp.send('DOM.getBoxModel',{nodeId:button.nodeId});
   const q=model.content;
   await tab.page.bringToFront();
   await tab.page.mouse.click((q[0]+q[4])/2,(q[1]+q[5])/2);
 }
 const a=await visit(),b=await visit();
 await a.page.waitForTimeout(500);
 assert.deepEqual(await a.page.evaluate(()=>window.syntheticSends),[],'historical marker must never send');
 await press(a,'Start');
 await waitFor(a,async()=> (await status(a)).startsWith('Armed'),'armed');
 await press(b,'Start');
 await waitFor(b,async()=> (await status(b)).startsWith('Automation stopped'),'same conversation lease denial');
 await a.page.bringToFront();
 await a.page.locator('#prompt-textarea').fill('synthetic start');
 await a.page.locator('[data-testid="send-button"]').click();
 await waitFor(a,async()=> (await a.page.evaluate(()=>window.syntheticSends.length))===2,'single automatic continue');
 await waitFor(a,async()=> (await status(a)).includes('Project completed'),'terminal stop');
 assert.deepEqual(await a.page.evaluate(()=>window.syntheticSends),['synthetic start','continue']);
 await a.page.waitForTimeout(2000);
 assert.equal(await a.page.evaluate(()=>window.syntheticSends.length),2,'no repeat after terminal marker');
 assert.deepEqual(await b.page.evaluate(()=>window.syntheticSends),[],'second tab never sends');
 await a.page.reload();await a.page.waitForSelector('#chat-signals-automation-hud');
 await waitFor(a,async()=> (await status(a)).startsWith('Idle'),'reload disarms');
 assert.deepEqual(await a.page.evaluate(()=>window.syntheticSends),[],'reload never resumes');
 console.log('PASS: staged installed automation, trusted arm, conversation lock, fresh completion, single continuation, terminal stop and reload');
}finally{
 if(context)await context.close();
 await rm(temp,{recursive:true,force:true});
}
