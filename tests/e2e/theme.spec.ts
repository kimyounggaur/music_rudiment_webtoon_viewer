import { expect, test } from '@playwright/test';

test('서재에서 고른 화면 모드가 작품과 뷰어에도 적용되고 다시 열어도 유지된다', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  await page.getByRole('button', { name: '다크 모드' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByRole('button', { name: '다크 모드' })).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.goto('/w/music');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('#work').getByRole('button', { name: '다크 모드' })).toHaveAttribute('aria-pressed', 'true');
  await page.goto('/w/music/1');
  await expect(page.locator('#viewer[data-ready=true]')).toBeVisible();
  await expect(page.locator('#viewer')).toHaveAttribute('data-bg', 'black');
  await page.locator('#viewer').getByRole('button', { name: '화이트 모드로 바꾸기' }).click();
  await expect(page.locator('#viewer')).toHaveAttribute('data-bg', 'white');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.reload();
  await expect(page.locator('#viewer')).toHaveAttribute('data-bg', 'white');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.goto('/admin/login');
  await expect(page.getByRole('button', { name: '화이트 모드' })).toHaveAttribute('aria-pressed', 'true');
  await page.goto('/w/music/1');
  await expect(page.locator('#viewer[data-ready=true]')).toBeVisible();
  await page.locator('#viewer').getByRole('button', { name: '다크 모드로 바꾸기' }).click();
  await expect(page.locator('#viewer')).toHaveAttribute('data-bg', 'black');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('선택 전에는 기기 설정을 따르고 직접 고르면 기기 설정보다 우선한다', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  await expect(page.getByRole('button', { name: '다크 모드' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(14, 16, 20)');
  await page.getByRole('button', { name: '화이트 모드' }).click();
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(243, 244, 247)');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.getByRole('button', { name: '화이트 모드' })).toHaveAttribute('aria-pressed', 'true');
});

test('다른 탭에서도 화면 모드가 바뀌고 읽은 기록을 지워도 선택을 보존한다', async ({ page, context }) => {
  await page.goto('/w/music/1');
  await expect(page.locator('#viewer[data-ready=true]')).toBeVisible();
  const other = await context.newPage();
  await other.goto('/w/music');
  await other.locator('#work').getByRole('button', { name: '화이트 모드' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('#viewer')).toHaveAttribute('data-bg', 'white');
  await other.locator('#work').getByRole('button', { name: '다크 모드' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('#viewer')).toHaveAttribute('data-bg', 'black');
  await other.locator('#resetBtn').click();
  await expect(other.locator('html')).toHaveAttribute('data-theme', 'dark');
  await other.reload();
  await expect(other.locator('#work').getByRole('button', { name: '다크 모드' })).toHaveAttribute('aria-pressed', 'true');
});

for (const path of ['/', '/w/music', '/w/music/1', '/admin/login']) {
  test(`작은 화면에서 모드 버튼과 헤더가 잘리지 않는다 (${path})`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto(path);
    if (path === '/w/music/1') {
      const viewer = page.locator('#viewer[data-ready=true]:visible');
      await expect(viewer).toBeVisible();
      const button = viewer.locator('#vBg');
      await expect(button).toHaveCount(1);
      await expect(button).toBeInViewport();
      const rect = await button.boundingBox();
      expect(rect!.width).toBeGreaterThanOrEqual(44);
      expect(rect!.height).toBeGreaterThanOrEqual(44);
      const titleBox = await viewer.locator('.vtitle').boundingBox();
      expect(titleBox!.width).toBeGreaterThanOrEqual(70);
    } else {
      const container = page.locator(path === '/' ? '#lib:visible' : path === '/w/music' ? '#work:visible' : '.admin-shell:visible');
      const buttons = container.getByRole('group', { name: '화면 모드' }).getByRole('button');
      await expect(buttons).toHaveCount(2);
      await expect(buttons.nth(0)).toBeInViewport();
      await expect(buttons.nth(1)).toBeInViewport();
      for (const button of await buttons.all()) {
        const rect = await button.boundingBox();
        expect(rect!.width).toBeGreaterThanOrEqual(44);
        expect(rect!.height).toBeGreaterThanOrEqual(44);
      }
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  });
}
