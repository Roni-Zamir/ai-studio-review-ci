// Check saved subtitle color on the Title layout and a newly added slide. Not an accessibility judgment.
const fs=require('node:fs');const {test,expect}=require('@playwright/test');
const { showLayoutPanel, acknowledgeKnownJsonVersion } = require('./visible-layout-route.cjs');

const WANT=process.env.WANT||'#3B4660';
for(const lang of['en','he'])test('subtitle colour: Title layout and added slide '+lang,async({page})=>{
 page.on('dialog',d=>d.accept());await page.goto('/');await expect(page.locator('#projectsBtn')).toContainText('(1)');
 if(lang==='en')await page.locator('#langBtn').click();await page.waitForTimeout(500);
 const save=async()=>{const [d]=await Promise.all([page.waitForEvent('download'),page.locator('#saveBtn').click()]);const saved=JSON.parse(fs.readFileSync(await d.path(),'utf8'));await acknowledgeKnownJsonVersion(page,saved.schemaVersion);return saved};
 const base=await save();const known=new Set(base.slides.map(x=>x.id));
 await showLayoutPanel(page,'slides');await page.locator('#layoutBtn').click();await page.locator('[data-layout="title"]').click();await page.locator('#galleryInsert').click();
 await page.waitForTimeout(600);
 const afterLayout=await save();const sub=s=>s.objects.filter(o=>o.type==='text'&&o.fontSize===32);
 const fresh=afterLayout.slides.filter(x=>!known.has(x.id));expect(fresh.length).toBe(1);const l=fresh.flatMap(sub);expect(l.length).toBe(1);for(const o of l)expect(o.color.toUpperCase(),'title layout subtitle').toBe(WANT);
 await page.screenshot({path:'/tmp/muted/sub-'+(process.env.TAG||'cand')+'-layout-'+lang+'.png'});
 await showLayoutPanel(page,'slides');await page.locator('#addSlideBtn').click();
 await page.waitForTimeout(600);
 const fin=await save();const k2=new Set(afterLayout.slides.map(x=>x.id));const fresh2=fin.slides.filter(x=>!k2.has(x.id));expect(fresh2.length).toBe(1);const a=fresh2.flatMap(sub);expect(a.length).toBe(1);expect(a[0].color.toUpperCase(),'added slide subtitle').toBe(WANT);
 await page.screenshot({path:'/tmp/muted/sub-'+(process.env.TAG||'cand')+'-added-'+lang+'.png'});
});
