import { expect, test } from '@playwright/test';
import { login } from './helpers';
import { authEnv } from './test-env';

test('작품 생성, 주소 검사, 2개 창의 수정 충돌, 표지 자르기, 작품 삭제', async ({ page, context }) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 320, height: 568 });
  await login(page);
  await page.getByTestId('new-work').click();
  const slug = 'my-book-' + Date.now();
  await page.getByTestId('work-title').fill('악보 속 우리');
  await page.getByTestId('work-slug').fill('my--toon');
  await page.getByTestId('save-work').click();
  await expect(page.getByTestId('field-error')).toContainText('하이픈');
  await page.getByTestId('work-slug').fill('music');
  await page.getByTestId('save-work').click();
  await expect(page.getByTestId('field-error')).toContainText('이미 다른 작품');
  await page.getByTestId('work-slug').fill(slug);
  await page.getByTestId('save-work').click();
  await expect(page.getByTestId('work-admin')).toBeVisible();
  const dest = page.url();
  await page.goto('/admin');
  await expect(page.getByTestId('admin-work-' + slug)).toContainText('악보 속 우리');
  await page.getByTestId('admin-work-' + slug).click();
  const other = await context.newPage();
  await other.goto(dest);
  await other.getByTestId('edit-work').click();
  await page.getByTestId('edit-work').click();
  await page.getByTestId('work-title').fill('음표 속 우리');
  await page.getByTestId('work-author').fill('지은이');
  await page.getByTestId('work-status').selectOption('draft');
  await page.getByTestId('save-work').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('음표 속 우리');
  await other.getByTestId('work-title').fill('겹치는 편집');
  await other.getByTestId('save-work').click();
  await expect(other.getByText(/다른 창에서 먼저 고쳤어요/)).toBeVisible();
  await expect(other.getByRole('heading', { level: 1 })).toHaveText('음표 속 우리');
  await other.close();
  await page.getByTestId('cover-pick').setInputFiles('tests/e2e/fixtures/page1.jpg');
  await page.getByRole('slider', { name: '표지 세로' }).press('End');
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await page.getByTestId('cover-apply').click();
  await expect(page.getByText('표지를 바꿨어요.')).toBeVisible();
  const image = page.getByTestId('work-admin').locator('img.adm-cover.is-big');
  await expect.poll(() => image.evaluate(node => {
    const img = node as HTMLImageElement;
    return [img.naturalWidth, img.naturalHeight];
  })).toEqual([480, 640]);
  const cover = await image.getAttribute('src');
  page.once('dialog', d => d.accept());
  await page.getByTestId('delete-work').click();
  await expect(page).toHaveURL('/admin');
  await expect(page.getByTestId('admin-work-' + slug)).toHaveCount(0);
  expect((await page.request.get(cover!)).status()).toBe(404);
});

test('작품 로그인 만료 시 열린 화면의 저장 요청을 거절', async ({ page, context }) => {
  await login(page);
  await page.goto('/admin/works/new');
  await page.getByTestId('work-title').fill('로그인 만료');
  await page.getByTestId('work-slug').fill('expired-session');
  await context.clearCookies();
  await page.getByTestId('save-work').click();
  await expect(page.getByText(/로그인이 만료됐어요/)).toBeVisible();
});

test('관리자만 현재 목록을 파일로 받고 설정 값은 포함하지 않는다', async ({ page, request }) => {
  expect((await request.get('/admin/export')).status()).toBe(401);
  await login(page);
  const response = await page.request.get('/admin/export');
  expect(response.status()).toBe(200);
  expect(response.headers()['content-disposition']).toMatch(/^attachment; filename="toon-drawer-list-\d{8}\.json"$/);
  expect(response.headers()['cache-control']).toContain('no-store');
  const raw = await response.text();
  expect(raw).not.toMatch(/data\/|ADMIN_PASSWORD|MANIFEST_SECRET|SESSION_PASSWORD|BLOB_READ_WRITE_TOKEN/);
  for (const value of Object.values(authEnv)) expect(raw).not.toContain(value);
  const parsed = JSON.parse(raw);
  expect(parsed.schema).toBe(1);
  expect(parsed.library.works.length).toBeGreaterThanOrEqual(4);
  expect(parsed.works.length).toBe(parsed.library.works.length);
  await page.getByTestId('scan-orphans').click();
  await expect(page.getByText(/남은 파일 \d+개/)).toBeVisible();
  await page.getByRole('button', { name: '독자 화면 새로고침' }).click();
  await expect(page.getByText('독자 화면을 새로고침했어요.')).toBeVisible();
});

test('사이트 제목과 설명·검색 설정을 바꾸고 원상 복구한다', async ({ page, request }) => {
  await login(page);
  await page.goto('/admin/site');
  const title = page.getByTestId('site-title');
  const description = page.getByTestId('site-description');
  const indexable = page.getByTestId('site-indexable');
  const save = page.getByTestId('save-site');
  const old = { title: await title.inputValue(), description: await description.inputValue(), index: await indexable.isChecked() };
  try {
    await title.fill('작품 서재');
    await description.fill('한 페이지씩 읽어 보세요.');
    await indexable.uncheck();
    await save.click();
    await expect(page.getByText('사이트 설정을 저장했어요.')).toBeVisible();
    const html = await (await request.get('/')).text();
    expect(html).toContain('작품 서재');
    expect(html).toContain('한 페이지씩 읽어 보세요.');
    expect(html).toContain('noindex');
    expect(await (await request.get('/sitemap.xml')).text()).not.toContain('<loc>');
    expect(await (await request.get('/robots.txt')).text()).toMatch(/Disallow: \/\s*$/m);
  } finally {
    await page.reload();
    await title.fill(old.title);
    await description.fill(old.description);
    await indexable.setChecked(old.index);
    await save.click();
    await expect(page.getByText('사이트 설정을 저장했어요.')).toBeVisible();
  }
});
