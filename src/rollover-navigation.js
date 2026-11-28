/* Explicit source-preserving navigation from a scoped site affordance. */
(function navigationModule(root){
 'use strict';
 // A site-provided link is a navigation affordance, not authority to send.
 // Never invent a conversation identifier or treat a landing page as a chat.
 function candidate(source,href,colors){
   if(!source||typeof href!=='string'||href.length>1024)return null;
   let u;try{u=new URL(href);}catch{return null;}
   if(u.origin!=='https://chatgpt.com'||u.username||u.password||u.search||u.hash)return null;
   if(source.kind==='chat'&&source.scope===null&&u.pathname==='/')return u.href;
   const m=/^\/g\/([a-zA-Z0-9_-]{6,128})(?:\/project)?\/?$/.exec(u.pathname);
   if(!m)return null;
   if(source.kind==='project'&&m[1].startsWith('g-p-')&&colors.hash('project:'+m[1])===source.scope)return u.href;
   if(source.kind==='gpt'&&m[1].startsWith('g-')&&!m[1].startsWith('g-p-')&&!u.pathname.includes('/project')&&colors.hash('gpt:'+m[1])===source.scope)return u.href;
   return null;
 }
 function find(doc,source,colors,styleOf){
   const links=doc.querySelectorAll('nav a[href][aria-label],aside a[href][aria-label],nav a[data-testid="new-chat-button"][href],aside a[data-testid="new-chat-button"][href]');
   if(links.length>128)return null;
   const eligible=[];
   for(const link of links){
     if(!link.isConnected||!link.getClientRects().length||link.closest('[hidden],[aria-hidden="true"],[data-message-author-role],.markdown,.prose,[contenteditable="true"]'))continue;
     const style=styleOf(link);
     if(style.visibility!=='visible'||style.display==='none')continue;
     const label=link.getAttribute('aria-label')?.trim().toLowerCase();
     if(label!=='new chat'&&label!=='new chat in project'&&label!=='start a new chat')continue;
     const url=candidate(source,link.href,colors);
     if(url)eligible.push(url);
   }
   return eligible.length===1?eligible[0]:null;
 }
 function create({open}){
   let attempted=false;
   function launch(url,{trusted,sourceCurrent,confirmed,verifiedLink}={}){
     if(attempted||trusted!==true||sourceCurrent!==true||confirmed!==true||verifiedLink!==true||typeof url!=='string')return false;
     attempted=true;
     // Use exactly one source-preserving navigation. A null WindowProxy
     // with noopener is not evidence of failure; never retry automatically.
     try{open(url,'_blank','noopener,noreferrer');return true;}catch{return false;}
   }
   return Object.freeze({launch,attempted:()=>attempted});
 }
 root.ChatSignalsRolloverNavigation=Object.freeze({candidate,find,create});
 if(typeof module==='object'&&module.exports)module.exports=root.ChatSignalsRolloverNavigation;
})(globalThis);
