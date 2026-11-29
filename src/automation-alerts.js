/* Fixed automation alert vocabulary; no chat content or caller-provided notification text. */
(function alertModule(root){
 'use strict';
 const labels=Object.freeze({
 iteration:'Iteration completed',ready:'Manual action ready',milestone:'Milestone reached',ALL_DONE:'Project completed',
 QA_REQUIRED:'QA required',INPUT_REQUIRED:'Human input required',BLOCKED:'Project blocked',
 WAITING:'Waiting for dependency',CONTEXT_LIMIT:'Context handoff required',
 interrupted:'Connection interrupted',failed:'Response failed',limit:'Conversation limit reached',
 invalid:'Automation stopped: uncertain state',budget:'Iteration limit reached',stopped:'Automation stopped manually'
 });
 function stopEvent(reason){
   if(reason==='disposed')return null;
   if(reason==='budget-exhausted')return 'budget';
   if(reason==='manual-interference'||reason==='stopped')return 'stopped';
   if(['observer-interrupted','observer-failed','observer-limit'].includes(reason))return reason.slice(9);
   return Object.prototype.hasOwnProperty.call(labels,reason)?reason:'invalid';
 }
 function motif(kind){
   return ['iteration','milestone','ALL_DONE'].includes(kind)?'success':
     kind==='limit'||kind==='CONTEXT_LIMIT'?'limit':
     ['failed','invalid','BLOCKED'].includes(kind)?'error':'warning';
 }
 function dispatch(kind,prefs,effects){
   if(!Object.prototype.hasOwnProperty.call(labels,kind))return false;
   const flags=prefs?.alerts?.[kind];
   if(!Array.isArray(flags))return false;
   if(flags[0]===true)try{effects.desktop(kind);}catch{/* best effort */}
   if(flags[1]===true)try{Promise.resolve(effects.sound(motif(kind))).catch(()=>{});}catch{/* best effort */}
   return true;
 }
 root.ChatSignalsAutomationAlerts=Object.freeze({labels,stopEvent,motif,dispatch});
 if(typeof module==='object'&&module.exports)module.exports=root.ChatSignalsAutomationAlerts;
})(globalThis);
