const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const manifest=require('../manifest.json');
test('narrow cross-browser MV3 with Firefox event page and Chromium worker',()=>{
 assert.equal(manifest.manifest_version,3);
 assert.deepEqual(manifest.browser_specific_settings.gecko.data_collection_permissions,{required:['none']});
 assert.deepEqual(manifest.permissions,['storage','notifications']);
 assert.deepEqual(manifest.content_scripts[0].js,[
  'src/color.js','src/state.js','src/alerts.js','src/chime.js','src/queue-publisher.js',
  'src/automation-core.js','src/automation-settings.js','src/qol-jump.js','src/qol-copy.js','src/qol-attachment.js','src/automation-hud.js',
  'src/automation-observer.js','src/automation-controller.js','src/automation-dom.js',
  'src/automation-runtime.js','src/automation-bridge.js','src/automation-alerts.js',
  'src/automation-metadata.js','src/automation-publisher.js',
  'src/rollover-policy.js','src/rollover-transaction.js','src/rollover-evidence.js','src/rollover-checkpoint.js','src/rollover-navigation.js',
  'src/automation-lease.js','src/content.js'
 ]);
 assert.deepEqual(manifest.background.scripts,['src/color.js','src/queue-publisher.js','src/automation-metadata.js','src/automation-registry.js','src/rollover-checkpoint.js','src/rollover-evidence.js','src/rollover-navigation.js','src/rollover-broker.js','src/rollover-worker.js','src/automation-intent.js','src/automation-lease.js','src/background.js']);
 assert.equal(manifest.background.service_worker,'src/background.js');
 assert.equal(manifest.action.default_popup,'dashboard.html');
 assert.ok(fs.existsSync(manifest.action.default_popup));
 assert.deepEqual(manifest.content_scripts[0].matches,['https://chatgpt.com/*']);
 assert.equal(manifest.content_scripts[0].all_frames,false);
 assert.deepEqual(manifest.host_permissions,['https://chatgpt.com/*']);
});
test('no self-observing head, tab sweep, network, transcript access or hot injection',()=>{
 const content=fs.readFileSync('src/content.js','utf8');
 const worker=fs.readFileSync('src/background.js','utf8');
 const sound=fs.readFileSync('src/chime.js','utf8');
 const alerts=fs.readFileSync('src/alerts.js','utf8');
 assert.match(content,/observer\.observe\(main,/);
 assert.match(content,/titleObserver\.observe\(node,\{childList:true,characterData:true,subtree:true\}\)/);
 assert.match(content,/titleWriteCount>=12/);
 assert.doesNotMatch(content,/observer\.observe\(document\.(?:head|body)/);
 assert.doesNotMatch(content,/textContent.*(?:assistant|lastAssistant)/);
 assert.doesNotMatch(content,/fetch\(|XMLHttpRequest|localStorage|setInterval\(/);
 assert.doesNotMatch(worker,/tabs\.query\(|executeScript\(|fetch\(|setInterval\(/);
 assert.doesNotMatch(sound,/fetch\(|localStorage|setInterval\(/);
 assert.match(worker,/message:'Response finished\.'/);
 assert.match(worker,/message:'Connection interrupted\.'/);
 assert.match(worker,/message:'Conversation length limit reached\.'/);
 assert.match(alerts,/previous\.phase===next\.phase/);
 assert.doesNotMatch(worker,/document\.title|request\.title|request\.message/);
});
