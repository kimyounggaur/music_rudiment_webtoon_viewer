import { existsSync } from 'node:fs';
import { readdir } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { createWork, login } from './helpers';
import { STORAGE_KEY } from '../../src/core/progress';

const file = 'tests/e2e/fixtures/page1.jpg';

async function add(page: Page, work: string, count: number) {
  await page.goto(work + '/new');
  await expect(page.getByTestId('ep-files')).toBeEnabled();
  await page.getByTestId('ep-files').setInputFiles(Array(count).fill(file));
  await expect(page.getByTestId('ep-cut')).toHaveCount(count);
  await page.getByTestId('ep-save').click();
  await expect(page).toHaveURL(work);
}

test('화 번호를 바꿔도 이어 읽기 유지, 컷 재배치·교체·추가·제거, 지운 화 파일 정리', async ({ page }) => {
  test.setTimeout(60000);
  const slug = 'editing-' + Date.now();
  await login(page);
  const workId = await createWork(page, slug);
  const work = '/admin/works/' + workId;
  await add(page, work, 3);
  await add(page, work, 1);
  await page.goto('/w/' + slug + '/1');
  await expect(page.locator('#viewer[data-ready=true]')).toBeVisible();
  await page.evaluate(() => scrollTo(0, 325));
  await expect.poll(() => page.evaluate(storage => {
    const store = JSON.parse(localStorage.getItem(storage) ?? '{}');
    return store.prog?.[store.last]?.pct ?? 0;
  }, STORAGE_KEY)).toBeGreaterThan(0);
  await page.goto(work);
  await page.getByTestId('admin-ep-1').click();
  const number = page.getByTestId('ep-number');
  await number.fill('2');
  await expect(page.getByText('2화는 이미 있어요.')).toBeVisible();
  const save = page.getByTestId('ep-save');
  await expect(save).toBeDisabled();
  await number.fill('7');
  await page.getByTestId('ep-title').fill('옮긴 화');
  const rows = page.getByTestId('ep-cut');
  const old = await rows.locator('img').evaluateAll(imgs => imgs.map(img => img.getAttribute('src')!));
  expect(old).toHaveLength(3);
  const directory = '.local-storage-test/' + old[0].slice('/local-img/'.length, old[0].lastIndexOf('/'));
  await page.getByRole('button', { name: '1번째 컷 아래로' }).click();
  await expect(rows.first().locator('img')).toHaveAttribute('src', old[1]);
  await expect(page.getByText(/썸네일은 그대로예요/)).toBeVisible();
  await expect(page.getByTestId('ep-files')).toBeEnabled();
  await page.getByTestId('ep-files').setInputFiles(file);
  await expect(rows).toHaveCount(4);
  await page.getByRole('button', { name: '3번째 컷 빼기' }).click();
  await expect(rows).toHaveCount(3);
  await save.click();
  await expect(page).toHaveURL(work);
  expect(existsSync(old[2].replace('/local-img/', '.local-storage-test/'))).toBe(false);
  await page.goto('/w/' + slug);
  await expect(page.locator('#readBtn')).toHaveText('이어 보기 · 7화');
  await page.locator('#readBtn').click();
  await expect(page.getByAltText('7화 1번째 컷')).toHaveAttribute('src', old[1]);
  await expect(page.getByAltText('7화 2번째 컷')).toHaveAttribute('src', old[0]);
  await expect.poll(() => page.evaluate(() => Math.round(scrollY))).toBeCloseTo(325, -1);

  await page.goto(work);
  await page.getByTestId('admin-ep-7').click();
  const thumbnail = page.getByAltText('화 썸네일');
  await expect(thumbnail).toHaveAttribute('src', /thumb-.*jpg$/);
  const oldThumb = await thumbnail.getAttribute('src');
  await page.getByTestId('replace-1').setInputFiles(file);
  await expect(thumbnail).toHaveAttribute('src', /^blob:/);
  await save.click();
  await expect(page).toHaveURL(work);
  expect(existsSync(oldThumb!.replace('/local-img/', '.local-storage-test/'))).toBe(false);
  expect(existsSync(old[1].replace('/local-img/', '.local-storage-test/'))).toBe(false);
  await page.getByTestId('admin-ep-7').click();
  await page.getByTestId('thumb-pick').setInputFiles(file);
  await page.getByRole('slider', { name: '썸네일 세로' }).press('End');
  await page.getByTestId('thumb-apply').click();
  await expect(thumbnail).toHaveAttribute('src', /^blob:/);
  await save.click();
  await expect(page).toHaveURL(work);
  expect(await readdir(directory)).toHaveLength(4);

  await page.getByTestId('admin-ep-7').click();
  page.once('dialog', async dialog => {
    expect(dialog.message()).toContain('7화와 컷 3장이 지워져요.');
    await dialog.accept();
  });
  await page.getByTestId('ep-delete').click();
  await expect(page).toHaveURL(work);
  expect(await readdir(directory)).toHaveLength(0);
  await expect(page.getByTestId('admin-ep-7')).toHaveCount(0);
  await page.goto('/w/' + slug);
  await expect(page.locator('#eps li')).toHaveCount(1);
  await expect(page.locator('#eps')).not.toContainText('옮긴 화');
  await page.goto('/');
  await expect(page.locator('a.book[href="/w/' + slug + '"] .tab')).toHaveText('1화');
});

test('편집 중 로그인이 풀리면 서버에서 저장을 거절', async ({ page, context }) => {
  await login(page);
  const slug = 'signed-out-' + Date.now();
  const workId = await createWork(page, slug);
  const work = '/admin/works/' + workId;
  await add(page, work, 1);
  await page.getByTestId('admin-ep-1').click();
  await page.getByTestId('ep-title').fill('금지된 변경');
  await context.clearCookies();
  await page.getByTestId('ep-save').click();
  await expect(page.getByTestId('ep-error')).toContainText('관리자 로그인');
  expect(await (await page.request.get('/w/' + slug)).text()).not.toContain('금지된 변경');
});

test('삭제 중 로그인이 풀리면 버튼 옆에 오류를 보이고 화를 지우지 않는다', async ({ page, context }) => {
  await login(page);
  const slug = 'delete-signed-out-' + Date.now();
  const workId = await createWork(page, slug);
  const work = '/admin/works/' + workId;
  await add(page, work, 1);
  await page.getByTestId('admin-ep-1').click();
  await expect(page.getByTestId('ep-error')).toHaveCount(0);
  await context.clearCookies();
  page.once('dialog', dialog => dialog.accept());
  await page.getByTestId('ep-delete').click();
  await expect(page.getByTestId('ep-error')).toBeVisible();
  await expect(page.getByTestId('ep-error')).toContainText('관리자 로그인');
  await page.goto('/w/' + slug);
  await expect(page.locator('#eps .ep[data-ep="1"]')).toContainText('1화');
});
