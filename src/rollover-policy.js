/* Pure handoff eligibility and bounded one-use reservation policy. */
(function rolloverModule(root){
 'use strict';
 const MAX_ROLLOVERS=5,TTL=120000;
 const stop=reason=>Object.freeze({kind:'stop',reason});
 const int=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
 const hash=x=>typeof x==='string'&&/^[a-f0-9]{16}$/.test(x);
 const nonce=x=>typeof x==='string'&&/^[a-f0-9]{32}$/.test(x);
 const validBudget=b=>b&&int(b.max,1,100)&&int(b.used,0,b.max)&&int(b.rollovers,0,MAX_ROLLOVERS);
 const validScope=s=>s&&hash(s.chat)&&['chat','project','gpt'].includes(s.kind)&&
   (s.kind==='chat'?s.scope===null:hash(s.scope));
 const sameScope=(a,b)=>validScope(a)&&validScope(b)&&a.kind===b.kind&&a.scope===b.scope;
 // Inputs must originate in the isolated owner, never from page attributes,
 // saved metadata, a quoted marker, or a generic observer "limit" phase.
 function qualify({optIn,trigger,source,budget,proof,now,ticket}={}){
   if(optIn!==true)return stop('not-enabled');
   if(!validScope(source)||!validBudget(budget)||!nonce(ticket)||!int(now,0,Number.MAX_SAFE_INTEGER-TTL))
     return stop('invalid-handoff');
   if(budget.used>=budget.max)return stop('budget-exhausted');
   if(budget.rollovers>=MAX_ROLLOVERS)return stop('rollover-cap');
   if(!proof||proof.current!==true||proof.historical!==false||proof.manualInterference!==false||
      proof.otherBlockingNotice!==false||!int(proof.epoch,1,Number.MAX_SAFE_INTEGER))
     return stop('uncertain-evidence');
   const marker=trigger==='CONTEXT_LIMIT'&&proof.freshTerminal===true&&proof.exactFinalMarker===true&&proof.stopVisible===false;
   // A generic "limit" is not a specific length notice. This evidence
   // category remains disabled until the browser adapter verifies a
   // distinct, visible conversation-length notice.
   const length=trigger==='conversation-length'&&proof.confirmedLengthNotice===true&&
      proof.stopVisible===false&&proof.freshNotice===true;
   if(!marker&&!length)return stop('not-context-limit');
   return Object.freeze({kind:'offer',ticket,source:Object.freeze({chat:source.chat,kind:source.kind,scope:source.scope}),epoch:proof.epoch,
     budget:Object.freeze({max:budget.max,used:budget.used,rollovers:budget.rollovers}),
     expiresAt:now+TTL});
 }
 // Pure reservation; caller must latch state before any action and consume
 // the one-use ticket. No automatic prompt is submitted by this module.
 function reserve(offer,{ticket,destination,now,sourcePreserved,verifiedDestination,explicitHandoff,emptyComposer,attachmentFree}={}){
   if(offer?.kind!=='offer'||!nonce(ticket)||ticket!==offer.ticket||
      !int(now,0,Number.MAX_SAFE_INTEGER)||!int(offer.expiresAt,1,Number.MAX_SAFE_INTEGER)||now>=offer.expiresAt)
      return stop('expired-or-consumed');
   if(!validBudget(offer.budget)||offer.budget.used>=offer.budget.max||offer.budget.rollovers>=MAX_ROLLOVERS)
      return stop('budget-exhausted');
   if(!sameScope(offer.source,destination)||offer.source.chat===destination.chat||
      verifiedDestination!==true||sourcePreserved!==true)return stop('destination-unverified');
   if(explicitHandoff!==true||emptyComposer!==true||attachmentFree!==true)return stop('handoff-not-authorized');
   // Count the bootstrap submission as a send attempt before any effect,
   // including an ambiguous or failed click. No budget reset on rollover.
   return Object.freeze({kind:'reserved',ticket,source:offer.source,destination:Object.freeze({chat:destination.chat,kind:destination.kind,scope:destination.scope}),
      budget:Object.freeze({max:offer.budget.max,used:offer.budget.used+1,rollovers:offer.budget.rollovers+1}),
      expiresAt:offer.expiresAt});
 }
 function consume(reservation,{ticket,now,liveDestination,sourcePreserved,confirmed,composerSafe}={}){
   if(reservation?.kind!=='reserved'||ticket!==reservation.ticket||!nonce(ticket)||
      !int(now,0,Number.MAX_SAFE_INTEGER)||now>=reservation.expiresAt)
      return stop('expired-or-consumed');
   if(!sameScope(reservation.destination,liveDestination)||liveDestination.chat!==reservation.destination.chat||
      sourcePreserved!==true||confirmed!==true||composerSafe!==true)return stop('destination-changed');
   return Object.freeze({kind:'consumed',budget:reservation.budget,destination:reservation.destination});
 }
 root.ChatSignalsRolloverPolicy=Object.freeze({MAX_ROLLOVERS,TTL,qualify,reserve,consume});
 if(typeof module==='object'&&module.exports)module.exports=root.ChatSignalsRolloverPolicy;
})(globalThis);
