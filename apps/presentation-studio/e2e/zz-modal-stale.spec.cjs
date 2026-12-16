// Test-only: exposes openModal through a routed copy of app.js (no product change). Synthetic dialog replacement regression.
const{test,expect}=require('@playwright/test');
test('stale dismiss of a replaced dialog leaves the newer dialog focus and return target alone',async({page})=>{
 await page.route('**/app.js',async route=>{const r=await route.fetch();const s=await r.text();await route.fulfill({response:r,body:s.replace('function openModal(title,body,controls,allowHeld){','window.testOpenModal=openModal;function openModal(title,body,controls,allowHeld){')});});
 await page.goto('/');await expect(page.locator('#projectsBtn')).toContainText('(1)');await page.waitForTimeout(300);
 const out=await page.evaluate(async()=>{
  document.getElementById('projectsBtn').focus();
  testOpenModal('old','old',(slot,close)=>{window.oldDismiss=close});await Promise.resolve();
  document.getElementById('guideBtn').focus();
  testOpenModal('new','new',(slot,close)=>{window.newDismiss=close});await Promise.resolve();
  const before=document.querySelector('.modal').contains(document.activeElement);
  window.oldDismiss();
  const after=document.querySelector('.modal')&&document.querySelector('.modal').contains(document.activeElement);
  const stillOpen=document.querySelector('.modal h2').textContent==='new';
  window.newDismiss();await new Promise(r=>setTimeout(r,50));
  return{before,after,stillOpen,returned:document.activeElement.id};
 });
 expect(out.before).toBe(true);expect(out.after).toBe(true);expect(out.stillOpen).toBe(true);
 expect(out.returned).toBe('guideBtn');
});
