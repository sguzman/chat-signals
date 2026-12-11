/* Extension-owned popup. Explicit refresh; no hidden polling or network. */
(function(){
 'use strict';
 const model=globalThis.ChatSignalsDashboardModel;
 const byId=id=>document.getElementById(id);
 const status=byId('status'),refresh=byId('refresh'),pause=byId('pause'),filter=byId('filter'),list=byId('agents');
 let rows=[],asOf=0,valid=false,busy=false,timer=null,disposed=false,revision=0;
 const current=()=>valid&&model.snapshotRows(rows,asOf,Date.now())!==null;
 function add(parent,tag,cls,text){const node=document.createElement(tag);if(cls)node.className=cls;if(text!==undefined)node.textContent=text;parent.append(node);return node;}
 function render(){
   const counts=model.totals(rows);
   for(const k of ['running','waiting','stopped','unknown','idle'])byId(k).textContent=current()?String(counts[k]):'—';
   pause.disabled=!current()||busy;
   list.replaceChildren();
   if(!current())return;
   for(const r of model.filter(rows,filter.value)){
     const li=add(list,'li','agent'),head=add(li,'div','agent-head'),identity=add(head,'div','identity');
     const swatch=add(identity,'span','swatch');if(r.hex)swatch.style.backgroundColor=r.hex;
     add(identity,'span',null,'Conversation '+r.key.slice(0,8)+' · tab '+r.tabId);
     add(head,'span','state',model.states[r.phase]);
     if(r.fresh&&r.max>0){const p=add(li,'progress');p.max=r.max;p.value=r.count;p.setAttribute('aria-label','Manual follow-ups used');}
     const meta=add(li,'div','agent-meta');
     add(meta,'span',null,r.fresh&&r.max>0?r.count+' / '+r.max+' manual follow-ups':r.fresh?'Not running':'Stale report');
     const clock=add(meta,'span',null,model.countdown(r,Date.now())||(r.reason?model.reasons[r.reason]:''));
     if(r.dueAt!==null)clock.dataset.tab=String(r.tabId);
     const focus=add(li,'button','focus','Focus conversation');focus.type='button';
     focus.setAttribute('aria-label','Focus conversation '+r.key.slice(0,8)+' in tab '+r.tabId);
     focus.addEventListener('click',async e=>{
       if(!e.isTrusted||disposed||!current()||busy||focus.disabled)return;
       const attempt=revision;focus.disabled=true;
       try{
         const reply=await new Promise((resolve,reject)=>chrome.runtime.sendMessage(
           {type:'chat-signals-dashboard-focus/v1',tabId:r.tabId,key:r.key},
           x=>chrome.runtime.lastError?reject(Error('unavailable')):resolve(x)));
         if(!disposed&&current()&&attempt===revision)status.textContent=reply?.ok===true?'Focus requested.':'Conversation changed or unavailable. Refresh before retrying.';
       }catch{if(!disposed&&current()&&attempt===revision)status.textContent='Focus unavailable. Refresh before retrying.';}
       finally{if(!disposed)focus.disabled=false;}
     });
   }
   status.textContent=rows.length?rows.length+' registered · '+new Date(asOf).toLocaleTimeString()+(list.childElementCount?'':' · No matching conversations'):'No registered conversations yet.';
 }
 function expire(){
   if(disposed)return;
   revision++;valid=false;rows=[];render();status.textContent='Snapshot expired. Refresh to check current state.';
 }
 function tick(){
   timer=null;if(disposed||!valid)return;
   if(!current()){expire();return;}
   // Only repaint local countdowns; no background queries or DOM rebuilding.
   const byTab=new Map(rows.map(r=>[String(r.tabId),r]));
   for(const node of list.querySelectorAll('[data-tab]')){
     const row=byTab.get(node.dataset.tab);if(row)node.textContent=model.countdown(row,Date.now());
   }
   timer=setTimeout(tick,Math.min(1000,Math.max(1,30000-(Date.now()-asOf))));
 }
 async function load(){
   if(busy||disposed)return;busy=true;refresh.disabled=true;
   if(timer!==null){clearTimeout(timer);timer=null;}
   revision++;valid=false;rows=[];render();status.textContent='Checking registered tabs…';
   try{
     const response=await new Promise((resolve,reject)=>{chrome.runtime.sendMessage({type:'chat-signals-dashboard-list/v1'},r=>chrome.runtime.lastError?reject(Error('unavailable')):resolve(r));});
     if(disposed)return;
     const next=response?.ok===true?model.rows(response.rows):null;
     if(!next||!Number.isSafeInteger(response.asOf)||response.asOf>Date.now()||Date.now()-response.asOf>30000)throw Error('invalid snapshot');
     rows=next;asOf=response.asOf;valid=true;render();
     tick();
   }catch{if(!disposed){valid=false;rows=[];render();status.textContent='Dashboard unavailable. Refresh to try again.';}}
   finally{busy=false;if(!disposed){refresh.disabled=false;pause.disabled=!valid;}}
 }
 pause.addEventListener('click',async e=>{
   if(!e.isTrusted||disposed||busy||pause.disabled||!current())return;
   busy=true;pause.disabled=true;refresh.disabled=true;
   if(timer!==null){clearTimeout(timer);timer=null;}
   revision++;valid=false;rows=[];render();status.textContent='Pausing registered automation…';
   try{
     const r=await new Promise((resolve,reject)=>chrome.runtime.sendMessage({type:'chat-signals-dashboard-pause/v1'},x=>chrome.runtime.lastError?reject(Error('unavailable')):resolve(x)));
     if(disposed)return;
     if(r?.ok!==true||![r.confirmed,r.unconfirmed,r.changed].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=256))throw Error('unavailable');
     status.textContent=r.confirmed+' confirmed inactive · '+r.unconfirmed+' unconfirmed · '+r.changed+' changed/closed. '+(r.intentCleared===true?'Saved intents cleared. ':'Saved intent clearing unconfirmed. ')+'Refresh to verify. Current responses may finish.';
   }catch{if(!disposed)status.textContent='Pause acknowledgement unavailable. Check individual tabs; refresh before retrying.';}
   finally{busy=false;if(!disposed)refresh.disabled=false;}
 });
 refresh.addEventListener('click',e=>{if(e.isTrusted)void load();});
 filter.addEventListener('change',e=>{if(e.isTrusted)render();});
 window.addEventListener('pagehide',()=>{disposed=true;if(timer!==null)clearTimeout(timer);rows=[];},{once:true});
 void load();
})();
