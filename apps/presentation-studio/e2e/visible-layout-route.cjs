const { expect } = require('@playwright/test');

// Open the visible user panel, keeping the original layout button and dialog.
async function showLayoutPanel(page, panel) {
  const opener = page.locator(`#focusDock-${panel}`);
  if (await opener.getAttribute('aria-expanded') !== 'true') await opener.click();
  await expect(opener).toHaveAttribute('aria-expanded','true');
}

async function acknowledgeKnownJsonVersion(page, version) {
  if (![2,3,5,6,8].includes(version)) {
    await expect(page.locator('#modalRoot')).toBeEmpty();
    return;
  }
  const title = new RegExp(`^(Saved as schema version ${version}|הקובץ נשמר בגרסה ${version})$`);
  const modal = page.getByRole('dialog',{name:title});
  await expect(modal).toBeVisible();
  await modal.getByRole('button',{name:/^(Understood|הבנתי)$/}).click();
  await expect(modal).toBeHidden();
}

module.exports = { showLayoutPanel, acknowledgeKnownJsonVersion };
