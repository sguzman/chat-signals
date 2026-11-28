const test=require('node:test');
const assert=require('node:assert/strict');
const api=require('../src/automation-bridge.js');
const observer=require('../src/automation-observer.js');
function suite(api,observer,assert){
 const state=(phase,reason,epoch,changed,confidence='observed')=>({phase,reason,epoch,changed,confidence});
 // Keep this minimal adapter without a browser location: missing navigation
 // context must fail closed without breaking ordinary observation.
 const doc={getElementById:()=>null},win={removeEventListener(){}};
 let live={route:'test-route',document:'test-document',leaseKey:'test-lock',main:{},assistant:{},assistantToken:1,actionToken:2,stop:false,notice:false};
 const body={};
 const bridge=api.create({doc,win,owner:{live:()=>live},modules:{Observer:observer,DOM:{pair:()=>({user:'u',assistant:'a',afterUser:true,body})}}});
 const pub=(s,observed=null,restoredEpoch=null)=>bridge.publish({route:'test-route',document:'test-document',state:s,ready:true,restoredEpoch},observed);
 let n=0;const eq=(a,b,label)=>{assert(a,b,label);n++};
 eq(bridge.read(),null,'no observation');
 pub(state('finished','restored-finished-unverified',1,1,'inferred'),null,1);
 eq(bridge.read().evidence.freshTerminal,false,'restored');
 pub(state('submitted','user-submit-intent',2,2));
 eq(bridge.read().evidence.freshTerminal,false,'submission');
 pub(state('generating','stop-visible',2,3));
 eq(bridge.read().evidence.freshTerminal,false,'generation');
 pub(state('finished','fresh-assistant-terminal-action',2,4,'inferred'),{assistantToken:1,actionToken:2});
 eq(bridge.read().evidence.freshTerminal,true,'fresh pair');
 live={...live,actionToken:3};eq(bridge.read().evidence.freshTerminal,false,'changed control');
 pub(state('finished','fresh-assistant-terminal-action',2,4,'inferred'),{assistantToken:1,actionToken:3});
 eq(bridge.read().evidence.freshTerminal,false,'same revision cannot replace witness');
 live={...live,actionToken:2};eq(bridge.read().evidence.freshTerminal,true,'original control');
 pub(state('finished','finished-viewed',2,5,'inferred'));
 eq(bridge.read().evidence.freshTerminal,true,'view preserves witness');
 live={...live,stop:true};eq(bridge.read().evidence.freshTerminal,false,'stop veto');
 live={...live,stop:false,notice:true};eq(bridge.read().evidence.freshTerminal,false,'notice veto');
 live={...live,notice:false,assistantToken:9};eq(bridge.read().evidence.freshTerminal,false,'changed reply');
 live={...live,assistantToken:1,document:'other'};eq(bridge.read(),null,'changed document');
 live={...live,document:'test-document'};
 pub(state('failed','visible-input-stream-error',2,6));eq(bridge.read().evidence.freshTerminal,false,'failure');
 pub(state('submitted','user-submit-intent',3,7));
 pub(state('generating','stop-visible',3,8));
 pub(state('finished','fresh-assistant-terminal-action',3,9,'inferred'));
 eq(bridge.read().evidence.freshTerminal,false,'missing original witness');
 pub(state('finished','fresh-assistant-terminal-action',3,9,'inferred'),{assistantToken:1,actionToken:2});
 eq(bridge.read().evidence.freshTerminal,false,'late witness cannot authorize');
 bridge.dispose();eq(bridge.read(),null,'disposed');
 return n;
}
test('bridge requires an unchanged live terminal witness',()=>{assert.equal(suite(api,observer,assert.equal),17);});
