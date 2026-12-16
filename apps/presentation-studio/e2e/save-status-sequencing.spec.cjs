const {test,expect}=require('@playwright/test');
// The save state must follow the NEWEST write. An older write finishing must not make the label or chip say "saved" while a newer edit is still pending, and a failed write must be shown until a later write succeeds.
async function ready(page){await page.goto('/');await page.waitForFunction(()=>document.querySelector('#projectsBtn').textContent.includes('(1)'));await page.waitForFunction(()=>/Saved in this browser|נשמר בספריית/.test(document.getElementById('workspaceLabel').textContent))}
async function gate(page){await page.evaluate(()=>{window.__q=[];const orig=AIStudioProjects.save;AIStudioProjects.save=(...a)=>new Promise((res,rej)=>{window.__q.push({ok:()=>orig.apply(AIStudioProjects,a).then(res,rej),fail:()=>rej(Object.assign(new Error('quota'),{name:'QuotaExceededError'}))})})})}
const chip=page=>page.locator('#saveChipText');
async function edit(page,t){await page.locator('#deckTitle').fill(t);await page.locator('#deckTitle').blur()}
test('while the library is still starting (delayed migration) the chip is neutral, never a failure',async({page})=>{
  await page.addInitScript(()=>{let v;Object.defineProperty(window,'AIStudioProjects',{configurable:true,get(){return v},set(x){v=x;if(x&&x.migrateLegacy){const o=x.migrateLegacy;x.migrateLegacy=async(...a)=>{await new Promise(r=>setTimeout(r,1500));return o.apply(x,a)}}}})});
  await page.goto('/');
  await page.waitForTimeout(600);
  await expect(page.locator('#projectsBtn')).not.toContainText('(1)');
  await expect(page.locator('#saveChip')).not.toHaveClass(/\bbad\b/);
  await expect(page.locator('#saveChipText')).toHaveText(/Checking save status…|בודק מצב שמירה…/);
  await page.waitForFunction(()=>/Saved in this browser|נשמר בספריית/.test(document.getElementById('workspaceLabel').textContent));
  await expect(page.locator('#saveChipText')).toHaveText(/Saved in this browser|נשמר בספרייה/);
});
test('an older save finishing while a newer edit is pending does not report saved',async({page})=>{
  await ready(page);await gate(page);
  await edit(page,'first');await expect.poll(()=>page.evaluate(()=>window.__q.length)).toBe(1);
  await edit(page,'second');
  await expect(chip(page)).toHaveText(/Saving…|שומר…/);
  await page.evaluate(()=>window.__q[0].ok());
  await page.waitForTimeout(500);
  await expect(chip(page)).toHaveText(/Saving…|שומר…/);
  await expect(page.locator('#workspaceLabel')).not.toContainText(/Saved in this browser|נשמר בספריית/);
  await expect.poll(()=>page.evaluate(()=>window.__q.length)).toBe(2);
  await page.evaluate(()=>window.__q[1].ok());
  await expect(chip(page)).toHaveText(/Saved in this browser|נשמר בספרייה/);
});
test('a failed newest write is shown as a problem, an older failure does not hide a newer pending state, and a later success recovers',async({page})=>{
  await ready(page);await gate(page);
  await edit(page,'one');await expect.poll(()=>page.evaluate(()=>window.__q.length)).toBe(1);
  await edit(page,'two');
  await page.evaluate(()=>window.__q[0].fail());
  await page.waitForTimeout(400);
  await expect(chip(page)).toHaveText(/Saving…|שומר…/);
  await expect(page.locator('#saveChip')).not.toHaveClass(/\bbad\b/);
  await expect.poll(()=>page.evaluate(()=>window.__q.length)).toBe(2);
  await page.evaluate(()=>window.__q[1].fail());
  await expect(page.locator('#saveChip')).toHaveClass(/\bbad\b/);
  await expect(chip(page)).not.toHaveText(/Saved in this browser|נשמר בספרייה/);
  await edit(page,'three');await expect.poll(()=>page.evaluate(()=>window.__q.length)).toBe(3);
  await page.evaluate(()=>window.__q[2].ok());
  await expect(chip(page)).toHaveText(/Saved in this browser|נשמר בספרייה/);
  await expect(page.locator('#saveChip')).not.toHaveClass(/\bbad\b/);
});
