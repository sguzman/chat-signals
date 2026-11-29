/* Local automation preferences; no conversation or run data. */
(function settingsModule(root){
  'use strict';
  const PREFIX='chatSignalsAutomationV1.';
  const numbers=Object.freeze({max:[30,1,100],delay:[3,1,60],waitMinutes:[3,1,60]});
  const events=Object.freeze({
    iteration:['Iteration completed',false,false],
    ready:['Manual action ready',true,false],
    milestone:['Milestone reached',true,false],
    ALL_DONE:['Project completed',true,true],
    QA_REQUIRED:['QA required',true,true],
    INPUT_REQUIRED:['Human input required',true,true],
    BLOCKED:['Project blocked',true,true],
    WAITING:['Waiting for dependency',true,false],
    CONTEXT_LIMIT:['Context handoff required',true,true],
    interrupted:['Connection interrupted',true,true],
    failed:['Response failed',true,true],
    limit:['Conversation limit',true,true],
    invalid:['Uncertain state / invalid marker',true,true],
    budget:['Iteration limit reached',true,true],
    stopped:['Manually stopped',false,false]
  });
  const defaults=Object.create(null);
  for(const [key,[value]] of Object.entries(numbers))defaults[key]=value;
  for(const [key,[,desktop,sound]] of Object.entries(events)){
    defaults['desktop.'+key]=desktop;defaults['sound.'+key]=sound;
  }
  defaults.prepareDraft=true;
  defaults.rolloverOffer=false;
  defaults.messageJump=false;
  defaults.stickyCopy=false;
  defaults.textAttachment=false;
  Object.freeze(defaults);
  const known=key=>Object.prototype.hasOwnProperty.call(defaults,key);
  function valid(key,value){
    if(!known(key))return false;
    const range=numbers[key];
    return range?Number.isSafeInteger(value)&&value>=range[1]&&value<=range[2]:typeof value==='boolean';
  }
  function normalize(raw){
    const result={};
    for(const key of Object.keys(defaults)){
      const value=raw?.[key];result[key]=valid(key,value)?value:defaults[key];
    }
    return Object.freeze(result);
  }
  function runSettings(raw){
    const v=normalize(raw),alerts={};
    for(const key of Object.keys(events))alerts[key]=Object.freeze([v['desktop.'+key],v['sound.'+key]]);
    return Object.freeze({max:v.max,delay:v.delay,waitMinutes:v.waitMinutes,prepareDraft:v.prepareDraft,rolloverOffer:v.rolloverOffer,alerts:Object.freeze(alerts)});
  }
  // One storage key per preference prevents concurrent tabs editing unrelated
  // settings from overwriting each other. Never persist run or chat data.
  function createStore(area){
    if(!area||typeof area.get!=='function'||typeof area.set!=='function')throw Error('storage-unavailable');
    const keys=Object.keys(defaults);
    async function read(){
      const raw=await area.get(keys.map(key=>PREFIX+key));
      const values={};
      for(const key of keys)values[key]=raw?.[PREFIX+key];
      return normalize(values);
    }
    async function write(key,value){
      if(!valid(key,value))throw Error('invalid-setting');
      await area.set({[PREFIX+key]:value});
    }
    return Object.freeze({read,write});
  }
  root.ChatSignalsAutomationSettings=Object.freeze({events,numbers,normalize,runSettings,createStore,valid});
  if(typeof module==='object'&&module.exports)module.exports=root.ChatSignalsAutomationSettings;
})(globalThis);
