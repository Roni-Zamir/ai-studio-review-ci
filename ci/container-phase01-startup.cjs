'use strict';
// Precheck only. No app navigation, page, fixture data or Playwright case.
const fs=require('node:fs');
async function main() {
  switch(process.argv[2]) {
    case 'reporter': {
      const Reporter=require('./record-phase01.cjs');
      const path='/work/reporter-probe.jsonl';
      process.env.PHASE01_RECEIPT=path;
      const r=new Reporter();
      r.onBegin({workers:1,projects:[{testDir:'/src/apps/presentation-studio/e2e'}]},{allTests(){return [];}});
      const expected='{"event":"collect","workers":1,"cases":[]}\n';
      if(fs.readFileSync(path,'utf8')!==expected)throw Error('reporter');
      break;
    }
    case 'browser': {
      const { chromium }=require('playwright');
      // Stock uses its default Chromium in headless mode; do not add flags.
      const browser=await chromium.launch({headless:true,timeout:15000});
      try { if(browser.version()!=='156.0.8078.80') throw Error('browser version'); }
      finally { await browser.close(); }
      break;
    }
    default:throw Error('mode');
  }
}
main().catch(()=>{process.exitCode=66;});
