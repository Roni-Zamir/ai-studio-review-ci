const {test,expect}=require('@playwright/test');
// Focused regression proposal. Run with the project's existing local server/config.
// No workspaceLabel or saveChip text injection. Hold real async boundaries instead.
const saved=/Saved in this browser|נשמר בספרייה/;
const busy=/Saving|שומר/;
async function ready(page){
  await page.goto('/');
  await expect(page.locator('#projectsBtn')).toBeEnabled();
  await expect(page.locator('#saveChipText')).toHaveText(saved);
}
async function editTitle(page,title){
  await page.locator('#deckTitle').fill(title);
  await page.locator('#deckTitle').blur();
}
test('unfinished initialization is neutral, not a save failure',async({page})=>{
  await page.addInitScript(()=>{
    Object.defineProperty(window,'AIStudioProjects',{
      configurable:true,
      set(api){
        const original=api.migrateLegacy;
        api.migrateLegacy=(...args)=>new Promise((resolve,reject)=>{
          window.releaseReviewInit=()=>original(...args).then(resolve,reject);
        });
        Object.defineProperty(window,'AIStudioProjects',{value:api,configurable:true});
      }
    });
  });
  await page.goto('/');
  await page.waitForFunction(()=>typeof window.releaseReviewInit==='function');
  await expect(page.locator('#projectsBtn')).toBeDisabled();
  await expect(page.locator('#saveChip')).not.toHaveClass(/bad/);
  await expect(page.locator('#saveChipDot')).toHaveClass(/idle/);
  await expect(page.locator('#saveChipText')).not.toHaveText(saved);
  await page.evaluate(()=>window.releaseReviewInit());
  await expect(page.locator('#projectsBtn')).toBeEnabled();
  await expect(page.locator('#saveChipText')).toHaveText(saved);
});
test('older save completing cannot replace a newer pending edit with green success',async({page})=>{
  await ready(page);
  await page.evaluate(()=>{
    const original=AIStudioProjects.save;
    window.reviewSaves=[];
    AIStudioProjects.save=(...args)=>new Promise((resolve,reject)=>{
      window.reviewSaves.push({release:()=>original(...args).then(resolve,reject)});
    });
  });
  await editTitle(page,'First pending edit');
  await page.waitForFunction(()=>window.reviewSaves.length===1);
  await editTitle(page,'Second pending edit');
  // Queue is serial: save 2 starts after save 1 settles, not while save 1 is held.
  await page.evaluate(()=>window.reviewSaves[0].release());
  await page.waitForFunction(()=>window.reviewSaves.length===2);
  await expect(page.locator('#saveChipText')).toHaveText(busy);
  await expect(page.locator('#saveChipDot')).toHaveClass(/busy/);
  await expect(page.locator('#saveChipText')).not.toHaveText(saved);
  await page.evaluate(()=>window.reviewSaves[1].release());
  await expect(page.locator('#saveChipText')).toHaveText(saved);
});
for(const lang of ['he','en'])test(`actual projects write rejection propagates and recovers ${lang}`,async({page})=>{
  await ready(page);
  if(lang==='en')await page.locator('#langBtn').click();
  await page.evaluate(()=>{
    const original=IDBObjectStore.prototype.put;
    window.restoreReviewPut=()=>{IDBObjectStore.prototype.put=original};
    IDBObjectStore.prototype.put=function(...args){
      if(this.name==='projects')throw new DOMException('Independent write failure','QuotaExceededError');
      return original.apply(this,args);
    };
  });
  await editTitle(page,'Rejected write '+lang);
  await expect(page.locator('#saveChip')).toHaveClass(/bad/);
  await expect(page.locator('#saveChipText')).toHaveText(lang==='he'?/השמירה נכשלה/:/Save failed/);
  await expect(page.locator('#saveChipText')).not.toHaveText(saved);
  await page.evaluate(()=>window.restoreReviewPut());
  await editTitle(page,'Recovered write '+lang);
  await expect(page.locator('#saveChipText')).toHaveText(saved);
  await expect(page.locator('#saveChip')).not.toHaveClass(/bad/);
});
