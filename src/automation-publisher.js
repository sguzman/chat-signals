(function publisherModule(root){
 'use strict';
 function create({metadata,send,clock=Date.now}){
   let scope=0,sequence=0,signature=null,at=-Infinity;
   function publish(view,nextScope){
     if(!Number.isSafeInteger(nextScope)||nextScope<1||nextScope<scope)return false;
     if(nextScope!==scope){scope=nextScope;sequence=0;signature=null;at=-Infinity;}
     const now=clock(),packet=metadata.project(view,{scope,sequence:sequence+1,now});
     if(!packet)return false;
     const {sequence:ignored,...stable}=packet;
     const key=JSON.stringify(stable);
     if(key===signature&&(!packet.lease||now-at<30000))return false;
     sequence++;signature=key;at=now;
     // Best effort, never await, retry or use acknowledgement as send authority.
     try{send(packet);}catch{/* next meaningful transition or heartbeat */}
     return true;
   }
   return Object.freeze({publish});
 }
 root.ChatSignalsAutomationPublisher=Object.freeze({create});
 if(typeof module==='object'&&module.exports)module.exports=root.ChatSignalsAutomationPublisher;
})(globalThis);
