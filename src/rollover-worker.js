/* Browser-attested handoff transport adapter; no submission authority. */
(function workerModule(root){
 'use strict';
 const TYPES=Object.freeze({open:'chat-signals-handoff-open/v1',claim:'chat-signals-handoff-claim/v1',cancel:'chat-signals-handoff-cancel/v1'});
 const exact=(x,keys)=>x&&Object.keys(x).length===keys.length&&keys.every(k=>Object.prototype.hasOwnProperty.call(x,k));
 const fail=()=>({ok:false});
 function create({broker,colors,evidence,navigation,checkpoint,registered,liveURL,createTab,sameContext,sourceProof,clock=Date.now}){
   const attempts=new Map();
   const fields=['type','key','documentToken'];
   async function current(tabId,key,documentToken){
     const slot=await registered(tabId),url=await liveURL(tabId),id=colors.identity(url);
     if(!slot||slot.key!==key||slot.documentToken!==documentToken||!id||colors.hash(id.key)!==key)return null;
     const scope=evidence.scopeFromURL(url,colors);
     return scope?{slot,scope}:null;
   }
   async function handle(tabId,request){
     if(!Number.isSafeInteger(tabId)||tabId<0)return fail();
     if(request?.type===TYPES.cancel){
       if(!exact(request,fields)||!await current(tabId,request.key,request.documentToken))return fail();
       broker.removeTab(tabId);return {ok:true};
     }
     if(request?.type===TYPES.open){
       if(!exact(request,[...fields,'url','checkpoint','epoch','expiresAt','budget'])||!checkpoint.prepare(request.checkpoint))return fail();
       const now=clock();
       for(const [k,until] of attempts)if(now>=until)attempts.delete(k);
       const b=request.budget;
       if(!Number.isSafeInteger(request.epoch)||request.epoch<1||!Number.isSafeInteger(request.expiresAt)||request.expiresAt<=now||request.expiresAt>now+120000||
         !exact(b,['max','used','rollovers'])||!Number.isSafeInteger(b.max)||b.max<1||b.max>100||
         !Number.isSafeInteger(b.used)||b.used<0||b.used>=b.max||!Number.isSafeInteger(b.rollovers)||b.rollovers<0||b.rollovers>=5)return fail();
       const key=tabId+':'+request.documentToken+':'+request.epoch;
       if(attempts.has(key)||attempts.size>=64||broker.size()>=16)return fail();
       const src=await current(tabId,request.key,request.documentToken);
       if(!src||navigation.candidate(src.scope,request.url,colors)!==request.url)return fail();
       const proof={key:request.key,documentToken:request.documentToken,epoch:request.epoch,expiresAt:request.expiresAt,budget:b};
       if(await sourceProof(tabId,proof)!==true)return fail();
       attempts.set(key,request.expiresAt);
       const target=await createTab(request.url,tabId);
       if(!Number.isSafeInteger(target)||target<0||target===tabId||typeof sameContext!=='function'||await sameContext(tabId,target)!==true)return fail();
       const again=await current(tabId,request.key,request.documentToken);
       if(!again||await sourceProof(tabId,proof)!==true)return fail();
       const ok=broker.offer({sourceTab:tabId,targetTab:target,source:src.scope,sourceDocument:request.documentToken,epoch:request.epoch,
         budget:b,checkpoint:request.checkpoint,expiresAt:request.expiresAt,explicitInput:true,sourceCurrent:true,createdByExtension:true});
       return {ok,opened:true};
     }
     if(request?.type===TYPES.claim){
       if(!exact(request,[...fields,'fresh','uiScopeConfirmed','composerSafe'])||
          request.fresh!==true||request.uiScopeConfirmed!==true||request.composerSafe!==true)return fail();
       const binding=broker.binding(tabId);
       if(!binding||typeof sameContext!=='function'||await sameContext(binding.sourceTab,tabId)!==true)return fail();
       const dest=await current(tabId,request.key,request.documentToken);
       const sourceSlot=await registered(binding.sourceTab);
       if(!dest||!sourceSlot||sourceSlot.documentToken!==binding.sourceDocument)return fail();
       const src=await current(binding.sourceTab,sourceSlot.key,binding.sourceDocument);
       if(!src||src.scope.chat!==binding.source.chat||src.scope.kind!==binding.source.kind||src.scope.scope!==binding.source.scope)return fail();
       // Revalidate the original offer in its isolated owner, not a saved
       // dashboard report. Proof may disappear on navigation or cancellation.
       if(await sourceProof(binding.sourceTab,{key:sourceSlot.key,documentToken:binding.sourceDocument,epoch:binding.epoch,expiresAt:binding.expiresAt,budget:binding.budget})!==true)return fail();
       const final=await current(tabId,request.key,request.documentToken);
       if(!final||final.scope.chat!==dest.scope.chat||final.scope.kind!==dest.scope.kind||final.scope.scope!==dest.scope.scope||await sameContext(binding.sourceTab,tabId)!==true)return fail();
       const result=broker.claim({sourceTab:binding.sourceTab,targetTab:tabId,sourceDocument:binding.sourceDocument,
         targetDocument:request.documentToken,liveSource:src.scope,destination:dest.scope,explicitClaim:true,
         destinationRegistered:true,destinationFresh:true,uiScopeConfirmed:true,sourcePreserved:true,composerSafe:true});
       return result?{ok:true,review:result}:fail();
     }
     return fail();
   }
   return Object.freeze({handle,removeTab:id=>broker.removeTab(id)});
 }
 root.ChatSignalsRolloverWorker=Object.freeze({TYPES,create});
 if(typeof module==='object'&&module.exports)module.exports=root.ChatSignalsRolloverWorker;
})(globalThis);
