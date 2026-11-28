/* Internal tracker evidence projection; never reads page attributes. */
(function observerModule(root){
  'use strict';
  function create(){
    let scope=null,epoch=null,terminal=false,historical=false,seenActivity=false,revision=-1;
    function read(input){
      const {route,document,state,ready,restoredEpoch}=input||{};
      if(ready!==true||!route||!document||!state||!Number.isSafeInteger(state.epoch)||!Number.isSafeInteger(state.changed))return null;
      const identity=JSON.stringify([route,document]);
      if(identity!==scope||state.epoch!==epoch){
        scope=identity;epoch=state.epoch;terminal=false;seenActivity=false;historical=restoredEpoch===epoch;revision=-1;
      }
      if(state.changed<revision)return null;
      revision=state.changed;
      if(String(state.reason).startsWith('restored-')||restoredEpoch===epoch)historical=true;
      if(!historical&&['submitted','generating'].includes(state.phase))seenActivity=true;
      if(state.phase==='finished'&&state.reason==='fresh-assistant-terminal-action'&&state.confidence==='inferred'&&!historical&&seenActivity)terminal=true;
      else if(state.phase!=='finished'||!['fresh-assistant-terminal-action','finished-viewed'].includes(state.reason))terminal=false;
      return Object.freeze({route,document,epoch,phase:state.phase,confidence:state.confidence,
        reason:state.reason,historical,freshTerminal:terminal&&!historical,seenActivity,revision});
    }
    function reset(){scope=null;epoch=null;terminal=false;historical=false;seenActivity=false;revision=-1;}
    return Object.freeze({read,reset});
  }
  root.ChatSignalsAutomationObserver=Object.freeze({create});
  if(typeof module==='object'&&module.exports)module.exports=root.ChatSignalsAutomationObserver;
})(globalThis);
