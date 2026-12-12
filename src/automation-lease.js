/* Extension-owned reminder lease. Not a shared userscript/Web Locks mutex. */
(function(root){
 'use strict';
 const PORT='chat-signals-reminder-lease/v1';
 const valid=p=>p&&typeof p==='object'&&Object.keys(p).length===3&&typeof p.key==='string'&&typeof p.documentToken==='string'&&/^[a-f0-9]{16}$/.test(p.key||'')&&/^[a-f0-9]{32}$/.test(p.documentToken||'')&&Number.isSafeInteger(p.scope)&&p.scope>0;
 // Background-owned, bound to a live extension port; no timeout takeover,
 // persistent lock or externally visible authority.
 function broker({authorize}){
   const held=new Map();
   function attach(port){
     if(port?.name!==PORT)return false;
     let closed=false,received=false,key=null;
     const close=()=>{
       if(closed)return;
       closed=true;
       if(key&&held.get(key)===port)held.delete(key);
       try{port.disconnect();}catch{}
     };
     const respond=kind=>{try{port.postMessage({kind});}catch{close();}};
     port.onDisconnect.addListener(close);
     port.onMessage.addListener(async payload=>{
       if(closed)return;
       if(received||!valid(payload)){close();return;}
       received=true;
       let allowed=false;
       try{allowed=await authorize(port.sender,payload);}catch{}
       if(closed)return;
       if(!allowed){respond('unavailable');return;}
       if(held.has(payload.key)){respond('denied');return;}
       if(held.size>=256){respond('unavailable');return;}
       key=payload.key;held.set(key,port);respond('granted');
     });
     return true;
   }
   return Object.freeze({attach});
 }
 // Runtime-compatible request adapter. Captured scope is supplied by the
 // isolated owner; the raw page lock name never crosses the port.
 function client({connect,identity,schedule=setTimeout,cancel=clearTimeout}){
   function request(_name,options,callback){
     return new Promise((resolve,reject)=>{
       if(options?.ifAvailable!==true||options.mode!=='exclusive'||typeof callback!=='function'){reject(Error('invalid lease request'));return;}
       const payload=identity();
       if(!valid(payload)){reject(Error('unregistered lease scope'));return;}
       let port,settled=false,received=false,timer=null;
       const finish=(ok,value)=>{
         if(settled)return;
         settled=true;
         if(timer!==null){cancel(timer);timer=null;}
         try{port?.disconnect();}catch{}
         if(ok)resolve(value);else reject(Error('extension lease unavailable'));
       };
       try{
         port=connect(PORT);
         port.onDisconnect.addListener(()=>finish(false));
         port.onMessage.addListener(packet=>{
           if(settled)return;
           if(received||!packet||Object.keys(packet).length!==1||!['granted','denied','unavailable'].includes(packet.kind)){finish(false);return;}
           received=true;
           if(timer!==null){cancel(timer);timer=null;}
           if(packet.kind==='unavailable'){finish(false);return;}
           let result;
           try{result=callback(packet.kind==='granted'?Object.freeze({}):null);}catch{finish(false);return;}
           Promise.resolve(result).then(value=>finish(true,value),()=>finish(false));
         });
         timer=schedule(()=>finish(false),5000);
         port.postMessage(payload);
       }catch{finish(false);}
     });
   }
   return Object.freeze({request});
 }
 // getBrowserInfo is not necessarily exposed in a content script.
 // Only a positive Chromium classification may select the existing shared
 // lock. Firefox and unknown engines use the non-mutating reminder lane.
 function transport({userAgent='',hasBrowserInfo=false}={}){
   const ua=typeof userAgent==='string'?userAgent:'';
   if(hasBrowserInfo===true||/\b(?:Firefox|FxiOS)\//i.test(ua))return 'extension-reminder';
   if(/\b(?:Chrome|Chromium|HeadlessChrome|Edg)\//i.test(ua))return 'shared-web-lock';
   return 'extension-reminder';
 }
 const api=Object.freeze({PORT,broker,client,transport});
 root.ChatSignalsAutomationLease=api;
 if(typeof module==='object'&&module.exports)module.exports=api;
})(globalThis);
