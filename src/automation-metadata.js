/* Bounded read-only automation metadata; never a source of send authority. */
(function metadataModule(root){
 'use strict';
 const VERSION=1,MAX_AGE=120000,MAX_WAIT=86400000;
 const INTERNAL='chat-signals-automation-state/v1';
 const PHASES=Object.freeze(['idle','acquiring','armed','active','settling','delay','waiting','inserting','ready','stopped']);
 const LIVE=Object.freeze(['armed','active','settling','delay','waiting','inserting','ready']);
 const REASONS=Object.freeze(['stopped','ALL_DONE','QA_REQUIRED','INPUT_REQUIRED','BLOCKED','CONTEXT_LIMIT',
   'budget','limit','failed','interrupted','invalid','disposed','lease-unavailable','lease-lost','lease-api-error','lease-api-after-grant',
   'identity-changed','manual-interference','expired','composer-unsafe','send-uncertain']);
 const fields=Object.freeze(['v','scope','sequence','phase','count','max','dueAt','source','reason','lease']);
 const integer=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
 const has=(set,v)=>set.includes(v);
 function reason(value){
   if(has(REASONS,value))return value;
   if(value==='budget-exhausted')return 'budget';
   if(['observer-limit','observer-failed','observer-interrupted'].includes(value))return value.slice(9);
   return 'invalid';
 }
 function parse(wire,now){
   if(!wire||typeof wire!=='object'||Array.isArray(wire)||!integer(now,0,Number.MAX_SAFE_INTEGER-MAX_WAIT)||
      Object.keys(wire).length!==fields.length||!fields.every(k=>Object.prototype.hasOwnProperty.call(wire,k)))return null;
   const {v,scope,sequence,phase,count,max,dueAt,source,reason:why,lease}=wire;
   if(v!==VERSION||!integer(scope,1,Number.MAX_SAFE_INTEGER)||!integer(sequence,1,Number.MAX_SAFE_INTEGER)||
      !has(PHASES,phase)||!integer(max,0,100)||!integer(count,0,max)||typeof lease!=='boolean')return null;
   if(lease!==has(LIVE,phase)||(lease&&max===0))return null;
   if(['idle','acquiring'].includes(phase)&&(count!==0||max!==0))return null;
   const scheduled=['delay','waiting','inserting'].includes(phase);
   if(scheduled){
     if(!integer(dueAt,Math.max(0,now-MAX_AGE),now+MAX_WAIT))return null;
     if(phase==='delay'&&source!=='continue'||phase==='waiting'&&!['agent','default'].includes(source)||
       phase==='inserting'&&!['agent','default','continue'].includes(source))return null;
   }else if(dueAt!==null||source!==null)return null;
   if(phase==='stopped'?!has(REASONS,why):why!==null)return null;
   return Object.freeze({v,scope,sequence,phase,count,max,dueAt,source,reason:why,lease});
 }
 // Projection strips everything except bounded, fixed-vocabulary metadata.
 // Neither this packet nor its storage can authorize a send or restore a run.
 function project(view,{scope,sequence,now}={}){
   if(!view||!has(PHASES,view.phase))return null;
   const phase=view.phase,scheduled=['delay','waiting','inserting'].includes(phase);
   return parse({v:VERSION,scope,sequence,phase,count:view.count??0,max:view.max??0,
     dueAt:scheduled?view.dueAt:null,source:scheduled?view.source:null,
     reason:phase==='stopped'?reason(view.reason):null,lease:has(LIVE,phase)},now);
 }
 function newer(previous,next){
   return !previous||next.scope>previous.scope||
     (next.scope===previous.scope&&next.sequence>previous.sequence);
 }
 function fresh(entry,now){
   return !!entry&&integer(entry.receivedAt,0,now)&&now-entry.receivedAt<=MAX_AGE;
 }
 root.ChatSignalsAutomationMetadata=Object.freeze({VERSION,INTERNAL,MAX_AGE,PHASES,LIVE,REASONS,project,parse,newer,fresh});
 if(typeof module==='object'&&module.exports)module.exports=root.ChatSignalsAutomationMetadata;
})(globalThis);
