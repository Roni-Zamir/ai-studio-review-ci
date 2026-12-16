'use strict';
// Deliberate allowlist: no attachments, raw stdout, errors, URLs, or browser storage.
const fs=require('node:fs');
const path=require('node:path');
class Receipt {
  constructor() {
    if(process.env.PHASE01_ACTUAL_REPORTER==='1'&&process.env.PHASE01_RECEIPT==='/receipt/run.jsonl') {
      fs.writeFileSync('/receipt/reporter-boot.txt','actual-run-reporter=initialized\n',{flag:'wx',mode:0o600});
    }
  }
  emit(record) {
    const fd=fs.openSync(process.env.PHASE01_RECEIPT,'a',0o600);
    try {fs.writeFileSync(fd,JSON.stringify(record)+'\n'); fs.fsyncSync(fd);} finally{fs.closeSync(fd);}
  }
  onBegin(config,suite){this.emit({event:'collect',workers:config.workers,cases:suite.allTests().map(t=>({id:t.id,key:`${path.relative(config.projects[0].testDir,t.location.file)} › ${t.titlePath().slice(3).join(' › ')}`,retries:t.retries,timeout_ms:t.timeout,expected:t.expectedStatus}))});}
  onTestBegin(t,r){this.emit({event:'start',id:t.id,retry:r.retry,at_ms:Date.now()});}
  onTestEnd(t,r){this.emit({event:'end',id:t.id,retry:r.retry,status:r.status,expected:t.expectedStatus,duration_ms:r.duration});}
  onError(){this.emit({event:'error'});}
  onEnd(r){this.emit({event:'finish',status:r.status,duration_ms:r.duration});}
}
module.exports=Receipt;
