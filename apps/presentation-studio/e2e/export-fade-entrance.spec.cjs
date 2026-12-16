// Fade-entrance export. Real UI, real Chromium, HE and EN. File structure only; NOT PowerPoint playback evidence
// The assertions inspect exported OOXML structure.
const {test,expect}=require('@playwright/test');
const fs=require('fs');
const sh=(id,y,enter)=>({id,type:'shape',shape:'rect',x:80,y,w:200,h:80,color:'#336699',radius:0,opacity:1,...(enter?{enter}:{})});
const mk=(loc,objects)=>({schemaVersion:6,title:'FadeEntrance',locale:loc,slides:[{id:'a',title:'A',background:'#ffffff',objects}]});
async function run(page,deck){
 const dialogs=[];page.on('dialog',async d=>{dialogs.push(d.message());await d.accept()});
 await page.goto('/');await page.waitForSelector('#importFile',{state:'attached'});
 fs.writeFileSync('/tmp/fade-entrance-deck.json',JSON.stringify(deck));
 await page.locator('#importFile').setInputFiles('/tmp/fade-entrance-deck.json');
 await expect(page.locator('#slideList .slide-item')).toHaveCount(deck.slides.length,{timeout:15000});
 const dl=page.waitForEvent('download',{timeout:60000});
 await page.locator('#exportBtn').click();
 for(let i=0;i<20;i++){const b=page.locator('#modalRoot button').filter({hasText:/המשך וייצא|Continue and export/});if(await b.count()){await b.first().click();}await page.waitForTimeout(150);}
 const d=await dl;const p=await d.path();const b64=fs.readFileSync(p).toString('base64');
 const xml=await page.evaluate(async(b64)=>{const z=await JSZip.loadAsync(b64,{base64:true});return z.file('ppt/slides/slide1.xml').async('string')},b64);
 return {xml,dialogs};
}
for(const loc of ['he-IL','en-US'])test('fade entrances only: p:timing written, no motion confirm, '+loc,async({page})=>{
 const r=await run(page,mk(loc,[sh('a',80,{kind:'fade',delayMs:0,durMs:400}),sh('b',300,{kind:'fade',delayMs:1000,durMs:2000})]));
 expect(r.dialogs.filter(m=>/אפקטי תנועה|motion effects/.test(m))).toEqual([]);
 expect(r.xml).toContain('<p:timing>');
 expect(r.xml.match(/<p:animEffect transition="in" filter="fade">/g)||[]).toHaveLength(2);
 expect(r.xml).toContain('<p:cond delay="1000"/>');
 expect(r.xml).toMatch(/<p:cTn id="\d+" dur="400"\/>/);
 expect(r.xml).toMatch(/<p:cTn id="\d+" dur="2000"\/>/);
 expect(r.xml).toContain('presetID="10" presetClass="entr"');
});
// An image sits between two fade shapes. Image frames are family-numbered by PptxGenJS, so the
// renumber pass can shift ids; the spTgt spids must equal the FINAL cNvPr ids of the two animated shapes.
test('image between fades: spTgt spids match the final cNvPr ids of the animated shapes',async({page})=>{
 const PNG='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
 const r=await run(page,mk('en-US',[sh('a',80,{kind:'fade',delayMs:0,durMs:400}),{id:'i',type:'image',x:400,y:200,w:100,h:100,src:PNG},sh('b',400,{kind:'fade',delayMs:0,durMs:400})]));
 const ids=[...r.xml.matchAll(/<p:cNvPr id="(\d+)" name="/g)].map(m=>m[1]);
 expect(ids.length).toBe(4);
 const tg=[...r.xml.matchAll(/<p:spTgt spid="(\d+)"\/>/g)].map(m=>m[1]);
 expect(tg).toEqual([ids[1],ids[1],ids[3],ids[3]]);
});
for(const loc of ['he-IL','en-US'])// Rise is carried too (animMotion + ride-along fade), so no confirm at all.
test('fade + rise both carried: no motion confirm, motion and fades written, '+loc,async({page})=>{
 const r=await run(page,mk(loc,[sh('a',80,{kind:'fade',delayMs:0,durMs:400}),sh('b',300,{kind:'rise',delayMs:0,durMs:400})]));
 expect(r.dialogs.filter(m=>/אפקטי תנועה|motion effects/.test(m))).toEqual([]);
 expect(r.xml.match(/<p:animMotion /g)||[]).toHaveLength(1);
 expect(r.xml.match(/<p:animEffect transition="in" filter="fade">/g)||[]).toHaveLength(2);
 expect(r.xml).toContain('presetID="2" presetClass="entr" presetSubtype="4"');
});
for(const loc of ['he-IL','en-US'])// Entrances the slide does not export (table cells) stay losses and are confirmed.
test('table-cell entrance stays a loss: confirm names it, no effect written for the frame, '+loc,async({page})=>{
 const cell=(r,c)=>({id:'tbl1:g:'+r+':'+c+':b',type:'shape',shape:'rect',x:400+c*200,y:200+r*80,w:196,h:76,color:'#ECEAFB',radius:0,opacity:1});
 const cellT=(r,c,extra)=>Object.assign({id:'tbl1:g:'+r+':'+c+':t',type:'text',text:'R'+r+'C'+c,x:410+c*200,y:208+r*80,w:176,h:30,fontSize:22,color:'#263450',align:'left',dir:'ltr',fontFamily:'Arial'},extra);
 const objects=[cell(0,0),cellT(0,0,{enter:{kind:'fade',delayMs:0,durMs:400}}),cell(0,1),cellT(0,1),cell(1,0),cellT(1,0),cell(1,1),cellT(1,1)];
 const r=await run(page,mk(loc,objects));
 const m=r.dialogs.find(x=>/אפקטי תנועה|motion effects/.test(x));expect(m).toBeTruthy();
 expect(m).toMatch(/entrance animation \(fade\)/);
 expect(r.xml).not.toContain('<p:timing>');
});
