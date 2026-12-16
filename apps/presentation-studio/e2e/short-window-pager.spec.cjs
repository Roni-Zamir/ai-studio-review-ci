const {test,expect}=require('@playwright/test');
// The pager and zoom controls must be actually hittable (not under the footer) in short laptop windows. Chromium Linux headless only.
for(const lang of ['he','en'])for(const [w,h] of [[800,500],[800,600],[800,720],[1024,720],[1280,650],[1366,657]])
test('pager and zoom are hittable at '+w+'x'+h+' ('+lang+' UI)',async({page})=>{
 await page.setViewportSize({width:w,height:h});
 await page.goto('/');await page.waitForTimeout(700);
 if(lang==='en'){await page.locator('#langBtn').click();await page.waitForTimeout(200)}
 await page.evaluate(()=>scrollTo(0,9999));await page.waitForTimeout(150);
 for(const id of ['prevSlide','nextSlide','zoomOut','zoomIn']){
  const hit=await page.evaluate(id=>{const el=document.getElementById(id);const r=el.getBoundingClientRect();const pts=[[.5,.5],[.15,.15],[.85,.85]];return pts.every(([a,b])=>{const e=document.elementFromPoint(r.left+r.width*a,r.top+r.height*b);return e&&el.contains(e)})},id);
  expect(hit,id+' is covered by another element').toBe(true);
 }
 const before=await page.locator('.zoom').innerText();
 await page.locator('#zoomIn').click({timeout:3000});
 // real pagination clicks, not only hit-tests
 const label=async()=>(await page.locator('#slidePosition').innerText()).trim();
 const l0=await label();
 await page.locator('#nextSlide').click({timeout:3000});
 const l1=await label();
 expect(l1).not.toBe(l0);
 await page.locator('#prevSlide').click({timeout:3000});
 expect(await label()).toBe(l0);
 expect(await page.locator('.zoom').innerText()).not.toBe(before);
});
