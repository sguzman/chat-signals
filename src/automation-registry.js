(function registryModule(root){
 'use strict';
 const LIMIT=256;
 function accept(slots,tabId,request,identity,now,metadata){
   if(!Number.isSafeInteger(tabId)||tabId<0||!slots||typeof slots!=='object'||!request||
     Object.keys(request).length!==4||request.type!==metadata.INTERNAL||
     !/^[a-f0-9]{16}$/.test(request.key||'')||!/^[a-f0-9]{32}$/.test(request.documentToken||'')||
     identity!==request.key)return false;
   const slot=slots[String(tabId)];
   if(!slot||slot.key!==request.key||slot.documentToken!==request.documentToken)return false;
   const packet=metadata.parse(request.state,now);
   if(!packet||slot.automationScope!==packet.scope||!metadata.newer(slot.automation?.state,packet))return false;
   slot.automation={receivedAt:now,state:packet};
   // Retain the most recent 256 reports independently of the color allocator.
   const reports=Object.entries(slots).filter(([,s])=>s?.automation);
   reports.sort(([a,x],[b,y])=>y.automation.receivedAt-x.automation.receivedAt||Number(b)-Number(a));
   for(const [,s] of reports.slice(LIMIT))delete s.automation;
   return true;
 }
 function list(slots,now,metadata){
   const rows=[];
   for(const [id,slot] of Object.entries(slots||{})){
     const tabId=Number(id);
     if(!Number.isSafeInteger(tabId)||tabId<0||String(tabId)!==id||!/^[a-f0-9]{16}$/.test(slot?.key||''))continue;
     const entry=slot.automation;
     if(!entry)continue;
     const packet=metadata.fresh(entry,now)?metadata.parse(entry.state,now):null;
     const fresh=Boolean(packet);
     rows.push(Object.freeze({tabId,key:slot.key,hex:/^#[a-f0-9]{6}$/i.test(slot.hex||'')?slot.hex:null,
       fresh,phase:fresh?packet.phase:'unknown',count:fresh?packet.count:null,max:fresh?packet.max:null,
       dueAt:fresh?packet.dueAt:null,source:fresh?packet.source:null,reason:fresh?packet.reason:null,
       lease:fresh&&packet.lease}));
   }
   return Object.freeze(rows.slice(0,LIMIT));
 }
 // Explicit dashboard refresh: probe only the bounded, self-registered
 // set. The callback supplies browser-owned identity, never page titles.
 async function dashboard(slots,now,metadata,liveIdentity){
   const rows=list(slots,now,metadata),result=[];
   for(let i=0;i<rows.length;i+=8){
     const batch=await Promise.all(rows.slice(i,i+8).map(async row=>{
       try{return await liveIdentity(row.tabId)===row.key?row:null;}catch{return null;}
     }));
     result.push(...batch.filter(Boolean));
   }
   // Live work first, then terminal/idle, then stale. No automatic effects.
   const rank=r=>!r.fresh?2:r.lease||r.phase==='acquiring'?0:1;
   result.sort((a,b)=>rank(a)-rank(b)||a.tabId-b.tabId);
   return Object.freeze(result);
 }
 root.ChatSignalsAutomationRegistry=Object.freeze({LIMIT,accept,list,dashboard});
 if(typeof module==='object'&&module.exports)module.exports=root.ChatSignalsAutomationRegistry;
})(globalThis);
