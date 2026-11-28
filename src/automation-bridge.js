/* Isolated owner-to-automation adapter. No page metadata is used for authorization. */
(function ownerBridge(root){
 'use strict';
 function create({doc,win,owner,modules,storage}){
   const {Observer,DOM,Controller,Core,Runtime,HUD,Settings,Alerts}=modules;
   const projection=Observer.create();
   let runtime=null,hud=null,disposed=false,effect=false,latest=null,witness=null,mounting=false,preparedEditor=null,metadataView={phase:'idle'};
   function publish(input,observed){
     if(disposed)return;
     const previous=latest;
     latest=projection.read(input);
     if(!latest||!latest.freshTerminal)witness=null;
     else if(observed&&latest.reason==='fresh-assistant-terminal-action'&&
       previous&&!previous.freshTerminal&&previous.route===latest.route&&previous.document===latest.document&&
       previous.epoch===latest.epoch){
       witness=observed.assistantToken&&observed.actionToken?
         {route:latest.route,document:latest.document,epoch:latest.epoch,revision:latest.revision,
          assistant:observed.assistantToken,action:observed.actionToken}:null;
     }
     if(!latest||!previous||previous.route!==latest.route||previous.document!==latest.document||
        previous.revision!==latest.revision)runtime?.wake();
   }
   function refreshMetadata(){if(!disposed&&hud)try{owner.metadata?.(metadataView);}catch{/* metadata never controls effects */}}
   function routeChanged(){
     if(runtime&&!['idle','stopped'].includes(metadataView.phase))runtime.stop('identity-changed');
     metadataView={phase:'idle'};refreshMetadata();
   }
   function read(){
     const live=owner.live();
     if(!latest||!live||live.route!==latest.route||live.document!==latest.document)return null;
     const pair=DOM.pair(live.main,live.assistant);
     const valid=!!(witness&&witness.route===latest.route&&witness.document===latest.document&&
       witness.epoch===latest.epoch&&witness.assistant===live.assistantToken&&witness.action===live.actionToken&&
       !live.stop&& !live.notice && pair.body);
     return {leaseKey:live.leaseKey,stopVisible:live.stop,notice:live.notice,
       noticeKind:live.noticeKind||null,body:pair.body,evidence:{...latest,user:pair.user,assistant:pair.assistant,
         afterUser:pair.afterUser,freshTerminal:latest.freshTerminal&&valid}};
   }
   const legacy=()=>Boolean(doc.getElementById('chatgpt-auto-continue-v1'));
   const connected=()=>Boolean(doc.getElementById('chat-signals-automation-hud'));
   function composer(options){return DOM.composer(doc,options);}
   function insert(editor,text){
     if(text!=='continue'||!editor?.isConnected||!connected()||legacy())return false;
     preparedEditor=null;
     const before=read();
     if(!before?.evidence.freshTerminal||before.stopVisible||before.notice)return false;
     effect=true;
     try{
       editor.focus();
       const after=read();
       if(!after||after.evidence.route!==before.evidence.route||after.evidence.document!==before.evidence.document||
          after.evidence.epoch!==before.evidence.epoch||after.evidence.assistant!==before.evidence.assistant||
          !after.evidence.freshTerminal||after.stopVisible||after.notice)return false;
       const c=composer({stopVisible:false,manualInterference:false,expectedEditor:editor});
       if(doc.activeElement!==editor||!c.sameEditor||!c.unique||!c.empty||!c.attachmentFree||c.legacyHUD)return false;
       if(doc.execCommand('insertText',false,text)!==true)return false;
       preparedEditor=editor;return true;
     }finally{effect=false;}
   }
   function click(send){
     if(!send?.isConnected||!connected()||legacy())return false;
     const live=read();
     if(!live?.evidence.freshTerminal||live.stopVisible||live.notice)return false;
     const c=composer({stopVisible:false,manualInterference:false,expectedEditor:preparedEditor});
     preparedEditor=null;
     if(!c.sameEditor||c.send!==send||!c.unique||!c.exactText||!c.enabledSend||!c.attachmentFree||c.legacyHUD)return false;
     effect=true;try{send.click();return true;}finally{effect=false;}
   }
   function gesture(e){
     if(!runtime||effect||!e.isTrusted)return;
     const path=e.composedPath();
     if(path.some(n=>n?.id==='chat-signals-automation-hud'))return;
     const key=e.type==='keydown';
     if(key&&['Shift','Control','Meta','Alt','Tab','Escape'].includes(e.key))return;
     const form=e.target?.closest?.('form');
     if(key||form?.querySelector?.('#prompt-textarea,[data-testid="prompt-textarea"],[data-composer-markdown]')||
       e.target?.closest?.('button[data-testid="retry-button"],button[data-testid="regenerate-response-button"]'))runtime.manual();
   }
   const events=['keydown','pointerdown','beforeinput','input','paste','drop','change','submit'];
   async function mount(){
     if(disposed||mounting||hud)return;
     mounting=true;
     try{
       const store=Settings.createStore(storage);
       runtime=Runtime.create({controller:Controller.create(Core),locks:win.navigator.locks,read,
         blocks:body=>DOM.classifyBlocks(body,el=>win.getComputedStyle(el)),composer,insert,click,
         legacy:()=>legacy()||!connected(),update:v=>{if(v.phase==='stopped')preparedEditor=null;metadataView=v;hud?.update(v);refreshMetadata();},
         alert:(reason,prefs)=>{const kind=Alerts?.stopEvent(reason);if(kind)Alerts.dispatch(kind,prefs,{
           desktop:event=>owner.notify?.(event),sound:motif=>root.ChatSignalsChime?.play(motif)});}});
       for(const name of events)win.addEventListener(name,gesture,true);
       hud=await HUD.mount({document:doc,store,onStart:prefs=>{void root.ChatSignalsChime?.unlock();return runtime.start(prefs);},onStop:()=>runtime.stop()});
       if(disposed||!hud){hud?.dispose();runtime?.dispose();return;}
       hud.update({phase:'idle'});refreshMetadata();
     }catch{runtime?.dispose();hud?.dispose();for(const name of events)win.removeEventListener(name,gesture,true);}
     finally{mounting=false;}
   }
   function dispose(){
     if(disposed)return;
     disposed=true;runtime?.dispose();hud?.dispose();
     for(const name of events)win.removeEventListener(name,gesture,true);
     projection.reset();latest=null;witness=null;
   }
   return Object.freeze({publish,mount,dispose,read,routeChanged,refreshMetadata});
 }
 root.ChatSignalsAutomationBridge=Object.freeze({create});
 if(typeof module==='object'&&module.exports)module.exports=root.ChatSignalsAutomationBridge;
})(globalThis);
