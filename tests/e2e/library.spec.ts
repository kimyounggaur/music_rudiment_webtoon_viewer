import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#lib:visible')).toBeVisible();
});

test('[T-01] 처음 화면은 서재', async ({ page }) => {
  await expect(page).toHaveURL('/');
  const library = page.locator('#lib:visible');
  await expect(library.getByRole('heading', { level: 1 })).toHaveText('툰서랍');
  await expect(library.locator('a.book[href="/w/music"]')).toContainText('오선 위의 하루');
  await expect(library.locator('a.book[href="/w/rhythm"]')).toContainText('리듬 탐험대');
  await expect(library.locator('a[href="/w/hidden"], a[href="/w/empty"]')).toHaveCount(0);
  await expect(page.locator('#work:visible, #viewer:visible')).toHaveCount(0);
});

test('[T-02] 처음에는 이어 보기 카드가 없다', async ({ page }) => {
  await expect(page.locator('#resume')).toBeHidden();
});

test('[T-03] 서재 가로 넘침 없음(390)', async ({ page }) => {
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => [innerWidth, document.documentElement.scrollWidth])).toEqual([390, 390]);
});

test('[T-34] 서재 가로 넘침 없음(320)', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => [innerWidth, document.documentElement.scrollWidth])).toEqual([320, 320]);
});

test('다른 탭에서 읽은 위치와 기록 삭제를 서재가 따라간다', async ({ page, context }) => {
  const other = await context.newPage();
  await other.goto('/w/music/2');
  await expect(page.locator('#resume')).toHaveAttribute('href', '/w/music/2');
  await other.goto('/w/music');
  await other.locator('#resetBtn').click();
  await expect(page.locator('#resume')).toBeHidden();
});
