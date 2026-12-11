/* Session intent only. No execution state, draft authority or page effects. */
(function intentModule(root){
 'use strict';
 const VERSION=1;
 const isKey=x=>typeof x==='string'&&/^[a-f0-9]{16}$/.test(x);
 const isToken=x=>typeof x==='string'&&/^[a-f0-9]{32}$/.test(x);
 const isScope=x=>Number.isSafeInteger(x)&&x>=1;
 const exact=(value,fields)=>!!value&&typeof value==='object'&&!Array.isArray(value)&&
   Object.keys(value).length===fields.length&&fields.every(k=>Object.prototype.hasOwnProperty.call(value,k));
 function parse(value){
   if(!exact(value,['v','key'])||value.v!==VERSION||!isKey(value.key))return null;
   return Object.freeze({v:VERSION,key:value.key});
 }
 // Requests are accepted only by the background after sender-tab validation,
 // a fresh browser-owned live-route lookup and serialized registry access.
 // The document and scope identify the caller, not the saved intent.
 function change(slot,request,liveKey){
   if(!exact(request,['action','key','documentToken','scope'])||
      !['arm','clear'].includes(request.action)||!isKey(request.key)||
      !isToken(request.documentToken)||!isScope(request.scope)||
      request.key!==liveKey||slot?.key!==request.key||
      slot.documentToken!==request.documentToken||slot.automationScope!==request.scope)
     return Object.freeze({ok:false});
   const previous=parse(slot.intent);
   if(request.action==='arm'&&previous&&previous.key!==request.key)
     return Object.freeze({ok:false,reason:'another-intent'});
   // Clearing from the current registered tab clears its single intent,
   // including one suspended on a different conversation.
   return Object.freeze({ok:true,intent:request.action==='arm'?parse({v:VERSION,key:request.key}):null});
 }
 function carry(previous){
   // Copy only the exact intent schema across registration replacement.
   return parse(previous?.intent);
 }
 function view(record,currentKey){
   const intent=parse(record);
   if(!intent)return 'disarmed';
   return isKey(currentKey)&&currentKey===intent.key?'await-manual':'suspended';
 }
 // Intentionally no restore-run, resume, countdown, lease, epoch, or draft API.
 // A persisted flag is never a witness of a new manual turn.
 const api=Object.freeze({VERSION,parse,change,carry,view});
 root.ChatSignalsAutomationIntent=api;
 if(typeof module==='object'&&module.exports)module.exports=api;
})(globalThis);
