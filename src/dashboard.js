/* Extension-owned popup. Explicit refresh; no hidden polling or network. */
(function(){
 'use strict';
 const model=globalThis.ChatSignalsDashboardModel;
 const byId=id=>document.getElementById(id);
 const status=byId('status'),refresh=byId('refresh'),pause=byId('pause'),filter=byId('filter'),list=byId('agents');
 let rows=[],asOf=0,valid=false,busy=false,timer=null,disposed=false;
 function add(parent,tag,cls,text){const node=document.createElement(tag);if(cls)node.className=cls;if(text!==undefined)node.textContent=text;parent.append(node);return node;}
 function render(){
   const counts=model.totals(rows);
   for(const k of ['running','waiting','stopped','unknown'])byId(k).textContent=valid?String(counts[k]):'—';
   pause.disabled=!valid||busy||rows.length===0;
   list.replaceChildren();
   if(!valid)return;
   for(const r of model.filter(rows,filter.value)){
     const li=add(list,'li','agent'),head=add(li,'div','agent-head'),identity=add(head,'div','identity');
     const swatch=add(identity,'span','swatch');if(r.hex)swatch.style.backgroundColor=r.hex;
     add(identity,'span',null,'Conversation '+r.key.slice(0,8));
     add(head,'span','state',model.states[r.phase]);
     if(r.fresh&&r.max>0){const p=add(li,'progress');p.max=r.max;p.value=r.count;p.setAttribute('aria-label','Automatic sends used');}
     const meta=add(li,'div','agent-meta');
     add(meta,'span',null,r.fresh&&r.max>0?r.count+' / '+r.max+' sends':r.fresh?'Not running':'Stale report');
     add(meta,'span',null,model.countdown(r,Date.now())||(r.reason?model.reasons[r.reason]:''));
     const focus=add(li,'button','focus','Focus conversation');focus.type='button';
     focus.setAttribute('aria-label','Focus conversation '+r.key.slice(0,8)+' in tab '+r.tabId);
     focus.addEventListener('click',async e=>{
       if(!e.isTrusted||disposed||!valid||busy||focus.disabled||Date.now()-asOf>=30000)return;
       focus.disabled=true;
       try{
         const reply=await new Promise((resolve,reject)=>chrome.runtime.sendMessage(
           {type:'chat-signals-dashboard-focus/v1',tabId:r.tabId,key:r.key},
           x=>chrome.runtime.lastError?reject(Error('unavailable')):resolve(x)));
         if(!disposed&&valid)status.textContent=reply?.ok===true?'Focus requested.':'Conversation changed or unavailable. Refresh before retrying.';
       }catch{if(!disposed&&valid)status.textContent='Focus unavailable. Refresh before retrying.';}
       finally{if(!disposed)focus.disabled=false;}
     });
   }
   status.textContent=rows.length?rows.length+' registered · '+new Date(asOf).toLocaleTimeString()+(list.childElementCount?'':' · No matching conversations'):'No registered conversations yet.';
 }
 function expire(){
   if(disposed)return;
   valid=false;rows=[];render();status.textContent='Snapshot expired. Refresh to check current state.';
 }
 async function load(){
   if(busy||disposed)return;busy=true;refresh.disabled=true;
   if(timer!==null){clearTimeout(timer);timer=null;}
   valid=false;rows=[];render();status.textContent='Checking registered tabs…';
   try{
     const response=await new Promise((resolve,reject)=>{chrome.runtime.sendMessage({type:'chat-signals-dashboard-list/v1'},r=>chrome.runtime.lastError?reject(Error('unavailable')):resolve(r));});
     if(disposed)return;
     const next=response?.ok===true?model.rows(response.rows):null;
     if(!next||!Number.isSafeInteger(response.asOf)||response.asOf>Date.now()||Date.now()-response.asOf>30000)throw Error('invalid snapshot');
     rows=next;asOf=response.asOf;valid=true;render();
     timer=setTimeout(expire,Math.max(0,30000-(Date.now()-asOf)));
   }catch{if(!disposed){valid=false;rows=[];render();status.textContent='Dashboard unavailable. Refresh to try again.';}}
   finally{busy=false;if(!disposed){refresh.disabled=false;pause.disabled=!valid||rows.length===0;}}
 }
 pause.addEventListener('click',async e=>{
   if(!e.isTrusted||disposed||busy||pause.disabled||!valid)return;
   busy=true;pause.disabled=true;refresh.disabled=true;
   if(timer!==null){clearTimeout(timer);timer=null;}
   valid=false;rows=[];render();status.textContent='Pausing registered automation…';
   try{
     const r=await new Promise((resolve,reject)=>chrome.runtime.sendMessage({type:'chat-signals-dashboard-pause/v1'},x=>chrome.runtime.lastError?reject(Error('unavailable')):resolve(x)));
     if(disposed)return;
     if(r?.ok!==true||![r.confirmed,r.unconfirmed,r.changed].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=256))throw Error('unavailable');
     status.textContent=r.confirmed+' confirmed inactive · '+r.unconfirmed+' unconfirmed · '+r.changed+' changed/closed. Refresh to verify. Current responses may finish.';
   }catch{if(!disposed)status.textContent='Pause acknowledgement unavailable. Check individual tabs; refresh before retrying.';}
   finally{busy=false;if(!disposed)refresh.disabled=false;}
 });
 refresh.addEventListener('click',e=>{if(e.isTrusted)void load();});
 filter.addEventListener('change',e=>{if(e.isTrusted)render();});
 window.addEventListener('pagehide',()=>{disposed=true;if(timer!==null)clearTimeout(timer);rows=[];},{once:true});
 void load();
})();
