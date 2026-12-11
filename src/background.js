/* One tab registration at a time; no install-time tab scan or injection. */
(function(root){
  'use strict';
  if(!root.ChatSignalsColor&&typeof importScripts==='function')
    importScripts('color.js');
  if(!root.ChatSignalsQueuePublisher&&typeof importScripts==='function')
    importScripts('queue-publisher.js');
  if(!root.ChatSignalsAutomationMetadata&&typeof importScripts==='function')importScripts('automation-metadata.js');
  if(!root.ChatSignalsAutomationRegistry&&typeof importScripts==='function')importScripts('automation-registry.js');
  if(typeof importScripts==='function'&&!root.ChatSignalsRolloverWorker)importScripts('rollover-checkpoint.js','rollover-evidence.js','rollover-navigation.js','rollover-broker.js','rollover-worker.js');
  if(!root.ChatSignalsAutomationIntent&&typeof importScripts==='function')importScripts('automation-intent.js');
  if(typeof importScripts==='function'&&!root.ChatSignalsAutomationLease)importScripts('automation-lease.js');
  const intentPolicy=root.ChatSignalsAutomationIntent;
  const automationMetadata=root.ChatSignalsAutomationMetadata,automationRegistry=root.ChatSignalsAutomationRegistry;
  const colors=root.ChatSignalsColor;
  const queuePublisher=root.ChatSignalsQueuePublisher;
  const KEY='chatSignalsSessionAllocationsV1';
  const COLOR_LEDGER_KEY='chatSignalsColorLedgerV1';
  const STATE_LEDGER_KEY='chatSignalsStateLedgerV1';
  const STATE_TTL_MS=14*24*60*60*1000;
  const MAX_REMEMBERED_STATES=512;
  const PHASES=new Set(['idle','submitted','generating','verifying',
    'finished','interrupted','failed','limit','unknown']);
  // Remember recently used conversation colors across browser/extension restarts.
  // The entries contain only hashed identities and palette swatches.
  const MAX_REMEMBERED_COLORS=2048;
  const EVENT_INFO=Object.freeze({
    completion:Object.freeze({category:'Success',message:'Response finished.'}),
    interruption:Object.freeze({category:'Warning',message:'Connection interrupted.'}),
    failure:Object.freeze({category:'Error',message:'A response or conversation failed.'}),
    limit:Object.freeze({category:'Warning',message:'Conversation length limit reached.'})
  });
  let chain=Promise.resolve(),fallback={};
  const area=chrome.storage?.session;
  function get(){
    if(!area)return Promise.resolve(fallback);
    return new Promise(resolve=>area.get(KEY,data=>{
      if(chrome.runtime.lastError){resolve(fallback);return;}
      resolve(data?.[KEY]||{});
    }));
  }
  function put(data){
    fallback=data;
    if(!area)return Promise.resolve();
    return new Promise(resolve=>area.set({[KEY]:data},()=>resolve()));
  }
  // Separate strict session ledger: normal best-effort color/state writes
  // cannot resurrect a cleared intent. Never fall back to page or local storage.
  const INTENT_KEY='chatSignalsManualIntentV1';
  async function readIntents(){
    if(!area||!intentPolicy)throw Error('intent-unavailable');
    return new Promise((resolve,reject)=>area.get(INTENT_KEY,data=>{
      if(chrome.runtime.lastError){reject(Error('intent-read-failed'));return;}
      const raw=data?.[INTENT_KEY];
      if(raw!==undefined&&(!raw||typeof raw!=='object'||Array.isArray(raw))){reject(Error('intent-invalid'));return;}
      resolve({...raw});
    }));
  }
  async function writeIntents(ledger){
    if(!area||!intentPolicy)throw Error('intent-unavailable');
    return new Promise((resolve,reject)=>area.set({[INTENT_KEY]:ledger},()=>{
      if(chrome.runtime.lastError)reject(Error('intent-write-failed'));else resolve();
    }));
  }
  async function readIntentSlots(){
    if(!area)throw Error('intent-unavailable');
    return new Promise((resolve,reject)=>area.get(KEY,data=>{
      if(chrome.runtime.lastError){reject(Error('intent-registration-unavailable'));return;}
      const slots=data?.[KEY];
      if(!slots||typeof slots!=='object'||Array.isArray(slots)){reject(Error('intent-registration-unavailable'));return;}
      resolve(slots);
    }));
  }
  async function intentRequest(tabId,request){
    const {type,...payload}=request;
    const route=await liveRoute(tabId),identity=route&&colors.identity('https://chatgpt.com'+route);
    const liveKey=identity?colors.hash(identity.key):null;
    const slots=await readIntentSlots(),slot=slots[String(tabId)];
    if(!Number.isSafeInteger(payload.scope)||payload.scope<1||!slot||slot.key!==liveKey||slot.key!==payload.key||
       slot.documentToken!==payload.documentToken||slot.automationScope!==payload.scope)return {ok:false};
    const ledger=await readIntents(),id=String(tabId);
    if(payload.action==='read'){
      if(Object.keys(payload).length!==4)return {ok:false};
      return {ok:true,intent:intentPolicy.view(ledger[id],liveKey)};
    }
    const result=intentPolicy.change({...slot,intent:ledger[id]},payload,liveKey);
    if(!result.ok)return result;
    if(result.intent)ledger[id]=result.intent;else delete ledger[id];
    await writeIntents(ledger);
    return {ok:true,intent:intentPolicy.view(result.intent,liveKey)};
  }
  const persistentArea=chrome.storage?.local;
  function getColorLedger(){
    if(!persistentArea)return Promise.resolve({});
    return new Promise(resolve=>persistentArea.get(COLOR_LEDGER_KEY,data=>{
      if(chrome.runtime.lastError){resolve({});return;}
      const ledger=data?.[COLOR_LEDGER_KEY];
      resolve(ledger&&typeof ledger==='object'&&!Array.isArray(ledger)?ledger:{});
    }));
  }
  function putColorLedger(ledger){
    if(!persistentArea)return Promise.resolve();
    return new Promise(resolve=>persistentArea.set({[COLOR_LEDGER_KEY]:ledger},()=>{
      resolve();
    }));
  }
  function getStateLedger(){
    if(!persistentArea)return Promise.resolve({});
    return new Promise(resolve=>persistentArea.get(STATE_LEDGER_KEY,data=>{
      if(chrome.runtime.lastError){resolve({});return;}
      const ledger=data?.[STATE_LEDGER_KEY];
      resolve(ledger&&typeof ledger==='object'&&!Array.isArray(ledger)?ledger:{});
    }));
  }
  function putStateLedger(ledger){
    if(!persistentArea)return Promise.resolve();
    return new Promise(resolve=>persistentArea.set({[STATE_LEDGER_KEY]:ledger},()=>resolve()));
  }
  function validState(value){
    return value&&typeof value==='object'&&PHASES.has(value.phase)&&
      (value.read==='unread'||value.read==='viewed')&&
      Number.isSafeInteger(value.epoch)&&value.epoch>=0;
  }
  function serialize(work){
    const next=chain.then(work,work);chain=next.catch(()=>{});
    return next;
  }
  async function register(tabId,key,documentToken,automationScope){
    const slots=await get();
    const prior=slots[String(tabId)];
    const scope=Number.isSafeInteger(automationScope)&&automationScope>=1?automationScope:null;
    if(scope!==null){
      const route=await liveRoute(tabId),identity=route&&colors.identity('https://chatgpt.com'+route);
      if(!identity||colors.hash(identity.key)!==key||
         (prior?.documentToken===documentToken&&Number.isSafeInteger(prior.automationScope)&&prior.automationScope>scope))
        return {hex:null,automationRegistered:false};
    }
    const ledger=await getColorLedger();
    const previous=Object.values(slots).find(x=>x.key===key);
    const occupied=[...new Set(Object.values(slots).filter(x=>x.key!==key).map(x=>x.hex))];
    const saved=ledger[key];
    const remembered=colors.palette.some(x=>x.hex===saved)?saved:null;
    const hex=remembered||
      (colors.palette.some(x=>x.hex===previous?.hex)?previous.hex:null)||
      colors.choose(key,occupied);
    // First assignment prioritizes colors apart from active chats; once
    // chosen, a given conversation keeps its swatch across reloads.
    // Bounded storage evicts the oldest identities only when full.
    if(ledger[key]!==hex){
      delete ledger[key];
      ledger[key]=hex;
      while(Object.keys(ledger).length>MAX_REMEMBERED_COLORS)
        delete ledger[Object.keys(ledger)[0]];
      await putColorLedger(ledger);
    }
    const stored=(await getStateLedger())[String(tabId)];
    const recent=stored?.key===key&&validState(stored.state)&&
      Number.isFinite(stored.at)&&stored.at<=Date.now()&&
      Date.now()-stored.at<STATE_TTL_MS;
    const restored=recent?stored.state:null;
    const sameDocument=prior?.key===key&&prior.documentToken===documentToken;
    const delivered=sameDocument?prior.delivered||0:0;
    const deliveredEvents=sameDocument?prior.deliveredEvents||{}:{};
    const automationEvents=sameDocument?prior.automationEvents||{}:{};
    const automation=sameDocument&&scope!==null&&prior.automationScope===scope?prior.automation:undefined;
    slots[String(tabId)]={key,hex,documentToken,delivered,deliveredEvents,automationEvents,
      ...(scope!==null?{automationScope:scope}:{}),...(automation?{automation}:{})};
    await put(slots);
    let intent='unavailable';
    if(scope!==null&&intentPolicy)try{intent=intentPolicy.view((await readIntents())[String(tabId)],key);}catch{/* no intent authority */}
    return {hex,restored,automationRegistered:scope!==null,intent};
  }
  async function saveState(tabId,key,documentToken,state){
    const slots=await get(),slot=slots[String(tabId)];
    if(!slot||slot.key!==key||slot.documentToken!==documentToken)
      return {saved:false};
    if(!validState(state))return {saved:false};
    const ledger=await getStateLedger(),now=Date.now();
    ledger[String(tabId)]={key,at:now,
      state:{phase:state.phase,read:state.read,epoch:state.epoch}};
    // A bounded last-known-state ledger. It never stores URLs, titles,
    // response text or weak DOM tokens.
    for(const [id,entry] of Object.entries(ledger))
      if(!entry||!Number.isFinite(entry.at)||entry.at>now||
         now-entry.at>=STATE_TTL_MS)delete ledger[id];
    while(Object.keys(ledger).length>MAX_REMEMBERED_STATES){
      const oldest=Object.keys(ledger).reduce((a,b)=>
        ledger[a].at<=ledger[b].at?a:b);
      delete ledger[oldest];
    }
    await putStateLedger(ledger);
    return {saved:true};
  }
  function notify(tabId,key,documentToken,epoch,kind,iconUrl){
    return serialize(async()=>{
      const slots=await get(),slot=slots[String(tabId)];
      const detail=EVENT_INFO[kind];
      if(!slot||!detail||slot.key!==key||slot.documentToken!==documentToken)
        return {created:false,reason:'not-current'};
      const notified=slot.deliveredEvents||{};
      if((notified[kind]||0)>=epoch||
         (kind==='completion'&&(slot.delivered||0)>=epoch))
        return {created:false,reason:'duplicate'};
      // Commit the one-shot notification before invoking OS delivery; a
      // background page suspension must not replay a completed response.
      notified[kind]=epoch;
      slot.deliveredEvents=notified;
      if(kind==='completion')slot.delivered=epoch; // old lifecycle ledger compatibility
      await put(slots);
      if(!chrome.notifications?.create)return {created:false,reason:'unavailable'};
      const icon=/^data:image\/png;base64,[A-Za-z0-9+/=]{40,8192}$/.test(iconUrl||'')?
        iconUrl:chrome.runtime.getURL('icons/completion.png');
      const options={type:'basic',title:'Chat Signals - '+detail.category,
        message:detail.message,iconUrl:icon,isClickable:true};
      return new Promise(resolve=>{
        try{
          chrome.notifications.create('chat-signals-tab-'+tabId,options,()=>{
            resolve({created:!chrome.runtime.lastError});
          });
        }catch{resolve({created:false,reason:'rejected'});}
      });
    });
  }
  // The browser-owned live tab URL, not a potentially stale SPA sender.url,
  // is required for a forwarding decision. No broad tabs permission.
  function liveRoute(tabId){
    return new Promise(resolve=>{
      try{chrome.tabs.get(tabId,tab=>{
        if(chrome.runtime.lastError||!tab?.url){resolve(null);return;}
        try{
          const url=new URL(tab.url);
          resolve(url.protocol==='https:'&&url.hostname==='chatgpt.com'?
            url.pathname:null);
        }catch{resolve(null);}
      });}catch{resolve(null);}
    });
  }
  // Browser-owned tab context, never inferred from URL or active window.
  const firefoxContext=typeof chrome.runtime.getBrowserInfo==='function'||typeof root.browser?.runtime?.getBrowserInfo==='function';
  // Firefox's isolated content-script Web Locks callback fails even for
  // void return values. Use extension-private reminder ownership instead.
  // A live port is the lease; worker teardown disconnects the client.
  if(firefoxContext&&root.ChatSignalsAutomationLease&&chrome.runtime.onConnect){
    const broker=root.ChatSignalsAutomationLease.broker({authorize:(sender,payload)=>serialize(async()=>{
      if(sender?.id!==chrome.runtime.id||sender.frameId!==0||!Number.isInteger(sender.tab?.id)||
         !/^https:\/\/chatgpt\.com\//.test(sender.url||''))return false;
      const route=await liveRoute(sender.tab.id),identity=route&&colors.identity('https://chatgpt.com'+route);
      const slot=(await readIntentSlots())[String(sender.tab.id)];
      return Boolean(identity&&colors.hash(identity.key)===payload.key&&slot?.key===payload.key&&
        slot.documentToken===payload.documentToken&&slot.automationScope===payload.scope);
    })});
    chrome.runtime.onConnect.addListener(port=>{broker.attach(port);});
  }
  function handoffTab(id){
    return new Promise(resolve=>{try{chrome.tabs.get(id,tab=>resolve(chrome.runtime.lastError?null:tab||null));}catch{resolve(null);}});
  }
  function handoffContext(tab){
    if(!tab||!Number.isInteger(tab.windowId)||typeof tab.incognito!=='boolean')return null;
    const store=typeof tab.cookieStoreId==='string'&&tab.cookieStoreId?tab.cookieStoreId:null;
    // Firefox containers cannot be assumed equal when the browser does not
    // expose their identity. Leave manual copy/open available instead.
    if(firefoxContext&&!store)return null;
    return {windowId:tab.windowId,incognito:tab.incognito,store};
  }
  function sameHandoffContext(a,b){
    return !!(a&&b&&a.windowId===b.windowId&&a.incognito===b.incognito&&a.store===b.store);
  }
  async function createHandoffTab(url,id){
    const before=handoffContext(await handoffTab(id));if(!before)return null;
    const options={url,active:true,windowId:before.windowId,openerTabId:id};
    if(firefoxContext)options.cookieStoreId=before.store;
    const created=await new Promise(resolve=>{try{chrome.tabs.create(options,tab=>resolve(chrome.runtime.lastError?null:tab||null));}catch{resolve(null);}});
    if(!created||!sameHandoffContext(before,handoffContext(created)))return null;
    if(!sameHandoffContext(before,handoffContext(await handoffTab(id))))return null;
    return created.id;
  }
  async function sameHandoffTabs(source,target){
    const [a,b]=await Promise.all([handoffTab(source),handoffTab(target)]);
    return sameHandoffContext(handoffContext(a),handoffContext(b));
  }
  // Only explicit isolated extension messages can reach this broker.
  // The source callback must re-attest the still-live offer.
  const rolloverWorker=root.ChatSignalsRolloverWorker&&root.ChatSignalsRolloverBroker?
    root.ChatSignalsRolloverWorker.create({
      broker:root.ChatSignalsRolloverBroker.create({checkpoint:root.ChatSignalsRolloverCheckpoint}),
      colors,evidence:root.ChatSignalsRolloverEvidence,navigation:root.ChatSignalsRolloverNavigation,checkpoint:root.ChatSignalsRolloverCheckpoint,
      registered:async id=>(await get())[String(id)],
      liveURL:id=>new Promise(resolve=>{try{chrome.tabs.get(id,tab=>resolve(chrome.runtime.lastError?null:tab?.url||null));}catch{resolve(null);}}),
      createTab:createHandoffTab,sameContext:sameHandoffTabs,
      sourceProof:(id,proof)=>new Promise(resolve=>{try{chrome.tabs.sendMessage(id,{type:'chat-signals-handoff-source-proof/v1',proof}, {frameId:0},ack=>resolve(!chrome.runtime.lastError&&ack?.ok===true));}catch{resolve(false);}})
    }):null;
  function forwardQueue(tabId,signal){
    // Queue may not be installed: forwarding failure is never a reason to
    // disrupt this add-on's state, icons, notifications or color identity.
    return new Promise(resolve=>{
      try{chrome.runtime.sendMessage(queuePublisher.QUEUE_ID,
        {type:queuePublisher.TYPE,tabId,signal},ack=>{
          const unavailable=Boolean(chrome.runtime.lastError);
          resolve({forwarded:!unavailable&&ack?.ok===true});
        });}catch{resolve({forwarded:false});}
    });
  }
  async function publishQueue(tabId,request){
    const parsed=queuePublisher?.internal(request);
    if(!parsed)return {forwarded:false,reason:'invalid-signal'};
    const registered=(await get())[String(tabId)];
    if(registered?.key!==parsed.key||
       registered.documentToken!==parsed.signal.documentToken)
      return {forwarded:false,reason:'not-current'};
    if((await liveRoute(tabId))!==parsed.signal.route)
      return {forwarded:false,reason:'route-mismatch'};
    return forwardQueue(tabId,parsed.signal);
  }
  chrome.runtime.onMessageExternal?.addListener((request,sender,reply)=>{
    if(sender?.id!==queuePublisher.QUEUE_ID||
       request?.type!=='chat-queue-signal-sync/v1'||
       !Number.isInteger(request.tabId)||request.tabId<0||
       !queuePublisher.assigned(request.route))return false;
    (async()=>{
      if(await liveRoute(request.tabId)!==request.route)
        return {queued:false,reason:'route-mismatch'};
      return new Promise(resolve=>{
        try{chrome.tabs.sendMessage(request.tabId,
          {type:'chat-signals-queue-sync/v1',route:request.route},ack=>{
            const unavailable=Boolean(chrome.runtime.lastError);
            resolve({queued:!unavailable&&ack?.queued===true});
          });}catch{resolve({queued:false});}
      });
    })().then(reply,()=>reply({queued:false}));
    return true;
  });
  // Separate automation notification ledger: fixed vocabulary, no page text.
  const AUTOMATION_LABELS=Object.freeze({
    iteration:'Iteration completed',ready:'Manual action ready',milestone:'Milestone reached',ALL_DONE:'Project completed',
    QA_REQUIRED:'QA required',INPUT_REQUIRED:'Human input required',BLOCKED:'Project blocked',
    WAITING:'Waiting for dependency',CONTEXT_LIMIT:'Context handoff required',
    interrupted:'Connection interrupted',failed:'Response failed',limit:'Conversation limit reached',
    invalid:'Automation stopped: uncertain state',budget:'Iteration limit reached',stopped:'Automation stopped manually'
  });
  function notifyAutomation(tabId,request){
    return serialize(async()=>{
      const {key,documentToken,event,epoch}=request;
      if(!Object.prototype.hasOwnProperty.call(AUTOMATION_LABELS,event)||
         !Number.isSafeInteger(epoch)||epoch<0)return {created:false};
      const slots=await get(),slot=slots[String(tabId)];
      if(!slot||slot.key!==key||slot.documentToken!==documentToken)return {created:false};
      const route=await liveRoute(tabId);
      const identity=route&&colors.identity('https://chatgpt.com'+route);
      if(!identity||colors.hash(identity.key)!==key)return {created:false};
      const ledger=slot.automationEvents||{};
      if(Object.prototype.hasOwnProperty.call(ledger,event)&&ledger[event]>=epoch)return {created:false};
      ledger[event]=epoch;slot.automationEvents=ledger;await put(slots);
      if(!chrome.notifications?.create)return {created:false};
      return new Promise(resolve=>{
        try{chrome.notifications.create('chat-signals-tab-'+tabId,{
          type:'basic',title:'Chat Signals - Automation',message:AUTOMATION_LABELS[event],
          iconUrl:chrome.runtime.getURL('icons/completion.png'),isClickable:true
        },()=>resolve({created:!chrome.runtime.lastError}));}
        catch{resolve({created:false});}
      });
    });
  }
  async function focusRegistered(request){
    const {tabId,key}=request;
    if(Object.keys(request).length!==3||!Number.isSafeInteger(tabId)||tabId<0||
       !/^[a-f0-9]{16}$/.test(key||''))return {ok:false};
    const slot=(await get())[String(tabId)];
    if(!slot?.automation||slot.key!==key)return {ok:false};
    return new Promise(resolve=>{
      try{chrome.tabs.get(tabId,tab=>{
        if(chrome.runtime.lastError||!tab?.url||!Number.isInteger(tab.windowId))return resolve({ok:false});
        let url;try{url=new URL(tab.url);}catch{return resolve({ok:false});}
        const identity=url.origin==='https://chatgpt.com'&&colors.identity(url.href);
        if(!identity||colors.hash(identity.key)!==key)return resolve({ok:false});
        try{
          chrome.tabs.update(tabId,{active:true},updated=>{
            if(chrome.runtime.lastError||!updated)return resolve({ok:false});
            const live=colors.identity(updated.url||'');
            if(!live||colors.hash(live.key)!==key)return resolve({ok:false});
            try{chrome.windows.update(tab.windowId,{focused:true},()=>resolve({ok:!chrome.runtime.lastError}));}
            catch{resolve({ok:false});}
          });
        }catch{resolve({ok:false});}
      });}catch{resolve({ok:false});}
    });
  }
  // Stop only: no remote arming, site Stop click, or new navigation.
  // Include stale registered reports because freshness is not proof of inactivity.
  async function pauseRegistered(){
    const slots=await get(),rows=automationRegistry.list(slots,Date.now(),automationMetadata);
    let intentCleared=false;
    if(intentPolicy)try{await writeIntents({});intentCleared=true;}catch{/* failure must be visible */}
    let confirmed=0,unconfirmed=0,changed=0;
    for(let i=0;i<rows.length;i+=8){
      await Promise.all(rows.slice(i,i+8).map(async row=>{
        const slot=slots[String(row.tabId)],route=await liveRoute(row.tabId);
        const identity=route&&colors.identity('https://chatgpt.com'+route);
        if(!identity||colors.hash(identity.key)!==row.key){changed++;return;}
        const ok=await new Promise(resolve=>{
          let done=false,timer=null;
          const finish=value=>{if(done)return;done=true;if(timer!==null)clearTimeout(timer);resolve(value);};
          timer=setTimeout(()=>finish(false),2500);
          try{chrome.tabs.sendMessage(row.tabId,{type:'chat-signals-dashboard-stop/v1',
            key:row.key,documentToken:slot.documentToken,scope:slot.automationScope,intentCleared},
            {frameId:0},ack=>finish(!chrome.runtime.lastError&&ack?.stopped===true));}
          catch{finish(false);}
        });
        if(ok)confirmed++;else unconfirmed++;
      }));
    }
    return {ok:true,confirmed,unconfirmed,changed,intentCleared};
  }
  // Dashboard endpoint is extension-page-only. Content scripts and other
  // extension pages may not enumerate the registry through this endpoint.
  chrome.runtime.onMessage.addListener((request,sender,reply)=>{
    if(request?.type==='chat-signals-dashboard-pause/v1'){
      if(sender?.id!==chrome.runtime.id||sender.url!==chrome.runtime.getURL('dashboard.html')||
         Object.keys(request).length!==1||!automationRegistry||!automationMetadata)return false;
      serialize(pauseRegistered).then(reply,()=>reply({ok:false}));return true;
    }
    if(request?.type==='chat-signals-dashboard-focus/v1'){
      if(sender?.id!==chrome.runtime.id||sender.url!==chrome.runtime.getURL('dashboard.html'))return false;
      serialize(()=>focusRegistered(request)).then(reply,()=>reply({ok:false}));return true;
    }
    if(request?.type==='chat-signals-dashboard-list/v1'){
      if(sender?.id!==chrome.runtime.id||sender.url!==chrome.runtime.getURL('dashboard.html')||
         Object.keys(request).length!==1||!automationRegistry||!automationMetadata)return false;
      serialize(async()=>{
        const slots=await get(),now=Date.now();
        const rows=await automationRegistry.dashboard(slots,now,automationMetadata,async id=>{
          const route=await liveRoute(id),identity=route&&colors.identity('https://chatgpt.com'+route);
          return identity?colors.hash(identity.key):null;
        });
        return {ok:true,rows,asOf:now};
      }).then(reply,()=>reply({ok:false}));return true;
    }
    const tabId=sender?.tab?.id;
    if(!Number.isInteger(tabId)||
       !/^https:\/\/chatgpt\.com\//.test(sender.url||sender.tab.url||'')||
       !/^[0-9a-f]{16}$/.test(request?.key||'')||
       !/^[0-9a-f]{32}$/.test(request?.documentToken||''))return false;
    if(rolloverWorker&&Object.values(root.ChatSignalsRolloverWorker.TYPES).includes(request.type)){
      if(sender.frameId!==undefined&&sender.frameId!==0)return false;
      serialize(()=>rolloverWorker.handle(tabId,request)).then(reply,()=>reply({ok:false}));return true;
    }
    if(request.type==='chat-signals-manual-intent/v1'){
      if(!intentPolicy||sender.id!==chrome.runtime.id||sender.frameId!==0)return false;
      serialize(()=>intentRequest(tabId,request)).then(reply,()=>reply({ok:false}));return true;
    }
    if(request.type==='chat-signals-register'){
      serialize(()=>register(tabId,request.key,request.documentToken,request.automationScope))
        .then(reply,()=>reply({hex:null}));
      return true;
    }
    if(request.type==='chat-signals-state'){
      serialize(()=>saveState(tabId,request.key,request.documentToken,request.state))
        .then(reply,()=>reply({saved:false}));
      return true;
    }
    if(request.type===queuePublisher?.INTERNAL){
      serialize(()=>publishQueue(tabId,request))
        .then(reply,()=>reply({forwarded:false,reason:'unavailable'}));
      return true;
    }
    if(automationMetadata&&automationRegistry&&request.type===automationMetadata.INTERNAL){
      serialize(async()=>{
        const route=await liveRoute(tabId),identity=route&&colors.identity('https://chatgpt.com'+route);
        const slots=await get();
        if(!automationRegistry.accept(slots,tabId,request,identity?colors.hash(identity.key):null,Date.now(),automationMetadata))
          return {saved:false};
        await put(slots);return {saved:true};
      }).then(reply,()=>reply({saved:false}));
      return true;
    }
    if(request.type==='chat-signals-automation-alert'){
      notifyAutomation(tabId,request).then(reply,()=>reply({created:false}));return true;
    }
    const kind=request.type==='chat-signals-complete'?'completion':
      request.type==='chat-signals-event'?request.event:null;
    if(EVENT_INFO[kind]&&Number.isSafeInteger(request.epoch)&&request.epoch>=1){
      notify(tabId,request.key,request.documentToken,request.epoch,kind,request.iconUrl)
        .then(reply,()=>reply({created:false,reason:'error'}));
      return true;
    }
    return false;
  });
  // Dispatch activation directly from the click event. Waiting on the
  // storage serialization chain can outlive Wayland's user-activation token.
  // Extension notification IDs are private to this extension and contain
  // only the originating tab ID. Never open a new tab or touch chat content.
  chrome.notifications?.onClicked?.addListener(notificationId=>{
    const match=/^chat-signals-tab-(\d+)$/.exec(notificationId);
    if(!match)return;
    const tabId=Number(match[1]);
    if(!Number.isSafeInteger(tabId)||
       !chrome.tabs?.get||!chrome.tabs?.update||!chrome.windows?.update)return;
    chrome.tabs.get(tabId,tab=>{
      if(chrome.runtime.lastError||!tab||!Number.isInteger(tab.windowId))return;
      // Ignore a tab that has since navigated away from the conversation.
      if(typeof tab.url==='string'&&!/^https:\/\/chatgpt\.com\//.test(tab.url))return;
      // Schedule both requests together: no storage reads or awaited callbacks
      // between the notification click and window activation.
      chrome.tabs.update(tabId,{active:true},()=>void chrome.runtime.lastError);
      chrome.windows.update(tab.windowId,{focused:true},()=>void chrome.runtime.lastError);
    });
  });
  chrome.tabs.onRemoved.addListener(tabId=>{
    rolloverWorker?.removeTab(tabId);
    serialize(async()=>{
      const slots=await get();
      if(Object.prototype.hasOwnProperty.call(slots,String(tabId))){
        delete slots[String(tabId)];
        await put(slots);
      }
      if(intentPolicy)try{
        const intents=await readIntents();
        if(Object.prototype.hasOwnProperty.call(intents,String(tabId))){
          delete intents[String(tabId)];await writeIntents(intents);
        }
      }catch{/* no live execution is restored; session end also clears */}
      const ledger=await getStateLedger();
      if(Object.prototype.hasOwnProperty.call(ledger,String(tabId))){
        delete ledger[String(tabId)];
        await putStateLedger(ledger);
      }
    }).catch(()=>{});
  });
})(typeof globalThis!=='undefined'?globalThis:this);
