/* User-initiated delegation to a native copy control. No reply text is read. */
(function copyModule(root){
 'use strict';
 const LIMIT=4096;
 const WRITING='[data-testid="writing-block-container"]';
 const CODE='button[data-testid="copy-code-button"],button[aria-label="Copy code"]';
 const COPY='button[data-testid="copy-button"],button[aria-label="Copy"],button[aria-label="Copy writing"]';
 const ASSISTANT='[data-message-author-role="assistant"],[data-turn="assistant"]';
 function choose(rects,viewport){
   if(!Array.isArray(rects)||rects.length>64||!Number.isFinite(viewport)||viewport<1)return -1;
   let best=-1,score=0,tied=false;
   for(let i=0;i<rects.length;i++){
     const r=rects[i];
     if(!Number.isFinite(r?.top)||!Number.isFinite(r?.bottom)||r.bottom-r.top<88)continue;
     const overlap=Math.max(0,Math.min(viewport,r.bottom)-Math.max(0,r.top));
     if(overlap<48)continue;
     if(overlap>score){best=i;score=overlap;tied=false;}
     else if(overlap===score)tied=true;
   }
   return tied?-1:best;
 }
 function available(node,win){
   if(!node?.isConnected||node.closest('[hidden],[aria-hidden="true"]'))return false;
   const style=win.getComputedStyle(node);
   return style.display!=='none'&&style.visibility!=='hidden'&&node.getClientRects().length>0;
 }
 function collect(main,win){
   const found=new Map();let visited=0;
   for(let n=main.firstElementChild;n;){
     if(++visited>LIMIT)return null;
     let skip=false;
     if(n.matches('pre,code,svg,script,style,[hidden],[aria-hidden="true"]'))skip=true;
     else if(n.matches(CODE)||n.matches(COPY)&&n.closest(WRITING)){
       if(n.closest(ASSISTANT)&&available(n,win)&&!n.disabled&&n.getAttribute('aria-disabled')!=='true'){
         let block=n.closest(WRITING);
         if(!block&&n.matches(CODE)){
           let a=n.parentElement;
           for(let depth=0;a&&a!==main&&depth<5;depth++,a=a.parentElement){
             if(a.matches(ASSISTANT)||a.matches('[data-testid^="conversation-turn-"]'))break;
             if(a.querySelector('pre')){block=a;break;}
           }
         }
         if(block&&available(block,win)){
           const entry=found.get(block)||[];entry.push(n);found.set(block,entry);
           if(found.size>64)return null;
         }
       }
     }
     if(!skip&&n.firstElementChild){n=n.firstElementChild;continue;}
     while(n!==main&&!n.nextElementSibling)n=n.parentElement;
     if(!n||n===main)break;
     n=n.nextElementSibling;
   }
   // If more than one possible copy control exists in a visible block, refuse it.
   return [...found].filter(([,buttons])=>buttons.length===1).map(([block,buttons])=>({block,button:buttons[0]}));
 }
 function copy(doc,win,main){
   if(doc.querySelector('.sm-sticky-copy-button'))return 'legacy';
   if(!main?.isConnected||doc.querySelector('main')!==main)return 'unavailable';
   const candidates=collect(main,win);if(!candidates?.length)return 'unavailable';
   const form=main.querySelector('form:has(#prompt-textarea),form:has([data-composer-markdown])');
   const bottom=form?Math.min(win.innerHeight,form.getBoundingClientRect().top):win.innerHeight;
   const i=choose(candidates.map(x=>x.block.getBoundingClientRect()),bottom);
   if(i<0)return 'ambiguous';
   const {block,button}=candidates[i];
   if(!main.contains(block)||!block.contains(button)||!available(button,win)||button.disabled||button.getAttribute('aria-disabled')==='true')return 'unavailable';
   button.click();return 'requested';
 }
 root.ChatSignalsQoLCopy=Object.freeze({choose,copy});
 if(typeof module==='object'&&module.exports)module.exports=root.ChatSignalsQoLCopy;
})(globalThis);
