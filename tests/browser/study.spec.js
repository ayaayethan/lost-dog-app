import { test, expect } from '@playwright/test';
async function beginStudy(page) {
  await page.getByRole('button', { name: 'Start the study' }).click();
  await expect(page.getByRole('dialog', { name: 'Before you begin' })).toBeVisible();
  await page.getByRole('button', { name: 'Begin study', exact: true }).click();
}
test('three unique timed photos, hidden descriptions, and admin results', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /A good look/ })).toBeVisible();
  await page.screenshot({ path: 'test-results/welcome-desktop.png', fullPage: true });
  await beginStudy(page);
  const photos = new Set();
  for (let round = 1; round <= 3; round++) {
    const image = page.getByAltText('Dog to observe for this round');
    await expect(image).toBeVisible();
    photos.add(await image.getAttribute('src'));
    await expect(page.getByRole('textbox')).toHaveCount(0);
    await expect(page.getByRole('textbox')).toBeVisible({ timeout: 8000 });
    await expect(image).toHaveCount(0);
    await page.getByRole('textbox').fill(`A black and white dog with short fur. Round ${round}`);
    await page.getByRole('button', { name: round === 3 ? 'Finish study' : 'Next dog' }).click();
  }
  expect(photos.size).toBe(3);
  await expect(page.getByRole('heading', { name: "That's a good look." })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: "That's a good look." })).toBeVisible();
  await page.locator('a.brand').click();
  await expect(page.getByRole('heading', { name: /A good look/ })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: 'Research dashboard' }).click();
  await page.getByLabel('Admin password').fill('browser-test-password');
  await page.getByRole('button', { name: 'Open dashboard' }).click();
  await expect(page.getByRole('heading', { name: 'What people remember' })).toBeVisible();
  await expect(page.getByText('Black', { exact: true })).toBeVisible();
  await page.screenshot({ path: 'test-results/admin-desktop.png', fullPage: true });
  await page.getByRole('button', { name: /All responses/ }).click();
  await expect(page.locator('.response-row')).toHaveCount(3);
  await page.getByLabel('Photo', { exact: true }).selectOption(decodeURIComponent([...photos][0].split('/').pop()));
  await expect(page.locator('.response-row')).toHaveCount(1);
  await page.getByRole('button', { name: 'Clear all responses', exact: true }).click();
  const clearModal = page.getByRole('dialog', { name: 'Clear all responses?' });
  await expect(clearModal).toBeVisible();
  await expect(clearModal).toContainText('all dogs');
  await expect(page.getByRole('button', { name: 'Cancel', exact: true })).toBeFocused();
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(clearModal).not.toBeVisible();
  await expect(page.locator('.response-row')).toHaveCount(1);
  await page.getByRole('button', { name: 'Clear all responses', exact: true }).click();
  await page.keyboard.press('Escape');
  await expect(clearModal).not.toBeVisible();
  await page.route('**/api/admin/responses/clear', route => route.fulfill({
    status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'Test connection failure. Please retry.' }),
  }));
  await page.getByRole('button', { name: 'Clear all responses', exact: true }).click();
  await page.getByRole('button', { name: 'Yes, clear all responses' }).click();
  await expect(clearModal).toBeVisible();
  await expect(clearModal.getByRole('alert')).toContainText('Test connection failure');
  await expect(page.locator('.response-row')).toHaveCount(1);
  await page.unroute('**/api/admin/responses/clear');
  await page.getByRole('button', { name: 'Yes, clear all responses' }).click();
  await expect(clearModal).not.toBeVisible();
  await expect(page.getByRole('status')).toContainText('Cleared 3 responses across all dogs.');
  await expect(page.getByRole('heading', { name: 'No descriptions yet' })).toBeVisible();
  const results = await (await page.request.get('/api/admin/results')).json();
  expect(results.totals).toEqual({ responses: 0, participants: 0, completed: 0 });
  expect(results.summary).toEqual([]);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'A fresh set of eyes starts here' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Clear all responses', exact: true })).toBeDisabled();

});
test('mobile layout fits the viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Start the study' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  await page.screenshot({ path: 'test-results/welcome-mobile.png', fullPage: true });
});

test('confirm returning home resets to dog 1; cancel preserves the current round', async ({ page }) => {
  await page.goto('/');
  await beginStudy(page);
  await expect(page.getByRole('textbox')).toBeVisible({ timeout: 8000 });
  await page.getByRole('textbox').fill('A brown dog');
  await page.getByRole('button', { name: 'Next dog' }).click();
  await expect(page.locator('.round-label')).toContainText('02');
  await expect(page.getByRole('textbox')).toBeVisible({ timeout: 8000 });
  await page.getByRole('textbox').fill('Unsubmitted second description');
  await page.getByRole('button', { name: 'Back to landing page' }).click();
  const modal = page.getByRole('dialog', { name: 'Start fresh next time?' });
  await expect(modal).toBeVisible();
  await expect(modal).toContainText('begin at dog 1');
  await page.getByRole('button', { name: 'Keep studying' }).click();
  await expect(modal).not.toBeVisible();
  await expect(page.locator('.round-label')).toContainText('02');
  await expect(page.getByRole('textbox')).toHaveValue('Unsubmitted second description');
  await page.getByRole('button', { name: 'Back to landing page' }).click();
  await page.keyboard.press('Escape');
  await expect(modal).not.toBeVisible();
  await page.getByRole('button', { name: 'Back to landing page' }).click();
  await page.getByRole('button', { name: 'Reset and go back' }).click();
  const landing = page.getByRole('heading', { name: /A good look/ });
  await expect(landing).toBeVisible();
  await page.reload();
  await expect(landing).toBeVisible();
  await beginStudy(page);
  await expect(page.locator('.round-label')).toContainText('01');
  await expect(page.getByAltText('Dog to observe for this round')).toBeVisible();
  await page.locator('a.brand').click();
  await expect(modal).toBeVisible();
  await page.getByRole('button', { name: 'Reset and go back' }).click();
  await expect(landing).toBeVisible();
  await page.reload();
  await expect(landing).toBeVisible();
});

async function mockNewStudy(page) {
  const state = { stage: 'viewing', round: 1, total: 3, remaining: 5000, photo: { id: '1.png', label: 'Dog 01', url: '/photos/1.png' } };
  const requests = { starts: 0, views: 0 };
  await page.route('**/api/session', async route => {
    const starting = route.request().method() === 'POST';
    if (starting) requests.starts++;
    await route.fulfill({ json: starting ? state : { stage: 'welcome' } });
  });
  await page.route('**/api/view', async route => {
    requests.views++;
    await route.fulfill({ json: state });
  });
  return requests;
}

test('instructions wait for confirmation and remain enabled when unchecked', async ({ page }) => {
  const requests = await mockNewStudy(page);
  await page.goto('/');
  const start = page.getByRole('button', { name: 'Start the study' });
  const modal = page.getByRole('dialog', { name: 'Before you begin' });
  await start.click();
  await expect(modal).toBeVisible();
  await expect(modal.getByRole('listitem')).toHaveCount(3);
  await expect(page.getByRole('checkbox', { name: /Don't show again/ })).not.toBeChecked();
  await expect(page.getByAltText('Dog to observe for this round')).toHaveCount(0);
  expect(requests).toEqual({ starts: 0, views: 0 });
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(modal).not.toBeVisible();
  await expect(start).toBeFocused();
  expect(requests.starts).toBe(0);
  await start.click();
  await page.keyboard.press('Escape');
  await expect(modal).not.toBeVisible();
  expect(requests.starts).toBe(0);
  await start.click();
  await page.getByRole('button', { name: 'Begin study', exact: true }).click();
  await expect(page.getByAltText('Dog to observe for this round')).toBeVisible();
  expect(requests.starts).toBe(1);
  await page.reload();
  await start.click();
  await expect(modal).toBeVisible();
  expect(requests.starts).toBe(1);
});

test('dont show again persists after reload, but cancelling does not save it', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const requests = await mockNewStudy(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Start the study' }).click();
  await page.getByRole('checkbox', { name: /Don't show again/ }).check();
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.getByRole('button', { name: 'Start the study' }).click();
  const modal = page.getByRole('dialog', { name: 'Before you begin' });
  await expect(modal).toBeVisible();
  await expect(page.getByRole('checkbox', { name: /Don't show again/ })).not.toBeChecked();
  await page.getByRole('checkbox', { name: /Don't show again/ }).check();
  await page.screenshot({ path: 'test-results/instructions-mobile.png', fullPage: true });
  expect(await modal.evaluate(element => element.scrollWidth <= element.clientWidth)).toBeTruthy();
  await page.getByRole('button', { name: 'Begin study', exact: true }).click();
  await expect(page.getByAltText('Dog to observe for this round')).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Start the study' }).click();
  await expect(page.getByAltText('Dog to observe for this round')).toBeVisible();
  await expect(modal).toHaveCount(0);
  expect(requests.starts).toBe(2);
});

test('blocked browser storage does not prevent starting the study', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('Storage blocked', 'SecurityError'); } });
  });
  await mockNewStudy(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Start the study' }).click();
  await expect(page.getByRole('dialog', { name: 'Before you begin' })).toBeVisible();
  await page.getByRole('checkbox', { name: /Don't show again/ }).check();
  await page.getByRole('button', { name: 'Begin study', exact: true }).click();
  await expect(page.getByAltText('Dog to observe for this round')).toBeVisible();
});
