#!/usr/bin/env node
'use strict';
// A disposable browser only; never attaches to an existing profile.
const {execFileSync}=require('node:child_process');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const browser=process.env.CHROMIUM_BIN||'chromium';
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'chat-signals-automation-fixture-'));
try{
 const fixture=pathToFileURL(path.resolve(__dirname,'../tests/automation-browser.html')).href;
 const output=execFileSync(browser,[
  '--headless','--disable-gpu','--disable-background-networking','--no-first-run',
  '--no-default-browser-check','--disable-extensions','--disable-sync',
  '--user-data-dir='+profile,'--dump-dom',fixture
 ],{encoding:'utf8',timeout:30000,maxBuffer:2*1024*1024});
 const match=/<pre id="result">(PASS \d+|FAIL[^<]*|RUNNING)<\/pre>/.exec(output);
 if(!match||!/^PASS \d+$/.test(match[1])||Number(match[1].slice(5))<23)
  throw Error('Automation browser fixture did not pass: '+(match?.[1]||'missing result'));
 console.log(match[1]+' automation DOM assertions in disposable Chromium');
}finally{fs.rmSync(profile,{recursive:true,force:true});}
