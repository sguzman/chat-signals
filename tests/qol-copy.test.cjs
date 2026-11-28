const test=require('node:test'),assert=require('node:assert/strict');
const c=require('../src/qol-copy.js');
test('visible-block selection rejects ambiguous, tiny or offscreen blocks',()=>{
 const a={top:-400,bottom:500},b={top:500,bottom:1000};
 assert.equal(c.choose([a,b],700),0);
 assert.equal(c.choose([{top:0,bottom:100},{top:100,bottom:200}],700),-1);
 assert.equal(c.choose([{top:-100,bottom:10},{top:710,bottom:1000}],700),-1);
 assert.equal(c.choose([{top:100,bottom:150}],700),-1);
 assert.equal(c.choose([{top:100,bottom:400}],700),0);
 assert.equal(c.choose([],700),-1);
 assert.equal(c.choose([a],0),-1);
 assert.equal(c.choose([a],NaN),-1);
 assert.equal(c.choose(Array(65).fill(a),700),-1);
});
