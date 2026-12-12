// Isolated Firefox + Chromium smoke. Synthetic intercepted ChatGPT pages only.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {firefox,chromium} from 'playwright';
const read=name=>readFile(new URL('../'+name,import.meta.url),'utf8');
const scripts=await Promise.all(['src/color.js','src/state.js','src/alerts.js','src/chime.js','src/automation-dom.js','src/content.js'].map(read));
const html='<!doctype html><html><head><title>Synthetic Chat</title>'+
  '<link rel="icon" href="/synthetic-icon-a.ico" type="image/x-icon" sizes="16x16">'+
  '<link rel="icon" href="/synthetic-icon-b.svg" type="image/svg+xml" sizes="any">'+
  '</head><body>'+
  '<main><article data-testid="conversation-turn-old"><div data-message-author-role="assistant">'+
  '<button aria-label="Copy">Copy</button></div></article>'+
  '<form id="composer"><textarea id="prompt-textarea"></textarea></form></main></body></html>';
for(const [name,engine] of [['firefox',firefox],['chromium',chromium]]){
  const browser=await engine.launch({headless:true});
  const context=await browser.newContext({viewport:{width:1280,height:850}});
  const page=await context.newPage();
  try{
    // Run the native automation DOM acceptance fixture in both engines.
    // The file uses only synthetic markup and local repository scripts.
    const automation=await context.newPage();
    try{
      await automation.goto(new URL('./automation-browser.html',import.meta.url).href);
      const result=await automation.locator('#result').textContent();
      assert.match(result||'',/^PASS [0-9]+$/,name+': '+result);
      assert.ok(Number(result.slice(5))>=23,name+': incomplete automation fixture');
      console.log('PASS '+name+': '+result.slice(5)+' automation DOM assertions');
    }finally{await automation.close();}
    // Trusted real-browser interaction on an isolated extension-owned HUD.
    // Retain its closed shadow only in this disposable synthetic fixture.
    const hudPage=await context.newPage();
    try{
      await hudPage.setViewportSize({width:1000,height:700});
      await hudPage.setContent('<!doctype html><html><body><textarea id="synthetic-composer">unchanged</textarea></body></html>');
      for(const file of ['src/automation-settings.js','src/automation-hud.js'])
        await hudPage.addScriptTag({content:await read(file)});
      await hudPage.evaluate(async()=>{
        const attach=Element.prototype.attachShadow;
        let shadow=null;
        Element.prototype.attachShadow=function(options){
          const result=attach.call(this,options);
          if(this.id==='chat-signals-automation-hud')shadow=result;
          return result;
        };
        const counters={start:0,stop:0,write:0};
        let hud;
        try{
          hud=await ChatSignalsAutomationHUD.mount({document,
            store:{read:async()=>ChatSignalsAutomationSettings.normalize(),write:async()=>{counters.write++;}},
            onStart:()=>{counters.start++;},onStop:()=>{counters.stop++;}});
        }finally{Element.prototype.attachShadow=attach;}
        if(!hud||!shadow)throw Error('synthetic HUD not mounted');
        window.__hudFixture={hud,shadow,counters};
        hud.update({phase:'waiting',seconds:42,source:'agent'});
      });
      const bounds=()=>hudPage.evaluate(()=>{
        const r=document.getElementById('chat-signals-automation-hud').getBoundingClientRect();
        return {left:r.left,top:r.top,right:r.right,bottom:r.bottom};
      });
      const point=label=>hudPage.evaluate(label=>{
        const button=[...__hudFixture.shadow.querySelectorAll('button')].find(b=>b.textContent===label);
        const r=button.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};
      },label);
      const handle=await hudPage.evaluate(()=>{const r=__hudFixture.shadow.querySelector('strong').getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};});
      const expanded=await bounds();
      await hudPage.mouse.move(handle.x,handle.y);await hudPage.mouse.down();
      await hudPage.mouse.move(1,1,{steps:5});await hudPage.mouse.up();
      let rect=await bounds();
      assert.ok(rect.left>=0&&rect.top>=0&&rect.left<=9&&rect.top<=9,name+': drag clamped to top left');
      const compact=await point('−');await hudPage.mouse.click(compact.x,compact.y);
      assert.equal(await hudPage.evaluate(()=>__hudFixture.shadow.getElementById('hud-details').hidden),true);
      assert.match(await hudPage.evaluate(()=>__hudFixture.shadow.getElementById('status').textContent),/0:42/);
      const compactBounds=await bounds();assert.ok(compactBounds.bottom-compactBounds.top<=expanded.bottom-expanded.top,name+': compact HUD cannot grow taller');
      await hudPage.evaluate(()=>__hudFixture.shadow.getElementById('hud-move').focus());
      await hudPage.keyboard.press('ArrowRight');
      const moved=await bounds();assert.ok(moved.left>=rect.left+15,name+': keyboard moves focused handle');
      await hudPage.keyboard.press('Home');
      const restored=await bounds();
      // Home resets to the default anchor for the CURRENT compact dimensions,
      // not the earlier expanded panel geometry.
      assert.ok(Math.abs(restored.right-988)<=1&&Math.abs(restored.bottom-604)<=1,
        name+': reset anchors to default corner '+JSON.stringify(restored));
      await hudPage.setViewportSize({width:420,height:320});
      await hudPage.waitForFunction(()=>{
        const r=document.getElementById('chat-signals-automation-hud').getBoundingClientRect();
        return r.left>=0&&r.top>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1;
      });
      const stop=await point('Stop');await hudPage.mouse.click(stop.x,stop.y);
      assert.deepEqual(await hudPage.evaluate(()=>__hudFixture.counters),{start:0,stop:1,write:0});
      assert.equal(await hudPage.locator('#synthetic-composer').inputValue(),'unchanged');
      const hidden=()=>hudPage.evaluate(()=>__hudFixture.shadow.getElementById('hud-panel').hidden);
      const expand=await point('+');await hudPage.mouse.click(expand.x,expand.y);
      const dismiss=await point('×');await hudPage.mouse.click(dismiss.x,dismiss.y);
      assert.equal(await hidden(),false,name+': active HUD cannot be dismissed');
      await hudPage.evaluate(()=>__hudFixture.hud.update({phase:'idle',intentStatus:'disarmed'}));
      const idleDismiss=await point('×');await hudPage.mouse.click(idleDismiss.x,idleDismiss.y);
      assert.equal(await hidden(),true);
      const restore=await point('Restore HUD');await hudPage.mouse.click(restore.x,restore.y);
      assert.equal(await hidden(),false);
      const again=await point('×');await hudPage.mouse.click(again.x,again.y);
      assert.equal(await hidden(),true);
      await hudPage.evaluate(()=>__hudFixture.hud.update({phase:'active'}));
      assert.equal(await hidden(),false,name+': active transition restores Stop');
      assert.deepEqual(await hudPage.evaluate(()=>__hudFixture.counters),{start:0,stop:1,write:0});
      await hudPage.evaluate(()=>__hudFixture.hud.dispose());
      assert.equal(await hudPage.locator('#chat-signals-automation-hud').count(),0);
      console.log('PASS '+name+': trusted HUD drag, compact, keyboard, reset, resize and Stop');
    }finally{await hudPage.close();}
    // Full content owner, DOM, state tracker, identity, bridge, controller,
    // runtime and real Web Locks. The extension messaging boundary alone is
    // synthetic here; all requests stay inside this disposable browser.
    for(const scenario of [
      {label:'existing',initial:'/c/synthetic-existing',assigned:'/c/synthetic-existing'},
      {label:'regular-new',initial:'/',assigned:'/c/synthetic-assigned'},
      {label:'nested-shell-new',initial:'/',assigned:'/c/synthetic-nested-shell',nestedShell:true},
      {label:'mixed-identity-new',initial:'/',assigned:'/c/synthetic-mixed-identity',nestedShell:true,mixedIdentity:true},
      {label:'landmark-shell-new',initial:'/',assigned:'/c/synthetic-landmark-shell',landmarkShell:true},
      {label:'same-turn-conflict-review',initial:'/',assigned:'/c/synthetic-review-conflict',reviewOnly:true},
      {label:'pending-identity-hydrates',initial:'/',assigned:'/c/synthetic-hydrates',reviewOnly:true,hydrate:true},
      {label:'project-new',initial:'/g/g-p-synthetic/project',assigned:'/g/g-p-synthetic/c/synthetic-assigned'}
    ]){
      const firstPage=await context.newPage();
      try{
        const old=scenario.label==='existing'?'<article data-turn-key="old-user"><div data-message-author-role="user" data-message-id="old-user">Earlier example</div></article><article data-turn-key="old-assistant"><div data-message-author-role="assistant" data-message-id="old-assistant"><div class="markdown"><p>Earlier reply</p><p>[[CONTINUE]]</p></div></div><button aria-label="Copy">Copy</button></article>':'';
        const markup='<!doctype html><html><head><title>Synthetic first turn</title></head><body><main>'+old+
          '<form><div id="prompt-textarea" contenteditable="true" role="textbox" style="min-height:24px">Example prompt</div><button type="button" data-testid="send-button">Send</button></form></main></body></html>';
        await firstPage.route('https://chatgpt.com/**',route=>route.fulfill({status:200,contentType:'text/html',body:markup}));
        await firstPage.goto('https://chatgpt.com'+scenario.initial);
        await firstPage.evaluate(({assigned,nestedShell,mixedIdentity,reviewOnly,hydrate,landmarkShell})=>{
          const fixture={shadow:null,sends:0,arms:0,clears:0,registration:null};
          window.__firstTurnFixture=fixture;
          const original=Element.prototype.attachShadow;
          Element.prototype.attachShadow=function(options){
            const result=original.call(this,options);
            if(this.id==='chat-signals-automation-hud')fixture.shadow=result;
            return result;
          };
          const store={get:async()=>({'chatSignalsAutomationV1.prepareDraft':Boolean(reviewOnly&&!hydrate),'chatSignalsAutomationV1.delay':1,
            'chatSignalsAutomationV1.desktop.ready':false}),set:async()=>{}};
          Object.defineProperty(window,'chrome',{configurable:true,value:{storage:{local:store},runtime:{
            onMessage:{addListener(){},removeListener(){}},
            connect({name}){
              const event=()=>{const listeners=[];return {addListener:fn=>listeners.push(fn),fire:v=>{for(const fn of listeners)fn(v);}};};
              let closed=false;
              const a={name,onMessage:event(),onDisconnect:event()},b={name,sender:{},onMessage:event(),onDisconnect:event()};
              a.disconnect=b.disconnect=()=>{if(closed)return;closed=true;a.onDisconnect.fire();b.onDisconnect.fire();};
              a.postMessage=v=>{if(closed)throw Error('closed');b.onMessage.fire(v);};
              b.postMessage=v=>{if(closed)throw Error('closed');a.onMessage.fire(v);};
              fixture.broker??=ChatSignalsAutomationLease.broker({authorize:(_sender,p)=>{
                const r=fixture.registration;
                return !!r&&p.key===r.key&&p.documentToken===r.documentToken&&p.scope===r.scope;
              }});
              fixture.broker.attach(b);fixture.portRequests=(fixture.portRequests||0)+1;return a;
            },
            sendMessage(message,callback){
              let answer={ok:true};
              if(message.type==='chat-signals-register'){
                fixture.registration={key:message.key,documentToken:message.documentToken,scope:message.automationScope};
                answer={hex:'#123456',automationRegistered:true,intent:'disarmed'};
              }else if(message.type==='chat-signals-manual-intent/v1'){
                const registration=fixture.registration;
                if(!registration||message.key!==registration.key||message.documentToken!==registration.documentToken||message.scope!==registration.scope)answer={ok:false};
                else if(message.action==='arm'){fixture.arms++;answer={ok:true,intent:'await-manual'};}
                else if(message.action==='clear'){fixture.clears++;answer={ok:true,intent:'disarmed'};}
                else answer={ok:true,intent:fixture.arms>fixture.clears?'await-manual':'disarmed'};
              }
              if(typeof callback==='function')setTimeout(()=>callback(answer),0);
            }
          }}});
          Object.defineProperty(window,'browser',{configurable:true,value:{storage:{local:store}}});
          const form=document.querySelector('form'),editor=document.getElementById('prompt-textarea'),send=form.querySelector('button');
          send.addEventListener('click',()=>{
            fixture.sends++;
            if(fixture.sends!==1)return;
            if(location.pathname!==assigned)history.pushState({},'',assigned);
            form.insertAdjacentHTML('beforebegin','<article data-turn-key="fresh-user"><div data-message-author-role="user" data-message-id="fresh-user">Example prompt</div></article><article data-turn-key="fresh-assistant"><div data-message-author-role="assistant" data-message-id="fresh-assistant"><div class="markdown"><p>Example reply</p></div></div></article>');
            if(nestedShell){
              const user=document.querySelector('[data-turn-key="fresh-user"]');
              user.setAttribute('data-turn','user');
              if(mixedIdentity)user.setAttribute('data-message-id','synthetic-fresh-message');
              user.innerHTML='<div data-conversation-role="user"><div data-content-search-unit-key="synthetic-fresh:user">Example prompt</div></div>';
            }
            if(landmarkShell){
              const user=document.querySelector('[data-turn-key="fresh-user"]');
              user.innerHTML='<aside data-conversation-role="user">Example</aside><div><div data-content-search-unit-key="fixture-shell:user">Example prompt</div></div>';
            }
            if(reviewOnly){
              const user=document.querySelector('[data-turn-key="fresh-user"]');
              user.setAttribute('data-turn','user');user.setAttribute('data-message-id','synthetic-conflict');
            }
            editor.textContent='';send.disabled=true;
            const stop=document.createElement('button');stop.type='button';stop.dataset.testid='stop-button';stop.textContent='Stop generating';form.append(stop);
            fixture.finish=()=>{
              if(hydrate){
                const user=document.querySelector('[data-turn-key="fresh-user"]');
                user.removeAttribute('data-message-id');user.removeAttribute('data-turn');
                user.querySelector('[data-message-author-role="user"]').setAttribute('data-message-id','synthetic-server-user');
              }
              stop.remove();
              const article=document.querySelector('[data-turn-key="fresh-assistant"]');
              article.querySelector('.markdown').insertAdjacentHTML('beforeend','<p>[[CONTINUE]]</p>');
              article.insertAdjacentHTML('beforeend','<button aria-label="Copy">Copy</button>');
            };
          });
        },scenario);
        const manifest=JSON.parse(await read('manifest.json'));
        for(const file of manifest.content_scripts[0].js)await firstPage.addScriptTag({content:await read(file)});
        await firstPage.waitForFunction(()=>{const s=__firstTurnFixture.shadow;return s&&[...s.querySelectorAll('button')].some(b=>b.textContent==='Start'&&!b.disabled);});
        if(scenario.label==='existing')await firstPage.waitForFunction(()=>!!__firstTurnFixture.registration&&document.documentElement.dataset.chatSignalsState==='idle');
        const start=await firstPage.evaluate(()=>{
          const button=[...__firstTurnFixture.shadow.querySelectorAll('button')].find(b=>b.textContent==='Start');
          const r=button.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};
        });
        if(scenario.reviewOnly&&!scenario.hydrate){
          const point=await firstPage.evaluate(()=>{const b=[...__firstTurnFixture.shadow.querySelectorAll('button')].find(b=>b.textContent==='Record diagnostics');const r=b.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};});
          await firstPage.mouse.click(point.x,point.y);
          assert.equal(await firstPage.evaluate(()=>[...__firstTurnFixture.shadow.querySelectorAll('button')].find(b=>b.textContent==='Download diagnostics').disabled),false,'explicitly enabled diagnostics');
        }
        const currentStart=await firstPage.evaluate(()=>{const b=[...__firstTurnFixture.shadow.querySelectorAll('button')].find(b=>b.textContent==='Start');const r=b.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};});
        await firstPage.mouse.click(currentStart.x,currentStart.y);
        await firstPage.waitForFunction(()=>__firstTurnFixture.shadow.getElementById('status').textContent.startsWith('Armed'));
        await firstPage.locator('button[data-testid="send-button"]').click();
        if(scenario.reviewOnly){
          await firstPage.waitForFunction(()=>__firstTurnFixture.shadow.getElementById('status').textContent.startsWith('Watching first reply'));
          assert.equal(await firstPage.evaluate(()=>__firstTurnFixture.arms),0,'ambiguous first turn never saves intent');
          await firstPage.evaluate(()=>__firstTurnFixture.finish());
          if(scenario.hydrate){
            await firstPage.waitForFunction(()=>__firstTurnFixture.shadow.getElementById('status').textContent.startsWith('Ready'),{},{timeout:12000});
            assert.equal(await firstPage.evaluate(()=>__firstTurnFixture.arms),1,'only completed hydrated proof can save intent');
            assert.equal(await firstPage.evaluate(()=>__firstTurnFixture.sends),1,'only one manual submission');
            assert.equal(await firstPage.locator('#prompt-textarea').textContent(),'','reminder-only preference preserved');
            console.log('PASS '+name+': pending identity hydrates at completion and reaches verified Ready');
            continue;
          }
          await firstPage.waitForFunction(()=>__firstTurnFixture.shadow.getElementById('status').textContent.startsWith('First reply finished'),{},{timeout:12000});
          assert.equal(await firstPage.evaluate(()=>__firstTurnFixture.sends),1,'one manual submit');
          assert.equal(await firstPage.evaluate(()=>__firstTurnFixture.arms),0,'no persisted authority after completion');
          assert.equal(await firstPage.locator('#prompt-textarea').textContent(),'','no draft even when draft preference enabled');
          assert.equal(await firstPage.evaluate(()=>[...__firstTurnFixture.shadow.querySelectorAll('button')].find(b=>b.textContent==='Start').disabled),false,'explicit Start available after review');
          const downloadPoint=await firstPage.evaluate(()=>{const b=[...__firstTurnFixture.shadow.querySelectorAll('button')].find(b=>b.textContent==='Download diagnostics');const r=b.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};});
          const download=firstPage.waitForEvent('download',{timeout:10000});
          await firstPage.mouse.click(downloadPoint.x,downloadPoint.y);
          const exported=await download;
          assert.equal(exported.suggestedFilename(),'chat-signals-diagnostics.json');
          const raw=await readFile(await exported.path(),'utf8'),report=JSON.parse(raw);
          assert.equal(report.schema,'chat-signals-first-turn-diagnostics/v1');
          assert.ok(report.events.some(e=>e.event==='transport'&&e.data.kind===(name==='firefox'?'extension-reminder':'shared-web-lock')));
          assert.ok(report.events.some(e=>e.event==='manual-submit'));
          assert.ok(report.events.some(e=>e.event==='route-assigned'));
          assert.ok(report.events.some(e=>e.event==='first-user-structure'&&e.data.detail==='same-turn-conflict'&&e.data.structure.roles.length===2));
          assert.ok(report.events.some(e=>e.event==='hud'&&e.data.reason==='first-reply-review-complete'));
          for(const secret of ['Example prompt','Example reply','synthetic-conflict','fresh-user','fresh-assistant','synthetic-review-conflict','https://chatgpt.com','[[CONTINUE]]'])
            assert.ok(!raw.includes(secret),'diagnostic excludes fixture private canary');
          await exported.delete();
          console.log('PASS '+name+': actual diagnostic JSON download with structural evidence and no raw private values');
          console.log('PASS '+name+': same-turn conflict completes as local review-only without draft, saved intent or submission');
          continue;
        }
        await firstPage.waitForFunction(()=>__firstTurnFixture.shadow.getElementById('status').textContent.startsWith('Watching fresh response'));
        await firstPage.waitForFunction(()=>__firstTurnFixture.arms===1);
        const selected=await firstPage.evaluate(()=>({
          requests:__firstTurnFixture.portRequests||0,
          transport:ChatSignalsAutomationLease.transport({userAgent:navigator.userAgent,
            hasBrowserInfo:typeof window.browser?.runtime?.getBrowserInfo==='function'||typeof window.chrome?.runtime?.getBrowserInfo==='function'}),
          // Only synthetic test-engine identity, never an authenticated UA.
          family:/\bFirefox\//.test(navigator.userAgent)?'Firefox':/\bHeadlessChrome\//.test(navigator.userAgent)?'HeadlessChrome':/\bChrome\//.test(navigator.userAgent)?'Chrome':'other'
        }));
        assert.equal(selected.transport,name==='firefox'?'extension-reminder':'shared-web-lock','production selector: '+JSON.stringify(selected));
        assert.equal(selected.requests,name==='firefox'?1:0,'production transport selection: '+JSON.stringify(selected));
        await firstPage.evaluate(()=>__firstTurnFixture.finish());
        await firstPage.waitForFunction(()=>__firstTurnFixture.shadow.getElementById('status').textContent.startsWith('Ready'),{},{timeout:12000});
        assert.equal(await firstPage.evaluate(()=>__firstTurnFixture.sends),1,name+' '+scenario.label+' no automatic submission');
        assert.equal(await firstPage.locator('#prompt-textarea').textContent(),'',name+' '+scenario.label+' reminder-only');
        const stop=await firstPage.evaluate(()=>{
          const b=[...__firstTurnFixture.shadow.querySelectorAll('button')].find(b=>b.textContent==='Stop');
          const r=b.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};
        });
        await firstPage.mouse.click(stop.x,stop.y);
        await firstPage.waitForFunction(()=>__firstTurnFixture.clears===1);
        assert.equal(await firstPage.evaluate(()=>__firstTurnFixture.sends),1);
        console.log('PASS '+name+': full first-turn '+scenario.label+' manual reminder and Stop');
      }finally{await firstPage.close();}
    }
    await page.route('https://chatgpt.com/**',route=>route.fulfill({
      contentType:'text/html',body:html,status:200
    }));
    await page.goto('https://chatgpt.com/c/synthetic-chat-001');
    for(const script of scripts)await page.addScriptTag({content:script});
    await page.evaluate(()=>{
      window.__completionChimes=0;
      window.ChatSignalsChime={
        unlock:async()=> 'ready',
        play:async()=>{window.__completionChimes++;return 'scheduled';}
      };
    });
    await page.waitForFunction(()=>document.documentElement.dataset.chatSignalsState==='idle');
    const initial=await page.evaluate(()=>({
      icon:document.querySelector('link[data-chat-signals-icon]')?.href,
      title:document.title
    }));
    assert.ok(initial.icon?.startsWith('data:image/png;base64,'));
    assert.equal(initial.title,'⚪ Synthetic Chat');
    const faviconCandidates=await page.evaluate(()=>[...document.querySelectorAll('link[rel~="icon"]:not([data-chat-signals-icon])')].map(link=>({
      png:link.getAttribute('href')?.startsWith('data:image/png;base64,'),
      type:link.getAttribute('type'),
      sizes:link.getAttribute('sizes')
    })));
    assert.equal(faviconCandidates.length,2);
    assert.ok(faviconCandidates.every(x=>x.png&&x.type==='image/png'&&x.sizes===null),
      'existing SVG/ICO favicon links must not outrank the allocated color');
    // Regression: the site changes favicon links with NO title, response or
    // focus change. The independent icon observer must repair both changes.
    await page.evaluate(()=>{
      const old=document.querySelector('link[rel~="icon"]:not([data-chat-signals-icon])');
      old.setAttribute('href','/site-icon-overwrite.ico');
      old.setAttribute('type','image/x-icon');
      const added=document.createElement('link');added.rel='icon';
      added.href='/site-late-favicon.svg';added.type='image/svg+xml';
      added.dataset.syntheticLateIcon='1';
      document.head.append(added);
    });
    await page.waitForFunction(()=>{
      const candidates=[...document.querySelectorAll('link[rel~="icon"]')];
      const expected=document.querySelector('link[data-chat-signals-icon]')?.getAttribute('href');
      return expected?.startsWith('data:image/png;base64,')&&
        candidates.length===4&&candidates.every(link=>
          link.getAttribute('href')===expected&&
          link.getAttribute('type')==='image/png'&&!link.hasAttribute('sizes'));
    });
    assert.equal(await page.evaluate(()=>document.documentElement.dataset.chatSignalsState),
      'idle','favicon correction must not alter response state');
    assert.equal(await page.title(),'⚪ Synthetic Chat',
      'favicon-only site changes must not cause a title rewrite');
    await page.evaluate(()=>{document.title='Synthetic Chat Renamed';});
    await page.waitForFunction(()=>document.title==='⚪ Synthetic Chat Renamed');
    // Neither an unrelated Enter nor Shift+Enter counts as submission.
    const blocked=await page.evaluate(()=>{
      const el=document.querySelector('#prompt-textarea');
      const other=document.createElement('input');document.body.append(other);
      other.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
      el.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',shiftKey:true,bubbles:true,cancelable:true}));
      return document.documentElement.dataset.chatSignalsState;
    });
    assert.equal(blocked,'idle','unrelated and newline Enter must not trigger state');
    await page.evaluate(()=>{
      document.querySelector('#prompt-textarea').dispatchEvent(
        new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
    });
    await page.waitForFunction(()=>document.documentElement.dataset.chatSignalsState==='submitted');
    assert.match(await page.title(),/^📤 /u);
    await page.evaluate(()=>{
      const button=document.createElement('button');
      button.type='button';button.dataset.testid='fruitjuice-stop-button';
      button.textContent='Stop';
      document.getElementById('composer').append(button);
    });
    await page.waitForFunction(()=>document.documentElement.dataset.chatSignalsState==='generating');
    assert.match(await page.title(),/^⏳ /u);
    assert.equal(await page.evaluate(()=>document.documentElement.dataset.chatSignalsReason),'stop-visible');
    // React/site title rewrites must not permanently erase a live emoji.
    await page.evaluate(()=>{document.title='Synthetic Chat';});
    await page.waitForFunction(()=>document.title.startsWith('⏳ '));
    assert.equal(await page.evaluate(()=>document.documentElement.dataset.chatSignalsState),'generating');
    await page.evaluate(()=>{
      document.querySelector('[data-testid="fruitjuice-stop-button"]').remove();
    });
    await page.waitForFunction(()=>document.documentElement.dataset.chatSignalsState==='verifying');
    await page.evaluate(()=>{
      const article=document.createElement('article');
      article.dataset.testid='conversation-turn-new';
      article.innerHTML='<div data-message-author-role="assistant"><button aria-label="Copy">Copy</button></div>';
      document.querySelector('main').append(article);
    });
    await page.waitForFunction(()=>document.documentElement.dataset.chatSignalsState==='finished');
    const end=await page.evaluate(()=>({
      title:document.title,icon:document.querySelector('link[data-chat-signals-icon]')?.href,
      confidence:document.documentElement.dataset.chatSignalsConfidence
    }));
    assert.match(end.title,/^✅ /u);
    await page.waitForFunction(()=>window.__completionChimes===1);
    await page.evaluate(()=>{
      const prev=document.querySelector('[data-testid="conversation-turn-old"]');
      const button=document.createElement('button');button.setAttribute('aria-label','Copy');
      prev.append(button);
    });
    await page.waitForTimeout(400);
    assert.equal(await page.evaluate(()=>window.__completionChimes),1,
      'a stale reply control must not trigger another chime');
    await page.evaluate(()=>{document.title='Synthetic Chat';});
    await page.waitForFunction(()=>document.title.startsWith('✅ '));
    // Bounded: even pathological repeated title rewrites cannot create an
    // unbounded feedback loop or spur a new response state.
    const writes=await page.evaluate(async()=>{
      let repairs=0;
      let source=document,descriptor=null;
      while(source&&!descriptor){
        descriptor=Object.getOwnPropertyDescriptor(source,'title');
        source=Object.getPrototypeOf(source);
      }
      if(!descriptor?.get||!descriptor?.set)throw Error('Document title accessor unavailable');
      Object.defineProperty(document,'title',{
        configurable:true,
        get(){return descriptor.get.call(document);},
        set(next){
          if(String(next).startsWith('✅ '))repairs++;
          return descriptor.set.call(document,next);
        }
      });
      try{
        for(let i=0;i<30;i++){
          document.title='Synthetic Chat';
          await Promise.resolve();
          await Promise.resolve();
        }
        await new Promise(resolve=>setTimeout(resolve,200));
        return repairs;
      }finally{delete document.title;}
    });
    assert.ok(writes<=12,'title recovery writes must have a strict per-minute cap');
    assert.equal(await page.evaluate(()=>document.documentElement.dataset.chatSignalsState),'finished');
    assert.equal(end.confidence,'inferred');
    assert.equal(end.icon,initial.icon,'state must not change identity color');
    // Reproduce the reported inverse: status is correct but the site resets
    // the favicon later, without touching the title or response structure.
    const titleBeforeIconDrift=await page.title();
    await page.evaluate(()=>{
      const late=document.querySelector('[data-synthetic-late-icon]');
      late.href='/late-site-reset.ico';
      late.type='image/x-icon';
      const replacement=document.createElement('link');
      replacement.rel='icon';replacement.href='/new-site-icon.ico';
      replacement.dataset.postCompletionIcon='1';
      document.head.append(replacement);
    });
    await page.waitForFunction(()=>{
      const expected=document.querySelector('[data-chat-signals-icon]')?.getAttribute('href');
      return [...document.querySelectorAll('link[rel~="icon"]')]
        .every(link=>link.getAttribute('href')===expected&&
          link.getAttribute('type')==='image/png'&&!link.hasAttribute('sizes'));
    });
    assert.equal(await page.title(),titleBeforeIconDrift,
      'favicon repair must not alter the current title');
    assert.equal(await page.evaluate(()=>document.documentElement.dataset.chatSignalsState),
      'finished','favicon repair must not change response state');
    assert.equal(await page.evaluate(()=>window.__completionChimes),1,
      'favicon repair must not replay completion alerts');
    const snapshot=await page.evaluate(()=>{
      for(let i=0;i<1000;i++){
        const m=document.createElement('meta');m.name='synthetic-'+i;
        document.head.append(m);m.remove();
      }
      return document.documentElement.dataset.chatSignalsState;
    });
    assert.equal(snapshot,'finished');
    // Wait for the two intentional startup hydration checks before measuring.
    await page.waitForTimeout(2800);
    const rescans=await page.evaluate(async()=>{
      const native=document.createTreeWalker.bind(document);
      let calls=0;
      document.createTreeWalker=(...args)=>{calls++;return native(...args);};
      const old=document.querySelector('[data-testid="conversation-turn-old"]');
      for(let i=0;i<48;i++){
        const span=document.createElement('span');
        span.textContent='Synthetic streamed token';
        old.append(span);
      }
      await new Promise(resolve=>setTimeout(resolve,550));
      const result=calls;
      document.createTreeWalker=native;
      return result;
    });
    assert.equal(rescans,0,'ordinary streamed text DOM must not rescan transcript tail');
    const restored=await page.evaluate(()=>{
      window.__chatSignalsOwner.dispose();
      return [...document.querySelectorAll('link[rel~="icon"]')].map(link=>({
        href:link.getAttribute('href'),type:link.getAttribute('type'),
        sizes:link.getAttribute('sizes')
      }));
    });
    assert.deepEqual(restored,[
      {href:'/synthetic-icon-a.ico',type:'image/x-icon',sizes:'16x16'},
      {href:'/synthetic-icon-b.svg',type:'image/svg+xml',sizes:'any'},
      // This late site-owned icon did not exist at initial paint. Respect the
      // source it had before the extension's subsequent correction.
      {href:'/site-late-favicon.svg',type:'image/svg+xml',sizes:null},
      {href:'/new-site-icon.ico',type:null,sizes:null}
    ],'disposing restores the original favicon declarations');
    // A long formatted reply may contain more than 768 DOM descendants
    // between its footer's Copy button and the assistant marker. The latest
    // turn wrapper, not a global/old Copy button, must be the action scope.
    const rich=await context.newPage();
    try{
      await rich.route('https://chatgpt.com/**',route=>route.fulfill({
        contentType:'text/html',body:html,status:200
      }));
      await rich.goto('https://chatgpt.com/c/synthetic-rich-terminal');
      for(const script of scripts)await rich.addScriptTag({content:script});
      await rich.waitForFunction(()=>
        document.documentElement.dataset.chatSignalsState==='idle');
      await rich.evaluate(()=>{
        const turn=document.createElement('div');
        turn.dataset.testid='conversation-turn-rich';
        const article=document.createElement('article');
        article.dataset.messageAuthorRole='assistant';
        const body=document.createElement('section');
        for(let i=0;i<1200;i++){
          const span=document.createElement('span');span.textContent='x';
          body.append(span);
        }
        article.append(body);turn.append(article);
        const footer=document.createElement('div');
        footer.className='rich-footer';turn.append(footer);
        document.querySelector('form').before(turn);
        const stop=document.createElement('button');
        stop.dataset.testid='fruitjuice-stop-button';
        document.querySelector('form').append(stop);
      });
      await rich.waitForFunction(()=>
        document.documentElement.dataset.chatSignalsState==='generating');
      await rich.evaluate(()=>{
        const old=document.querySelector('[data-testid="conversation-turn-old"]');
        const stale=document.createElement('button');
        stale.setAttribute('aria-label','Copy');
        old.append(stale);
      });
      await rich.waitForTimeout(450);
      assert.equal(await rich.evaluate(()=>
        document.documentElement.dataset.chatSignalsState),'generating',
        'a stale earlier Copy must not complete a large active reply');
      await rich.evaluate(()=>{
        document.querySelector('[data-testid="fruitjuice-stop-button"]').remove();
        const copy=document.createElement('button');
        copy.setAttribute('aria-label','Copy');
        document.querySelector('.rich-footer').append(copy);
      });
      await rich.waitForFunction(()=>
        document.documentElement.dataset.chatSignalsState==='finished');
      assert.equal(await rich.evaluate(()=>
        document.documentElement.dataset.chatSignalsReason),
        'fresh-assistant-terminal-action');
      assert.match(await rich.title(),/^✅ /u);
    }finally{await rich.close();}
    // The worker remembers only a per-tab, hashed-identity state snapshot.
    // A new document must hydrate that record before writing an idle prefix.
    // These fixtures simulate the registration reply; background unit tests
    // cover the actual local-storage and tab-ID binding round trip.
    for(const [name,saved,stopLabel,expectedTitle,expectedPhase] of [
      ['unread-completion',{phase:'finished',read:'unread',epoch:4},
        null,'🔔 ','finished'],
      ['previous-failure',{phase:'failed',read:'viewed',epoch:3},
        null,'⚠️ ','failed'],
      ['old-generating',{phase:'generating',read:'viewed',epoch:5},
        null,'🔎 ','verifying'],
      ['active-stop',{phase:'finished',read:'unread',epoch:2},
        'Stop generating','⏳ ','generating']
    ]){
      const restored=await context.newPage();
      try{
        await restored.route('https://chatgpt.com/**',route=>route.fulfill({
          contentType:'text/html',body:html,status:200
        }));
        await restored.goto('https://chatgpt.com/c/synthetic-restore-'+name);
        await restored.evaluate(({saved,stopLabel})=>{
          Object.defineProperty(document,'hidden',
            {configurable:true,get:()=>true});
          if(stopLabel){
            const btn=document.createElement('button');
            btn.setAttribute('aria-label',stopLabel);
            document.querySelector('form').append(btn);
          }
          window.__restoredStateMessages=[];
          window.chrome={runtime:{lastError:null,sendMessage:(request,reply)=>{
            window.__restoredStateMessages.push(request);
            if(request.type==='chat-signals-register')
              reply?.({hex:'#6f9bc5',restored:saved});
            else if(request.type==='chat-signals-state')
              reply?.({saved:true});
            else reply?.({created:true});
          }}};
        },{saved,stopLabel});
        for(const script of scripts)await restored.addScriptTag({content:script});
        await restored.waitForFunction(({expectedPhase})=>
          document.documentElement.dataset.chatSignalsState===expectedPhase,
          {expectedPhase});
        assert.ok((await restored.title()).startsWith(expectedTitle),
          'stored '+name+' must not reset to idle');
        const events=await restored.evaluate(()=>window.__restoredStateMessages);
        assert.equal(events.filter(e=>e.type==='chat-signals-event').length,0,
          'restoration never replays old chimes or notifications');
        assert.ok(events.some(e=>e.type==='chat-signals-state'),
          'restored state is saved after reconciliation');
        if(name==='unread-completion'){
          await restored.evaluate(()=>{
            Object.defineProperty(document,'hidden',
              {configurable:true,get:()=>false});
            document.dispatchEvent(new Event('visibilitychange'));
          });
          await restored.waitForFunction(()=>document.title.startsWith('✅ '));
          assert.equal(await restored.evaluate(()=>
            window.__restoredStateMessages.filter(e=>
              e.type==='chat-signals-event').length),0);
        }
      }finally{await restored.close();}
    }
    // Startup/reload while a response is already in progress: an unlabeled
    // square Stop action (observed Oct 2026) must override initial idle.
    // A screenshot/title-only test misses this failure entirely.
    const resumed=await context.newPage();
    try{
      await resumed.route('https://chatgpt.com/**',route=>route.fulfill({
        contentType:'text/html',body:html,status:200
      }));
      await resumed.goto('https://chatgpt.com/c/synthetic-active-after-reload');
      const stopGlyph='M4.5 5.75C4.5 5.05964 5.05964 4.5 5.75 4.5H14.25C14.9404 4.5 15.5 5.05964 15.5 5.75V14.25C15.5 14.9404 14.9404 15.5 14.25 15.5H5.75C5.05964 15.5 4.5 14.9404 4.5 14.25V5.75Z';
      await resumed.evaluate(glyph=>{
        const form=document.querySelector('form');
        form.dataset.chatgptComposer='1';
        const stop=document.createElement('button');stop.type='button';
        stop.className='size-token-button-composer';
        stop.innerHTML='<svg class="icon-primary-action"><path /></svg>';
        stop.querySelector('path').setAttribute('d',glyph);
        form.append(stop);
        // Identical icon outside composer must never be used as a Stop signal.
        const other=document.createElement('button');
        other.innerHTML=stop.innerHTML;document.body.append(other);
      },stopGlyph);
      for(const script of scripts)await resumed.addScriptTag({content:script});
      await resumed.waitForFunction(()=>document.documentElement.dataset.chatSignalsState==='generating');
      assert.match(await resumed.title(),/^⏳ /u,
        'restored actively generating tab must not remain idle');
      assert.equal(await resumed.evaluate(()=>document.documentElement.dataset.chatSignalsReason),
        'stop-visible');
      // Composer changes Stop -> Send in place by changing the SVG path
      // attribute; a structural-only MutationObserver misses that transition.
      await resumed.evaluate(()=>{
        document.querySelector('form button.size-token-button-composer svg path')
          .setAttribute('d','M0 0 L10 10');
      });
      await resumed.waitForFunction(()=>document.documentElement.dataset.chatSignalsState==='verifying');
      assert.match(await resumed.title(),/^🔎 /u);
    }finally{await resumed.close();}
    // An unrelated square icon must not create a generating state.
    const noStop=await context.newPage();
    try{
      await noStop.route('https://chatgpt.com/**',route=>route.fulfill({
        contentType:'text/html',body:html,status:200
      }));
      await noStop.goto('https://chatgpt.com/c/synthetic-not-generating');
      await noStop.evaluate(()=>{
        const other=document.createElement('button');
        other.type='button';other.className='size-token-button-composer';
        other.innerHTML='<svg class="icon-primary-action"><path d="M4.5 5.75C4.5 5.05964 5.05964 4.5 5.75 4.5H14.25C14.9404 4.5 15.5 5.05964 15.5 5.75V14.25C15.5 14.9404 14.9404 15.5 14.25 15.5H5.75C5.05964 15.5 4.5 14.9404 4.5 14.25V5.75Z"/></svg>';
        document.body.append(other);
      });
      for(const script of scripts)await noStop.addScriptTag({content:script});
      await noStop.waitForFunction(()=>document.documentElement.dataset.chatSignalsState==='idle');
      assert.match(await noStop.title(),/^⚪ /u);
    }finally{await noStop.close();}
    // A genuine Send button is a second independent submission path.
    // Simulate a quick response with no observed Stop control at all.
    const quick=await context.newPage();
    try{
      await quick.route('https://chatgpt.com/**',route=>route.fulfill({
        contentType:'text/html',body:html,status:200
      }));
      await quick.goto('https://chatgpt.com/c/synthetic-chat-quick');
      for(const script of scripts)await quick.addScriptTag({content:script});
      await quick.evaluate(()=>{
        window.__completionChimes=0;
        window.ChatSignalsChime={
          unlock:async()=> 'ready',
          play:async()=>{window.__completionChimes++;return 'scheduled';}
        };
      });
      await quick.waitForFunction(()=>document.documentElement.dataset.chatSignalsState==='idle');
      await quick.evaluate(()=>{
        const send=document.createElement('button');send.dataset.testid='send-button';
        send.type='button';send.textContent='Send';document.querySelector('form').append(send);
        send.click();
      });
      await quick.waitForFunction(()=>document.documentElement.dataset.chatSignalsState==='submitted');
      assert.match(await quick.title(),/^📤 /u);
      await quick.evaluate(()=>{
        const turn=document.createElement('div');
        turn.dataset.testid='conversation-turn-new';
        // Realistic nested reply: controls belong to the turn, not to article.
        turn.innerHTML='<article data-message-author-role="assistant">'+
          '<div class="answer-shell"></div></article>'+
          '<div class="turn-action-controls">'+
          '<button aria-label="Thumbs up">Like</button></div>';
        document.querySelector('main').append(turn);
      });
      await quick.waitForFunction(()=>document.documentElement.dataset.chatSignalsState==='generating');
      assert.match(await quick.title(),/^⏳ /u);
      // Nonterminal toolbar buttons, even under .turn-action-controls, must
      // never be mistaken for a completed response.
      await quick.waitForTimeout(400);
      assert.equal(await quick.evaluate(()=>
        document.documentElement.dataset.chatSignalsState),'generating');
      assert.equal(await quick.evaluate(()=>window.__completionChimes),0);
      // An old reply can have a freshly rebuilt Copy button. That must
      // not finish the new, still incomplete assistant turn.
      await quick.evaluate(()=>{
        const old=document.querySelector('[data-testid="conversation-turn-old"]');
        const rebuilt=document.createElement('button');
        rebuilt.setAttribute('aria-label','Copy');
        old.append(rebuilt);
      });
      await quick.waitForTimeout(400);
      assert.equal(await quick.evaluate(()=>
        document.documentElement.dataset.chatSignalsState),'generating');
      // Simulate finishing while hidden, then viewing the tab. The latter
      // must never create a second completion cue.
      await quick.evaluate(()=>{
        Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});
      });
      // No Stop button: a terminal Copy action beside, not inside, the new
      // assistant article confirms the current response finished.
      await quick.evaluate(()=>{
        const action=document.createElement('button');
        action.dataset.testid='copy-turn-action-button';
        action.textContent='Copy';
        document.querySelector('[data-testid="conversation-turn-new"] .turn-action-controls')
          .append(action);
      });
      await quick.waitForFunction(()=>document.documentElement.dataset.chatSignalsState==='finished');
      await quick.waitForFunction(()=>document.title.startsWith('🔔 '));
      await quick.waitForFunction(()=>window.__completionChimes===1);
      await quick.evaluate(()=>{
        Object.defineProperty(document,'hidden',{configurable:true,get:()=>false});
        document.dispatchEvent(new Event('visibilitychange'));
      });
      await quick.waitForFunction(()=>document.title.startsWith('✅ '));
      await quick.waitForTimeout(400);
      assert.equal(await quick.evaluate(()=>window.__completionChimes),1,
        '🔔 unread -> ✅ viewed must not replay the chime');
    }finally{await quick.close();}
    // Regression: completion while hidden must be recognized from terminal
    // DOM changes alone. Visiting the tab is never the completion trigger.
    // The current reply's Copy action is CSS-hidden (not laid out) and may be
    // enabled by an in-place aria-label change after Stop disappears.
    for(const [scenario,copyBeforeStopEnds] of [
      ['copy-after-stop',false],['copy-before-stop',true]
    ]){
      const hiddenReply=await context.newPage();
      try{
        await hiddenReply.route('https://chatgpt.com/**',route=>route.fulfill({
          contentType:'text/html',body:html,status:200
        }));
        await hiddenReply.goto('https://chatgpt.com/c/synthetic-hidden-'+scenario);
        for(const script of scripts)await hiddenReply.addScriptTag({content:script});
        await hiddenReply.evaluate(()=>{
          window.__completionSounds=[];
          window.ChatSignalsChime={
            unlock:async()=> 'ready',
            play:async sound=>{window.__completionSounds.push(sound);return 'scheduled';}
          };
          Object.defineProperty(document,'hidden',
            {configurable:true,get:()=>true});
        });
        await hiddenReply.waitForFunction(()=>
          document.documentElement.dataset.chatSignalsState==='idle');
        await hiddenReply.evaluate(()=>{
          const editor=document.querySelector('#prompt-textarea');
          editor.dispatchEvent(new KeyboardEvent('keydown',
            {key:'Enter',bubbles:true,cancelable:true}));
          const turn=document.createElement('article');
          turn.dataset.testid='conversation-turn-current';
          turn.innerHTML='<div data-message-author-role="assistant">'+
            '<div class="streaming-body"></div></div>'+
            '<div class="turn-action-controls">'+
            '<button id="final-copy" aria-label="Pending"'+
            ' style="display:none">Copy</button></div>';
          document.querySelector('form').before(turn);
          const stop=document.createElement('button');
          stop.dataset.testid='fruitjuice-stop-button';
          document.querySelector('form').append(stop);
        });
        await hiddenReply.waitForFunction(()=>
          document.documentElement.dataset.chatSignalsState==='generating');
        if(copyBeforeStopEnds){
          await hiddenReply.evaluate(()=>
            document.querySelector('#final-copy').setAttribute('aria-label','Copy'));
          await hiddenReply.waitForTimeout(350);
          assert.equal(await hiddenReply.evaluate(()=>
            document.documentElement.dataset.chatSignalsState),'generating',
            'Copy before Stop disappearance cannot imply completion');
        }
        await hiddenReply.evaluate(()=>
          document.querySelector('[data-testid="fruitjuice-stop-button"]').remove());
        if(!copyBeforeStopEnds){
          await hiddenReply.waitForFunction(()=>
            document.documentElement.dataset.chatSignalsState==='verifying');
          assert.equal(await hiddenReply.evaluate(()=>
            window.__completionSounds.length),0);
          await hiddenReply.evaluate(()=>
            document.querySelector('#final-copy').setAttribute('aria-label','Copy'));
        }
        await hiddenReply.waitForFunction(()=>
          document.documentElement.dataset.chatSignalsState==='finished',
          null,{timeout:5000});
        assert.match(await hiddenReply.title(),/^🔔 /u,
          'completion occurs while document.hidden, without visiting tab');
        assert.deepEqual(await hiddenReply.evaluate(()=>
          window.__completionSounds),['success']);
        assert.equal(await hiddenReply.evaluate(()=>
          document.querySelector('#final-copy').getClientRects().length),0,
          'CSS-hidden Copy is still structurally owned by the current reply');
        await hiddenReply.evaluate(()=>{
          Object.defineProperty(document,'hidden',
            {configurable:true,get:()=>false});
          document.dispatchEvent(new Event('visibilitychange'));
        });
        await hiddenReply.waitForFunction(()=>document.title.startsWith('✅ '));
        assert.deepEqual(await hiddenReply.evaluate(()=>
          window.__completionSounds),['success'],
          'visiting only changes read status, never sends another completion');
      }finally{await hiddenReply.close();}
    }
    // Distinct UI-confirmed warnings/errors/limits, with no repeated sound
    // for repeated DOM observations of the same synthetic event.
    for(const [kind,statusText,expectedSound] of [
      ['interrupted','Connection interrupted. Waiting for the complete answer','warning'],
      ['failed','Something went wrong','error'],
      ['limit','Conversation is too long','limit']
    ]){
      const diagnostic=await context.newPage();
      try{
        await diagnostic.route('https://chatgpt.com/**',route=>route.fulfill({
          contentType:'text/html',body:html,status:200
        }));
        await diagnostic.goto('https://chatgpt.com/c/synthetic-notice-'+kind);
        for(const script of scripts)await diagnostic.addScriptTag({content:script});
        await diagnostic.evaluate(()=>{
          window.__sounds=[];
          window.__eventNotifications=[];
          window.chrome={runtime:{sendMessage:(payload,callback)=>{
            if(payload.type==='chat-signals-event')window.__eventNotifications.push(payload);
            callback?.({created:true});
          }}};
          window.ChatSignalsChime={
            unlock:async()=> 'ready',
            play:async type=>{window.__sounds.push(type);return 'scheduled';}
          };
        });
        await diagnostic.waitForFunction(()=>
          document.documentElement.dataset.chatSignalsState==='idle');
        await diagnostic.evaluate(()=>{
          document.getElementById('prompt-textarea').dispatchEvent(
            new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
        });
        await diagnostic.waitForFunction(()=>
          document.documentElement.dataset.chatSignalsState==='submitted');
        await diagnostic.evaluate(text=>{
          const notice=document.createElement('div');
          notice.setAttribute('role','alert');notice.textContent=text;
          document.querySelector('main').append(notice);
        },statusText);
        await diagnostic.waitForFunction(kind=>
          document.documentElement.dataset.chatSignalsState===kind,kind);
        await diagnostic.waitForFunction(()=>window.__sounds.length===1);
        assert.deepEqual(await diagnostic.evaluate(()=>window.__sounds),
          [expectedSound]);
        const notification=await diagnostic.evaluate(()=>{
          const item=window.__eventNotifications[0];
          const favicon=document.querySelector('link[data-chat-signals-icon]')?.href;
          return {event:item?.event,iconUrl:item?.iconUrl,
            favicon,amount:window.__eventNotifications.length};
        });
        assert.equal(notification.amount,1,'only one notification event');
        const expectedKind=kind==='interrupted'?'interruption':
          kind==='failed'?'failure':kind;
        assert.equal(notification.event,expectedKind);
        assert.ok(notification.iconUrl?.startsWith('data:image/png;base64,'));
        assert.ok(notification.favicon?.startsWith('data:image/png;base64,'));
        assert.notEqual(notification.iconUrl,notification.favicon,
          'severity emblem appears only on the notification icon');
        await diagnostic.evaluate(()=>{
          const alert=document.querySelector('[role="alert"]');
          const sibling=document.createElement('span');sibling.textContent='Unrelated';
          alert.append(sibling);sibling.remove();
        });
        await diagnostic.waitForTimeout(350);
        assert.deepEqual(await diagnostic.evaluate(()=>window.__sounds),
          [expectedSound],'no duplicate alert from incidental DOM mutation');
      }finally{await diagnostic.close();}
    }
    // A short, unlabelled error banner beside Retry is failure evidence,
    // even when the new assistant turn also receives a Copy action.
    const inputError=await context.newPage();
    try{
      await inputError.route('https://chatgpt.com/**',route=>route.fulfill({
        contentType:'text/html',body:html,status:200
      }));
      await inputError.goto('https://chatgpt.com/c/synthetic-input-stream-error');
      for(const script of scripts)await inputError.addScriptTag({content:script});
      await inputError.evaluate(()=>{
        window.__sounds=[];
        window.ChatSignalsChime={
          unlock:async()=> 'ready',
          play:async kind=>{window.__sounds.push(kind);return 'scheduled';}
        };
      });
      await inputError.waitForFunction(()=>
        document.documentElement.dataset.chatSignalsState==='idle');
      // Identical words inside a chat reply must not count as a status.
      await inputError.evaluate(()=>{
        const old=document.querySelector('[data-message-author-role="assistant"]');
        const text=document.createElement('p');
        text.textContent='Error in input stream';old.append(text);
      });
      await inputError.waitForTimeout(350);
      assert.equal(await inputError.evaluate(()=>
        document.documentElement.dataset.chatSignalsState),'idle');
      await inputError.evaluate(()=>{
        document.querySelector('#prompt-textarea').dispatchEvent(
          new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
        const stop=document.createElement('button');
        stop.dataset.testid='fruitjuice-stop-button';
        document.querySelector('form').append(stop);
      });
      await inputError.waitForFunction(()=>
        document.documentElement.dataset.chatSignalsState==='generating');
      await inputError.evaluate(()=>{
        document.querySelector('[data-testid="fruitjuice-stop-button"]').remove();
        const fresh=document.createElement('article');
        fresh.dataset.testid='conversation-turn-new';
        fresh.innerHTML='<div data-message-author-role="assistant">'+
          '<button aria-label="Copy">Copy</button></div>';
        document.querySelector('main').append(fresh);
        const banner=document.createElement('div');
        banner.dataset.syntheticStreamError='1';
        banner.innerHTML='<span>Error in input stream</span><button>Retry</button>';
        document.querySelector('main').append(banner);
      });
      await inputError.waitForFunction(()=>
        document.documentElement.dataset.chatSignalsState==='failed');
      assert.match(await inputError.title(),/^⚠️ /u);
      assert.equal(await inputError.evaluate(()=>
        document.documentElement.dataset.chatSignalsReason),
        'visible-input-stream-error');
      await inputError.waitForFunction(()=>window.__sounds.length===1);
      assert.deepEqual(await inputError.evaluate(()=>window.__sounds),['error']);
      await inputError.waitForTimeout(350);
      assert.deepEqual(await inputError.evaluate(()=>window.__sounds),['error'],
        'same visible stream error must not repeat the failure alert');
    }finally{await inputError.close();}
    // The live ChatGPT interruption banner can be an ordinary div, without
    // role=alert or a test id. Appearance, reappearance, and recovery must
    // all be observable, with a single warning sound per attempt.
    const banner=await context.newPage();
    try{
      await banner.route('https://chatgpt.com/**',route=>route.fulfill({
        contentType:'text/html',body:html,status:200
      }));
      await banner.goto('https://chatgpt.com/c/synthetic-interruption-banner');
      for(const script of scripts)await banner.addScriptTag({content:script});
      await banner.evaluate(()=>{
        window.__sounds=[];
        window.ChatSignalsChime={
          unlock:async()=> 'ready',
          play:async kind=>{window.__sounds.push(kind);return 'scheduled';}
        };
      });
      await banner.waitForFunction(()=>
        document.documentElement.dataset.chatSignalsState==='idle');
      await banner.evaluate(()=>{
        document.querySelector('#prompt-textarea').dispatchEvent(
          new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
        const el=document.createElement('div');
        el.id='plain-connection-banner';
        el.textContent='Connection interrupted. Waiting for the complete answer';
        document.querySelector('main').append(el);
      });
      await banner.waitForFunction(()=>
        document.documentElement.dataset.chatSignalsState==='interrupted');
      assert.match(await banner.title(),/^🔌 /u);
      assert.deepEqual(await banner.evaluate(()=>window.__sounds),[],
        'a new interruption must not immediately sound a warning');
      await banner.evaluate(()=>
        document.querySelector('#plain-connection-banner').remove());
      await banner.waitForFunction(()=>
        document.documentElement.dataset.chatSignalsState==='verifying');
      await banner.waitForTimeout(5300);
      assert.deepEqual(await banner.evaluate(()=>window.__sounds),[],
        'a recovered connection cannot deliver a delayed warning');
      await banner.evaluate(()=>{
        const el=document.createElement('div');el.id='plain-connection-banner';
        el.textContent='Connection interrupted. Waiting for the complete answer';
        document.querySelector('main').append(el);
      });
      await banner.waitForFunction(()=>
        document.documentElement.dataset.chatSignalsState==='interrupted');
      await banner.waitForFunction(()=>window.__sounds.length===1,
        null,{timeout:12000});
      assert.deepEqual(await banner.evaluate(()=>window.__sounds),['warning'],
        'a persistent interruption must still warn');
      await banner.evaluate(()=>
        document.querySelector('#plain-connection-banner').remove());
      await banner.waitForFunction(()=>
        document.documentElement.dataset.chatSignalsState==='verifying');
      await banner.evaluate(()=>{
        const el=document.createElement('div');el.id='plain-connection-banner';
        el.textContent='Connection interrupted. Waiting for the complete answer';
        document.querySelector('main').append(el);
      });
      await banner.waitForFunction(()=>
        document.documentElement.dataset.chatSignalsState==='interrupted');
      await banner.waitForTimeout(5300);
      assert.deepEqual(await banner.evaluate(()=>window.__sounds),['warning'],
        'same-epoch repeat interruption must not chime again');
    }finally{await banner.close();}
    console.log('PASS '+name+': confirmed completion, 🔔->✅ silence, and one-shot warning/error/limit cues');
  }finally{
    await context.close();await browser.close();
  }
}
