/* Explicitly armed browser runtime; effects injected by the isolated content-script owner. */
(function runtimeModule(root){
  'use strict';
  const active=new Set(['armed','active','settling','delay','waiting','inserting','ready']);
  const same=(a,b)=>a?.evidence?.route===b?.evidence?.route&&a?.evidence?.document===b?.evidence?.document&&a?.leaseKey===b?.leaseKey;
  function create({controller,locks,read,blocks,composer,insert,legacy,update,alert,onContextLimit,onLengthLimit,leaseEvent,reminderOnly=false,holdPromise=root.window?.Promise||Promise,clock=Date.now,schedule=setTimeout,cancel=clearTimeout}){
    let generation=0,release=null,job=null,acquiring=false,disposed=false,editor=null,scope=null,insertAt=0,prefs=null,firstGuard=null;
    const view=()=>controller.snapshot();
    function render(){
      if(disposed)return;
      const v=acquiring?{phase:'acquiring'}:view();
      const seconds=v.dueAt==null?null:Math.max(0,Math.ceil((v.dueAt-clock())/1000));
      try{update?.({...v,seconds});}catch{/* presentation is not authority */}
    }
    function clear(){if(job!==null){cancel(job);job=null;}}
    function cleanup(){
      clear();generation++;acquiring=false;editor=null;scope=null;firstGuard=null;
      const done=release;release=null;done?.();
    }
    function leaseDiagnostic(stage,error=null){
      try{
        // Never publish raw exception text, stack, lock name or route.
        const category=error==null?null:/Permission denied to access property ["']then["']/.test(String(error.message||''))?'promise-permission':'other';
        leaseEvent?.({stage,category});
      }catch{/* diagnostics are not authority */}
    }
    function emit(kind){if(prefs)try{alert?.(kind,prefs);}catch{/* alerts never authorize effects */}}
    function terminate(){
      const v=view();
      emit(v.reason);prefs=null;cleanup();render();
    }
    function stop(reason='stopped'){
      controller.stop(reason);terminate();return view();
    }
    function finishIfStopped(){
      if(view().phase==='stopped'){terminate();return true;}
      return false;
    }
    function queue(ms){
      if(disposed||!release||job!==null)return;
      const token=generation;
      job=schedule(()=>{job=null;if(token===generation&&!disposed&&release)tick();},ms);
    }
    function sample(){
      const s=read();
      if(!s?.evidence||typeof s.stopVisible!=='boolean'||typeof s.notice!=='boolean'||
        typeof s.leaseKey!=='string'||!s.leaseKey||s.leaseKey.length>512)return null;
      return s;
    }
    function safeSample(){
      if(!release||disposed||legacy())return null;
      const s=sample();
      return s&&same(s,scope)&&!s.notice?s:null;
    }
    function freshComposer(s,expectedEditor=null){
      if(s.stopVisible||s.evidence.phase!=='finished')return null;
      return composer({stopVisible:s.stopVisible,manualInterference:false,expectedEditor});
    }
    function tick(){
      try{
        const s=safeSample();
        if(!s){
          const live=release&&!legacy()?sample():null;
          const notice=live&&same(live,scope)&&live.notice?live.noticeKind:null;
          if(notice==='limit'&&prefs?.rolloverOffer===true&&view().phase==='active'&&live.evidence.phase==='limit'){
            try{onLengthLimit?.(live.evidence,view());}catch{/* always stop */}
          }
          stop(notice==='limit'?'observer-limit':notice==='interrupted'?'observer-interrupted':notice?'observer-failed':'unsafe-or-changed-page');return;
        }
        // Recheck the first-turn ownership before marker parsing or draft
        // effects until that turn reaches Ready. Hydration can invalidate it.
        if(firstGuard&&firstGuard(s)!==true){stop('new-chat-first-user');return;}
        const now=clock();
        controller.observe(s.evidence,now);
        if(finishIfStopped())return;
        let v=view();
        if(v.phase==='settling'){
          controller.plan(s.evidence,blocks(s.body),now);
          v=view();
          if(v.phase!=='settling'&&v.milestone)emit('milestone');
          if(v.phase==='stopped'&&v.reason==='CONTEXT_LIMIT'&&prefs?.rolloverOffer===true){
            try{onContextLimit?.(s.evidence,v);}catch{/* terminal stop remains mandatory */}
          }
          if(finishIfStopped())return;
          if(v.phase==='delay')emit('iteration');
          if(v.phase==='waiting')emit('WAITING');
        }
        if(['delay','waiting'].includes(v.phase)&&now>=v.dueAt){
          if(s.stopVisible){stop('composer-unsafe');return;}
          const c=prefs?.prepareDraft===false?null:freshComposer(s);
          const draftSafe=c?.editor&&c.unique===true&&c.empty===true&&c.attachmentFree===true&&c.manualInterference===false&&c.stopVisible===false&&c.legacyHUD===false&&c.focusSafe!==false;
          if(!draftSafe){
            const decision=controller.ready(s.evidence,blocks(s.body),now);
            if(finishIfStopped())return;
            if(decision.kind==='ready'){firstGuard=null;emit('ready');}
            render();queue(1000);return;
          }
          const decision=controller.prepare(s.evidence,blocks(s.body),c,now);
          if(finishIfStopped())return;
          if(decision.kind==='prepare'){
            editor=c.editor;
            // Before insertion, the controller has latched the attempt.
            // The injected adapter may only insert this exact literal.
            const token=generation;
            try{if(insert(editor,decision.text,firstGuard)!==true){stop('insertion-failed');return;}}
            catch{stop('insertion-failed');return;}
            if(token!==generation||!release)return; // synchronous cancellation
            insertAt=clock();render();queue(250);return;
          }
          if(decision.kind!=='wait'){stop(decision.reason||'not-prepared');return;}
        }else if(v.phase==='inserting'&&now>=insertAt+250){
          const c=freshComposer(s,editor);
          if(!c?.editor||c.sameEditor!==true){stop('composer-unsafe');return;}
          const decision=controller.confirm(s.evidence,blocks(s.body),c,now);
          if(finishIfStopped())return;
          if(decision.kind!=='ready'){stop(decision.reason||'not-confirmed');return;}
          editor=null;firstGuard=null;
          emit('ready');
        }
        render();
        if(release&&active.has(view().phase))queue(view().phase==='inserting'?250:Math.min(1000,Math.max(100,(view().dueAt??now+1000)-now)));
        else cleanup();
      }catch{stop('runtime-error');}
    }
    function start(preferences,{firstSubmission=false,manualBaseline=null,onArmed=null,completedFirst=false,verifyFirst=null}={}){
      if(disposed||acquiring||release)return false;
      let first;
      try{first=sample();if(!first||first.notice||legacy()||!locks?.request){stop('not-authorized');return false;}}
      catch{stop('not-authorized');return false;}
      if(firstSubmission&&(first.evidence.epoch!==1||first.evidence.historical!==false||!first.evidence.user||!['submitted','generating','verifying','finished'].includes(first.evidence.phase))){stop('new-chat-unsafe');return false;}
      // A recovered first turn must still be completed, fresh and owned
      // both before requesting the lock and once the lock is granted.
      const firstProof=current=>current.evidence.epoch===1&&current.evidence.historical===false&&
        current.evidence.user===first.evidence.user&&typeof verifyFirst==='function'&&verifyFirst(current)===true;
      const completedProof=current=>current.evidence.phase==='finished'&&current.evidence.freshTerminal===true&&
        current.evidence.afterUser===true&&!!current.evidence.assistant&&current.evidence.user===first.evidence.user&&
        current.evidence.assistant===first.evidence.assistant&&typeof verifyFirst==='function'&&verifyFirst(current)===true;
      try{if((firstSubmission&&!firstProof(first))||(completedFirst&&(!firstSubmission||!completedProof(first)))){stop('new-chat-unsafe');return false;}}
      catch{stop('new-chat-unsafe');return false;}
      // A resumed reminder is authorized only by a captured pre-gesture
      // baseline and a new observed epoch, never by saved intent alone.
      const freshManual=current=>manualBaseline&&same(manualBaseline,current)&&
        ['idle','finished'].includes(manualBaseline.evidence?.phase)&&
        Number.isSafeInteger(manualBaseline.evidence.epoch)&&
        current.evidence.epoch===manualBaseline.evidence.epoch+1&&
        current.evidence.revision>=manualBaseline.evidence.revision&&
        current.evidence.historical===false&&current.evidence.seenActivity===true&&
        ['submitted','generating','verifying','finished'].includes(current.evidence.phase);
      if(manualBaseline&&(firstSubmission||!freshManual(first))){stop('not-authorized');return false;}
      prefs=manualBaseline||reminderOnly?{...preferences,prepareDraft:false,rolloverOffer:false}:preferences;
      const token=++generation;
      acquiring=true;render();
      let granted=false;
      leaseDiagnostic('request');
      try{
        Promise.resolve(locks.request(first.leaseKey,{ifAvailable:true,mode:'exclusive'},lock=>{
          if(disposed||token!==generation)return;
          if(!lock){leaseDiagnostic('denied');stop('lease-unavailable');return;}
          granted=true;leaseDiagnostic('granted');
          // Firefox WebExtension callbacks execute in a privileged sandbox.
          // The page's lock manager cannot assimilate a sandbox Promise
          // (Mozilla bug 1873028). Use the pristine window constructor.
          // Only a primitive undefined is resolved; no privileged values,
          // functions or APIs are exported to the page.
          return new holdPromise(resolve=>{
            release=resolve;acquiring=false;
            try{
              const current=safeInitial();
              if(!current){stop('identity-changed');return;}
              if(firstSubmission&&(current.evidence.epoch!==1||current.evidence.historical!==false||current.evidence.user!==first.evidence.user)){stop('new-chat-unsafe');return;}
              if(firstSubmission&&!firstProof(current)){stop('new-chat-first-user');return;}
              if(completedFirst&&!completedProof(current)){stop('new-chat-unsafe');return;}
              if(manualBaseline&&!freshManual(current)){stop('not-authorized');return;}
              scope=current;firstGuard=firstSubmission?firstProof:null;
              const baseline=manualBaseline?manualBaseline.evidence:firstSubmission?{...current.evidence,epoch:0,phase:'idle',user:null,assistant:null,afterUser:false,seenActivity:false,freshTerminal:false}:current.evidence;
              controller.arm(baseline,prefs,clock(),true);
              if(firstSubmission||manualBaseline)controller.observe(current.evidence,clock());
              if(finishIfStopped())return;
              render();
              // The request being initiated is not ownership. Notify the
              // bridge only after the lock and controller gates succeed.
              if(token===generation&&release&&active.has(view().phase)&&typeof onArmed==='function'){
                try{onArmed();}catch{/* persistence cannot grant authority */}
              }
              queue(0);
            }catch{stop('runtime-error');}
          });
          function safeInitial(){
            const current=sample();
            return current&&same(first,current)&&!current.notice&&!legacy()?current:null;
          }
        })).then(()=>{
          // A lock unexpectedly released while still owned is a hard stop.
          if(token===generation&&(acquiring||release)){leaseDiagnostic('early-release');stop('lease-lost');}
        },error=>{if(token===generation){leaseDiagnostic(granted?'rejected-after-grant':'rejected-before-grant',error);stop(granted?'lease-api-after-grant':'lease-api-error');}});
      }catch(error){leaseDiagnostic(granted?'rejected-after-grant':'rejected-before-grant',error);stop(granted?'lease-api-after-grant':'lease-api-error');return false;}
      return true;
    }
    // Called from trusted capture listeners for composer interaction.
    // A manual initial prompt is allowed only while explicitly armed.
    function manual({explicitCancel=false}={}){
      if(acquiring||release&&(explicitCancel===true||!['armed','ready'].includes(view().phase)))stop('manual-interference');
    }
    function wake(){
      // Coalesce observer notifications; no recursion into state publication.
      if(!release||disposed)return;
      clear();queue(0);
    }
    function dispose(){if(disposed)return;stop('disposed');disposed=true;}
    return Object.freeze({start,stop,manual,wake,dispose,snapshot:view});
  }
  const api=Object.freeze({create});
  root.ChatSignalsAutomationRuntime=api;
  if(typeof module==='object'&&module.exports)module.exports=api;
})(globalThis);
