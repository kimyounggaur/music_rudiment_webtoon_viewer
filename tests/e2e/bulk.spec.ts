import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { Uint8ArrayReader, Uint8ArrayWriter, ZipWriter } from '@zip.js/zip.js';
import type { WorkManifest } from '../../src/core/manifest';
import { createWork, login } from './helpers';

async function openBulk(page: Page, slug: string) {
  await login(page);
  const workId = await createWork(page, slug);
  await page.goto(`/admin/works/${workId}/bulk`);
  await expect(page.getByRole('heading', { name: '원고 고르기' })).toBeVisible();
  return workId;
}

async function episodes(page: Page, workId: string) {
  const response = await page.request.get('/admin/export');
  expect(response.ok()).toBe(true);
  const { works }: { works: WorkManifest[] } = await response.json();
  return works.find(work => work.workId === workId)!.episodes;
}

test('ZIP에서 두 화를 나누고 두 번째 화 전송이 실패하면 그 화부터 다시 올린다', async ({ page }) => {
  const id = await openBulk(page, 'bulk-zip-' + Date.now());
  const writer = new ZipWriter(new Uint8ArrayWriter(), { useWebWorkers: false });
  const picture = await readFile('docs/prototype/thumb1.jpg');
  for (const folder of ['02화', '01화']) {
    for (const n of [10, 2, 1, 8]) {
      await writer.add(`원고/${folder}/${n}.jpg`, new Uint8ArrayReader(picture));
    }
  }
  await writer.add('__MACOSX/._1.jpg', new Uint8ArrayReader(picture));
  await expect(page.getByTestId('bulk-zip')).toBeEnabled();
  await page.getByTestId('bulk-zip').setInputFiles({
    name: 'comic.zip', mimeType: 'application/zip', buffer: Buffer.from(await writer.close()),
  });
  const rows = page.getByTestId('bulk-row');
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText('4컷 · 원본');
  await expect(rows.first().getByLabel('화 번호')).toHaveValue('1');
  await rows.first().getByLabel('제목').fill('첫 번째 화');
  await expect(page.getByTestId('bulk-status')).toHaveValue('draft');
  await rows.last().getByLabel('화 번호').fill('1');
  await expect(page.getByTestId('bulk-submit')).toBeDisabled();
  await rows.last().getByLabel('화 번호').fill('2');

  let uploads = 0;
  const url = '**/api/local-upload**';
  await page.route(url, route => ++uploads <= 6
    ? route.continue() // 1화의 사본 네 장과 썸네일, 작품 표지
    : route.fulfill({ status: 503, body: '' }));
  await page.getByTestId('bulk-submit').click();
  await expect(page.getByTestId('bulk-error')).toContainText('2화');
  expect((await episodes(page, id)).map(e => e.no)).toEqual([1]);

  await page.unroute(url);
  await page.getByTestId('bulk-submit').click();
  await expect(page.getByTestId('bulk-complete')).toContainText('총 2화');
  const saved = await episodes(page, id);
  expect(saved.map(e => [e.no, e.status, e.cuts.length])).toEqual([[1, 'draft', 4], [2, 'draft', 4]]);
  expect(saved[0].title).toBe('첫 번째 화');
  await page.getByRole('link', { name: '화 목록 확인하기' }).click();
  await expect(page.getByTestId('admin-ep-2')).toBeVisible();
});

test('폴더의 번호 없는 화를 직접 채우고 공개로 저장한다', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const id = await openBulk(page, 'bulk-folder-' + Date.now());
  const root = testInfo.outputPath('원고');
  const picture = await readFile('docs/prototype/thumb2.jpg');
  for (const name of ['03화', '예고편']) {
    await mkdir(path.join(root, name), { recursive: true });
    await writeFile(path.join(root, name, '1.jpg'), picture);
  }
  const picker = page.getByTestId('bulk-folder');
  await expect(picker).toBeEnabled();
  await picker.setInputFiles(root);
  await expect(page.getByTestId('bulk-row')).toHaveCount(2);
  await expect(page.getByTestId('bulk-submit')).toBeDisabled();
  const input = page.getByTestId('bulk-row').filter({ hasText: '예고편' }).getByLabel('화 번호');
  await input.fill('4');
  await page.getByTestId('bulk-status').selectOption('public');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByTestId('bulk-submit').click();
  await expect(page.getByTestId('bulk-complete')).toBeVisible();
  expect((await episodes(page, id)).map(e => [e.no, e.status])).toEqual([[3, 'public'], [4, 'public']]);
  await expect(picker).toBeEnabled();
  await picker.setInputFiles(root);
  await expect(page.getByText('3화는 이미 있어요.')).toBeVisible();
  await expect(page.getByTestId('bulk-submit')).toBeDisabled();
});
