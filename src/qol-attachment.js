/* Explicit clipboard text attachment. Never submit or retry an upload effect. */
(function attachmentModule(root){
 'use strict';
 const MAX_BYTES=1024*1024;
 function accepts(value){
   if(typeof value!=='string')return false;
   const allowed=value.trim().toLowerCase();
   return !allowed||allowed.split(',').map(x=>x.trim()).some(x=>['.txt','text/plain','text/*','*/*'].includes(x));
 }
 function target(doc,win,main,editor){
   if(doc.getElementById('sm-force-text-attach')||!main?.isConnected||!editor?.isConnected||!main.contains(editor))return null;
   const form=editor.closest('form');if(!form||!main.contains(form))return null;
   const inputs=form.querySelectorAll('input[type="file"]');
   if(inputs.length!==1)return null;
   const input=inputs[0];
   if(!input.isConnected||input.disabled||input.getAttribute('aria-disabled')==='true'||!accepts(input.accept)||input.files?.length!==0)return null;
   return input;
 }
 async function attach({doc,win,readContext}){
   if(doc.getElementById('sm-force-text-attach'))return 'legacy';
   const first=readContext();if(!first)return 'unavailable';
   const input=target(doc,win,first.main,first.editor);
   if(!input)return 'unavailable';
   let value=null;
   try{
     // readText invoked in the original trusted HUD click before awaiting.
     if(typeof win.navigator.clipboard?.readText!=='function')return 'clipboard';
     try{value=await win.navigator.clipboard.readText();}catch{return 'clipboard';}
     if(typeof value!=='string'||!value.length)return 'empty';
     if(value.length>MAX_BYTES||new win.TextEncoder().encode(value).byteLength>MAX_BYTES)return 'too-large';
     const now=readContext();
     if(!now||now.route!==first.route||now.document!==first.document||now.revision!==first.revision||
       now.main!==first.main||now.editor!==first.editor||target(doc,win,now.main,now.editor)!==input)return 'changed';
     // Exactly one input, one FileList assignment and one change event.
     // If an effect throws, delivery is uncertain; never try another path.
     try{
       const file=new win.File([value],'clipboard-'+win.crypto.randomUUID()+'.txt',{type:'text/plain'});
       value=null;
       const transfer=new win.DataTransfer();transfer.items.add(file);
       input.files=transfer.files;
       input.dispatchEvent(new win.Event('change',{bubbles:true,composed:true}));
       return 'requested';
     }catch{return 'uncertain';}
   }finally{value=null;}
 }
 root.ChatSignalsQoLAttachment=Object.freeze({MAX_BYTES,accepts,attach});
 if(typeof module==='object'&&module.exports)module.exports=root.ChatSignalsQoLAttachment;
})(globalThis);
