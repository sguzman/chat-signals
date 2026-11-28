/* One-use, in-memory handoff transaction; no browser effects or restoration. */
(function transactionModule(root){
 'use strict';
 const terminal=new Set(['completed','stopped']);
 const boundedReason=new Set(['cancelled','expired','route-changed','manual-interference','disposed','uncertain-delivery','not-enabled','invalid-handoff','budget-exhausted','rollover-cap','uncertain-evidence','not-context-limit','expired-or-consumed','destination-unverified','handoff-not-authorized','destination-changed','source-changed','invalid-transition']);
 function create({policy,clock=Date.now,ticketFactory}){
   let stage='idle',offer=null,reservation=null,budget=null,reason=null,destination=null,deadline=null;
   const safeScope=s=>s&&{chat:s.chat,kind:s.kind,scope:s.scope};
   const same=(a,b)=>!!a&&!!b&&a.chat===b.chat&&a.kind===b.kind&&a.scope===b.scope;
   const snapshot=()=>Object.freeze({phase:stage,reason,budget:budget?Object.freeze({...budget}):null,expiresAt:deadline});
   function clear(){offer=null;reservation=null;destination=null;deadline=null;}
   function stop(why='cancelled'){
     if(terminal.has(stage))return snapshot();
     stage='stopped';reason=boundedReason.has(why)?why:'invalid-transition';clear();return snapshot();
   }
   function checkTime(){
     const now=clock();
     if(!Number.isSafeInteger(now)||now<0||(deadline!==null&&now>=deadline)){stop('expired');return null;}
     return now;
   }
   function begin(input){
     if(stage!=='idle')return null;
     const now=checkTime();if(now===null)return null;
     // No caller-supplied ticket or clock and no arbitrary source fields.
     let ticket;try{ticket=ticketFactory();}catch{stop('invalid-handoff');return null;}
     const next=policy.qualify({optIn:input?.optIn,trigger:input?.trigger,source:safeScope(input?.source),
       budget:input?.budget,proof:input?.proof,now,ticket});
     if(next.kind!=='offer'){stop(next.reason);return null;}
     offer=next;budget=next.budget;deadline=next.expiresAt;stage='offered';
     return snapshot();
   }
   function reserve(input){
     if(stage!=='offered')return null;
     const now=checkTime();if(now===null)return null;
     if(!same(offer.source,safeScope(input?.liveSource))||input?.sourceEpoch!==offer.epoch||input?.sourceCurrent!==true){
       stop('source-changed');return null;
     }
     const next=policy.reserve(offer,{ticket:offer.ticket,now,destination:safeScope(input?.destination),
       sourcePreserved:input?.sourcePreserved,verifiedDestination:input?.verifiedDestination,
       explicitHandoff:input?.explicitHandoff,emptyComposer:input?.emptyComposer,attachmentFree:input?.attachmentFree});
     if(next.kind!=='reserved'){stop(next.reason);return null;}
     // Charge before a possible side effect; even cancellation after this
     // point cannot refund a send or permit a replacement ticket.
     reservation=next;offer=null;budget=next.budget;destination=next.destination;stage='reserved';
     return snapshot();
   }
   function commit(input){
     if(stage!=='reserved')return null;
     const now=checkTime();if(now===null)return null;
     const next=policy.consume(reservation,{ticket:reservation.ticket,now,liveDestination:safeScope(input?.liveDestination),
       sourcePreserved:input?.sourcePreserved,confirmed:input?.confirmed,composerSafe:input?.composerSafe});
     if(next.kind!=='consumed'){stop(next.reason);return null;}
     // State changes synchronously BEFORE returning the single grant.
     // Adapter must use the grant immediately and never retain/replay it.
     reservation=null;stage='committed';
     return Object.freeze({kind:'submit-once',destination:next.destination,budget:next.budget});
   }
   function confirm(input){
     if(stage!=='committed')return null;
     if(checkTime()===null)return null;
     if(!same(destination,safeScope(input?.liveDestination))||
        input?.freshSubmission!==true||input?.sourcePreserved!==true||
        input?.manualInterference!==false){stop('uncertain-delivery');return null;}
     stage='completed';clear();return snapshot();
   }
   function expire(){if(!terminal.has(stage)&&stage!=='idle')checkTime();return snapshot();}
   return Object.freeze({begin,reserve,commit,confirm,stop,expire,snapshot});
 }
 root.ChatSignalsRolloverTransaction=Object.freeze({create});
 if(typeof module==='object'&&module.exports)module.exports=root.ChatSignalsRolloverTransaction;
})(globalThis);
