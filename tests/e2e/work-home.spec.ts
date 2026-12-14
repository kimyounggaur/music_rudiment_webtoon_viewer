import { expect, test, type Page } from '@playwright/test';
import { STORAGE_KEY } from '../../src/core/progress';

async function workHome(page: Page) {
  await page.goto('/w/music');
  const work = page.locator('#work:visible');
  await expect(work.locator('#readBtn')).toBeVisible();
  return work;
}

function episodeOrder(page: Page) {
  return page.locator('#work:visible #eps li').evaluateAll(rows =>
    rows.map(row => row.getAttribute('data-id')));
}

test('[T-04] 표지를 누르면 작품 홈', async ({ page }) => {
  await page.goto('/');
  await page.locator('#lib a.book[href="/w/music"]').tap();
  await expect(page).toHaveURL('/w/music');
  await expect(page.locator('#work:visible')).toContainText('오선 위의 하루');
  await expect(page.locator('#lib:visible')).toHaveCount(0);
});

test("[T-05] 처음 단추는 '첫 화 보기'", async ({ page }) => {
  const work = await workHome(page);
  await expect(work.locator('#readBtn')).toHaveText('첫 화 보기');
  await expect(work.locator('#readBtn')).toHaveAttribute('href', '/w/music/1');
});

test('[T-06] 기본 정렬은 최신 화부터', async ({ page }) => {
  await workHome(page);
  await expect.poll(() => episodeOrder(page)).toEqual(['3', '2', '1']);
});

test('[T-07] 작품 홈 가로 넘침 없음(390)', async ({ page }) => {
  await workHome(page);
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => [innerWidth, document.documentElement.scrollWidth])).toEqual([390, 390]);
});

test('[T-29] 정렬을 바꾸면 1화부터', async ({ page }) => {
  const work = await workHome(page);
  await work.locator('#sortBtn').tap();
  await expect.poll(() => episodeOrder(page)).toEqual(['1', '2', '3']);
  await page.reload();
  await expect.poll(() => episodeOrder(page)).toEqual(['1', '2', '3']);
});

test('[T-33] 읽은 기록 지우기', async ({ page }) => {
  // 작품·화 ID는 무작위이므로 실제 뷰어에서 이 화의 저장 키를 먼저 구한다.
  await page.goto('/w/music/1');
  await expect(page.locator('#viewer[data-ready=true]')).toBeVisible();
  const key = await page.evaluate(name => JSON.parse(localStorage.getItem(name) ?? '{}').last, STORAGE_KEY);
  expect(key).toMatch(/^w_\w+\/e_\w+$/);
  await page.addInitScript(({ key, name }) => {
    if (location.pathname !== '/w/music') return;
    const entry = { cut: 1, ratio: .2, pct: 45, done: false, at: new Date().toISOString() };
    localStorage.setItem(name, JSON.stringify({
      prog: { [key]: entry, 'w_another1/e_another1': { ...entry, pct: 100, done: true } },
      last: key, sort: 'old', bg: 'white',
    }));
  }, { key, name: STORAGE_KEY });
  const work = await workHome(page);
  await expect(work.locator('#readBtn')).toHaveText('이어 보기 · 1화');
  await expect(work.locator('.ep[data-ep="1"] .st')).toHaveText('읽는 중 45%');
  await work.locator('#resetBtn').tap();
  await expect(work.locator('#readBtn')).toHaveText('첫 화 보기');
  await expect(work.locator('.ep[data-state="new"]')).toHaveCount(3);
  const saved = await page.evaluate(name => JSON.parse(localStorage.getItem(name) ?? '{}'), STORAGE_KEY);
  expect(saved.prog).toEqual({});
  expect(saved).toMatchObject({ last: null, sort: 'old', bg: 'white' });
});

test('[T-35] 작품 홈 가로 넘침 없음(320)', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await workHome(page);
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => [innerWidth, document.documentElement.scrollWidth])).toEqual([320, 320]);
});

for (const slug of ['hidden', 'empty', 'missing-work']) {
  test(`공개할 수 없는 작품은 없는 작품과 같은 화면, 검색 제외 (${slug})`, async ({ page }) => {
    const response = await page.goto(`/w/${slug}`);
    expect(response?.status()).toBe(200);
    await expect(page.getByText(/없는 작품/).first()).toBeVisible();
    await expect(page.locator('meta[name="robots"][content*="noindex"]').first()).toBeAttached();
  });
}
