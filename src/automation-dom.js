/* Conservative current-reply and composer adapter. No send effects or transcript persistence. */
(function domModule(root){
  'use strict';
  const USER_SHELL='[data-content-search-unit-key$=":user"]';
  const ASSISTANT_SHELL='[data-content-search-unit-key$=":assistant"]';
  const USER='[data-message-author-role="user"],[data-turn="user"],[data-conversation-role="user"],'+USER_SHELL;
  const ASSISTANT='[data-message-author-role="assistant"],[data-turn="assistant"],[data-conversation-role="assistant"],[data-chatgpt-agent-turn-start],'+ASSISTANT_SHELL;
  const TURN='[data-testid^="conversation-turn"],[data-turn-key]';
  const BODY='[data-response-body]';
  const RENDER='[data-dil-response],.markdown';
  const EDITOR='#prompt-textarea[contenteditable="true"],[data-testid="prompt-textarea"][contenteditable="true"],[contenteditable="true"][data-composer-markdown]';
  const SEND='button[data-testid="send-button"],button[data-testid="composer-submit-button"],button[aria-label="Send prompt" i],button[aria-label="Send message" i],button[aria-label="Send" i]';
  const ATTACH='[data-testid*="attachment-preview"],[data-testid*="attachment-chip"],[data-testid*="file-preview"],[data-testid*="upload-progress"],[data-composer-attachment],[aria-busy="true"]';
  const LEGACY='chatgpt-auto-continue-v1';
  const emptyPair=()=>Object.freeze({user:null,assistant:null,afterUser:false,body:null});
  const visible=el=>!!(el?.isConnected&&el.getClientRects().length);
  function follows(a,b){
    if(!a||!b||a===b||a.contains(b)||b.contains(a))return false;
    const pos=a.compareDocumentPosition(b);
    return Boolean(pos&4)&&!(pos&1);
  }
  function boundedReverse(main,limit=1536){
    // Reverse preorder from the tail. Skip known role subtrees once
    // encountered; never scan every message or read a message's text.
    let node=main,steps=0;
    const spend=()=>++steps<=limit;
    function descend(n){
      while(n?.lastElementChild){
        if(!spend())return null;
        n=n.lastElementChild;
      }
      return n;
    }
    node=descend(node);
    const found={user:null,assistant:null};
    while(node&&node!==main&&spend()){
      const user=node.closest(USER),assistant=node.closest(ASSISTANT);
      if(user&&assistant)return null;
      const role=user||assistant;
      if(role&&main.contains(role)){
        const key=user?'user':'assistant';
        if(!found[key])found[key]=role;
        node=role;
        if(found.user&&found.assistant)return found;
      }
      if(node.previousElementSibling)node=descend(node.previousElementSibling);
      else node=node.parentElement;
    }
    return node===main?found:null;
  }
  function directId(role,kind){
    const actual=role?.closest(`[data-message-author-role="${kind}"]`)||role;
    if(!actual)return null;
    const valid=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,200}$/.test(x);
    // Prefer the explicit role-qualified shell identity when both shell
    // and inner legacy markers are present, so they name the same turn.
    const shell=actual.closest(kind==='user'?USER_SHELL:ASSISTANT_SHELL);
    const shellKey=shell?.getAttribute('data-content-search-unit-key');
    if(typeof shellKey==='string'&&/^[A-Za-z0-9_.:-]{1,240}$/.test(shellKey)&&shellKey.endsWith(':'+kind)&&shellKey.length>kind.length+1)
      return kind+':shell:'+shellKey;
    const raw=actual.getAttribute('data-message-id');
    if(valid(raw))return kind+':'+raw;
    // Modern shell turns expose an explicit opaque turn key rather than
    // a message ID. Qualify it by role; never use positional test IDs.
    const wrapper=actual.closest('[data-turn-key]');
    const key=wrapper?.getAttribute('data-turn-key');
    if(!valid(key)||!actual.matches(kind==='user'?USER:ASSISTANT))return null;
    return kind+':turn:'+key;
  }
  // Only the already-inspected first-turn role nodes are described.
  // Equality labels are local to one snapshot, not hashes or identifiers.
  // No text, HTML, URLs, classes, arbitrary attributes or values escape.
  function diagnosticStructure(entries,witness){
    const groups={raw:new Map(),shell:new Map(),turn:new Map(),turnKey:new Map(),resolved:new Map()};
    const group=(map,value)=>{
      if(value==null)return 0;
      if(!map.has(value))map.set(value,map.size+1);
      return map.get(value);
    };
    const attr=(node,name)=>node?.hasAttribute(name)?node.getAttribute(name):null;
    const tag=node=>['article','div','section','span','main'].includes(node?.localName)?node.localName:'other';
    return {overflow:false,roles:entries.map(({node,id,turn,explicit},i)=>{
      const raw=attr(node,'data-message-id'),shell=attr(node.closest(USER_SHELL),'data-content-search-unit-key'),turnKey=attr(turn,'data-turn-key');
      const actual=node.closest('[data-message-author-role="user"]')||node;
      return {index:i,tag:tag(node),roleMask:(node.matches('[data-message-author-role="user"]')?1:0)|
        (node.matches('[data-turn="user"]')?2:0)|(node.matches('[data-conversation-role="user"]')?4:0)|(node.matches(USER_SHELL)?8:0),
        parents:entries.map((x,j)=>x.node!==node&&x.node.contains(node)?j:-1).filter(j=>j>=0),
        turn:group(groups.turn,turn),turnKey:group(groups.turnKey,turnKey),turnKeyValid:typeof turnKey==='string'&&/^[A-Za-z0-9_-]{1,200}$/.test(turnKey),
        raw:group(groups.raw,raw),actualRaw:group(groups.raw,attr(actual,'data-message-id')),
        rawValid:typeof raw==='string'&&/^[A-Za-z0-9_-]{1,200}$/.test(raw),
        shell:group(groups.shell,shell),shellValid:typeof shell==='string'&&/^[A-Za-z0-9_.:-]{1,240}$/.test(shell)&&shell.endsWith(':user')&&shell.length>5,
        resolved:group(groups.resolved,id),matchesWitness:Boolean(id&&id===witness),namespace:id==null?'none':id.startsWith('user:shell:')?'shell':id.startsWith('user:turn:')?'turn':'message',
        explicit:Boolean(explicit),visible:visible(node)};
    })};
  }
  function firstUserEvidence(main,report=null,witness=null){
    let structure=null;
    const result=(kind,id=null,detail=null)=>{
      if(typeof report==='function')try{report({kind,detail,structure});}catch{/* diagnosis never affects proof */}
      return Object.freeze({kind,id,detail});
    };
    if(!main?.isConnected)return result('missing');
    const nodes=[...main.querySelectorAll(USER)];
    if(!nodes.length)return result('missing');
    if(nodes.length>16){structure={overflow:true};return result('ambiguous',null,'role-budget');}
    const entries=nodes.map(node=>({node,id:directId(node,'user'),
      turn:node.closest('[data-turn-key]'),
      explicit:node.hasAttribute('data-message-id')||!!node.closest(USER_SHELL)}));
    if(typeof report==='function')try{structure=diagnosticStructure(entries,witness);}catch{/* no raw exception */}
    // A shell key and a message ID are different identifier namespaces.
    // On one containment chain in one explicit turn, one of each may
    // describe the same role. Verify both namespaces independently.
    // The deepest role is also the role selected by the live tail walk;
    // the bridge still requires exact equality with that live witness.
    const wrapper=entries[0].turn;
    // A role-only landmark can be outside the identified message shell,
    // yet within the same explicit turn. It contributes no independent
    // message ID. Accept only this narrow two-role shape, with a single
    // valid shell matching the current tail witness, and no raw IDs.
    // Do not infer identity from a shared wrapper alone.
    if(wrapper&&entries.length===2&&entries[1].turn===wrapper){
      const [landmark,shell]=entries;
      const key=wrapper.getAttribute('data-turn-key');
      const weak=landmark.node,strong=shell.node;
      const shellKey=strong.getAttribute('data-content-search-unit-key');
      if(/^[A-Za-z0-9_-]{1,200}$/.test(key||'')&&
        weak.matches('[data-conversation-role="user"]')&&!weak.matches('[data-message-author-role="user"],[data-turn="user"],'+USER_SHELL)&&
        !landmark.explicit&&!weak.hasAttribute('data-message-id')&&
        strong.matches(USER_SHELL)&&!strong.matches('[data-message-author-role="user"],[data-turn="user"],[data-conversation-role="user"]')&&
        !strong.hasAttribute('data-message-id')&&
        /^[A-Za-z0-9_.:-]{1,240}$/.test(shellKey||'')&&shellKey.endsWith(':user')&&shellKey.length>5&&
        visible(weak)&&visible(strong)&&follows(weak,strong)&&
        landmark.id==='user:turn:'+key&&shell.id==='user:shell:'+shellKey&&
        witness===shell.id)return result('unique',shell.id);
    }
    if(wrapper&&entries.every(x=>x.turn===wrapper)&&entries.every(x=>entries.every(y=>
      x===y||x.node.contains(y.node)||y.node.contains(x.node)))){
      const raw=new Set(),shells=new Set();
      let malformed=false;
      for(const {node} of entries){
        if(node.hasAttribute('data-message-id')){
          const value=node.getAttribute('data-message-id');
          if(!/^[A-Za-z0-9_-]{1,200}$/.test(value||''))malformed=true;
          else raw.add(value);
        }
        const shell=node.closest(USER_SHELL);
        if(shell){
          const value=shell.getAttribute('data-content-search-unit-key');
          if(!/^[A-Za-z0-9_.:-]{1,240}$/.test(value||'')||!value.endsWith(':user')||value.length<=5)malformed=true;
          else shells.add(value);
        }
      }
      // Do not let directId's shell precedence conceal a conflicting
      // explicit ID on another nested role.
      if(malformed)return result('unresolved');
      if(shells.size>1||(shells.size&&raw.size>1))return result('ambiguous',null,'explicit-conflict');
      if(raw.size===1&&shells.size===1){
        const deepest=entries.find(x=>entries.every(y=>x===y||y.node.contains(x.node)));
        const aliases=new Set(['user:'+ [...raw][0],'user:shell:'+ [...shells][0]]);
        const weak='user:turn:'+wrapper.getAttribute('data-turn-key');
        if(deepest&&aliases.has(deepest.id)&&entries.every(x=>aliases.has(x.id)||x.id===weak))
          return result('unique',deepest.id);
      }
    }
    // A single logical turn can contain several nested role wrappers.
    // Only replace a weak turn-key fallback with an unambiguous explicit
    // descendant identity on a single containment chain in the SAME turn.
    // Never collapse sibling branches, different turn containers or
    // conflicting explicit identities into one.
    const ids=new Set();
    for(const entry of entries){
      const {node,turn,explicit}=entry;
      let id=entry.id;
      if(turn&&!explicit){
        const nested=entries.filter(other=>other!==entry&&node.contains(other.node));
        if(nested.length){
          const chain=nested.every(x=>x.turn===turn)&&nested.every(x=>nested.every(y=>
            x===y||x.node.contains(y.node)||y.node.contains(x.node)));
          if(chain){
            const strong=nested.filter(x=>x.explicit);
            if(strong.some(x=>!x.id))return result('unresolved');
            const candidates=new Set(strong.map(x=>x.id));
            if(candidates.size>1)return result('ambiguous',null,'explicit-conflict');
            if(candidates.size===1)id=[...candidates][0];
          }
        }
      }
      if(!id)return result('unresolved');
      ids.add(id);
    }
    if(ids.size===1)return result('unique',[...ids][0]);
    const turns=new Set(entries.map(x=>x.turn));
    return result('ambiguous',null,turns.size===1&&!turns.has(null)?'same-turn-conflict':'separate-turns');
  }
  function firstUser(main){return firstUserEvidence(main).id;}
  function one(items){return items.length===1?items[0]:null;}
  function mainScope(doc){
    // Choose the unique conversation landmark rather than the first main.
    // Before turns exist, use the unique live composer landmark.
    const mains=[...doc.querySelectorAll('main')];
    if(mains.length>8)return null;
    const roleMains=mains.filter(m=>{
      const role=m.querySelector(USER+','+ASSISTANT);
      return role&&role.closest('main')===m;
    });
    if(roleMains.length>1)return null;
    if(roleMains.length===1)return roleMains[0];
    const editorMains=mains.filter(m=>[...m.querySelectorAll(EDITOR)].some(e=>e.closest('main')===m&&visible(e)&&e.isContentEditable&&e.closest('form')));
    if(editorMains.length>1)return null;
    return editorMains[0]||one(mains);
  }
  function boundedMatches(scope,selector,cap=2048){
    if(!scope)return null;
    const queue=[scope],found=[];
    let visited=0;
    while(queue.length){
      if(++visited>cap)return null;
      const node=queue.pop();
      if(node.matches(selector)){found.push(node);if(found.length>1)return found;}
      if(node.childElementCount>cap-visited-queue.length)return null;
      for(let i=node.children.length-1;i>=0;i--)queue.push(node.children[i]);
    }
    return found;
  }
  function bodyFor(user,assistant){
    if(!follows(user,assistant))return null;
    const wrapper=assistant.closest(TURN)||assistant.closest('article')||assistant;
    const modern=boundedMatches(wrapper,BODY);
    if(!modern||modern.length>1)return null;
    const scope=modern.length?modern[0]:assistant;
    if(!follows(user,scope)||scope.closest(TURN)!==assistant.closest(TURN))return null;
    if(!scope.contains(assistant)&&!assistant.contains(scope)&&!follows(assistant,scope))return null;
    // Prefer one explicit renderer root. Reject ambiguous multi-renderer
    // output rather than assuming which section contains the final answer.
    if(scope.matches(RENDER))return scope.shadowRoot||scope;
    const renders=boundedMatches(scope,RENDER);
    if(!renders||renders.length!==1)return null;
    const render=renders[0];
    return render.shadowRoot||render;
  }
  function pair(main,observerAssistant){
    if(!main?.isConnected)return emptyPair();
    const roles=boundedReverse(main);
    if(!roles)return emptyPair();
    const user=directId(roles.user,'user'),assistant=directId(roles.assistant,'assistant');
    const afterUser=Boolean(user&&assistant&&follows(roles.user,roles.assistant));
    // A body must belong to the exact latest assistant observed by Signals.
    // Return identities even when the body cannot yet be resolved.
    const owned=observerAssistant&&roles.assistant&&
      (observerAssistant===roles.assistant||observerAssistant.contains(roles.assistant));
    return Object.freeze({user,assistant,afterUser,body:afterUser&&owned?bodyFor(roles.user,roles.assistant):null});
  }
  function classifyBlocks(body,styleOf){
    if(!body?.isConnected||typeof styleOf!=='function')return null;
    const rendered=body.host||body;
    const css=styleOf(rendered);
    if(rendered.matches?.('[hidden],[aria-hidden="true"]')||css.display==='none'||css.visibility!=='visible')return null;
    const blocks=[];
    const neutral='SPAN';
    const forbidden='[hidden],[aria-hidden="true"],[role],[contenteditable],a,code,pre,blockquote,strong,b,em,i,s,del,mark';
    let budget=2048;
    function markerText(el){
      let value='',remaining=80;
      if(el.childNodes.length>128||el.matches(forbidden)||el.shadowRoot)return null;
      const stack=[...el.childNodes].reverse();
      while(stack.length){
        if(--budget<0)return null;
        const n=stack.pop();
        if(n.nodeType===8)continue;
        if(n.nodeType===3){
          const t=n.nodeValue||'';
          if(t.length>remaining)return null;
          remaining-=t.length;value+=t;continue;
        }
        if(n.nodeType!==1||n.tagName!==neutral||n.matches(forbidden)||n.shadowRoot||
          (n.hasAttribute('data-d-component')&&n.getAttribute('data-d-component')!=='text'))return null;
        const css=styleOf(n);
        if(css.display==='none'||css.visibility!=='visible')return null;
        if(n.childNodes.length>128-stack.length)return null;
        for(let i=n.childNodes.length-1;i>=0;i--)stack.push(n.childNodes[i]);
      }
      return value.trim();
    }
    // A narrow file-card shape: nested DIV/SPAN wrappers, two visible
    // text leaves, truncated titled filename, and matching allowlisted type.
    // Never return the filename or its title; other shapes remain opaque.
    function attachmentCard(el){
      if(el.tagName!=='DIV'||el.matches(forbidden)||el.shadowRoot||!(el.getAttribute('class')||'').split(/\s+/).includes('flex'))return false;
      const leaves=[];let overflow=false,visited=0;
      const stack=[[el,0]];
      while(stack.length){
        if(++visited>48||--budget<0)return false;
        const [n,depth]=stack.pop();
        if(depth>9)return false;
        if(n.nodeType===8)continue;
        if(n.nodeType===3){if((n.nodeValue||'').trim())return false;continue;}
        if(n.nodeType!==1||!['DIV','SPAN'].includes(n.tagName)||n.shadowRoot)return false;
        const css=styleOf(n);
        if(n.matches('[hidden],[aria-hidden="true"]')||css.display==='none'||css.visibility!=='visible')continue;
        if(n.matches(forbidden))return false;
        const classes=(n.getAttribute('class')||'').split(/\s+/);
        if(classes.includes('overflow-hidden'))overflow=true;
        if(n.childNodes.length===1&&n.childNodes[0].nodeType===3){
          if(n.tagName!=='SPAN'||leaves.length>=2)return false;
          const value=(n.childNodes[0].nodeValue||'').trim();
          if(!value||value.length>256||/[\r\n]/.test(value))return false;
          leaves.push({value,title:n.getAttribute('title'),truncated:classes.includes('truncate')});continue;
        }
        if(n.childNodes.length>48-stack.length)return false;
        for(let i=n.childNodes.length-1;i>=0;i--)stack.push([n.childNodes[i],depth+1]);
      }
      if(!overflow||leaves.length!==2)return false;
      const [name,type]=leaves;
      const types={PDF:'pdf',CSV:'csv',TXT:'txt',DOCX:'docx',XLSX:'xlsx',PPTX:'pptx',ZIP:'zip'};
      if(!Object.prototype.hasOwnProperty.call(types,type.value)||!name.truncated||typeof name.title!=='string'||name.title.length>256)return false;
      const ext=types[type.value];
      return name.title.toLowerCase().endsWith('.'+ext)&&
        (name.value===name.title||(/(?:…|\.\.\.)$/.test(name.value)&&name.title.startsWith(name.value.replace(/(?:…|\.\.\.)$/,''))));
    }
    // One explicit root, direct blocks only. Known neutral wrappers may
    // contain block children; unsupported structures remain opaque.
    function visit(container,depth){
      if(depth>6||container.childNodes.length>512||blocks.length>512)return false;
      for(const n of container.childNodes){
        if(--budget<0||blocks.length>=512)return false;
        if(n.nodeType===8)continue;
        if(n.nodeType===3){
          const t=n.nodeValue||'';
          if(t.length>80||t.trim())blocks.push({kind:'other'});
          continue;
        }
        if(n.nodeType!==1){blocks.push({kind:'other'});continue;}
        const css=styleOf(n);
        if(n.matches('[hidden],[aria-hidden="true"]')||css.display==='none'||css.visibility!=='visible'){
          // Hidden or unknown trailing output must not certify a send.
          blocks.push({kind:'other'});continue;
        }
        const component=n.getAttribute('data-d-component');
        const isParagraph=n.tagName==='P'||(n.tagName==='DIV'&&component==='text');
        if(isParagraph){
          const value=markerText(n);
          if(value!==null&&value.startsWith('[['))blocks.push({kind:'candidate',text:value});
          else if(value===null)blocks.push({kind:'other'});
          else blocks.push({kind:'plain'});
        }else if(n.tagName==='DIV'&&attachmentCard(n)){
          blocks.push({kind:'attachment'});
        }else if(n.tagName==='DIV'&&!n.matches(forbidden)&&!n.shadowRoot&&
          (n.matches('[data-dil-response],.markdown')||component==='box'||component==='column')){
          if(!visit(n,depth+1))return false;
        }else{
          // Quotes, lists, cards, code and unknown widgets remain opaque.
          blocks.push({kind:'other'});
        }
      }
      return true;
    }
    return visit(body,0)&&budget>=0?Object.freeze(blocks.map(Object.freeze)):null;
  }
  function composer(doc,{stopVisible,manualInterference,expectedEditor=null}={}){
    const rejected=()=>Object.freeze({unique:false,empty:false,attachmentFree:false,manualInterference:true,
      stopVisible:true,legacyHUD:!!doc?.getElementById(LEGACY),sameEditor:false,exactText:false,enabledSend:false,editor:null,send:null});
    if(!doc||typeof stopVisible!=='boolean'||typeof manualInterference!=='boolean')return rejected();
    const main=mainScope(doc);
    if(!main)return rejected();
    const editors=[...doc.querySelectorAll(EDITOR)].filter(e=>visible(e)&&e.isContentEditable&&e.closest('form'));
    const editor=one(editors);
    if(!editor||editor.closest('main')!==main)return rejected();
    const form=editor.closest('form');
    const controls=[...form.querySelectorAll(SEND)].filter(visible);
    const send=one(controls);
    const enabledSend=Boolean(send&&!send.disabled&&send.getAttribute('aria-disabled')!=='true');
    const files=[...form.querySelectorAll('input[type="file"]')];
    const attachmentFree=!form.querySelector(ATTACH)&&files.length<=8&&files.every(e=>!e.files?.length);
    // Read only the current small composer. Reject images, non-editable
    // children, arbitrary rich content, and oversized text without copying.
    let value='',safe=true,visited=0;
    const stack=editor.childNodes.length<=32?[...editor.childNodes].reverse():null;
    if(!stack)safe=false;
    while(safe&&stack.length){
      if(++visited>32){safe=false;break;}
      const n=stack.pop();
      if(n.nodeType===3){
        const t=n.nodeValue||'';
        if(t.length+value.length>32){safe=false;break;}
        value+=t;
      }else if(n.nodeType===1&&['P','DIV','BR'].includes(n.tagName)&&
        !n.matches('[contenteditable="false"],[data-type],[role]')&&!n.shadowRoot&&n.childNodes.length<=32-stack.length){
        for(let i=n.childNodes.length-1;i>=0;i--)stack.push(n.childNodes[i]);
      }else{safe=false;break;}
    }
    return Object.freeze({unique:controls.length<=1,empty:safe&&value===''&&!enabledSend,
      attachmentFree,manualInterference,stopVisible,legacyHUD:!!doc.getElementById(LEGACY),
      sameEditor:editor===expectedEditor,exactText:safe&&value==='continue'&&editor.childElementCount<=1,
      enabledSend,editor,send});
  }
  // Read only the already identified composer's native reasoning setting.
  // This is advisory, not a permission to interact with the site.
  function reasoningSelection(doc){
    if(!doc)return null;
    const main=mainScope(doc);
    if(!main)return null;
    const editors=[...doc.querySelectorAll(EDITOR)].filter(e=>visible(e)&&e.isContentEditable&&e.closest('form'));
    const editor=one(editors);
    if(!editor||editor.closest('main')!==main)return null;
    const form=editor.closest('form');
    const controls=[...form.querySelectorAll('button[data-composer-navigation-target="reasoning"][data-selected-reasoning-effort][aria-haspopup="menu"]')].filter(visible);
    const control=one(controls);
    if(!control||control.disabled||control.getAttribute('aria-disabled')==='true')return null;
    const selected=control.getAttribute('data-selected-reasoning-effort');
    return selected==='medium'?'MEDIUM':selected==='high'?'HIGH':null;
  }
  root.ChatSignalsAutomationDOM=Object.freeze({pair,firstUser,firstUserEvidence,classifyBlocks,composer,mainScope,reasoningSelection});
  if(typeof module==='object'&&module.exports)module.exports=root.ChatSignalsAutomationDOM;
})(globalThis);
