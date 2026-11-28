/* Bounded, user-initiated navigation of mounted turns; never read reply text. */
(function jumpModule(root){
 'use strict';
 const TURN='[data-testid^="conversation-turn-"],[data-turn-key]';
 const ROLE='[data-message-author-role="user"],[data-message-author-role="assistant"],[data-turn="user"],[data-turn="assistant"]';
 const LIMIT=4096;
 function choose(rects,edge,direction){
   if(!Array.isArray(rects)||!Number.isFinite(edge)||!['up','down'].includes(direction))return -1;
   let target=-1;
   for(let i=0;i<rects.length;i++){
     const r=rects[i];if(!Number.isFinite(r?.top)||!Number.isFinite(r?.bottom)||r.bottom<=r.top)continue;
     if(direction==='up'&&r.top<edge-12){if(target<0||r.top>rects[target].top)target=i;}
     if(direction==='down'&&r.top>edge+12){if(target<0||r.top<rects[target].top)target=i;}
   }
   return target;
 }
 function siblingWalk(main){
   const nodes=[];let n=main.firstElementChild,steps=0;
   while(n){
     if(++steps>LIMIT)return null;
     const turn=n.matches(TURN);
     if(turn&&(!n.closest('[hidden],[aria-hidden="true"]'))&&(n.matches(ROLE)||n.querySelector(ROLE))&&n.getClientRects().length){
       nodes.push(n);if(nodes.length>256)return null;
     }
     if(!turn&&n.firstElementChild){n=n.firstElementChild;continue;}
     while(n!==main&&!n.nextElementSibling)n=n.parentElement;
     if(!n||n===main)break;
     n=n.nextElementSibling;
   }
   return nodes;
 }
 function jump(doc,win,direction){
   if(doc.querySelector('.sm-current-message-jump,.sm-next-message-jump'))return 'legacy';
   const main=doc.querySelector('main');if(!main)return 'unavailable';
   const nodes=siblingWalk(main);if(!nodes?.length)return 'unavailable';
   const rects=nodes.map(n=>n.getBoundingClientRect());
   const edge=Math.max(0,main.getBoundingClientRect().top)+16;
   const i=choose(rects,edge,direction);
   if(i<0)return 'boundary';
   if(!nodes[i].isConnected||!main.contains(nodes[i]))return 'unavailable';
   nodes[i].scrollIntoView({block:'start',inline:'nearest',behavior:'instant'});
   return 'moved';
 }
 root.ChatSignalsQoLJump=Object.freeze({choose,jump});
 if(typeof module==='object'&&module.exports)module.exports=root.ChatSignalsQoLJump;
})(globalThis);
