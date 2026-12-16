// New regression: core editor chrome (undo/redo/add slide/backup buttons, slide list, deck title, stage) follows the UI language in aria-label/title.
const {test,expect}=require('@playwright/test');
const L={undoBtn:['Undo','ביטול פעולה'],redoBtn:['Redo','ביצוע מחדש'],addSlideMini:['Add slide','הוסף שקופית'],slideList:['Slide list','רשימת שקופיות'],deckTitle:['Deck title','שם המצגת'],slideFrame:['Slide being edited','שקופית לעריכה']};
for(const [lang,i] of [['en',0],['he',1]])test(`chrome labels ${lang}`,async({page})=>{
 await page.addInitScript(l=>localStorage.setItem('ai-studio-ui-lang',l),lang);await page.setViewportSize({width:390,height:844});await page.goto('/');await page.waitForTimeout(800);
 for(const [id,n] of Object.entries(L))await expect(page.locator('#'+id)).toHaveAttribute('aria-label',n[i]);
 for(const id of ['undoBtn','redoBtn','addSlideMini'])await expect(page.locator('#'+id)).toHaveAttribute('title',L[id][i]);
 for(const id of ['importBtn','saveBtn']){const t=await page.locator('#'+id).getAttribute('title');expect(/[\u0590-\u05FF]/.test(t)).toBe(lang==='he')}
 await page.locator('#langBtn').click();const other=lang==='en'?1:0;
 for(const [id,n] of Object.entries(L))await expect(page.locator('#'+id)).toHaveAttribute('aria-label',n[other]);
});
