/* Isolated owner-to-automation adapter. No page metadata is used for authorization. */
(function ownerBridge(root){
 'use strict';
 function create({doc,win,owner,modules,storage}){
   const {Observer,DOM,Controller,Core,Runtime,HUD,Settings,Alerts}=modules;
   const projection=Observer.create();
   let runtime=null,hud=null,disposed=false,effect=false,latest=null,witness=null,mounting=false,metadataView={phase:'idle'},handoff=null,handoffTimer=null,handoffWitness=null,noticeProjection=null,noticeOptIn=false,navigation=null,transportAttempt=null;
   const initialURL=typeof win.location?.href==='string'?win.location.href:null;
   const landingURL=initialURL&&root.ChatSignalsColor&&!root.ChatSignalsColor.identity(initialURL)?initialURL:null;
   let review=null,reviewTimer=null,claimGeneration=0,attachmentRevision=0,newChat=null,newChatTimer=null,newChatProbe=null;
   let intentStatus='unavailable',intentGeneration=0,settingsStore=null,manualCheck=null;
   let diagnostics=null;
   const diagnosticPhases=['idle','acquiring','armed','active','settling','delay','waiting','inserting','ready','stopped','submitted','generating','verifying','finished','unknown','failed','interrupted','limit'];
   const diagnosticReasons=['stopped','new-chat-route','new-chat-composer','new-chat-unsafe','new-chat-submit-unseen','new-chat-route-changed','new-chat-scope-mismatch','new-chat-phase','new-chat-first-user','new-chat-timeout','new-chat-evidence-timeout','new-chat-arm-expired','first-reply-review-complete','first-reply-review-timeout','first-reply-review-interrupted','identity-changed','manual-interference','lease-unavailable','lease-lost','lease-api-error','lease-api-after-grant','not-authorized','reply-mismatch','user-changed','observer-unknown','observer-failed','observer-limit','observer-interrupted','runtime-error','ALL_DONE','QA_REQUIRED','INPUT_REQUIRED','BLOCKED','CONTEXT_LIMIT'];
   const diagnosticChecks=['live-snapshot','notice','historical','epoch','user-identity','first-user-missing','first-user-unresolved','first-user-ambiguous','first-user-role-budget','first-user-explicit-conflict','first-user-same-turn-conflict','first-user-separate-turns','registration'];
   const finite=(value,allowed)=>allowed.includes(value)?value:null;
   const diagnosticActive=()=>diagnostics?.recording===true&&Date.now()-diagnostics.started<=1200000;
   function record(event,data){
     if(!diagnosticActive())return;
     try{
       const payload=JSON.stringify(data);
       if(payload.length>18000||diagnostics.last[event]===payload)return;
       diagnostics.last[event]=payload;
       const row={sequence:++diagnostics.sequence,elapsedSeconds:Math.max(0,Math.floor((Date.now()-diagnostics.started)/1000)),event,data};
       if(diagnostics.events.length>=96){diagnostics.events.splice(16,1);diagnostics.dropped++;}
       diagnostics.events.push(row);
     }catch{/* diagnostic failure cannot alter startup */}
   }
   function beginDiagnostics(){
     if(disposed)return false;
     diagnostics={started:Date.now(),recording:true,events:[],sequence:0,dropped:0,last:Object.create(null)};
     if(['extension-reminder','shared-web-lock'].includes(owner.leaseTransport))record('transport',{kind:owner.leaseTransport});
     show();return true;
   }
   function exportDiagnostics(){
     if(disposed||!diagnostics)return null;
     diagnostics.recording=false;
     return JSON.stringify({schema:'chat-signals-first-turn-diagnostics/v1',dropped:diagnostics.dropped,events:diagnostics.events},null,2);
   }
   const validIntent=value=>['disarmed','await-manual','suspended'].includes(value)?value:'unavailable';
   function registeredIntent(value){
     if(disposed||intentStatus==='saving'||intentStatus==='clearing')return;
     intentStatus=validIntent(value);show();
   }
   function persistIntent(action){
     if(typeof owner.intentMessage!=='function')return;
     const generation=++intentGeneration;manualCheck=null;
     intentStatus=action==='arm'?'saving':'clearing';show();
     let request;
     try{request=owner.intentMessage(action);}catch{request=null;}
     Promise.resolve(request).then(answer=>{
       if(disposed||generation!==intentGeneration)return;
       intentStatus=answer?.ok===true?validIntent(answer.intent):'unavailable';show();
     },()=>{
       if(disposed||generation!==intentGeneration)return;
       intentStatus='unavailable';show();
     });
   }
   // The content owner calls this before recording an actual manual
   // submission. The existing tracker must independently confirm its epoch.
   function manualIntentSubmit(event){
     if(disposed||!runtime||!settingsStore||newChat||manualCheck||intentStatus!=='await-manual'||
       !['idle','stopped'].includes(metadataView.phase)||event?.isTrusted!==true||legacy()||!connected())return false;
     if(event.type==='keydown'&&(event.key!=='Enter'||event.shiftKey||event.altKey||event.metaKey||event.ctrlKey||event.isComposing||event.repeat||event.defaultPrevented))return false;
     const before=read();
     if(!before||before.notice||before.stopVisible||!['idle','finished'].includes(before.evidence.phase))return false;
     const c=composer({stopVisible:false,manualInterference:false}),target=event.target;
     if(!c?.unique||!c.editor||!c.send||!c.enabledSend||c.legacyHUD)return false;
     const owns=event.type==='click'?target?.closest?.('button')===c.send:
       event.type==='keydown'?target===c.editor||c.editor.contains(target):
       event.type==='submit'?target===c.editor.closest('form'):false;
     if(!owns)return false;
     const token=++intentGeneration,at=Date.now();
     manualCheck=token;
     const baseline={leaseKey:before.leaseKey,evidence:before.evidence};
     let request;
     try{request=Promise.all([owner.intentMessage('read'),settingsStore.read()]);}catch{manualCheck=null;return false;}
     Promise.resolve(request).then(([ack,raw])=>{
       if(disposed||token!==intentGeneration||manualCheck!==token)return;
       manualCheck=null;
       if(ack?.ok!==true||ack.intent!=='await-manual'){
         intentStatus=ack?.ok===true?validIntent(ack.intent):'unavailable';show();return;
       }
       const current=read();
       if(Date.now()-at>9000||!current||current.notice||current.evidence.route!==baseline.evidence.route||
         current.evidence.document!==baseline.evidence.document||current.leaseKey!==baseline.leaseKey||
         current.evidence.epoch!==baseline.evidence.epoch+1||current.evidence.historical!==false||
         !current.evidence.seenActivity||!['idle','stopped'].includes(metadataView.phase))return;
       // Restored runs are reminder-only. Explicit Start remains the
       // separate way to authorize optional unsent draft preparation.
       const prefs={...Settings.runSettings(raw),prepareDraft:false,rolloverOffer:false};
       runtime.start(prefs,{manualBaseline:baseline});
     },()=>{
       if(disposed||token!==intentGeneration||manualCheck!==token)return;
       manualCheck=null;intentStatus='unavailable';show();
     });
     return true;
   }
   function clearNewChatTimers(){
     if(newChatTimer!==null){win.clearTimeout(newChatTimer);newChatTimer=null;}
     if(newChatProbe!==null){win.clearTimeout(newChatProbe);newChatProbe=null;}
   }
   function cancelNewChat(reason='stopped'){
     clearNewChatTimers();
     if(!newChat)return false;
     const newChatCheck=reason==='new-chat-evidence-timeout'?metadataView.newChatCheck:null;
     newChat=null;metadataView={phase:'stopped',reason,newChatCheck};show();refreshMetadata();return true;
   }
   function newChatDeadline(ms){
     if(newChatTimer!==null)win.clearTimeout(newChatTimer);
     newChatTimer=win.setTimeout(()=>cancelNewChat(newChat?.reviewOnly?'first-reply-review-timeout':newChat?.stage==='assigned'?'new-chat-evidence-timeout':newChat?.stage==='submitted'?'new-chat-timeout':'new-chat-arm-expired'),ms);
   }
   function probeNewChat(){
     if(newChatProbe!==null||!newChat||newChat.stage==='armed'||newChat.reviewOnly)return;
     newChatProbe=win.setTimeout(()=>{
       newChatProbe=null;
       if(disposed||!newChat)return;
       try{owner.resample?.();}catch{/* stop at bounded deadline */}
       if(newChat)probeNewChat();
     },250);
   }
   // Local startup identity follows the assigned route, not display
   // parameters. Do not change strict rollover navigation URL validation.
   function startupURL(href){
     let u;try{u=new URL(href);}catch{return null;}
     if(u.origin!=='https://chatgpt.com'||u.username||u.password||
       u.searchParams.has('temporary-chat'))return null;
     return u.origin+(u.pathname.replace(/\/$/,'')||'/');
   }
   function landingScope(){
     const colors=root.ChatSignalsColor,nav=root.ChatSignalsRolloverNavigation;
     if(!colors||!nav)return null;
     const href=startupURL(win.location.href);if(!href||colors.identity(href))return null;
     const u=new URL(href);
     if(u.pathname==='/')return {kind:'chat',scope:null};
     const m=/^\/g\/([a-zA-Z0-9_-]{6,128})(?:\/project)?$/.exec(u.pathname);
     if(!m||!m[1].startsWith('g-'))return null;
     const kind=m[1].startsWith('g-p-')?'project':'gpt';
     const scope={kind,scope:colors.hash(kind+':'+m[1])};
     return nav.candidate(scope,href,colors)===href?scope:null;
   }
   const TURN_SELECTOR='[data-message-author-role],[data-turn="user"],[data-turn="assistant"],[data-conversation-role],[data-testid^="conversation-turn"],[data-turn-key],[data-content-search-unit-key$=":user"],[data-content-search-unit-key$=":assistant"]';
   function newChatComposer(){
     const main=DOM.mainScope(doc);
     const hasTurn=Boolean(main?.querySelector(TURN_SELECTOR));
     if(!main||hasTurn){record('landing-composer',{main:Boolean(main),hasTurn});return null;}
     const c=composer({stopVisible:false,manualInterference:false});
     record('landing-composer',{main:true,hasTurn:false,unique:Boolean(c?.unique),editor:Boolean(c?.editor),send:Boolean(c?.send),enabledSend:Boolean(c?.enabledSend),legacy:Boolean(c?.legacyHUD)});
     return c.unique&&c.editor&&!c.legacyHUD?c:null;
   }
   function armNewChat(prefs){
     const scope=landingScope(),c=newChatComposer();
     if(!scope||!c||legacy()||!connected()){
       metadataView={phase:'stopped',reason:!scope?'new-chat-route':!c?'new-chat-composer':'new-chat-unsafe'};show();return false;
     }
     newChat={scope,href:startupURL(win.location.href),prefs,stage:'armed'};
     metadataView={phase:'armed',count:0,max:prefs.max,newChat:true};newChatDeadline(600000);show();return true;
   }
   function newChatSubmit(event){
     if(!newChat||newChat.stage!=='armed'||event?.isTrusted!==true||startupURL(win.location.href)!==newChat.href||legacy())return false;
     if(event.type==='keydown'&&(event.key!=='Enter'||event.shiftKey||event.altKey||event.metaKey||event.ctrlKey||event.isComposing||event.repeat||event.defaultPrevented))return false;
     // The live unique composer may legitimately be remounted between
     // Start and the user's first Send. Revalidate the current one, not
     // the old element; this is only evidence of manual intent.
     const c=newChatComposer();
     if(!c||!c.enabledSend||!c.send)return false;
     const target=event.target;
     const owns=event.type==='click'?target?.closest?.('button')===c.send:
       event.type==='keydown'?target===c.editor||c.editor.contains(target):
       event.type==='submit'?target===c.editor.closest('form'):false;
     if(!owns)return false;
     record('manual-submit',{gesture:finite(event.type,['click','keydown','submit'])});
     newChat.stage='submitted';newChatDeadline(30000);probeNewChat();
     metadataView={phase:'armed',count:0,max:newChat.prefs.max,newChat:true,newChatSubmitted:true};show();return true;
   }
   function promoteNewChat(url){
     if(!newChat||newChat.stage!=='submitted'||legacy())return false;
     const normalized=startupURL(url);
     const scope=normalized&&root.ChatSignalsRolloverEvidence?.scopeFromURL(normalized,root.ChatSignalsColor);
     if(!scope||scope.kind!==newChat.scope.kind||scope.scope!==newChat.scope.scope)return false;
     record('route-assigned',{scope:finite(scope.kind,['chat','project','gpt'])});
     newChat.stage='assigned';newChat.target=root.ChatSignalsColor.identity(url)?.key;newChatDeadline(30000);
     metadataView={phase:'armed',count:0,max:newChat.prefs.max,newChat:true,newChatAssigned:true};show();return true;
   }
   function firstTurnPending(check){
     if(metadataView.newChatCheck===check)return;
     metadataView={...metadataView,newChatCheck:check};show();
   }
   function startWithIntent(prefs,options={},save=true){
     const token=intentGeneration;
     return runtime.start(prefs,{...options,onArmed:()=>{
       if(save&&!disposed&&token===intentGeneration)persistIntent('arm');
     }});
   }
   // A rendered turn can contain multiple source-message identities. A
   // fresh response-state witness is sufficient for a LOCAL completion
   // reminder, not for adopting that reply into a continuation run.
   // While observation is pending, it cannot acquire a continuation lease
   // or modify anything. At independently witnessed completion, recheck
   // the original strict ownership gate once. An unresolved turn remains
   // review-only; a hydrated, uniquely owned turn may leave this lane.
   function observeFirstReply(s){
     const proof=newChat?.reviewOnly;
     if(!proof||!s)return;
     const e=s.evidence;
     if(e.route!==proof.route||e.document!==proof.document||e.epoch!==1||e.historical!==false||
       e.reason==='manual-cancel'||s.notice||!['submitted','generating','verifying','finished'].includes(e.phase)){
       cancelNewChat('first-reply-review-interrupted');return;
     }
     if(e.phase!=='finished'||s.completionObserved!==true)return;
     // The renderer may replace a pending representation with the final
     // server-backed turn. Do not latch a provisional message ID.
     // Re-evaluate only against the exact current completed response.
     const first=firstUserProof(e.user);
     const registration=typeof owner.intentRegistration==='function'?owner.intentRegistration():'unavailable';
     if(!s.evidence.freshTerminal||!s.evidence.afterUser||!s.evidence.assistant||
       !first.id||first.id!==e.user||registration==='pending'){
       cancelNewChat('first-reply-review-complete');return;
     }
     const prefs=newChat.prefs;
     clearNewChatTimers();
     newChat=null;
     startWithIntent(prefs,{firstSubmission:true,completedFirst:true,verifyFirst:current=>{
       const currentFirst=firstUserProof(current.evidence.user);
       return Boolean(currentFirst.id&&currentFirst.id===current.evidence.user);
     }},registration==='registered');
   }
   function enterFirstReplyReview(s){
     if(!newChat||newChat.reviewOnly||s.evidence.historical!==false||s.evidence.epoch!==1||!s.evidence.seenActivity)return false;
     newChat.reviewOnly={route:s.evidence.route,document:s.evidence.document};
     if(newChatProbe!==null){win.clearTimeout(newChatProbe);newChatProbe=null;}
     noticeOptIn=false;noticeProjection?.clear();
     // Reuse the existing bounded deadline (one hour, like a normal run).
     // There is no polling in this lane: owner publications drive it.
     newChatDeadline(3600000);
     metadataView={phase:'armed',count:0,max:newChat.prefs.max,newChat:true,newChatAssigned:true,newChatReviewOnly:true};
     show();refreshMetadata();
     observeFirstReply(s);
     return true;
   }
   function firstUserProof(witness=null){
     const main=owner.live()?.main;
     return typeof DOM.firstUserEvidence==='function'?DOM.firstUserEvidence(main,diagnosticActive()?data=>record('first-user-structure',data):null,witness):
       {kind:'unresolved',id:DOM.firstUser(main)};
   }
   function startAssignedNewChat(){
     if(!newChat||newChat.stage!=='assigned')return;
     if(root.ChatSignalsColor.identity(win.location.href)?.key!==newChat.target||legacy()){cancelNewChat('identity-changed');return;}
     const s=read();
     record('startup-sample',{available:Boolean(s),phase:finite(s?.evidence?.phase,diagnosticPhases),epoch:s?.evidence?.epoch===1?'first':s?.evidence?.epoch===0?'zero':'other',historical:s?.evidence?.historical===true,activity:s?.evidence?.seenActivity===true,user:Boolean(s?.evidence?.user),assistant:Boolean(s?.evidence?.assistant),body:Boolean(s?.body),afterUser:s?.evidence?.afterUser===true,completion:s?.completionObserved===true,notice:s?.notice===true,stop:s?.stopVisible===true});
     if(newChat.reviewOnly){observeFirstReply(s);return;}
     if(!s){firstTurnPending('live-snapshot');return;}
     if(s.notice){firstTurnPending('notice');return;}
     if(s.evidence.historical){firstTurnPending('historical');return;}
     if(s.evidence.epoch!==1){firstTurnPending('epoch');return;}
     if(!['submitted','generating','verifying','finished'].includes(s.evidence.phase)){cancelNewChat('new-chat-phase');return;}
     if(!s.evidence.user){firstTurnPending('user-identity');return;}
     const first=firstUserProof(s.evidence.user);
     // A route may be assigned before nested turn identifiers hydrate.
     // Keep the existing bounded deadline; absence is not a mismatch.
     // Never start unless a unique first user matches the live witness.
     if(!first.id){
       if(first.kind==='ambiguous'&&first.detail==='same-turn-conflict'&&enterFirstReplyReview(s))return;
       const ambiguity={
         'role-budget':'first-user-role-budget','explicit-conflict':'first-user-explicit-conflict',
         'same-turn-conflict':'first-user-same-turn-conflict','separate-turns':'first-user-separate-turns'
       };
       firstTurnPending(first.kind==='ambiguous'?
         (Object.prototype.hasOwnProperty.call(ambiguity,first.detail)?ambiguity[first.detail]:'first-user-ambiguous'):
         first.kind==='missing'?'first-user-missing':'first-user-unresolved');
       return;
     }
     if(first.id!==s.evidence.user){cancelNewChat('new-chat-first-user');return;}
     // Do not persist a landing-page identity. Wait for the assigned
     // route's registration within the existing first-turn deadline.
     const registration=typeof owner.intentRegistration==='function'?owner.intentRegistration():'unavailable';
     if(registration==='pending'){firstTurnPending('registration');return;}
     const prefs=newChat.prefs;
     clearNewChatTimers();
     newChat=null;
     // The first manual submission has already happened; arm against its
     // observed epoch-zero baseline only after acquiring the assigned lock.
     startWithIntent(prefs,{firstSubmission:true,verifyFirst:current=>{
       const first=firstUserProof(current.evidence.user);return Boolean(first.id&&first.id===current.evidence.user);
     }},registration==='registered');
   }
   function provisionalRoute(url){
     // A trusted manual first Send may leave the original landing before
     // the site supplies a conversation ID. There is no send authority on
     // these intermediate pages. Only the original scope's assigned route
     // can promote the pending run, and only within its existing deadline.
     return newChat?.stage==='submitted'&&startupURL(url)!==null&&!root.ChatSignalsColor?.identity(url);
   }
   function publish(input,observed){
     if(disposed)return;
     if(newChat&&newChat.stage!=='assigned'&&startupURL(win.location.href)!==newChat.href&&!root.ChatSignalsColor?.identity(win.location.href)&&!provisionalRoute(win.location.href))
       cancelNewChat('new-chat-route-changed');
     const previous=latest;
     latest=projection.read(input);
     if(diagnosticActive())record('observer',{phase:finite(latest?.phase,diagnosticPhases),epoch:latest?.epoch===1?'first':latest?.epoch===0?'zero':'other',historical:latest?.historical===true,activity:latest?.seenActivity===true,terminal:latest?.freshTerminal===true});
     if(!latest||!latest.freshTerminal)witness=null;
     else if(observed&&latest.reason==='fresh-assistant-terminal-action'&&
       previous&&!previous.freshTerminal&&previous.route===latest.route&&previous.document===latest.document&&
       previous.epoch===latest.epoch){
       witness=observed.assistantToken&&observed.actionToken?
         {route:latest.route,document:latest.document,epoch:latest.epoch,revision:latest.revision,
          assistant:observed.assistantToken,action:observed.actionToken}:null;
     }
     if(noticeOptIn&&noticeProjection&&latest){
       if(latest.phase==='submitted'&&observed&&['armed','ready'].includes(metadataView.phase)&&
         (!previous||previous.epoch!==latest.epoch)){
         noticeProjection.begin(latest,{armed:true,noticeToken:observed.noticeToken});
       }
       if(['submitted','generating','verifying'].includes(latest.phase)&&observed)
         noticeProjection.observe(latest,{current:true,manualInterference:false});
     }
     if(handoff&&(!latest||!handoffWitness||latest.route!==handoffWitness.route||latest.document!==handoffWitness.document||latest.epoch!==handoffWitness.epoch||
       (handoffWitness.trigger==='CONTEXT_LIMIT'?!latest.freshTerminal:latest.phase!=='limit'||(observed&&observed.noticeToken!==handoffWitness.noticeToken))))
       clearHandoff('source-changed');
     if(newChat?.stage==='assigned'&&latest)startAssignedNewChat();
     if(!latest||!previous||previous.route!==latest.route||previous.document!==latest.document||
        previous.revision!==latest.revision){runtime?.wake();if(review&&(!latest||latest.phase!=='idle'||latest.epoch!==0))clearReview();else if(landingURL)show();}
   }
   function refreshMetadata(){if(!disposed&&hud)try{owner.metadata?.(newChat?{phase:'idle'}:metadataView);}catch{/* provisional observation does not own a continuation lease */}}
   function show(){
     record('hud',{phase:finite(metadataView.phase,diagnosticPhases),reason:finite(metadataView.reason,diagnosticReasons),check:finite(metadataView.newChatCheck,diagnosticChecks),stage:finite(newChat?.stage,['armed','submitted','assigned']),reviewOnly:Boolean(newChat?.reviewOnly),intent:finite(intentStatus,['unavailable','disarmed','await-manual','suspended','saving','clearing'])});
     const offered=handoff?.snapshot()?.phase==='offered';
     const selectedReasoning=metadataView.phase==='ready'&&['MEDIUM','HIGH'].includes(metadataView.reasoning)?DOM.reasoningSelection(doc):null;
     hud?.update({...metadataView,reminderOnly:owner.reminderOnly===true,intentStatus,selectedReasoning,reviewAvailable:!!landingURL&&metadataView.phase==='idle'&&latest?.phase==='idle'&&latest.epoch===0&&!review,review:review?{text:review.text,remaining:review.budget.max-review.budget.used}:null,handoff:offered,navigationAttempted:!!transportAttempt||navigation?.attempted()===true,remaining:offered?handoff.snapshot().budget.max-handoff.snapshot().budget.used:0});
   }
   function clearHandoff(reason='cancelled'){
     if(handoffTimer!==null){win.clearTimeout(handoffTimer);handoffTimer=null;}
     if(transportAttempt)try{owner.cancelHandoff?.();}catch{/* expiry also revokes */}
     handoff?.stop(reason);handoff=null;handoffWitness=null;navigation=null;transportAttempt=null;
     if(!disposed)show();
   }
   function offerHandoff(e,v){
     clearHandoff();
     const policy=root.ChatSignalsRolloverPolicy,transaction=root.ChatSignalsRolloverTransaction,scope=root.ChatSignalsRolloverEvidence;
     if(!policy||!transaction||!scope||!connected()||legacy())return;
     const live=read();
     if(!live||live.notice||live.stopVisible||live.evidence.freshTerminal!==true||
       live.evidence.route!==e.route||live.evidence.document!==e.document||live.evidence.epoch!==e.epoch||
       live.evidence.assistant!==e.assistant||live.evidence.user!==e.user)return;
     const parsed=Core.parseReply(DOM.classifyBlocks(live.body,el=>win.getComputedStyle(el)));
     if(parsed.kind!=='marker'||parsed.status!=='CONTEXT_LIMIT')return;
     createOffer('CONTEXT_LIMIT',e,v,{current:true,historical:false,manualInterference:false,otherBlockingNotice:false,epoch:e.epoch,
       freshTerminal:true,exactFinalMarker:true,stopVisible:false});
   }
   function offerLength(e,v){
     if(!noticeOptIn||!noticeProjection||!connected()||legacy())return;
     const live=read();
     if(!live||!live.notice||live.noticeKind!=='limit'||live.stopVisible||!live.lengthNotice||
       live.evidence.route!==e.route||live.evidence.document!==e.document||live.evidence.epoch!==e.epoch||
       live.noticeToken!==live.lengthNotice.noticeToken)return;
     const result=noticeProjection.observe(live.evidence,{...live.lengthNotice,current:true,
       manualInterference:false,otherBlockingNotice:false,stopVisible:false});
     if(result?.trigger==='conversation-length')createOffer(result.trigger,e,v,result.proof,live.noticeToken);
   }
   function createOffer(trigger,e,v,proof,noticeToken=null){
     clearHandoff();
     const policy=root.ChatSignalsRolloverPolicy,transaction=root.ChatSignalsRolloverTransaction,scope=root.ChatSignalsRolloverEvidence;
     if(!policy||!transaction||!scope)return;
     const source=scope.scopeFromURL(win.location.href,root.ChatSignalsColor);
     if(!source)return;
     const tx=transaction.create({policy,ticketFactory:()=>win.crypto.randomUUID().replace(/-/g,'')});
     const offered=tx.begin({optIn:true,trigger,source,budget:{max:v.max,used:v.count,rollovers:0},proof});
     if(!offered)return;
     handoff=tx;handoffWitness={route:e.route,document:e.document,epoch:e.epoch,trigger,noticeToken};
     navigation=root.ChatSignalsRolloverNavigation?.create({open:(...args)=>win.open(...args)});
     handoffTimer=win.setTimeout(()=>{clearHandoff('expired');},policy.TTL);
   }
   function sourceCurrent(){
     if(disposed||!handoff||!handoffWitness||legacy()||!connected()||handoff.expire().phase!=='offered'){
       clearHandoff('expired');return null;
     }
     const live=read(),h=handoffWitness;
     if(!live||live.stopVisible||live.evidence.route!==h.route||live.evidence.document!==h.document||live.evidence.epoch!==h.epoch){
       clearHandoff('source-changed');return null;
     }
     if(h.trigger==='CONTEXT_LIMIT'){
       if(live.notice||!live.evidence.freshTerminal||Core.parseReply(DOM.classifyBlocks(live.body,el=>win.getComputedStyle(el))).status!=='CONTEXT_LIMIT'){
         clearHandoff('source-changed');return null;
       }
     }else if(live.noticeKind!=='limit'||live.noticeToken!==h.noticeToken||live.lengthNotice?.noticeToken!==h.noticeToken){
       clearHandoff('source-changed');return null;
     }
     return true;
   }
   function prepareCheckpoint(value){
     return sourceCurrent()?root.ChatSignalsRolloverCheckpoint?.prompt(value)||null:null;
   }
   function sourceProof(proof){
     const attempt=transportAttempt;
     if(!attempt||!sourceCurrent()||!proof||proof.expiresAt!==attempt.expiresAt||
       proof.epoch!==attempt.epoch||proof.budget?.max!==attempt.budget.max||proof.budget?.used!==attempt.budget.used||
       proof.budget?.rollovers!==attempt.budget.rollovers)return false;
     return true;
   }
   async function openDestination(value){
     if(!navigation||navigation.attempted()||transportAttempt)return 'uncertain';
     if(!prepareCheckpoint(value))return 'unavailable';
     const api=root.ChatSignalsRolloverNavigation,colors=root.ChatSignalsColor;
     const source=root.ChatSignalsRolloverEvidence?.scopeFromURL(win.location.href,colors);
     const url=source&&api?.find(doc,source,colors,el=>win.getComputedStyle(el));
     if(!url)return 'unavailable';
     if(typeof owner.openHandoff==='function'){
       const snapshot=handoff.snapshot();
       const attempt={epoch:handoffWitness.epoch,expiresAt:snapshot.expiresAt,budget:snapshot.budget};
       transportAttempt=attempt;show();
       try{
         const result=await owner.openHandoff({url,checkpoint:value,...attempt});
         return transportAttempt===attempt&&result?.ok===true?'attempted':'uncertain';
       }catch{return 'uncertain';}
     }
     const attempted=navigation.launch(url,{trusted:true,sourceCurrent:true,confirmed:true,verifiedLink:true});
     show();
     return attempted?'attempted':'uncertain';
   }
   function clearReview(){
     claimGeneration++;if(reviewTimer!==null){win.clearTimeout(reviewTimer);reviewTimer=null;}
     const had=!!review;review=null;if(had&&!disposed)show();
   }
   function targetProof(){
     if(disposed||legacy()||!connected()||metadataView.phase!=='idle'||!landingURL)return null;
     const live=read(),colors=root.ChatSignalsColor,api=root.ChatSignalsRolloverEvidence,nav=root.ChatSignalsRolloverNavigation;
     const scope=api?.scopeFromURL(win.location.href,colors);
     if(!scope||nav?.candidate(scope,landingURL,colors)!==landingURL||!live||live.stopVisible||live.notice||live.evidence.historical!==false||live.evidence.phase!=='idle'||live.evidence.epoch!==0)return null;
     if(nav.find(doc,scope,colors,el=>win.getComputedStyle(el))!==landingURL)return null;
     // An idle observer alone cannot establish that an assigned chat is empty.
     const main=DOM.mainScope(doc);
     if(!main||main.querySelector(TURN_SELECTOR))return null;
     const c=composer({stopVisible:false,manualInterference:false});
     if(!c.unique||!c.empty||!c.attachmentFree||c.legacyHUD)return null;
     return {scope,route:live.evidence.route,document:live.evidence.document,revision:live.evidence.revision,editor:c.editor};
   }
   async function claimReview(){
     if(review||typeof owner.claimHandoff!=='function')return false;
     const before=targetProof();if(!before)return false;
     const generation=++claimGeneration;
     let response;try{response=await owner.claimHandoff({fresh:true,uiScopeConfirmed:true,composerSafe:true});}catch{return false;}
     const after=targetProof(),r=response?.review;
     if(generation!==claimGeneration||!after||before.route!==after.route||before.document!==after.document||before.revision!==after.revision||before.editor!==after.editor||response?.ok!==true||r?.kind!=='review-only'||typeof r.text!=='string'||!r.text||r.text.length>4608||!Number.isSafeInteger(r.expiresAt)||r.expiresAt<=Date.now()||r.expiresAt>Date.now()+120000||r.destination?.chat!==after.scope.chat||r.destination.kind!==after.scope.kind||r.destination.scope!==after.scope.scope||r.targetDocument!==after.document.split(':')[0]||!Number.isSafeInteger(r.budget?.max)||r.budget.max<1||r.budget.max>100||!Number.isSafeInteger(r.budget.used)||r.budget.used<0||r.budget.used>=r.budget.max)return false;
     review={text:r.text,budget:{max:r.budget.max,used:r.budget.used,rollovers:r.budget.rollovers},expiresAt:r.expiresAt,route:after.route,document:after.document,revision:after.revision,editor:after.editor};
     reviewTimer=win.setTimeout(clearReview,Math.max(0,r.expiresAt-Date.now()));show();return true;
   }
   function reviewText(){
     if(!review)return null;
     const p=targetProof();
     if(Date.now()>=review.expiresAt||!p||p.route!==review.route||p.document!==review.document||p.revision!==review.revision||p.editor!==review.editor){clearReview();return null;}
     return review.text;
   }
   function routeChanged(url){
     record('route-change',{assigned:Boolean(root.ChatSignalsColor?.identity(url)),recognized:Boolean(startupURL(url))});
     intentGeneration++;manualCheck=null;intentStatus='unavailable';
     attachmentRevision++;
     clearReview();
     clearHandoff('route-changed');noticeProjection?.clear();
     if(promoteNewChat(url))return true;
     // Reconciliation of a previously assigned page onto the landing
     // itself is not a reason to discard a freshly armed landing.
     if(newChat&&newChat.stage==='armed'&&startupURL(url)===newChat.href)return false;
     if(provisionalRoute(url))return false;
     noticeOptIn=false;
     if(newChat){
       cancelNewChat(newChat.stage==='armed'?'new-chat-submit-unseen':root.ChatSignalsColor?.identity(url)?'new-chat-scope-mismatch':'new-chat-route-changed');return false;
     }
     if(runtime&&!['idle','stopped'].includes(metadataView.phase))runtime.stop('identity-changed');
     metadataView={phase:'idle'};show();refreshMetadata();return false;
   }
   function read(){
     const live=owner.live();
     if(!latest||!live||live.route!==latest.route||live.document!==latest.document)return null;
     const pair=DOM.pair(live.main,live.assistant);
     const completionObserved=!!(latest.freshTerminal&&witness&&witness.route===latest.route&&witness.document===latest.document&&
       witness.epoch===latest.epoch&&witness.assistant===live.assistantToken&&witness.action===live.actionToken&&
       !live.stop&&!live.notice);
     // The stricter body proof remains mandatory for continuation effects.
     return {leaseKey:live.leaseKey,stopVisible:live.stop,notice:live.notice,completionObserved,
       noticeKind:live.noticeKind||null,noticeToken:live.noticeToken??null,lengthNotice:live.lengthNotice||null,body:pair.body,evidence:{...latest,user:pair.user,assistant:pair.assistant,
         afterUser:pair.afterUser,freshTerminal:completionObserved&&Boolean(pair.body)}};
   }
   const legacy=()=>Boolean(doc.getElementById('chatgpt-auto-continue-v1'));
   const connected=()=>Boolean(doc.getElementById('chat-signals-automation-hud'));
   function composer(options){
     const c=DOM.composer(doc,options);
     if(!c)return c;
     const active=doc.activeElement;
     return {...c,focusSafe:!active||active===doc.body||active===doc.documentElement||active===c.editor};
   }
   function insert(editor,text,verifyFirst=null){
     if(text!=='continue'||!editor?.isConnected||!connected()||legacy())return false;
     const before=read();
     if(!before?.evidence.freshTerminal||before.stopVisible||before.notice||
        (verifyFirst&&verifyFirst(before)!==true))return false;
     effect=true;
     try{
       if(doc.activeElement&&doc.activeElement!==doc.body&&doc.activeElement!==doc.documentElement&&doc.activeElement!==editor)return false;
       editor.focus({preventScroll:true});
       const after=read();
       if(!after||after.evidence.route!==before.evidence.route||after.evidence.document!==before.evidence.document||
          after.evidence.epoch!==before.evidence.epoch||after.evidence.user!==before.evidence.user||
          after.evidence.assistant!==before.evidence.assistant||after.evidence.afterUser!==true||
          !after.evidence.freshTerminal||after.stopVisible||after.notice||
          (verifyFirst&&verifyFirst(after)!==true))return false;
       const c=composer({stopVisible:false,manualInterference:false,expectedEditor:editor});
       if(doc.activeElement!==editor||!c.sameEditor||!c.unique||!c.empty||!c.attachmentFree||c.legacyHUD)return false;
       if(doc.execCommand('insertText',false,text)!==true)return false;
       return true;
     }finally{effect=false;}
   }
   function gesture(e){
     if(!runtime||effect||!e.isTrusted)return;
     const path=e.composedPath();
     if(path.some(n=>n?.id==='chat-signals-automation-hud'))return;
     attachmentRevision++;
     if(newChat){
       // Window capture sees the trusted gesture before the site's
       // document/bubble listeners can replace the editor or change URL.
       if(['click','keydown','submit'].includes(e.type)&&newChatSubmit(e))return;
       if(path.some(n=>n?.matches?.('a[href]'))||newChat.stage!=='armed'&&e.type==='pointerdown'&&e.target?.closest?.('form'))cancelNewChat('manual-interference');
     }
     if(handoff)clearHandoff('manual-interference');
     clearReview();
     if(e.target?.closest?.('button[data-testid="stop-button"],button[data-testid="retry-button"],button[data-testid="regenerate-response-button"]')){
       cancelNewChat('manual-interference');runtime.manual({explicitCancel:true});return;
     }
     const key=e.type==='keydown';
     if(key&&['Shift','Control','Meta','Alt','Tab','Escape'].includes(e.key))return;
     const form=e.target?.closest?.('form');
     if(key||form?.querySelector?.('#prompt-textarea,[data-testid="prompt-textarea"],[data-composer-markdown]'))runtime.manual();
   }
   const events=['keydown','pointerdown','beforeinput','input','paste','drop','change','submit','click'];
   function historyNavigation(e){
     if(e.isTrusted&&newChat)cancelNewChat('manual-interference');
   }
   function pause(intentCleared=false){
     intentGeneration++;manualCheck=null;intentStatus=intentCleared?'disarmed':'unavailable';
     attachmentRevision++;cancelNewChat();
     if(disposed||!runtime)return false;
     clearReview();clearHandoff('cancelled');noticeProjection?.clear();noticeOptIn=false;
     if(!['idle','stopped'].includes(metadataView.phase))runtime.stop();
     show();return ['idle','stopped'].includes(metadataView.phase);
   }
   async function mount(){
     if(disposed||mounting||hud)return;
     mounting=true;
     try{
       const store=Settings.createStore(storage);settingsStore=store;
       runtime=Runtime.create({controller:Controller.create(Core),locks:owner.reminderOnly===true?owner.reminderLease:win.navigator.locks,reminderOnly:owner.reminderOnly===true,holdPromise:owner.reminderOnly===true?Promise:win.Promise||Promise,leaseEvent:event=>record('lease',{stage:finite(event.stage,['request','granted','denied','early-release','rejected-before-grant','rejected-after-grant']),category:finite(event.category,['promise-permission','other'])}),read,
         blocks:body=>DOM.classifyBlocks(body,el=>win.getComputedStyle(el)),composer,insert,
         legacy:()=>legacy()||!connected(),update:v=>{metadataView=v;show();refreshMetadata();},onContextLimit:offerHandoff,onLengthLimit:offerLength,
         alert:(reason,prefs)=>{const kind=Alerts?.stopEvent(reason);if(kind)Alerts.dispatch(kind,prefs,{
           desktop:event=>owner.notify?.(event),sound:motif=>root.ChatSignalsChime?.play(motif)});}});
       for(const name of events)win.addEventListener(name,gesture,true);
       win.addEventListener('popstate',historyNavigation,true);
       hud=await HUD.mount({document:doc,store,onBeginDiagnostics:beginDiagnostics,onExportDiagnostics:exportDiagnostics,onPrepareCheckpoint:prepareCheckpoint,onOpenDestination:openDestination,onClaimReview:claimReview,onReviewText:reviewText,onMessageJump:direction=>{
         if(disposed||!connected()||!['idle','stopped'].includes(metadataView.phase)||!owner.live()?.main)return 'unavailable';
         return root.ChatSignalsQoLJump?.jump(doc,win,direction)||'unavailable';
       },onStickyCopy:()=>{
         if(disposed||!connected()||!['idle','stopped'].includes(metadataView.phase))return 'unavailable';
         const live=owner.live();if(!live?.main||live.stop||live.notice)return 'unavailable';
         return root.ChatSignalsQoLCopy?.copy(doc,win,live.main)||'unavailable';
       },onTextAttachment:()=>{
         const readContext=()=>{
           if(disposed||!connected()||!['idle','stopped'].includes(metadataView.phase)||legacy())return null;
           const live=owner.live();if(!live?.main||live.stop||live.notice)return null;
           const c=composer({stopVisible:false,manualInterference:false});
           if(!c.unique||!c.editor||!c.attachmentFree)return null;
           return {main:live.main,editor:c.editor,route:live.route,document:live.document,revision:attachmentRevision};
         };
         return root.ChatSignalsQoLAttachment?.attach({doc,win,readContext})||'unavailable';
       },onStart:prefs=>{intentGeneration++;manualCheck=null;clearReview();clearHandoff();noticeProjection=root.ChatSignalsRolloverEvidence?.create(Core);noticeOptIn=owner.reminderOnly!==true&&prefs.rolloverOffer===true;void root.ChatSignalsChime?.unlock();owner.syncRoute?.();if(!root.ChatSignalsColor?.identity(win.location.href))return armNewChat(prefs);return startWithIntent(prefs);},onStop:()=>{cancelNewChat();clearHandoff();noticeProjection?.clear();noticeOptIn=false;runtime.stop();if(root.ChatSignalsColor?.identity(win.location.href))persistIntent('clear');else{intentGeneration++;manualCheck=null;intentStatus='unavailable';show();}}});
       if(disposed||!hud){hud?.dispose();runtime?.dispose();return;}
       if(intentGeneration===0&&intentStatus==='unavailable')registeredIntent(owner.intentStatus?.());show();refreshMetadata();
     }catch{runtime?.dispose();hud?.dispose();for(const name of events)win.removeEventListener(name,gesture,true);win.removeEventListener('popstate',historyNavigation,true);}
     finally{mounting=false;}
   }
   function dispose(){
     if(disposed)return;
     intentGeneration++;manualCheck=null;settingsStore=null;
     cancelNewChat('disposed');disposed=true;clearReview();clearHandoff('disposed');noticeProjection?.clear();noticeOptIn=false;runtime?.dispose();hud?.dispose();
     for(const name of events)win.removeEventListener(name,gesture,true);
     win.removeEventListener('popstate',historyNavigation,true);
     projection.reset();latest=null;witness=null;diagnostics=null;
   }
   return Object.freeze({publish,mount,dispose,read,routeChanged,refreshMetadata,registeredIntent,sourceProof,pause,newChatSubmit,manualIntentSubmit});
 }
 root.ChatSignalsAutomationBridge=Object.freeze({create});
 if(typeof module==='object'&&module.exports)module.exports=root.ChatSignalsAutomationBridge;
})(globalThis);
