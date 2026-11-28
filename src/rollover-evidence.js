/* Strict context evidence and assigned-scope verification; no browser effects. */
(function evidenceModule(root){
 'use strict';
 const validToken=x=>typeof x==='string'&&x.length>0&&x.length<=256||Number.isSafeInteger(x)&&x>0;
 const same=(a,b)=>a&&b&&a.route===b.route&&a.document===b.document&&a.epoch===b.epoch;
 const lengthLabels=new Set([
   'you have reached the maximum length for this conversation.',
   'you have reached the maximum length for this conversation, but you can keep talking by starting a new chat.',
   'this conversation is too long.'
 ]);
 // Exact English specimens only. Unknown wording, quotas, rate limits,
 // model limits and mixed notices do not qualify.
 function lengthLabel(text){
   return typeof text==='string'&&text.length<=180&&lengthLabels.has(text.trim().toLowerCase().replace(/\s+/g,' '));
 }
 // Bounded, explicit status surfaces outside reply/draft bodies.
 function sampleLengthNotice(doc,token,styleOf){
   const nodes=doc.querySelectorAll('[role="alert"],[role="status"],[data-testid="conversation-error"],[data-testid="toast"]');
   if(nodes.length>24)return null;
   const visible=[];
   for(const node of nodes){
     if(!node.isConnected||!node.getClientRects().length||
       node.closest('[data-message-author-role],.markdown,.prose,[contenteditable="true"],[hidden],[aria-hidden="true"],#chat-signals-automation-hud'))continue;
     const style=styleOf(node);
     if(style.visibility!=='visible'||style.display==='none')continue;
     visible.push(node);
   }
   if(visible.length!==1)return null;
   const node=visible[0];
   if(!node.matches('[role="alert"],[data-testid="conversation-error"],[data-testid="toast"]')||
      node.childElementCount>1||node.textContent.length>180||!lengthLabel(node.textContent))return null;
   return Object.freeze({noticeToken:token(node),noticeLabel:node.textContent.trim(),noticeTrusted:true,noticeUnique:true});
 }
 function scopeFromURL(url,colors){
   if(typeof url!=='string'||url.length>1024)return null;
   let u;try{u=new URL(url);}catch{return null;}
   if(u.origin!=='https://chatgpt.com'||u.username||u.password||u.search||u.hash)return null;
   const identity=colors.identity(url);if(!identity)return null;
   const id=/^(chat):([a-zA-Z0-9_-]{6,128})$/.exec(identity.key);
   if(id&&identity.kind==='chat')return Object.freeze({chat:colors.hash('chat:'+id[2]),kind:'chat',scope:null});
   const scoped=/^(project|gpt):([a-zA-Z0-9_-]{6,128})\/chat:([a-zA-Z0-9_-]{6,128})$/.exec(identity.key);
   if(!scoped||scoped[1]!==identity.kind)return null;
   return Object.freeze({chat:colors.hash('chat:'+scoped[3]),kind:scoped[1],scope:colors.hash(scoped[1]+':'+scoped[2])});
 }
 function verifyDestination(source,url,colors,{newlyAssigned,sourcePreserved,uiScopeConfirmed}={}){
   const next=scopeFromURL(url,colors);
   if(!source||!next||newlyAssigned!==true||sourcePreserved!==true||uiScopeConfirmed!==true||
     source.kind!==next.kind||source.scope!==next.scope||source.chat===next.chat)return null;
   return next;
 }
 function create(core){
   let active=null,baseline=null,witness=null,seen=false,revision=-1;
   function clear(){active=null;baseline=null;witness=null;seen=false;revision=-1;}
   // Called only by isolated owner when an explicitly armed run observes a
   // fresh submission epoch. Baseline tokens are sampled before activity.
   function begin(e,{armed,noticeToken}={}){
     clear();
     if(armed!==true||!e||e.historical!==false||!validToken(e.route)||!validToken(e.document)||
       !Number.isSafeInteger(e.epoch)||e.epoch<1||!Number.isSafeInteger(e.revision)||
       e.phase!=='submitted')return false;
     active={route:e.route,document:e.document,epoch:e.epoch};
     baseline=noticeToken??null;revision=e.revision;return true;
   }
   function observe(e,live,blocks){
     if(!same(active,e)||e.historical!==false||!Number.isSafeInteger(e.revision)||e.revision<revision||
       !live||live.current!==true||live.manualInterference!==false){clear();return null;}
     revision=e.revision;
     if(['submitted','generating','verifying'].includes(e.phase)){
       if(witness){clear();return null;}
       seen=true;return null;
     }
     if(!seen||live.stopVisible!==false||live.otherBlockingNotice!==false){clear();return null;}
     const proof={current:true,historical:false,manualInterference:false,otherBlockingNotice:false,
       epoch:e.epoch,stopVisible:false};
     if(e.phase==='finished'&&e.freshTerminal===true&&e.confidence==='inferred'&&
       live.noticeToken==null&&validToken(live.assistantToken)&&validToken(live.actionToken)){
       const parsed=core.parseReply(blocks);
       if(parsed.kind==='marker'&&parsed.status==='CONTEXT_LIMIT'){
         const next={trigger:'CONTEXT_LIMIT',assistant:live.assistantToken,action:live.actionToken};
         if(witness&&(witness.trigger!==next.trigger||witness.assistant!==next.assistant||witness.action!==next.action)){clear();return null;}
         witness=next;
         return Object.freeze({trigger:next.trigger,proof:Object.freeze({...proof,freshTerminal:true,exactFinalMarker:true})});
       }
     }
     if(e.phase==='limit'&&e.reason==='visible-conversation-limit'&&e.confidence==='observed'&&
       live.noticeTrusted===true&&live.noticeUnique===true&&validToken(live.noticeToken)&&
       live.noticeToken!==baseline&&lengthLabel(live.noticeLabel)){
       const next={trigger:'conversation-length',notice:live.noticeToken};
       if(witness&&(witness.trigger!==next.trigger||witness.notice!==next.notice)){clear();return null;}
       witness=next;
       return Object.freeze({trigger:next.trigger,proof:Object.freeze({...proof,confirmedLengthNotice:true,freshNotice:true})});
     }
     clear();return null;
   }
   return Object.freeze({begin,observe,clear});
 }
 root.ChatSignalsRolloverEvidence=Object.freeze({lengthLabel,sampleLengthNotice,scopeFromURL,verifyDestination,create});
 if(typeof module==='object'&&module.exports)module.exports=root.ChatSignalsRolloverEvidence;
})(globalThis);
