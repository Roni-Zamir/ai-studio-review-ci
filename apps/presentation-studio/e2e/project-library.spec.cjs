const { test, expect } = require('@playwright/test');

async function libraryReady(page, count = 1) {
  await page.goto('/');
  await expect(page.locator('#projectsBtn')).toContainText('(' + count + ')');
}

test('first run reviews and explicitly restores the old localStorage deck without deleting the backup', async ({page}) => {
  const legacy = { schemaVersion:1, title:'מורשת · ענן', locale:'he-IL', slides:[
    { title:'שקופית קיימת', background:'#F9F7F1', objects:[
      { type:'text', text:'תוכן חשוב', x:90,y:90,w:900,h:90,fontSize:40,color:'#182740',dir:'rtl' }
    ]}
  ]};
  await page.addInitScript(({deck}) => localStorage.setItem('ai-studio:presentations:v1', JSON.stringify(deck)), {deck:legacy});
  await libraryReady(page);
  await expect(page.locator('#recoveryBtn')).toHaveText('גיבוי ישן לבדיקה');
  await expect(page.locator('#deckTitle')).not.toHaveValue(legacy.title);
  await page.locator('#recoveryBtn').click();
  await page.locator('#restoreLegacyBtn').click();
  await expect(page.locator('#projectsBtn')).toContainText('(2)');
  await page.locator('.modal-close').click();
  await page.locator('#projectsBtn').click();
  await expect(page.locator('.project-row').filter({ hasText: legacy.title })).toHaveCount(1);
  page.once('dialog', dialog => dialog.accept());
  await page.locator('.project-row.active').getByRole('button', { name: 'מחק' }).click();
  await expect(page.locator('#projectsBtn')).toContainText('(1)');
  await expect(page.locator('#deckTitle')).toHaveValue(legacy.title);
  expect(await page.evaluate(() => !!localStorage.getItem('ai-studio:presentations:v1'))).toBe(true);
  await page.reload();
  await expect(page.locator('#projectsBtn')).toContainText('(1)');
  await expect(page.locator('#deckTitle')).toHaveValue(legacy.title);
});

test('creating another deck does not overwrite original and projects survive refresh', async ({page}) => {
  await libraryReady(page);
  await page.locator('#deckTitle').fill('מצגת מקורית');
  await page.locator('#deckTitle').blur();
  await page.locator('#newDeckBtn').click();
  await expect(page.locator('#projectsBtn')).toContainText('(2)');
  await page.locator('#deckTitle').fill('מצגת שנייה');
  await page.locator('#deckTitle').blur();
  await page.locator('#projectsBtn').click();
  await expect(page.locator('.project-row')).toHaveCount(2);
  await page.locator('.project-row').filter({hasText:'מצגת מקורית'}).getByRole('button', {name:'פתח'}).click();
  await expect(page.locator('#deckTitle')).toHaveValue('מצגת מקורית');
  await page.reload();
  await expect(page.locator('#projectsBtn')).toContainText('(2)');
  await expect(page.locator('#deckTitle')).toHaveValue('מצגת מקורית');
  await page.locator('#projectsBtn').click();
  await expect(page.locator('.project-row').filter({hasText:'מצגת שנייה'})).toHaveCount(1);
});

test('duplicate and delete are explicit and keep another project available', async ({page}) => {
  await libraryReady(page);
  await page.locator('#projectsBtn').click();
  await page.locator('.project-row').first().getByRole('button', {name:'שכפל'}).click();
  await expect(page.locator('#projectsBtn')).toContainText('(2)');
  page.once('dialog', d => d.accept());
  await page.locator('#projectsBtn').click();
  await page.locator('.project-row.active').getByRole('button', {name:'מחק'}).click();
  await expect(page.locator('#projectsBtn')).toContainText('(1)');
  await expect(page.locator('#deckTitle')).not.toHaveValue('');
});

test('JSON import creates a separate recoverable project', async ({page}) => {
  await libraryReady(page);
  const project = {schemaVersion:1,title:'ייבוא טכני',locale:'he-IL',
    slides:[{title:'טקסט',background:'#FFFFFF',objects:[
      {type:'text',text:'מעקב',x:60,y:60,w:700,h:120,fontSize:50,color:'#101010',dir:'rtl'}
    ]}]};
  await page.locator('#importFile').setInputFiles({name:'import.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project))});
  await expect(page.locator('#projectsBtn')).toContainText('(2)');
  await expect(page.locator('#deckTitle')).toHaveValue(project.title);
  await page.reload();
  await expect(page.locator('#deckTitle')).toHaveValue(project.title);
});

test('storage unavailable does not claim autosave or create destructive project', async ({page}) => {
  await page.addInitScript(() => { Object.defineProperty(window, 'indexedDB', { value:undefined, configurable:true }); });
  await page.goto('/');
  await expect(page.locator('#projectsBtn')).toBeDisabled();
  await expect(page.locator('#newDeckBtn')).toBeDisabled();
  await expect(page.locator('#workspaceLabel')).toContainText('השמירה נכשלה');
});
