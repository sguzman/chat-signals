/* Bounded ephemeral worker-side checkpoint broker; no send authority. */
(function brokerModule(root){
 'use strict';
 const TTL=120000,CAP=16;
 const hash=x=>typeof x==='string'&&/^[a-f0-9]{16}$/.test(x);
 const nonce=x=>typeof x==='string'&&/^[a-f0-9]{32}$/.test(x);
 const integer=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
 const scope=x=>x&&hash(x.chat)&&['chat','project','gpt'].includes(x.kind)&&(x.kind==='chat'?x.scope===null:hash(x.scope));
 const same=(a,b)=>scope(a)&&scope(b)&&a.chat===b.chat&&a.kind===b.kind&&a.scope===b.scope;
 const budget=x=>x&&integer(x.max,1,100)&&integer(x.used,0,x.max-1)&&integer(x.rollovers,0,4);
 function create({checkpoint,clock=Date.now,schedule=setTimeout,cancel=clearTimeout}){
   // Worker memory only. Never put these entries in local/session storage.
   // Loss of the worker is loss of the offer, not grounds for a retry.
   const pending=new Map();
   function drop(id){
     const p=pending.get(id);if(!p)return;
     pending.delete(id);if(p.timer!==null)cancel(p.timer);
     p.text=null;
   }
   function sweep(){
     const now=clock();
     for(const [id,p] of pending)if(!integer(now,0,Number.MAX_SAFE_INTEGER)||now>=p.expiresAt)drop(id);
   }
   function offer(input){
     sweep();
     const now=clock();
     if(!input||!integer(now,0,Number.MAX_SAFE_INTEGER-TTL)||pending.size>=CAP||
       !integer(input.sourceTab,0,Number.MAX_SAFE_INTEGER)||!integer(input.targetTab,0,Number.MAX_SAFE_INTEGER)||
       input.sourceTab===input.targetTab||pending.has(input.targetTab)||
       [...pending.values()].some(p=>p.sourceTab===input.sourceTab)||
       !scope(input.source)||!nonce(input.sourceDocument)||!budget(input.budget)||
       !integer(input.expiresAt,now+1,now+TTL)||input.explicitInput!==true||input.sourceCurrent!==true||
       input.createdByExtension!==true)return false;
     const text=checkpoint.prepare(input.checkpoint);
     if(!text)return false;
     const p={sourceTab:input.sourceTab,targetTab:input.targetTab,
       source:{chat:input.source.chat,kind:input.source.kind,scope:input.source.scope},
       sourceDocument:input.sourceDocument,epoch:input.epoch,
       budget:{max:input.budget.max,used:input.budget.used,rollovers:input.budget.rollovers},
       text,expiresAt:input.expiresAt,timer:null};
     pending.set(input.targetTab,p);
     try{p.timer=schedule(()=>drop(p.targetTab),p.expiresAt-now);}catch{drop(p.targetTab);return false;}
     return true;
   }
   // A landing page never receives text. A browser adapter must establish
   // the assigned destination, original document and same-scope UI evidence.
   function claim(input){
     sweep();
     const p=pending.get(input?.targetTab);
     if(!p)return null;
     if(input.explicitClaim!==true||input.destinationRegistered!==true||input.destinationFresh!==true||
        input.uiScopeConfirmed!==true||input.sourcePreserved!==true||input.composerSafe!==true||
        input.sourceTab!==p.sourceTab||input.sourceDocument!==p.sourceDocument||
        !same(input.liveSource,p.source)||!scope(input.destination)||
        input.destination.chat===p.source.chat||input.destination.kind!==p.source.kind||
        input.destination.scope!==p.source.scope||!nonce(input.targetDocument))return null;
     const text=checkpoint.prompt(p.text);
     const result=Object.freeze({kind:'review-only',text,budget:Object.freeze({...p.budget}),
       destination:Object.freeze({chat:input.destination.chat,kind:input.destination.kind,scope:input.destination.scope}),
       targetDocument:input.targetDocument,expiresAt:p.expiresAt});
     // One claim only; receiving text is NOT a submission or resume grant.
     drop(p.targetTab);
     return result;
   }
   function removeTab(id){for(const [target,p] of pending)if(p.sourceTab===id||target===id)drop(target);}
   function binding(targetTab){
     sweep();const p=pending.get(targetTab);
     return p?Object.freeze({sourceTab:p.sourceTab,sourceDocument:p.sourceDocument,epoch:p.epoch,source:Object.freeze({...p.source}),budget:Object.freeze({...p.budget}),expiresAt:p.expiresAt}):null;
   }
   function size(){sweep();return pending.size;}
   return Object.freeze({offer,claim,removeTab,binding,size});
 }
 root.ChatSignalsRolloverBroker=Object.freeze({create,TTL,CAP});
 if(typeof module==='object'&&module.exports)module.exports=root.ChatSignalsRolloverBroker;
})(globalThis);
