const test=require('node:test'),assert=require('node:assert/strict');
const j=require('../src/qol-jump.js');
test('message jump chooses nearest mounted start without reading text',()=>{
 const rects=[{top:-800,bottom:-300},{top:-300,bottom:400},{top:400,bottom:600},{top:600,bottom:900}];
 assert.equal(j.choose(rects,16,'up'),1);
 assert.equal(j.choose(rects,16,'down'),2);
 assert.equal(j.choose(rects,412,'up'),1);
 assert.equal(j.choose(rects,412,'down'),3);
 assert.equal(j.choose(rects,-900,'up'),-1);
 assert.equal(j.choose(rects,1000,'down'),-1);
 assert.equal(j.choose([{top:20,bottom:20},{top:100,bottom:200}],16,'down'),1);
 assert.equal(j.choose(rects,NaN,'up'),-1);
 assert.equal(j.choose(rects,16,'invalid'),-1);
});
