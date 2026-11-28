/* Explicit user-supplied ephemeral checkpoint; no transcript collection or persistent storage. */
(function checkpointModule(root){
 'use strict';
 const MAX_LENGTH=4096,MAX_PROMPT=4608;
 // User-supplied checkpoint only. Never collect message bodies, clipboard
 // content or a browser transcript. The caller must use explicit input.
 function prepare(value){
   if(typeof value!=='string'||value.length>MAX_LENGTH||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value))return null;
   const checkpoint=value.replace(/\r\n?/g,'\n').trim();
   if(!checkpoint||checkpoint.length>MAX_LENGTH)return null;
   return checkpoint;
 }
 function prompt(value){
   const checkpoint=prepare(value);if(!checkpoint)return null;
   const result='Resume the existing project using the checkpoint below. Verify the durable project state before acting. Continue only the approved unfinished scope, preserve its original constraints, and report any blockers. Do not restart completed work or assume the checkpoint is independently verified.\n\nProject checkpoint:\n'+checkpoint;
   return result.length<=MAX_PROMPT?result:null;
 }
 // One ephemeral checkpoint per handoff. The preview is only for the
 // isolated user-facing HUD. The transfer is one-use, never a retry.
 function create({clock=Date.now,ttl=120000}={}){
   let text=null,deadline=null,closed=false;
   const clear=()=>{text=null;deadline=null;closed=true;};
   function current(){
     const now=clock();
     if(closed||!text||!Number.isSafeInteger(now)||now<0||now>=deadline){if(text)clear();return false;}
     return true;
   }
   function set(value,{explicitInput}={}){
     if(closed||text||explicitInput!==true)return false;
     const next=prepare(value),now=clock();
     if(!next||!Number.isSafeInteger(now)||now<0||!Number.isSafeInteger(ttl)||ttl<1||ttl>120000||
       !Number.isSafeInteger(now+ttl))return false;
     text=next;deadline=now+ttl;return true;
   }
   function preview(){return current()?prompt(text):null;}
   function take({confirmed,transactionCommitted}={}){
     if(confirmed!==true||transactionCommitted!==true||!current())return null;
     const value=prompt(text);clear();return value;
   }
   return Object.freeze({set,preview,take,clear,available:current});
 }
 root.ChatSignalsRolloverCheckpoint=Object.freeze({MAX_LENGTH,MAX_PROMPT,prepare,prompt,create});
 if(typeof module==='object'&&module.exports)module.exports=root.ChatSignalsRolloverCheckpoint;
})(globalThis);
