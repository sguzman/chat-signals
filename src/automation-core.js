/* Pure automation policy; no browser, DOM, storage or network effects. */
(function automationCore(root) {
  'use strict';
  const statuses = new Set(['CONTINUE','WAITING','ALL_DONE','QA_REQUIRED','INPUT_REQUIRED','BLOCKED','CONTEXT_LIMIT']);
  const terminalPhases = new Set(['unknown','failed','interrupted','limit']);
  const fail = reason => Object.freeze({kind:'stop',reason});
  const bounded = (value,min,max) => Number.isSafeInteger(value) && value>=min && value<=max;
  function settings(value={}) {
    return Object.freeze({
      max:bounded(value.max,1,100)?value.max:30,
      delay:bounded(value.delay,1,60)?value.delay:3,
      waitMinutes:bounded(value.waitMinutes,1,60)?value.waitMinutes:3
    });
  }
  function parseLine(value) {
    if(typeof value!=='string'||value.length>80)return null;
    const raw=value.trim();
    const simple=/^\[\[([A-Z_]+)\]\]$/.exec(raw);
    if(simple&&statuses.has(simple[1]))return Object.freeze({status:simple[1],raw,seconds:null});
    const duration=/^\[\[WAITING: ([1-9][0-9]{0,4})(s|m|h)\]\]$/.exec(raw);
    if(!duration)return null;
    const seconds=Number(duration[1])*({s:1,m:60,h:3600}[duration[2]]);
    if(!bounded(seconds,1,86400))return null;
    return Object.freeze({status:'WAITING',raw,seconds});
  }
  // Caller supplies an ordered, complete classification of top-level reply blocks.
  // Only plain marker-shaped paragraphs carry text; all other blocks carry kind only.
  // The adapter must never flatten quotes, code or nested formatting into plain blocks.
  function parseReply(blocks) {
    if(!Array.isArray(blocks)||!blocks.length||blocks.length>512)return fail('invalid-blocks');
    let result=null,milestone=-1,reasoning=null,reasoningIndex=-1;
    // Only independently classified trailing file cards are neutral.
    let end=blocks.length;
    while(end>0&&blocks[end-1]?.kind==='attachment')end--;
    for(let i=0;i<blocks.length;i++){
      const block=blocks[i];
      if(!block||!['plain','other','candidate','attachment'].includes(block.kind))return fail('invalid-block');
      if(block.kind!=='candidate')continue;
      if(typeof block.text!=='string'||block.text.length>80)return fail('invalid-marker');
      const raw=block.text.trim();
      if(raw.startsWith('[[REASONING')){
        const match=/^\[\[REASONING: (MEDIUM|HIGH|KEEP)\]\]$/.exec(raw);
        if(!match)return fail('invalid-reasoning');
        if(reasoningIndex!==-1)return fail('multiple-reasoning');
        reasoning=match[1];reasoningIndex=i;continue;
      }
      if(raw==='[[MILESTONE]]'){
        if(milestone!==-1)return fail('multiple-milestones');
        milestone=i;continue;
      }
      const parsed=parseLine(raw);
      if(!parsed)return fail('invalid-marker');
      if(result)return fail('multiple-statuses');
      if(i!==end-1)return fail('nonfinal-status');
      result=parsed;
    }
    if(!result)return fail('missing-status');
    if(milestone!==-1&&milestone!==end-2)return fail('misplaced-milestone');
    if(reasoningIndex!==-1&&reasoningIndex!==end-(milestone!==-1?3:2))return fail('misplaced-reasoning');
    return Object.freeze({kind:'marker',...result,milestone:milestone!==-1,reasoning});
  }
  function countdown(seconds){
    if(!bounded(seconds,0,86400))return null;
    const h=Math.floor(seconds/3600),m=Math.floor(seconds/60)%60,s=seconds%60;
    const pad=n=>String(n).padStart(2,'0');
    return h?`${h}:${pad(m)}:${pad(s)}`:`${m}:${pad(s)}`;
  }
  function identityValid(value){
    return typeof value==='string'&&value.length>0&&value.length<=256;
  }
  function guard(run,evidence,now){
    if(!run||run.armed!==true||run.inFlight!==false||run.lease!==true)return 'not-authorized';
    if(!Number.isSafeInteger(now)||now<0||!Number.isSafeInteger(run.deadline)||now>=run.deadline)return 'expired';
    if(!evidence||!identityValid(run.route)||!identityValid(run.document)||
      run.route!==evidence.route||run.document!==evidence.document)return 'identity-changed';
    if(terminalPhases.has(evidence.phase))return 'observer-'+evidence.phase;
    if(!bounded(run.epoch,1,Number.MAX_SAFE_INTEGER)||run.epoch!==evidence.epoch)return 'epoch-changed';
    if(evidence.phase!=='finished'||evidence.confidence!=='inferred'||
      evidence.freshTerminal!==true||evidence.historical!==false||
      !['fresh-assistant-terminal-action','finished-viewed'].includes(evidence.reason))return 'not-fresh-completion';
    if(!identityValid(run.user)||run.user!==evidence.user||
      !identityValid(evidence.assistant)||evidence.assistant===run.priorAssistant||
      evidence.afterUser!==true)return 'reply-mismatch';
    if(!bounded(run.count,0,100)||!run.settings||
      !bounded(run.settings.max,1,100)||!bounded(run.settings.delay,1,60)||
      !bounded(run.settings.waitMinutes,1,60))return 'invalid-run';
    return null;
  }
  function planNext(run,evidence,blocks,now){
    const problem=guard(run,evidence,now);
    if(problem)return fail(problem);
    const marker=parseReply(blocks);
    if(marker.kind!=='marker')return marker;
    if(!['CONTINUE','WAITING'].includes(marker.status))
      return Object.freeze({kind:'stop',reason:marker.status,milestone:marker.milestone});
    if(run.count>=run.settings.max)return fail('budget-exhausted');
    const waiting=marker.status==='WAITING';
    const seconds=waiting?(marker.seconds??run.settings.waitMinutes*60):run.settings.delay;
    const dueAt=now+seconds*1000;
    if(!Number.isSafeInteger(dueAt+60000))return fail('invalid-clock');
    return Object.freeze({kind:'schedule',route:run.route,document:run.document,epoch:run.epoch,
      user:run.user,assistant:evidence.assistant,raw:marker.raw,reasoning:marker.reasoning,count:run.count,
      dueAt,deadline:Math.max(run.deadline,dueAt+60000),seconds,
      source:waiting?(marker.seconds===null?'default':'agent'):'continue',milestone:marker.milestone});
  }
  // Pure revalidation. The caller must synchronously latch the in-flight state
  // before any unsent draft insertion; no submission authority exists.
  function authorizeSend(run,evidence,blocks,pending,composer,now,readOnly=false){
    const problem=guard(run,evidence,now);
    if(problem)return fail(problem);
    if(!pending||pending.kind!=='schedule'||pending.route!==run.route||
      pending.document!==run.document||pending.epoch!==run.epoch||pending.user!==run.user||
      pending.assistant!==evidence.assistant||pending.count!==run.count||
      !Number.isSafeInteger(pending.dueAt)||pending.deadline!==run.deadline||
      !Number.isSafeInteger(pending.deadline)||pending.dueAt>=pending.deadline)
      return fail('schedule-mismatch');
    if(run.count>=run.settings.max)return fail('budget-exhausted');
    const marker=parseReply(blocks);
    if(marker.kind!=='marker'||marker.raw!==pending.raw||marker.reasoning!==pending.reasoning||
      !['CONTINUE','WAITING'].includes(marker.status))return fail('marker-changed');
    if(now<pending.dueAt)return Object.freeze({kind:'wait',seconds:Math.ceil((pending.dueAt-now)/1000)});
    if(readOnly)return Object.freeze({kind:'ready',reasoning:marker.reasoning});
    if(!composer||composer.unique!==true||composer.empty!==true||
      composer.attachmentFree!==true||composer.manualInterference!==false||
      composer.stopVisible!==false||composer.legacyHUD!==false)return fail('composer-unsafe');
    return Object.freeze({kind:'prepare',text:'continue',reasoning:marker.reasoning,nextCount:run.count+1});
  }
  const api=Object.freeze({settings,parseLine,parseReply,countdown,planNext,authorizeSend});
  root.ChatSignalsAutomationCore=api;
  if(typeof module==='object'&&module.exports)module.exports=api;
})(globalThis);
