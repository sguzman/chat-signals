#!/usr/bin/env node
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const source=JSON.parse(fs.readFileSync(path.join(root,'manifest.json'),'utf8'));
assert.equal(source.name,'Chat Signals');
assert.deepEqual(source.permissions,['storage','notifications']);
assert.deepEqual(source.host_permissions,['https://chatgpt.com/*']);
assert.equal(source.content_scripts.length,1);
assert.deepEqual(source.content_scripts[0].matches,['https://chatgpt.com/*']);
for(const p of ['README.md','AGENTS.md','docs/AUTOPSY.md','docs/SOURCES.md',
 'dashboard.html','src/dashboard.css','src/dashboard.js','src/dashboard-model.js','docs/STATE-MODEL.md','docs/ARCHITECTURE.md','src/content.js','src/state.js',
 'src/color.js','src/background.js','src/chime.js','src/alerts.js','src/queue-publisher.js']){
 assert.ok(fs.existsSync(path.join(root,p)),'missing '+p);
}
const automation=['core','settings','hud','observer','controller','dom','runtime','bridge','alerts','metadata','publisher'].map(name=>'src/automation-'+name+'.js').concat(['src/rollover-policy.js','src/rollover-transaction.js','src/rollover-evidence.js','src/rollover-checkpoint.js','src/rollover-navigation.js']);
for(const p of [...automation,'src/automation-registry.js','src/automation-intent.js','src/automation-lease.js','tests/automation-browser.html','scripts/automation-browser-check.cjs'])
 assert.ok(fs.existsSync(path.join(root,p)),'missing '+p);
for(const p of source.background.scripts)assert.ok(fs.existsSync(path.join(root,p)),'missing background '+p);
const loaded=source.content_scripts[0].js;
assert.ok(loaded.every(p=>fs.existsSync(path.join(root,p))),'manifest points to missing source');
const wired=automation.filter(p=>loaded.includes(p));
assert.ok(wired.length===0||wired.length===automation.length,'partial automation activation');
if(wired.length)assert.ok(automation.every(p=>loaded.indexOf(p)<loaded.indexOf('src/content.js')),'automation must precede owner');
for(const p of [...automation,'src/qol-jump.js','src/qol-copy.js','src/qol-attachment.js','src/dashboard.js','src/dashboard-model.js','src/rollover-broker.js','src/rollover-worker.js','src/automation-registry.js','src/automation-intent.js','src/automation-lease.js','src/content.js','src/state.js','src/color.js','src/background.js','src/chime.js','src/alerts.js','src/queue-publisher.js']){
 const s=fs.readFileSync(path.join(root,p),'utf8');
 assert.doesNotMatch(s,/\b(?:eval|new Function)\s*\(/);
 assert.doesNotMatch(s,/\bsetInterval\s*\(/);
}
console.log('PASS: manifest, allowed hosts, file inventory and static safety');
