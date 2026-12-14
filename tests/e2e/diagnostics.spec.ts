import { test, expect } from '@playwright/test';
import { login } from './helpers';
import { authEnv } from './test-env';

test('저장소 점검은 관리자 전용이며 실제 목록을 변경하지 않는다', async ({ page, request }) => {
  const url = '/admin/diagnostics';
  const source = await (await request.get(url)).text();
  expect(source).not.toContain('MANIFEST_SECRET');
  expect(source).not.toContain('점검 시작');
  await page.goto(url);
  await expect(page).toHaveURL('/admin/login');
  await login(page);
  const settings = await (await page.request.get(url)).text();
  expect(settings).toContain('MANIFEST_SECRET');
  for (const value of Object.values(authEnv)) expect(settings).not.toContain(value);
  const backup = async () => {
    const response = await page.request.get('/admin/export');
    expect(response.status()).toBe(200);
    const { library, works } = await response.json();
    return { library, works };
  };
  const before = await backup();
  await page.setViewportSize({ width: 320, height: 568 });
  await page.getByRole('link', { name: '저장소 점검' }).click();
  await expect(page).toHaveURL(url);
  await expect(page.getByText('내 컴퓨터 폴더')).toBeVisible();
  await expect(page.getByText('MANIFEST_SECRET')).toBeVisible();
  await page.getByTestId('diagnostics-start').click();
  const summary = page.getByTestId('diagnostics-complete');
  await expect(summary).toContainText('10개 항목 중 10개 통과', { timeout: 30_000 });
  await expect(summary).toContainText(/저장소 호출 \d+회/);
  await expect(page.getByTestId('diagnostic-save-then-read')).toHaveAttribute('data-result', '통과');
  await expect(page.locator('[data-result="통과"]')).toHaveCount(10);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  expect(await backup()).toEqual(before);
});
