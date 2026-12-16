const {test,expect}=require('@playwright/test');
// The import/repair notice must never cover a working control: it takes its own row and the editor shrinks above it.
for(const lang of ['he','en'])for(const vp of [{width:1400,height:900},{width:1024,height:700}])
test(`notice covers no control ${lang} ${vp.width}x${vp.height}, long notice stays bounded`,async({page})=>{
  await page.setViewportSize(vp);await page.goto('/');
  await page.waitForFunction(()=>document.querySelector('#projectsBtn').textContent.includes('(1)'));
  if(lang==='en')await page.locator('#langBtn').click();
  page.on('dialog',d=>d.accept());
  const keys={};for(let i=0;i<60;i++)keys['k'+i+'x'.repeat(30)]=1;
  const objects=[{type:'text',x:10,y:10,w:300,h:80,text:'hi',...keys}];
  const deck={schemaVersion:1,title:'T',slides:[{title:'s',objects}]};
  await page.locator('#importFile').setInputFiles({name:'a.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(deck))});
  await expect(page.locator('#repairNotice')).toBeVisible();
  const r=await page.evaluate(()=>{const n=document.getElementById('repairNotice').getBoundingClientRect();
    const hits=[];
    return {hits,top:n.top,bottom:n.bottom,h:innerHeight,w:innerWidth,left:n.left,right:n.right}});
  expect(r.bottom).toBeLessThanOrEqual(r.h);expect(r.left).toBeGreaterThanOrEqual(0);expect(r.right).toBeLessThanOrEqual(r.w);
  expect(r.top).toBeGreaterThan(r.h*0.5);
  for(const id of ['prevSlide','nextSlide','zoomOut','zoomIn']){const b=page.locator('#'+id);await b.scrollIntoViewIfNeeded();const hit=await b.evaluate(e=>{const r=e.getBoundingClientRect();const t=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return e===t||e.contains(t)});expect(hit,id+' reachable, not covered').toBe(true);await b.click({timeout:2000})}
  await page.locator('#repairNotice button').click();await expect(page.locator('#repairNotice')).toHaveCount(0);
});
