/* Read-only dashboard projection. No authority to send or resume. */
(function modelModule(root){
 'use strict';
 const states=Object.freeze({idle:'Idle',acquiring:'Acquiring lock',armed:'Armed',active:'Running',settling:'Verifying',delay:'Continuing',waiting:'Waiting',inserting:'Preparing draft',ready:'Ready — manual send',stopped:'Stopped',unknown:'Unknown'});
 const reasons=Object.freeze({stopped:'Manually stopped',ALL_DONE:'Complete',QA_REQUIRED:'QA required',INPUT_REQUIRED:'Input required',BLOCKED:'Blocked',CONTEXT_LIMIT:'Context handoff',budget:'Budget reached',limit:'Limit reported',failed:'Failed',interrupted:'Interrupted',invalid:'Uncertain state',disposed:'Disposed','lease-unavailable':'Lock unavailable','lease-lost':'Lock lost','identity-changed':'Conversation changed','manual-interference':'Manual interaction',expired:'Expired','composer-unsafe':'Composer changed','send-uncertain':'Submission uncertain'});
 const has=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
 const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
 function rows(value){
   if(!Array.isArray(value)||value.length>256)return null;
   const out=[],seen=new Set();
   for(const r of value){
     if(!r||!int(r.tabId,0,Number.MAX_SAFE_INTEGER)||seen.has(r.tabId)||!/^[a-f0-9]{16}$/.test(r.key||'')||
       typeof r.fresh!=='boolean'||typeof r.lease!=='boolean'||!has(states,r.phase))return null;
     if(!r.fresh&&(r.phase!=='unknown'||r.lease||r.count!==null||r.max!==null||r.dueAt!==null||r.reason!==null))return null;
     if(r.fresh&&(!int(r.max,0,100)||!int(r.count,0,r.max)||r.phase==='unknown'||r.lease!==['armed','active','settling','delay','waiting','inserting','ready'].includes(r.phase)))return null;
     if(r.reason!==null&&!has(reasons,r.reason))return null;
     if(r.dueAt!==null&&(!int(r.dueAt,0,Number.MAX_SAFE_INTEGER)||!['delay','waiting','inserting'].includes(r.phase)))return null;
     seen.add(r.tabId);
     out.push(Object.freeze({tabId:r.tabId,key:r.key,hex:/^#[a-f0-9]{6}$/i.test(r.hex||'')?r.hex:null,phase:r.phase,fresh:r.fresh,lease:r.lease,count:r.count,max:r.max,dueAt:r.dueAt,reason:r.reason}));
   }
   return Object.freeze(out);
 }
 function snapshotRows(list,asOf,now){
   if(!Number.isSafeInteger(asOf)||!Number.isSafeInteger(now)||now<asOf||now-asOf>=30000)return null;
   return list;
 }
 function group(r){return !r.fresh?'unknown':r.phase==='waiting'?'waiting':r.lease||r.phase==='acquiring'?'running':r.phase==='stopped'?'stopped':'idle';}
 function totals(list){const result={running:0,waiting:0,stopped:0,unknown:0,idle:0};for(const r of list)result[group(r)]++;return result;}
 function filter(list,mode){return list.filter(r=>mode==='all'||mode==='live'&&['running','waiting'].includes(group(r))||mode===group(r));}
 function countdown(r,now){if(!r.fresh||r.dueAt===null||!Number.isSafeInteger(now))return '';const s=Math.max(0,Math.ceil((r.dueAt-now)/1000));if(s===0)return 'Due — refresh';const pad=n=>String(n).padStart(2,'0');return s>=3600?Math.floor(s/3600)+':'+pad(Math.floor(s/60)%60)+':'+pad(s%60):Math.floor(s/60)+':'+pad(s%60);}
 const api=Object.freeze({rows,snapshotRows,group,totals,filter,countdown,states,reasons});
 root.ChatSignalsDashboardModel=api;
 if(typeof module==='object'&&module.exports)module.exports=api;
})(globalThis);
