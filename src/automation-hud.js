/* Explicitly mounted native automation HUD; presentation and local controls only. */
(function hudModule(root){
  'use strict';
  const LEGACY='chatgpt-auto-continue-v1', ID='chat-signals-automation-hud';
  const phases=Object.freeze({
    unavailable:'Automation not connected',
    idle:'Idle — start to arm',
    acquiring:'Acquiring conversation lock…',
    armed:'Armed — manually send the first message',
    active:'Watching fresh response',
    settling:'Verifying completed response',
    delay:'Continuing after delay',
    waiting:'Waiting for dependency',
    inserting:'Preparing continuation',
    ready:'Ready — review draft and send manually',
    stopped:'Automation stopped',
    conflict:'Legacy Auto-Continue HUD detected — disable it first',
    error:'Automation stopped — uncertain state'
  });
  // Fixed diagnostics; never expose exception messages or page content.
  const recovery=Object.freeze({
    'new-chat-route':['Unsupported new-chat route','The current page is not a recognized regular or project new-chat landing. No automatic submission occurred.'],
    'new-chat-composer':['New-chat composer not ready','If a response is already present, do not resend it. Start from the assigned conversation when it is available. No automatic submission occurred.'],
    'first-reply-review-complete':['First reply finished — review manually','The response completion was observed, but continuation ownership could not be verified. No marker was acted on, draft prepared or intent saved.'],
    'first-reply-review-timeout':['First reply observation expired','Completion was not independently verified within the observation deadline. Review the chat manually; no retry is scheduled.'],
    'first-reply-review-interrupted':['First reply observation ended','The response or conversation changed before completion could be verified. Nothing was prepared or sent.'],
    'new-chat-submit-unseen':['First Send gesture not recognized','A conversation appeared without a recognized manual Send gesture. No automatic submission occurred.'],
    'new-chat-route-changed':['New-chat landing changed','The page left the armed landing before a verified assignment. No automatic submission occurred.'],
    'new-chat-scope-mismatch':['Assigned conversation scope did not match','The assigned route is not in the original armed scope, or the startup transition was not verified. No automatic submission occurred.'],
    'new-chat-unsafe':['New chat could not be verified','Open an empty chat, arm it, and manually send the first prompt. No automatic submission occurred.'],
    'new-chat-phase':['First response state could not be verified','The assigned chat did not expose a supported first-response phase. No automatic submission occurred.'],
    'new-chat-first-user':['First message identity could not be verified','The unique first user identity differed from the current response witness. No automatic submission occurred.'],
    'new-chat-timeout':['New chat assignment timed out','The assigned chat route was not observed. Check the conversation before starting again.'],
    'new-chat-evidence-timeout':['First reply ownership could not be verified','The chat route was assigned, but the first submission could not be tied to a recognized user turn. No automatic send.'],
    'new-chat-arm-expired':['New chat arming expired','Start again when ready to send the first prompt.'],
    'not-authorized':['Start unavailable','The current composer or conversation is not ready. No automatic submission occurred.'],
    'send-uncertain':['Submission uncertain','Inspect the latest user message and response before sending anything again. No automatic retry.'],
    'insertion-failed':['Draft insertion failed','Inspect the composer for partial text. Nothing will be automatically retried.'],
    'composer-unsafe':['Composer changed','Review the draft and attachments before starting a new run.'],
    'observer-interrupted':['Connection interrupted','Check the connection and the latest response before manually deciding whether to retry.'],
    'observer-failed':['Response failed','Inspect the site error and any existing submission. Do not resend blindly.'],
    'observer-limit':['Limit reported','Check the site notice. Usage or account limits are not eligible for rollover.'],
    'observer-unknown':['Uncertain page state','Inspect the conversation before starting a new run.'],
    'lease-unavailable':['Conversation already locked','Check the other tab or legacy automation. Do not start duplicate runs.'],
    'lease-lost':['Conversation lock lost','The browser released the lock unexpectedly. No automatic retry occurred.'],
    'lease-api-error':['Browser lock request failed','The browser rejected the lock API request. This is not evidence of another tab holding the lock.'],
    'lease-api-after-grant':['Browser lock failed after acquisition','The browser granted the lock but rejected its lifetime Promise. Download diagnostics; no automatic retry occurred.'],
    'manual-interference':['Manual interaction detected','Automation is stopped. Review the conversation before starting again.'],
    'identity-changed':['Conversation changed','Review the current conversation. Automation does not resume on navigation.'],
    'unsafe-or-changed-page':['Page unavailable or changed','Inspect the page and disable any duplicate automation before restarting.'],
    'expired':['Run expired','Inspect the last response and remaining work before starting a new run.'],
    'budget-exhausted':['Iteration budget reached','Review the remaining project work before authorizing another run.'],
    'active-response-ambiguous':['Response ownership uncertain','Wait for the response to finish and inspect it before starting again.'],
    'completion-changed':['Completion changed','Inspect the latest response before starting again.'],
    'reply-mismatch':['Response mismatch','Inspect the latest user and assistant messages.'],
    'marker-changed':['Continuation footer changed','Review the final status and reasoning markers. Nothing was retried.'],
    'invalid-reasoning':['Invalid reasoning recommendation','Use Medium, High or KEEP.'],
    'multiple-reasoning':['Conflicting reasoning recommendations','Review the final reasoning footer.'],
    'misplaced-reasoning':['Reasoning recommendation misplaced','Review the final reasoning footer.'],
    'missing-status':['No final status marker','Check the completed reply for an unambiguous final status marker.'],
    'invalid-marker':['Invalid status marker','Review the final status marker.'],
    'multiple-statuses':['Conflicting status markers','Review the final status marker.'],
    'nonfinal-status':['Status marker not final','Review the completed reply.'],
    'ALL_DONE':['Project completed','Review the result. No further continuation is scheduled.'],
    'QA_REQUIRED':['QA required','Complete the requested testing before authorizing further work.'],
    'INPUT_REQUIRED':['Human input required','Resolve the requested decision before starting again.'],
    'BLOCKED':['Project blocked','Resolve the blocker before starting again.'],
    'CONTEXT_LIMIT':['Context handoff required','Use the verified handoff offer if available, otherwise prepare a checkpoint manually.']
  });
  const firstTurnChecks=Object.freeze({
    'live-snapshot':'Live snapshot unavailable',notice:'Site notice present',historical:'Historical response evidence',epoch:'First response epoch not established','user-identity':'Current user identity not resolved','first-user-missing':'First user turn not mounted','first-user-unresolved':'First user identity not hydrated','first-user-ambiguous':'Multiple first-user identities remain ambiguous','first-user-role-budget':'Too many user-role elements','first-user-explicit-conflict':'Conflicting explicit identities inside one user turn','first-user-same-turn-conflict':'Unresolved identity conflict within one turn','first-user-separate-turns':'Distinct user-turn containers or identities',registration:'Waiting for assigned conversation registration'
  });
  function diagnostic(reason){
    return Object.prototype.hasOwnProperty.call(recovery,reason)?recovery[reason]:null;
  }
  function presentation(snapshot,blocked){
    const phase=Object.prototype.hasOwnProperty.call(phases,snapshot?.phase)?snapshot.phase:'unavailable';
    const active=['acquiring','armed','active','settling','delay','waiting','inserting','ready'].includes(phase);
    let detail=phases[blocked?'conflict':phase];
    if(!blocked&&snapshot?.reminderOnly===true&&phase==='ready')detail='Ready — type continue and send manually';
    if(!blocked&&phase==='armed'&&snapshot.newChat===true)detail=snapshot.newChatReviewOnly?'Watching first reply — read-only; identity ambiguous':snapshot.newChatAssigned?'Armed — verifying first user turn':snapshot.newChatSubmitted?'Armed — waiting for first conversation assignment':'Armed — manually send the first message in this new chat';
    if(!blocked&&['delay','waiting'].includes(phase)&&Number.isSafeInteger(snapshot.seconds)&&snapshot.seconds>=0&&snapshot.seconds<=86400){
      const h=Math.floor(snapshot.seconds/3600),m=Math.floor(snapshot.seconds/60)%60,s=snapshot.seconds%60;
      const pad=n=>String(n).padStart(2,'0');
      detail+=' — '+(h?`${h}:${pad(m)}:${pad(s)}`:`${m}:${pad(s)}`);
      if(phase==='waiting'&&['agent','default'].includes(snapshot.source))detail+=' ('+snapshot.source+')';
    }
    if(!blocked&&active&&!snapshot.newChatReviewOnly&&Number.isSafeInteger(snapshot.count)&&Number.isSafeInteger(snapshot.max)&&snapshot.count>=0&&snapshot.max>=1&&snapshot.max<=100&&snapshot.count<=snapshot.max)
      detail+=` — ${snapshot.count}/${snapshot.max} manual follow-ups`;
    if(!blocked&&phase==='ready'&&['MEDIUM','HIGH','KEEP'].includes(snapshot.reasoning))
      detail+=' — '+(snapshot.reasoning==='KEEP'?'Keep current reasoning':'Recommended reasoning: '+(snapshot.reasoning==='MEDIUM'?'Medium':'High'));
    if(!blocked&&phase==='ready'&&['MEDIUM','HIGH'].includes(snapshot.reasoning)&&
      Object.prototype.hasOwnProperty.call(snapshot,'selectedReasoning')){
      const selected=snapshot.selectedReasoning;
      if(['MEDIUM','HIGH'].includes(selected))
        detail+=' — '+(selected===snapshot.reasoning?'Selection matches':'Currently '+(selected==='MEDIUM'?'Medium':'High')+'; select manually');
      else detail+=' — Current effort not verified; check manually';
    }
    const reason=snapshot?.reason;
    if(!blocked&&phase==='stopped'&&Object.prototype.hasOwnProperty.call(root.ChatSignalsAutomationSettings?.events||{},reason))
      detail+=': '+root.ChatSignalsAutomationSettings.events[reason][0];
    const advice=!blocked&&phase==='stopped'?diagnostic(reason):null;
    if(advice&&!Object.prototype.hasOwnProperty.call(root.ChatSignalsAutomationSettings?.events||{},reason))
      detail=reason==='first-reply-review-complete'?advice[0]:detail+': '+(reason==='observer-limit'&&snapshot.handoff===true?'Conversation length limit':advice[0]);
    if(!blocked&&phase==='stopped'&&snapshot.handoff===true){
      if(['CONTEXT_LIMIT','observer-limit'].includes(reason))detail+=' — handoff available';
    }
    if(!blocked&&((phase==='armed'&&snapshot.newChatAssigned===true)||(phase==='stopped'&&reason==='new-chat-evidence-timeout'))&&Object.prototype.hasOwnProperty.call(firstTurnChecks,snapshot.newChatCheck))
      detail+=' — '+firstTurnChecks[snapshot.newChatCheck];
    const guidance=phase==='stopped'&&!blocked?(advice?.[1]||(reason==='stopped'?'':'Inspect the latest response and draft before starting again. No automatic retry.')):'';
    if(!blocked&&snapshot?.reminderOnly===true)detail+=' — Extension reminder only';
    const intent=snapshot?.intentStatus;
    if(!blocked&&intent==='await-manual'&&!active)detail+=' — Saved intent; send a fresh manual turn for reminders, or Start';
    if(!blocked&&intent==='suspended')detail+=' — Saved intent belongs to another conversation';
    if(intent==='saving')detail+=' — Saving intent';
    if(intent==='clearing')detail+=' — Clearing intent';
    if(intent==='unavailable'&&phase==='stopped')detail+=' — Saved intent status unverified';
    return Object.freeze({detail,guidance,canStart:!blocked&&!active&&phase!=='unavailable'&&intent!=='clearing'&&intent!=='suspended',canStop:active||['await-manual','suspended','saving'].includes(intent)||intent==='unavailable'&&phase==='stopped',active});
  }
  // Mount is explicit. No content script invokes this until the engine exists.
  // All callbacks are local extension functions; no page events carry authority.
  async function mount({document:doc,store,onStart,onStop,onPrepareCheckpoint,onOpenDestination,onClaimReview,onReviewText,onMessageJump,onStickyCopy,onTextAttachment,onBeginDiagnostics,onExportDiagnostics}){
    const settings=root.ChatSignalsAutomationSettings;
    if(!settings||!doc?.body||doc.getElementById(ID))return null;
    const win=doc.defaultView;
    if(!win)return null;
    let current={phase:'unavailable'},prefs=settings.normalize(),disposed=false,busy=false,loaded=false,writeChain=Promise.resolve(),collapsed=false,position=null,drag=null,dismissed=false;
    const host=doc.createElement('div');host.id=ID;
    const shadow=host.attachShadow({mode:'closed'});
    const style=doc.createElement('style');
    style.textContent=':host{all:initial;position:fixed;right:12px;bottom:96px;z-index:2147483000;color-scheme:light dark;font:13px system-ui;color:CanvasText}section{box-sizing:border-box;background:Canvas;color:CanvasText;border:1px solid GrayText;border-radius:10px;padding:10px;width:min(330px,85vw);max-height:calc(100vh - 16px);display:flex;flex-direction:column;box-shadow:0 2px 12px #0003}header{display:flex;flex-wrap:wrap;gap:6px;align-items:center}strong{flex:1;min-width:75px;cursor:grab;touch-action:none;user-select:none}strong:active,#hud-move:active{cursor:grabbing}#hud-move{cursor:grab;touch-action:none;user-select:none}#hud-restore{font-weight:600;padding:8px 12px;box-shadow:0 2px 12px #0004}#hud-details{min-height:0;overflow:auto}header,#status{flex-shrink:0}[hidden]{display:none!important}section[data-compact]{width:min(330px,85vw);padding:6px}section[data-compact] header{gap:4px}section[data-compact] strong{min-width:0;white-space:nowrap}section[data-compact] button{padding:3px 5px}section[data-compact] #status{margin-top:3px}button,input,textarea{font:inherit;color:inherit;background:Canvas;border:1px solid GrayText;border-radius:5px;padding:5px}button:disabled{opacity:.5}label{display:flex;justify-content:space-between;gap:8px;margin:6px 0}input[type=number]{width:64px}table{width:100%;border-collapse:collapse;font-size:12px}td,th{padding:3px;text-align:left}td:not(:first-child),th:not(:first-child){text-align:center}#status,#notice{margin-top:6px;overflow-wrap:anywhere}#settings{max-height:48vh;overflow:auto;margin-top:8px}small{display:block;margin-top:6px}textarea{box-sizing:border-box;width:100%;resize:vertical;min-height:64px;margin:5px 0;padding:6px}#handoff-panel{margin-top:8px}';
    shadow.append(style);
    const add=(parent,tag,text)=>{const e=doc.createElement(tag);if(text!==undefined)e.textContent=text;parent.append(e);return e;};
    const section=add(shadow,'section'),header=add(section,'header');section.id='hud-panel';
    const title=add(header,'strong','Chat Signals');title.title='Drag to move Chat Signals';
    const start=add(header,'button','Start'),stop=add(header,'button','Stop'),toggle=add(header,'button','⚙'),compact=add(header,'button','−'),move=add(header,'button','↔'),dismiss=add(header,'button','×');
    for(const b of [start,stop,toggle,compact,move,dismiss])b.type='button';
    dismiss.setAttribute('aria-label','Dismiss Chat Signals');dismiss.title='Hide idle HUD; restore with Chat Signals button';
    const restore=add(shadow,'button','Restore HUD');restore.id='hud-restore';restore.type='button';restore.hidden=true;restore.setAttribute('aria-label','Restore Chat Signals');restore.setAttribute('aria-controls','hud-panel');
    move.id='hud-move';move.setAttribute('aria-label','Move Chat Signals; arrow keys move, Home resets');move.title='Drag to move; arrow keys move; Home resets';
    compact.setAttribute('aria-label','Collapse Chat Signals');compact.setAttribute('aria-expanded','true');compact.setAttribute('aria-controls','hud-details');
    toggle.setAttribute('aria-label','Automation settings');
    const status=add(section,'div');status.id='status';status.setAttribute('role','status');status.setAttribute('aria-live','polite');
    const details=add(section,'div');details.id='hud-details';
    const tools=add(details,'div');tools.id='message-jump';tools.hidden=true;
    const up=add(tools,'button','↑ Previous message'),down=add(tools,'button','↓ Next message');
    up.type=down.type='button';
    const stickyCopy=add(details,'button','Copy visible block');stickyCopy.type='button';stickyCopy.hidden=true;
    const textAttachment=add(details,'button','Attach clipboard as .txt');textAttachment.type='button';textAttachment.hidden=true;
    const diagnosticPanel=add(details,'div');diagnosticPanel.hidden=typeof onBeginDiagnostics!=='function'||typeof onExportDiagnostics!=='function';
    const recordDiagnostic=add(diagnosticPanel,'button','Record diagnostics'),downloadDiagnostic=add(diagnosticPanel,'button','Download diagnostics');
    recordDiagnostic.type=downloadDiagnostic.type='button';downloadDiagnostic.disabled=true;
    const diagnosticInfo=add(diagnosticPanel,'small','Local structural report only. No messages, URLs or raw identifiers.');
    let diagnosticURL=null,diagnosticTimer=null;
    const notice=add(details,'div');notice.id='notice';notice.setAttribute('role','status');
    const guidance=add(details,'small');guidance.id='recovery-guidance';guidance.hidden=true;
    const handoff=add(details,'small');handoff.hidden=true;
    const handoffPanel=add(details,'div');handoffPanel.id='handoff-panel';handoffPanel.hidden=true;
    add(handoffPanel,'small','Paste a concise project checkpoint (up to 4096 characters). Only use context you intend to send.');
    const checkpoint=add(handoffPanel,'textarea');checkpoint.id='checkpoint-input';checkpoint.maxLength=4096;checkpoint.rows=3;
    checkpoint.setAttribute('aria-label','Project checkpoint');
    const prepare=add(handoffPanel,'button','Prepare resume prompt');prepare.type='button';
    const preview=add(handoffPanel,'textarea');preview.id='checkpoint-preview';preview.readOnly=true;preview.rows=4;preview.hidden=true;
    preview.setAttribute('aria-label','Resume prompt preview');
    const copy=add(handoffPanel,'button','Copy resume prompt');copy.type='button';copy.hidden=true;
    const openDestination=add(handoffPanel,'button','Open project / new chat');openDestination.type='button';openDestination.hidden=true;
    const handoffFeedback=add(handoffPanel,'small');handoffFeedback.setAttribute('role','status');
    function clearCheckpoint(){checkpoint.value='';preview.value='';preview.hidden=true;copy.hidden=true;openDestination.hidden=true;handoffFeedback.textContent='';}
    const receivePanel=add(details,'div');receivePanel.hidden=true;
    const receive=add(receivePanel,'button','Receive checkpoint');receive.type='button';
    const received=add(receivePanel,'textarea');received.id='received-checkpoint';received.readOnly=true;received.rows=4;received.hidden=true;
    const copyReceived=add(receivePanel,'button','Copy received prompt');copyReceived.type='button';copyReceived.hidden=true;
    const receiveInfo=add(receivePanel,'small');
    const panel=add(details,'div');panel.id='settings';panel.hidden=true;
    toggle.setAttribute('aria-expanded','false');
    const resetPosition=add(panel,'button','Reset HUD position');resetPosition.type='button';
    const inputs=new Map();
    // Only this document's extension UI is moved; no page element, storage,
    // runtime or conversation state is affected.
    function place(x,y,remember=true){
      if(disposed||!Number.isFinite(x)||!Number.isFinite(y))return;
      const r=host.getBoundingClientRect(),w=win.innerWidth,h=win.innerHeight;
      if(![r.width,r.height,w,h].every(Number.isFinite)||w<=0||h<=0)return;
      const clamp=(v,size,viewport)=>{
        const margin=Math.min(8,Math.max(0,(viewport-size)/2));
        return Math.round(Math.max(margin,Math.min(v,viewport-size-margin)));
      };
      const left=clamp(x,r.width,w),top=clamp(y,r.height,h);
      if(remember)position={x:left,y:top};
      if(host.style.left!==left+'px')host.style.left=left+'px';
      if(host.style.top!==top+'px')host.style.top=top+'px';
      host.style.right='auto';host.style.bottom='auto';
    }
    function fitPosition(){
      if(disposed)return;
      const r=host.getBoundingClientRect();
      // A dismissed panel always has a predictable, visible restore anchor.
      if(dismissed){place(win.innerWidth-r.width-12,win.innerHeight-r.height-24,false);return;}
      place(position?.x??win.innerWidth-r.width-12,position?.y??win.innerHeight-r.height-96,position!==null);
    }
    // Local UI changes (including an expanded checkpoint preview) may
    // change height without a runtime publication or window resize.
    function feedback(element,message){element.textContent=message;fitPosition();}
    function releaseDiagnosticURL(){
      if(diagnosticTimer!==null){win.clearTimeout(diagnosticTimer);diagnosticTimer=null;}
      if(diagnosticURL!==null){win.URL.revokeObjectURL(diagnosticURL);diagnosticURL=null;}
    }
    recordDiagnostic.addEventListener('click',e=>{
      if(!e.isTrusted||disposed||diagnosticPanel.hidden)return;
      try{if(onBeginDiagnostics()!==true)return;downloadDiagnostic.disabled=false;feedback(diagnosticInfo,'Recording local structural events. Use Start and submit manually, then download.');}
      catch{feedback(diagnosticInfo,'Diagnostics could not start.');}
    });
    downloadDiagnostic.addEventListener('click',e=>{
      if(!e.isTrusted||disposed||diagnosticPanel.hidden||downloadDiagnostic.disabled)return;
      try{
        const report=onExportDiagnostics();if(typeof report!=='string'||!report||report.length>2000000)throw Error('report unavailable');
        releaseDiagnosticURL();diagnosticURL=win.URL.createObjectURL(new win.Blob([report],{type:'application/json'}));
        const link=add(diagnosticPanel,'a');link.href=diagnosticURL;link.download='chat-signals-diagnostics.json';
        try{link.click();}finally{link.remove();}
        diagnosticTimer=win.setTimeout(releaseDiagnosticURL,10000);
        feedback(diagnosticInfo,'Report download requested. Recording stopped.');
      }catch{releaseDiagnosticURL();feedback(diagnosticInfo,'Download unavailable.');}
    });
    function endDrag(){
      const previous=drag;drag=null;
      if(previous)try{if(previous.handle.hasPointerCapture(previous.id))previous.handle.releasePointerCapture(previous.id);}catch{/* capture already lost */}
    }
    function resetLayout(){endDrag();position=null;fitPosition();}
    for(const handle of [title,move]){
    handle.addEventListener('pointerdown',e=>{
      if(!e.isTrusted||disposed||e.button!==0||e.isPrimary!==true||drag||!Number.isFinite(e.clientX)||!Number.isFinite(e.clientY))return;
      try{handle.setPointerCapture(e.pointerId);}catch{return;}
      const r=host.getBoundingClientRect();
      drag={handle,id:e.pointerId,x:e.clientX,y:e.clientY,left:r.left,top:r.top};
      e.preventDefault();
    });
    handle.addEventListener('pointermove',e=>{
      if(!e.isTrusted||disposed||!drag||drag.handle!==handle||e.pointerId!==drag.id)return;
      place(drag.left+e.clientX-drag.x,drag.top+e.clientY-drag.y);
    });
    for(const type of ['pointerup','pointercancel','lostpointercapture'])handle.addEventListener(type,e=>{
      if(e.isTrusted&&drag?.handle===handle&&drag.id===e.pointerId)endDrag();
    });
    }
    resetPosition.addEventListener('click',e=>{if(e.isTrusted&&!disposed)resetLayout();});
    function canDismiss(view){return !busy&&!view.active&&!view.canStop&&['idle','stopped'].includes(current.phase);}
    dismiss.addEventListener('click',e=>{
      if(!e.isTrusted||disposed||dismiss.hidden||dismiss.disabled||!canDismiss(presentation(current,Boolean(doc.getElementById(LEGACY)))))return;
      endDrag();dismissed=true;render();restore.focus();
    });
    restore.addEventListener('click',e=>{
      if(!e.isTrusted||disposed||!dismissed)return;
      dismissed=false;render();dismiss.focus();
    });
    function render(){
      if(disposed)return;
      const view=presentation(current,Boolean(doc.getElementById(LEGACY)));
      // Never hide an active run or an intent that still needs Stop.
      // A state-driven restoration must not steal the user's focus.
      const allowed=canDismiss(view);
      if(!allowed)dismissed=false;
      section.hidden=dismissed;restore.hidden=!dismissed;dismiss.disabled=!allowed;
      details.hidden=collapsed;toggle.hidden=collapsed;dismiss.hidden=collapsed;
      if(collapsed)section.setAttribute('data-compact','');else section.removeAttribute('data-compact');
      compact.textContent=collapsed?'+':'−';compact.setAttribute('aria-expanded',String(!collapsed));
      compact.setAttribute('aria-label',collapsed?'Expand Chat Signals':'Collapse Chat Signals');
      if(status.textContent!==view.detail)status.textContent=view.detail;
      guidance.hidden=!view.guidance;if(guidance.textContent!==view.guidance)guidance.textContent=view.guidance;
      handoff.hidden=!(current.phase==='stopped'&&current.handoff===true&&!doc.getElementById(LEGACY));
      handoff.textContent=handoff.hidden?'':'Use a bounded project checkpoint in a new chat in the same project. Keep this chat. Remaining manual follow-ups: '+current.remaining+'. No automatic submission or rearm.';
      handoffPanel.hidden=handoff.hidden||typeof onPrepareCheckpoint!=='function';
      if(handoffPanel.hidden)clearCheckpoint();
      openDestination.disabled=current.navigationAttempted===true||typeof onOpenDestination!=='function';
      receivePanel.hidden=Boolean(doc.getElementById(LEGACY))||(!current.reviewAvailable&&!current.review);
      receive.hidden=!!current.review;receive.disabled=!loaded||busy||typeof onClaimReview!=='function';
      received.hidden=receivePanel.hidden||!current.review;received.value=received.hidden?'':current.review.text;
      copyReceived.hidden=received.hidden||typeof onReviewText!=='function';
      if(receivePanel.hidden)receiveInfo.textContent='';
      else if(current.review)receiveInfo.textContent='Review only — '+current.review.remaining+' original manual follow-ups remaining. Copy manually. Nothing sent or armed.';
      tools.hidden=!loaded||prefs.messageJump!==true||typeof onMessageJump!=='function'||Boolean(doc.querySelector('.sm-current-message-jump,.sm-next-message-jump'));
      up.disabled=down.disabled=busy||view.active;
      stickyCopy.hidden=!loaded||prefs.stickyCopy!==true||typeof onStickyCopy!=='function'||Boolean(doc.querySelector('.sm-sticky-copy-button'));
      stickyCopy.disabled=busy||view.active;
      textAttachment.hidden=!loaded||prefs.textAttachment!==true||typeof onTextAttachment!=='function'||Boolean(doc.getElementById('sm-force-text-attach'));
      textAttachment.disabled=busy||view.active;
      start.disabled=!loaded||busy||!view.canStart||typeof onStart!=='function';
      stop.disabled=!view.canStop||typeof onStop!=='function';
      for(const input of inputs.values())input.disabled=!loaded||busy;
      fitPosition();
    }
    function syncInputs(){
      for(const [key,input] of inputs){
        if(input.type==='checkbox')input.checked=prefs[key];else input.value=String(prefs[key]);
      }
    }
    function save(key,value){
      if(disposed||!loaded||!settings.valid(key,value)){syncInputs();return;}
      prefs=settings.normalize({...prefs,[key]:value});syncInputs();render();
      // Serialize changes in this HUD. The run gets a separate immutable snapshot.
      writeChain=writeChain.then(()=>store.write(key,value)).then(()=>{
        if(!disposed)feedback(notice,'');
      },()=>{
        if(!disposed)feedback(notice,'Preference not saved — current tab only.');
      });
    }
    for(const [key,labelText] of [['max','Max manual follow-ups'],['delay','Delay (seconds)'],['waitMinutes','Default wait (minutes)']]){
      const label=add(panel,'label',labelText),input=add(label,'input');input.type='number';
      const [,min,max]=settings.numbers[key];input.min=String(min);input.max=String(max);input.step='1';
      inputs.set(key,input);
      input.addEventListener('change',e=>{if(e.isTrusted)save(key,input.valueAsNumber);});
    }
    const draftLabel=add(panel,'label','Prepare unsent continue draft');
    const draftToggle=add(draftLabel,'input');draftToggle.type='checkbox';inputs.set('prepareDraft',draftToggle);
    draftToggle.addEventListener('change',e=>{if(e.isTrusted)save('prepareDraft',draftToggle.checked);});
    const handoffLabel=add(panel,'label','Offer context handoff (manual)');
    const handoffToggle=add(handoffLabel,'input');handoffToggle.type='checkbox';
    inputs.set('rolloverOffer',handoffToggle);
    handoffToggle.addEventListener('change',e=>{if(e.isTrusted)save('rolloverOffer',handoffToggle.checked);});
    const jumpLabel=add(panel,'label','Current-message navigation');
    const jumpToggle=add(jumpLabel,'input');jumpToggle.type='checkbox';inputs.set('messageJump',jumpToggle);
    jumpToggle.addEventListener('change',e=>{if(e.isTrusted)save('messageJump',jumpToggle.checked);});
    for(const [button,direction] of [[up,'up'],[down,'down']])button.addEventListener('click',e=>{
      if(!e.isTrusted||disposed||tools.hidden||button.disabled||prefs.messageJump!==true)return;
      let result;try{result=onMessageJump(direction);}catch{result='unavailable';}
      feedback(notice,result==='moved'?'':result==='boundary'?'No further mounted message in that direction.':result==='legacy'?'Disable the legacy message-jump script first.':'Message navigation unavailable.');
    });
    const copyLabel=add(panel,'label','Sticky copy (visible block)');
    const copyToggle=add(copyLabel,'input');copyToggle.type='checkbox';inputs.set('stickyCopy',copyToggle);
    copyToggle.addEventListener('change',e=>{if(e.isTrusted)save('stickyCopy',copyToggle.checked);});
    stickyCopy.addEventListener('click',e=>{
      if(!e.isTrusted||disposed||stickyCopy.hidden||stickyCopy.disabled||prefs.stickyCopy!==true)return;
      let result;try{result=onStickyCopy();}catch{result='unavailable';}
      feedback(notice,result==='requested'?'Native Copy requested.':result==='legacy'?'Disable the legacy sticky-copy script first.':result==='ambiguous'?'No uniquely visible copyable block.':'Native block Copy unavailable.');
    });
    const attachmentLabel=add(panel,'label','Clipboard text attachment');
    const attachmentToggle=add(attachmentLabel,'input');attachmentToggle.type='checkbox';inputs.set('textAttachment',attachmentToggle);
    attachmentToggle.addEventListener('change',e=>{if(e.isTrusted)save('textAttachment',attachmentToggle.checked);});
    textAttachment.addEventListener('click',async e=>{
      if(!e.isTrusted||disposed||textAttachment.hidden||textAttachment.disabled||prefs.textAttachment!==true)return;
      busy=true;render();
      try{
        const result=await onTextAttachment();
        const messages={requested:'Attachment requested. Verify the file chip before sending.',uncertain:'Upload uncertain. Check the composer; do not retry blindly.',clipboard:'Clipboard access unavailable or denied.',empty:'Clipboard has no text.', 'too-large':'Clipboard text exceeds the 1 MiB limit.',changed:'Conversation or composer changed. Nothing attached.',legacy:'Disable the legacy attachment script first.'};
        if(!disposed)notice.textContent=messages[result]||'No unique compatible empty file input. Use the site attachment control.';
      }catch{if(!disposed)feedback(notice,'Attachment unavailable.');}
      finally{busy=false;render();}
    });
    const table=add(panel,'table'),head=add(add(table,'thead'),'tr');
    for(const label of ['Event','Desktop','Sound'])add(head,'th',label);
    const tbody=add(table,'tbody');
    for(const [key,[label]] of Object.entries(settings.events)){
      const row=add(tbody,'tr');add(row,'td',label);
      for(const channel of ['desktop','sound']){
        const input=add(add(row,'td'),'input');input.type='checkbox';
        input.setAttribute('aria-label',label+' '+channel);
        const setting=channel+'.'+key;inputs.set(setting,input);
        input.addEventListener('change',e=>{if(e.isTrusted)save(setting,input.checked);});
      }
    }
    add(panel,'small','Settings apply to the next run. Stop conditions always apply.');
    compact.addEventListener('click',e=>{if(!e.isTrusted||disposed)return;collapsed=!collapsed;render();});
    toggle.addEventListener('click',e=>{if(e.isTrusted&&!collapsed){panel.hidden=!panel.hidden;toggle.setAttribute('aria-expanded',String(!panel.hidden));render();}});
    start.addEventListener('click',async e=>{
      if(!e.isTrusted||disposed||start.disabled||doc.getElementById(LEGACY))return;
      busy=true;render();
      try{await onStart(settings.runSettings(prefs));}
      catch{if(!disposed)feedback(notice,'Could not start automation.');}
      finally{busy=false;render();}
    });
    stop.addEventListener('click',e=>{
      if(!e.isTrusted||disposed||stop.disabled)return;
      try{onStop();}catch{feedback(notice,'Stop failed — reload this tab before retrying.');}
    });
    function clearCheckpointPreview(){preview.value='';preview.hidden=true;copy.hidden=true;openDestination.hidden=true;feedback(handoffFeedback,'');}
    checkpoint.addEventListener('input',e=>{
      if(!e.isTrusted)return;
      clearCheckpointPreview();
    });
    prepare.addEventListener('click',e=>{
      if(!e.isTrusted||disposed||handoffPanel.hidden)return;
      const text=onPrepareCheckpoint(checkpoint.value);
      if(typeof text!=='string'||!text||text.length>4608){clearCheckpointPreview();feedback(handoffFeedback,'Checkpoint unavailable or too long.');return;}
      preview.value=text;preview.hidden=false;copy.hidden=false;openDestination.hidden=typeof onOpenDestination!=='function';
      feedback(handoffFeedback,'Review this prompt before copying. Open a new chat in the same project and paste it manually.');
    });
    copy.addEventListener('click',e=>{
      if(!e.isTrusted||disposed||handoffPanel.hidden||preview.hidden)return;
      // Revalidate the source and ensure the reviewed prompt is unchanged.
      const text=onPrepareCheckpoint(checkpoint.value);
      if(!text||text!==preview.value){clearCheckpoint();fitPosition();return;}
      try{
        if(!win.navigator.clipboard?.writeText)throw Error('clipboard-unavailable');
        // Called synchronously within the trusted user gesture.
        Promise.resolve(win.navigator.clipboard.writeText(text)).then(()=>{
          if(!disposed&&!handoffPanel.hidden)feedback(handoffFeedback,'Copied. Paste into the new chat manually; automation remains stopped.');
        },()=>{
          if(!disposed&&!handoffPanel.hidden){preview.focus();preview.select();feedback(handoffFeedback,'Clipboard unavailable. Copy the selected prompt manually.');}
        });
      }catch{preview.focus();preview.select();feedback(handoffFeedback,'Clipboard unavailable. Copy the selected prompt manually.');}
    });
    openDestination.addEventListener('click',async e=>{
      if(!e.isTrusted||disposed||handoffPanel.hidden||preview.hidden||openDestination.disabled)return;
      const text=onPrepareCheckpoint(checkpoint.value);
      if(!text||text!==preview.value){clearCheckpoint();fitPosition();return;}
      // Checkpoint stays in isolated worker memory until a verified claim.
      openDestination.disabled=true;
      let result;try{result=await onOpenDestination(checkpoint.value);}catch{result='uncertain';}
      if(disposed||handoffPanel.hidden)return;
      if(result==='attempted'){
        openDestination.disabled=true;
        feedback(handoffFeedback,'Opening requested. Create a new chat in the same project, then use Receive checkpoint if available. Manual copy remains available.');
      }else if(result==='unavailable'){
        render();
        feedback(handoffFeedback,'No unique matching new-chat link found. Open the correct project manually.');
      }else{
        openDestination.disabled=true;
        feedback(handoffFeedback,'Navigation uncertain. Check the browser; no automatic retry.');
      }
    });
    receive.addEventListener('click',async e=>{
      if(!e.isTrusted||disposed||receivePanel.hidden||receive.disabled)return;
      receive.disabled=true;
      try{if(!await onClaimReview()&&!disposed&&!receivePanel.hidden)feedback(receiveInfo,'No verified pending handoff. Use manual fallback.');}
      catch{if(!disposed&&!receivePanel.hidden)feedback(receiveInfo,'Handoff unavailable. Use manual fallback.');}
      finally{if(!disposed)render();}
    });
    copyReceived.addEventListener('click',e=>{
      if(!e.isTrusted||disposed||copyReceived.hidden||receivePanel.hidden)return;
      const text=onReviewText();
      if(!text||text!==received.value)return;
      const fallback=()=>{if(!disposed&&!received.hidden){received.focus();received.select();feedback(receiveInfo,'Clipboard unavailable. Copy the selected prompt manually.');}};
      try{
        if(!win.navigator.clipboard?.writeText)throw Error('clipboard-unavailable');
        Promise.resolve(win.navigator.clipboard.writeText(text)).then(()=>{
          if(!disposed&&!received.hidden)feedback(receiveInfo,'Copied. Paste manually; nothing has been sent or armed.');
        },fallback);
      }catch{fallback();}
    });
    // Closed shadow DOM retargets keyboard events; stop page-level type-to-chat
    // shortcuts at capture without suppressing native input default actions.
    const keyGuard=e=>{
      if(!e.composedPath().includes(host))return;
      // Window capture is required because the closed shadow retargets
      // keys. Only the focused move handle owns these navigation keys.
      if(e.isTrusted&&e.type==='keydown'&&shadow.activeElement===move&&!e.altKey&&!e.ctrlKey&&!e.metaKey){
        const offsets={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
        if(e.key==='Home'){e.preventDefault();resetLayout();}
        else if(Object.prototype.hasOwnProperty.call(offsets,e.key)){
          const r=host.getBoundingClientRect(),[dx,dy]=offsets[e.key],step=e.shiftKey?48:16;
          e.preventDefault();place(r.left+dx*step,r.top+dy*step);
        }
      }
      e.stopImmediatePropagation();
    };
    for(const type of ['keydown','keypress','keyup'])win.addEventListener(type,keyGuard,true);
    win.addEventListener('resize',fitPosition);
    doc.body.append(host);syncInputs();render();
    const dispose=()=>{
      if(disposed)return;endDrag();releaseDiagnosticURL();disposed=true;clearCheckpoint();received.value='';
      win.removeEventListener('resize',fitPosition);
      for(const type of ['keydown','keypress','keyup'])win.removeEventListener(type,keyGuard,true);
      win.removeEventListener('pagehide',dispose);host.remove();
    };
    win.addEventListener('pagehide',dispose,{once:true});
    try{prefs=await store.read();loaded=true;}
    catch{if(!disposed)feedback(notice,'Settings unavailable — automation disabled.');}
    if(disposed)return null;
    syncInputs();render();
    return Object.freeze({update(snapshot){current=snapshot||{phase:'unavailable'};render();},dispose});
  }
  const api=Object.freeze({mount,presentation});
  root.ChatSignalsAutomationHUD=api;
  if(typeof module==='object'&&module.exports)module.exports=api;
})(globalThis);
