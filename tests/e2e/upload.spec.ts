import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { createWork, login } from './helpers';

const sample = 'tests/e2e/fixtures/page1.jpg';

test('권한이 없거나 경로가 잘못된 요청은 올리기 전에 거절', async ({ page, request }) => {
  for (const address of ['/api/upload', '/api/local-upload']) {
    expect((await request.post(address)).status()).toBe(401);
  }
  await login(page);
  const result = await page.request.post('/api/upload', {
    data: { type: 'blob.generate-client-token', payload: { pathname: 'data/invalid/library/t.json' } },
  });
  expect(result.status()).toBe(400);
  expect((await page.request.post('/api/local-upload?key=data/test.jpg')).status()).toBe(400);
});

test('사본 4장의 자연 정렬, 이동, 실패한 전송만 재시도, 전체 완료 후 공개', async ({ page, request }) => {
  const slug = 'upload-' + Date.now();
  await login(page);
  const workId = await createWork(page, slug);
  const work = '/admin/works/' + workId;
  await page.goto(work + '/new');
  await expect(page.getByTestId('ep-number')).toHaveValue('1');
  const buffer = await readFile(sample);
  await expect(page.getByTestId('ep-files')).toBeEnabled();
  await page.getByTestId('ep-files').setInputFiles([10, 2, 1, 8].map(n => ({
    name: 'original-' + n + '.jpg', mimeType: 'image/jpeg', buffer,
  })));
  const cuts = page.getByTestId('ep-cut');
  await expect(cuts).toHaveCount(4);
  await expect(cuts.locator('strong')).toHaveText(['original-1.jpg', 'original-2.jpg', 'original-8.jpg', 'original-10.jpg']);
  await expect(cuts.locator('.up-size')).toHaveCount(4);
  await expect(cuts.first()).toContainText(/원본 .* → /);
  await page.getByRole('button', { name: '1번째 컷 아래로' }).click();
  await expect(cuts.first()).toContainText('original-2.jpg');
  await expect(page.getByTestId('ep-bytes')).toContainText('4컷');
  await page.getByTestId('ep-title').fill('옮긴 첫 화');
  await page.setViewportSize({ width: 320, height: 568 });
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);

  const attempts: string[] = [];
  await page.route('**/api/local-upload?**', async route => {
    const key = new URL(route.request().url()).searchParams.get('key') ?? '';
    attempts.push(key);
    if (attempts.length === 1) await route.fulfill({ status: 503 });
    else await route.continue();
  });
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  let waiting = false;
  await page.route('**' + work + '/new', async route => {
    if (route.request().method() === 'POST' && route.request().headers()['next-action']) {
      waiting = true;
      await gate;
    }
    await route.continue();
  });
  await page.getByTestId('ep-save').click();
  try {
    await expect.poll(() => waiting, { timeout: 15000 }).toBe(true);
    expect(attempts).toHaveLength(7);
    expect(new Set(attempts).size).toBe(7);
    expect(attempts.some(key => key.includes('original'))).toBe(false);
    expect(await (await request.get('/')).text()).not.toContain(slug);
    expect(await (await request.get('/w/' + slug)).text()).not.toContain('옮긴 첫 화');
  } finally {
    release();
  }
  await expect(page).toHaveURL(work);
  await expect(page.getByTestId('admin-ep-1')).toContainText('옮긴 첫 화');
  expect(await (await request.get('/')).text()).toContain(slug);
  expect(await (await request.get('/w/' + slug)).text()).toContain('옮긴 첫 화');
  await page.goto('/w/' + slug + '/1');
  const first = page.getByAltText('1화 1번째 컷', { exact: true });
  await expect(first).toHaveAttribute('src', /\.webp$/);
  const response = await request.get((await first.getAttribute('src'))!);
  expect(response.status()).toBe(200);
  expect(response.headers()['content-type']).toContain('image/webp');
  expect((await response.body()).byteLength).toBeLessThan(buffer.byteLength);
});

test('WebP 미지원 모의 환경에서 긴 PNG를 흰 바탕 JPEG 조각으로 변환', async ({ page }) => {
  await login(page);
  const workId = await createWork(page, 'long-' + Date.now());
  const work = '/admin/works/' + workId;
  await page.goto(work + '/new');
  await expect(page.getByTestId('ep-number')).toBeVisible();
  const image = await page.evaluate(() => {
    const original = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = function (callback, type, quality) {
      original.call(this, callback, type === 'image/webp' ? 'image/png' : type, quality);
    };
    const canvas = document.createElement('canvas');
    canvas.width = 720;
    canvas.height = 4001;
    return canvas.toDataURL().split(',')[1];
  });
  await expect(page.getByTestId('ep-files')).toBeEnabled();
  await page.getByTestId('ep-files').setInputFiles({ name: 'long.png', mimeType: 'image/png', buffer: Buffer.from(image, 'base64') });
  const cuts = page.getByTestId('ep-cut');
  await expect(cuts).toHaveCount(3);
  await expect(cuts.nth(0)).toContainText('720 × 1334');
  await expect(cuts.nth(2)).toContainText('720 × 1333');
  await page.getByTestId('ep-save').click();
  await expect(page).toHaveURL(work);
  await page.getByTestId('admin-ep-1').click();
  const first = cuts.first().locator('img');
  await expect(first).toHaveAttribute('src', /\.jpg$/);
  const rgb = await first.evaluate(async element => {
    const img = element as HTMLImageElement;
    await img.decode();
    const context = document.createElement('canvas').getContext('2d')!;
    context.drawImage(img, 0, 0);
    return Array.from(context.getImageData(0, 0, 1, 1).data);
  });
  expect(rgb).toEqual([255, 255, 255, 255]);
});
