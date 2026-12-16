// Whitespace-only titles are kept as authored (existing safeString behavior, deliberately unchanged).
// Empty titles fall back by document locale; authored titles are unchanged.
const {test,expect}=require('@playwright/test');const fs=require('fs');
const ready=(page,n)=>page.waitForFunction(k=>document.querySelector('#projectsBtn').textContent.includes('('+k+')'),n);
const obj=[{type:'text',text:'x',x:50,y:50,w:300,h:80}];
const CASES=[
 ['he default locale, no titles',{schemaVersion:2,slides:[{objects:obj},{title:'   ',objects:obj},{title:'Mine',objects:obj}]},'ללא כותרת',['שקופית','   ','Mine']],
 ['he-IL explicit',{schemaVersion:2,locale:'he-IL',title:'',slides:[{title:'',objects:obj}]},'ללא כותרת',['שקופית']],
 ['en-US',{schemaVersion:2,locale:'en-US',slides:[{objects:obj},{title:'שלי',objects:obj}]},'Untitled',['Slide','שלי']],
 ['authored titles kept in both',{schemaVersion:2,locale:'he-IL',title:'Deck',slides:[{title:'Intro',objects:obj}]},'Deck',['Intro']],
];
for(const uiLang of ['en','he'])for(const [name,deck,dt,st] of CASES)test(`${name} (UI ${uiLang})`,async({page})=>{
 test.setTimeout(60000);page.on('dialog',d=>d.accept());
 await page.addInitScript(l=>{if(!sessionStorage.getItem('i')){localStorage.setItem('ai-studio-ui-lang',l);sessionStorage.setItem('i','1')}},uiLang);
 await page.goto('/');await ready(page,1);
 const f='/tmp/loc-case.json';fs.writeFileSync(f,JSON.stringify(deck));
 const [ch]=await Promise.all([page.waitForEvent('filechooser'),page.locator('#importBtn').click()]);await ch.setFiles(f);await ready(page,2);
 const save=async()=>{const [d]=await Promise.all([page.waitForEvent('download'),page.locator('#saveBtn').click()]);return JSON.parse(fs.readFileSync(await d.path(),'utf8'))};
 const o=await save();expect(o.title).toBe(dt);expect(o.slides.map(s=>s.title)).toEqual(st);
 // save -> reimport is stable
 fs.writeFileSync(f,JSON.stringify(o));const [c2]=await Promise.all([page.waitForEvent('filechooser'),page.locator('#importBtn').click()]);await c2.setFiles(f);await ready(page,3);
 const o2=await save();expect(o2.title).toBe(dt);expect(o2.slides.map(s=>s.title)).toEqual(st);
});
