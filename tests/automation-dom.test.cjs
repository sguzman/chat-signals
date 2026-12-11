const test=require('node:test');
const assert=require('node:assert/strict');
const api=require('../src/automation-dom.js');
function suite(api,eq){
  // Deliberately minimal structural fixture, not a browser DOM implementation.
  let count=0;const check=(a,b,l)=>{eq(a,b,l);count++};
  const text=value=>({nodeType:3,nodeValue:value});
  function el(tag,attrs={},children=[]){
    const n={nodeType:1,tagName:tag,attrs,childNodes:children,isConnected:true,
      getAttribute(k){return this.attrs[k]??null},hasAttribute(k){return k in this.attrs},
      matches(s){return s.split(',').some(x=>{
        x=x.trim();const m=/^\[([^=\]]+)(?:="([^"]*)")?\]$/.exec(x);
        if(m)return m[1] in this.attrs&&(m[2]===undefined||this.attrs[m[1]]===m[2]);
        if(x==='.markdown')return this.attrs.class==='markdown';
        return this.tagName.toLowerCase()===x;
      })}};
    return n;
  }
  const body=(...children)=>el('DIV',{},children);
  const p=(...children)=>el('P',{},children);
  const style=()=>({display:'block',visibility:'visible'});
  const blocks=(...children)=>api.classifyBlocks(body(...children),style);
  check(blocks(p(text('[[CONTINUE]]')))[0].kind,'candidate','plain marker');
  check(blocks(p(text('[[WAITING: 10s]]')))[0].text,'[[WAITING: 10s]]','waiting');
  check(blocks(p(el('SPAN',{},[text('[[CONTINUE]]')])))[0].kind,'candidate','neutral span');
  check(blocks(p(el('STRONG',{},[text('[[CONTINUE]]')])))[0].kind,'other','bold not marker');
  check(blocks(el('BLOCKQUOTE',{},[p(text('[[CONTINUE]]'))]))[0].kind,'other','quote not marker');
  check(blocks(el('PRE',{},[text('[[CONTINUE]]')]))[0].kind,'other','code not marker');
  check(blocks(p(text('[[WAITING: 0s]]')))[0].kind,'candidate','malformed preserved for policy');
  check(blocks(p(text('ordinary prose')))[0].kind,'plain','prose not returned');
  check('text' in blocks(p(text('ordinary prose')))[0],false,'prose privacy');
  check(blocks(p(text('x'.repeat(200))))[0].kind,'other','long prose bounded');
  check(blocks(p(text('[[CONTINUE]]')),p(text('tail'))).length,2,'trailing block retained');
  check(blocks(p(text('[[CONTINUE]]')),el('DIV',{hidden:''}))[1].kind,'other','hidden trailing block veto');
  check(blocks(el('DIV',{'data-d-component':'box'},[p(text('[[MILESTONE]]')),p(text('[[CONTINUE]]'))])).length,2,'known wrapper');
  check(blocks(el('DIV',{},[p(text('[[CONTINUE]]'))]))[0].kind,'other','unknown wrapper');
  check(blocks(...Array.from({length:513},()=>p(text('x')))),null,'block cap');
  check(api.classifyBlocks(null,style),null,'unresolved body');
  check(api.pair(null,null).afterUser,false,'unresolved pair');
  check(api.composer(null).unique,false,'missing composer');
  check(api.composer({getElementById:()=>null}).stopVisible,true,'missing live evidence');
  const card=(filename='report.pdf',type='PDF',extra=false,overflow=true)=>el('DIV',{class:'flex'},[el('DIV',{class:overflow?'overflow-hidden':''},[el('SPAN',{class:'truncate',title:filename},[text(filename)]),el('SPAN',{},[el('SPAN',{},[text(type)])]),...(extra?[el('SPAN',{},[text('Extra prose')])]:[])])]);
  const trailing=blocks(p(text('[[CONTINUE]]')),card());
  check(trailing[1].kind,'attachment','observed card structure');
  check(Object.keys(trailing[1]).length,1,'no filename retained');
  check(blocks(card('report.docx','PDF'))[0].kind,'other','extension mismatch');
  check(blocks(card('report.pdf','PDF',true))[0].kind,'other','extra visible prose');
  check(blocks(card('report.pdf','PDF',false,false))[0].kind,'other','missing overflow evidence');
  check(blocks(el('DIV',{},[el('SPAN',{},[text('report.pdf')]),el('SPAN',{},[text('PDF')])]))[0].kind,'other','generic two labels rejected');
  return count;
}
test('bounded DOM adapter structural fixtures',()=>{assert.ok(suite(api,assert.equal)>=19);});
