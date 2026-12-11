/* Effect-free automation lifecycle; browser adapter must enforce lease and composer checks. */
(function controllerModule(root){
  'use strict';
  const activePhases=new Set(['submitted','generating','verifying']);
  const badPhases=new Set(['unknown','failed','interrupted','limit']);
  const validId=x=>typeof x==='string'&&x.length>0&&x.length<=256;
  const HOUR=3600000;
  function create(core){
    let run=null,pending=null,stage='idle',reason=null,last=null,readyReasoning=null;
    const snapshot=()=>Object.freeze({phase:stage,reason,count:run?.count??last?.count??0,max:run?.settings.max??last?.max??0,
      dueAt:pending?.dueAt??null,source:pending?.source??null,milestone:pending?.milestone??last?.milestone??false,
      reasoning:pending?.reasoning??readyReasoning});
    function stop(why='stopped',milestone=false){
      if(run)last={count:run.count,max:run.settings.max,milestone};
      run=null;pending=null;readyReasoning=null;stage='stopped';reason=why;return snapshot();
    }
    function arm(e,prefs,now,lease){
      if(run)return snapshot();
      if(lease!==true||!e||!validId(e.route)||!validId(e.document)||!Number.isSafeInteger(now)||
        !Number.isSafeInteger(e.epoch)||e.epoch<0||!['idle','finished','submitted','generating','verifying'].includes(e.phase))
        return stop('not-authorized');
      const settings=core.settings(prefs);
      // A live already-generating reply may be adopted only when the adapter
      // establishes its user ownership. All other starts await a fresh user turn.
      const adopt=e.phase==='generating'&&e.historical===false&&e.seenActivity===true&&validId(e.user);
      if(activePhases.has(e.phase)&&!adopt)return stop('active-response-ambiguous');
      run={route:e.route,document:e.document,epoch:e.epoch,armed:true,lease:true,inFlight:false,
        count:0,settings,deadline:now+HOUR,baselineUser:e.user??null,
        priorAssistant:adopt&&e.afterUser===true?null:e.assistant??null,user:adopt?e.user:null,
        sawActivity:adopt,revision:e.revision};
      pending=null;reason=null;last=null;readyReasoning=null;stage=adopt?'active':'armed';return snapshot();
    }
    function observe(e,now){
      if(!run)return snapshot();
      if(!e||e.route!==run.route||e.document!==run.document)return stop('identity-changed');
      if(!Number.isSafeInteger(now)||now>=run.deadline)return stop('expired');
      if(badPhases.has(e.phase))return stop('observer-'+e.phase);
      if(e.reason==='manual-cancel')return stop('stopped');
      if(!Number.isSafeInteger(e.revision)||e.revision<run.revision)return stop('stale-evidence');
      run.revision=e.revision;
      if(stage==='armed'||stage==='ready'){
        // Only a newly observed response epoch advances a manual follow-up.
        if(e.epoch===run.epoch)return snapshot();
        if(e.epoch!==run.epoch+1||e.historical!==false)return stop('epoch-changed');
        if(!activePhases.has(e.phase)&&e.phase!=='finished')return stop('unconfirmed-submission');
        if(stage==='ready'){run.count++;readyReasoning=null;}
        run.epoch=e.epoch;run.inFlight=false;run.sawActivity=e.seenActivity===true;
        stage='active';run.deadline=now+HOUR;
      }
      if(e.epoch!==run.epoch)return stop('epoch-changed');
      if(e.historical!==false)return stop('historical');
      if(!run.user&&validId(e.user)&&e.user!==run.baselineUser)run.user=e.user;
      if(run.user&&validId(e.user)&&e.user!==run.user)return stop('user-changed');
      if(e.seenActivity===true)run.sawActivity=true;
      if(stage==='active'&&e.phase==='finished'){
        if(!run.sawActivity||e.freshTerminal!==true||!run.user||e.user!==run.user||
          !validId(e.assistant)||e.assistant===run.priorAssistant||e.afterUser!==true)
          return stop('reply-mismatch');
        stage='settling';run.settleAt=now+1000;run.completionAssistant=e.assistant;
      }
      if(['settling','delay','waiting','inserting'].includes(stage)&&
        (e.phase!=='finished'||e.freshTerminal!==true||e.user!==run.user||e.assistant!==run.completionAssistant||e.afterUser!==true))
        return stop('completion-changed');
      return snapshot();
    }
    function plan(e,blocks,now){
      observe(e,now);
      if(!run||stage!=='settling'||now<run.settleAt)return snapshot();
      const decision=core.planNext(run,e,blocks,now);
      if(decision.kind!=='schedule')return stop(decision.reason,decision.milestone===true);
      pending=decision;run.deadline=decision.deadline;
      stage=decision.source==='continue'?'delay':'waiting';return snapshot();
    }
    function ready(e,blocks,now){
      observe(e,now);
      if(!run||!['delay','waiting'].includes(stage))return Object.freeze({kind:'stop',reason:reason||'not-scheduled'});
      const decision=core.authorizeSend(run,e,blocks,pending,null,now,true);
      if(decision.kind==='stop'){stop(decision.reason);return decision;}
      if(decision.kind==='ready')enterReady(e);
      return decision;
    }
    function enterReady(e){
      readyReasoning=pending?.reasoning??null;
      run.baselineUser=run.user;run.priorAssistant=e.assistant;
      run.user=null;run.sawActivity=false;run.inFlight=false;run.deadline=Number.MAX_SAFE_INTEGER;pending=null;stage='ready';
    }
    function prepare(e,blocks,composer,now){
      observe(e,now);
      if(!run||!['delay','waiting'].includes(stage))return Object.freeze({kind:'stop',reason:reason||'not-scheduled'});
      const decision=core.authorizeSend(run,e,blocks,pending,composer,now);
      if(decision.kind==='stop'){stop(decision.reason);return decision;}
      if(decision.kind==='prepare'){
        // Latch before returning permission to insert. A second prepare
        // cannot succeed, even if the caller has not applied the DOM effect.
        stage='inserting';run.inFlight=true;
      }
      return decision;
    }
    function confirm(e,blocks,composer,now){
      observe(e,now);
      if(!run||stage!=='inserting'||!pending)return Object.freeze({kind:'stop',reason:reason||'not-prepared'});
      // The adapter confirms only the unsent draft; no Send permission exists.
      if(!composer||composer.sameEditor!==true||composer.exactText!==true){
        stop('composer-unsafe');return Object.freeze({kind:'stop',reason:'composer-unsafe'});
      }
      const check=core.authorizeSend({...run,inFlight:false},e,blocks,pending,{...composer,empty:true},now);
      if(check.kind!=='prepare'){stop(check.reason||'schedule-mismatch');return Object.freeze({kind:'stop',reason:reason});}
      enterReady(e);
      return Object.freeze({kind:'ready',count:run.count});
    }
    return Object.freeze({arm,observe,plan,prepare,confirm,ready,stop,snapshot});
  }
  root.ChatSignalsAutomationController=Object.freeze({create});
  if(typeof module==='object'&&module.exports)module.exports=root.ChatSignalsAutomationController;
})(globalThis);
