import { expect, test, type Page } from '@playwright/test';

// 캐시 컴포넌트가 앞 화면을 숨긴 채 둘 수 있어 현재 보이는 경로에 한정한다.
const viewer = (page: Page) => page.locator('#viewer[data-ready="true"]:visible');
const cuts = (page: Page) => viewer(page).locator('#vCuts .cut');
const work = (page: Page) => page.locator('#work:visible');
const y = (page: Page) => page.evaluate(() => window.scrollY);

async function onEpisode(page: Page, no: number) {
  await expect(page).toHaveURL(`/w/music/${no}`);
  await expect(viewer(page).locator('#vNo')).toHaveText(`${no}화`);
}

async function openEpisode(page: Page, no = 1) {
  await page.goto(`/w/music/${no}`);
  await onEpisode(page, no);
}

async function scrolled(page: Page) {
  await openEpisode(page);
  await page.evaluate(() => window.scrollTo(0, 300));
  await expect.poll(() => y(page)).toBe(300);
  await page.evaluate(() => window.scrollTo(0, 900));
  await expect(viewer(page)).toHaveAttribute('data-bars', 'off');
  await expect.poll(() => y(page)).toBe(900);
}

async function showBars(page: Page) {
  await page.touchscreen.tap(195, 420);
  await expect(viewer(page)).toHaveAttribute('data-bars', 'on');
  await expect(viewer(page).locator('#vBack')).toBeInViewport();
}

async function leaveFirst(page: Page) {
  await scrolled(page);
  await showBars(page);
  await viewer(page).locator('#vBack').tap();
  await expect(page).toHaveURL('/w/music');
  await expect(work(page).locator('#readBtn')).toBeVisible();
}

async function goToEnd(page: Page) {
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect(viewer(page).locator('#vEndK')).toBeInViewport();
  await expect(viewer(page)).toHaveAttribute('data-bars', 'on');
}

async function throughThird(page: Page) {
  await openEpisode(page);
  await goToEnd(page);
  await viewer(page).locator('#vEndNext').tap();
  await onEpisode(page, 2);
  await viewer(page).locator('#vNext').tap();
  await onEpisode(page, 3);
  await viewer(page).locator('#vList').tap();
  await expect(page).toHaveURL('/w/music');
}

test('[T-08] 첫 화 보기 → 1화 주소로 이동하고 띠 표시', async ({ page }) => {
  await page.goto('/w/music');
  await work(page).locator('#readBtn').tap();
  await onEpisode(page, 1);
  await expect(work(page)).toHaveCount(0);
  await expect(viewer(page)).toHaveAttribute('data-bars', 'on');
  await expect(viewer(page).locator('#vBack')).toBeInViewport();
  await expect(viewer(page).locator('#vList')).toBeInViewport();
  const top = await viewer(page).locator('.vrow').first().boundingBox();
  const first = await cuts(page).first().boundingBox();
  expect(first!.y).toBeGreaterThanOrEqual(top!.y + top!.height);
});

test('[T-09] 컷 4장, 높이는 정수 화소', async ({ page }) => {
  await openEpisode(page);
  await expect(cuts(page)).toHaveCount(4);
  const heights = await cuts(page).evaluateAll(nodes => nodes.map(n => n.getBoundingClientRect().height));
  expect(heights).toEqual(Array(4).fill(Math.round(390 * 1920 / 1080)));
});

test('[T-10] 첫 컷 이미지가 열림(1080)', async ({ page }) => {
  await openEpisode(page);
  const images = cuts(page).locator('img');
  await expect(images.first()).toHaveJSProperty('naturalWidth', 1080);
  await expect(images.first()).toHaveAttribute('loading', 'eager');
  await expect(images.first()).toHaveAttribute('fetchpriority', 'high');
  await expect(images.first()).toHaveAttribute('alt', '1화 1번째 컷');
  await expect(images.nth(1)).toHaveAttribute('loading', 'lazy');
});

test('[T-11] 컷 사이에 틈이 없다', async ({ page }) => {
  await openEpisode(page);
  const rects = await cuts(page).locator('img').evaluateAll(images =>
    images.map(img => img.getBoundingClientRect().toJSON()));
  expect(rects).toHaveLength(4);
  for (let i = 1; i < rects.length; i++) expect(rects[i].top).toBe(rects[i - 1].bottom);
});

test('[T-12] 내려 읽으면 띠가 들어간다', async ({ page }) => {
  await scrolled(page);
  await expect(viewer(page).locator('#vBack')).not.toBeInViewport();
  await expect(viewer(page).locator('#vList')).not.toBeInViewport();
});

test('[T-13] 화면을 누르면 띠가 나온다', async ({ page }) => {
  await scrolled(page);
  await showBars(page);
  await expect(viewer(page).locator('#vList')).toBeInViewport();
});

test('[T-14] 컷 번호 표시', async ({ page }) => {
  await scrolled(page);
  await showBars(page);
  await expect(viewer(page).locator('#vCount')).toHaveText('2 / 4 컷');
});

test('[T-15] 다시 누르면 띠가 들어간다', async ({ page }) => {
  await scrolled(page);
  await showBars(page);
  await page.touchscreen.tap(195, 420);
  await expect(viewer(page)).toHaveAttribute('data-bars', 'off');
});

test('[T-16] ‹ 를 누르면 뷰어에서 작품 홈 주소로 복귀', async ({ page }) => {
  await leaveFirst(page);
  await expect(page.locator('#viewer:visible')).toHaveCount(0);
  await expect(work(page).locator('#readBtn')).toBeInViewport();
});

test("[T-17] 1화가 '읽는 중 n%'", async ({ page }) => {
  await leaveFirst(page);
  const ep = work(page).locator('.ep[data-ep="1"]');
  await expect(ep).toHaveAttribute('data-state', 'reading');
  await expect(ep.locator('.st')).toHaveText(/^읽는 중 [1-9]\d?%$/);
});

test("[T-18] 단추가 '이어 보기 · 1화'", async ({ page }) => {
  await leaveFirst(page);
  await expect(work(page).locator('#readBtn')).toHaveText('이어 보기 · 1화');
});

test('[T-19] 다시 열면 읽던 자리(900)', async ({ page }) => {
  await leaveFirst(page);
  await work(page).locator('.ep[data-ep="1"]').tap();
  await onEpisode(page, 1);
  await expect.poll(async () => Math.abs(await y(page) - 900)).toBeLessThanOrEqual(1);
  await page.reload();
  await onEpisode(page, 1);
  await expect.poll(async () => Math.abs(await y(page) - 900)).toBeLessThanOrEqual(1);
});

function anchor(page: Page) {
  return cuts(page).evaluateAll(nodes => {
    const boxes = nodes.map(n => n.getBoundingClientRect());
    const i = boxes.findIndex(box => box.top <= 0 && box.bottom > 0);
    return { i, ratio: i < 0 ? -1 : -boxes[i].top / boxes[i].height };
  });
}

test('[T-20] 가로로 돌려도 같은 컷·같은 자리', async ({ page }) => {
  await scrolled(page);
  const before = await anchor(page);
  expect(before.i).toBe(1);
  for (const size of [{ width: 844, height: 390 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(size);
    await expect(cuts(page).first()).toHaveCSS('width', Math.min(720, size.width) + 'px');
    await expect.poll(async () => {
      const after = await anchor(page);
      return after.i === before.i ? Math.abs(after.ratio - before.ratio) : Infinity;
    }).toBeLessThan(0.003);
  }
});

test('[T-21] 가로 화면에서 컷 폭은 720 이하', async ({ page }) => {
  await openEpisode(page);
  await page.setViewportSize({ width: 844, height: 390 });
  const width = () => cuts(page).first().evaluate(node => node.getBoundingClientRect().width);
  await expect.poll(width).toBeGreaterThan(390);
  expect(await width()).toBeLessThanOrEqual(720);
});

test('[T-22] 끝에 닿으면 띠가 나온다', async ({ page }) => {
  await scrolled(page);
  await goToEnd(page);
  await expect(viewer(page).locator('#vList')).toBeInViewport();
});

test('[T-23] 다음 화 보기 → 2화 맨 위', async ({ page }) => {
  await openEpisode(page);
  await goToEnd(page);
  await viewer(page).locator('#vEndNext').tap();
  await onEpisode(page, 2);
  await expect.poll(() => y(page)).toBe(0);
});

test('[T-24] 2화에서 이전 화·다음 화 단추가 켜져 있다', async ({ page }) => {
  await openEpisode(page, 2);
  for (const [id, n] of [['vPrev', 1], ['vNext', 3]] as const) {
    const link = viewer(page).locator('#' + id);
    await expect(link).toBeEnabled();
    await expect(link).toHaveAttribute('href', `/w/music/${n}`);
  }
});

test('[T-25] 3화에서는 다음 화 단추가 꺼지고 끝 카드에 다음 화가 없다', async ({ page }) => {
  await openEpisode(page, 3);
  await expect(viewer(page).locator('#vNext')).toBeDisabled();
  await goToEnd(page);
  await expect(viewer(page).locator('#vEndNext')).toBeHidden();
  await expect(viewer(page)).toContainText('지금은 여기까지가 마지막 화예요');
});

test('[T-26] 배경을 흰색으로 바꿈', async ({ page }) => {
  await openEpisode(page);
  await expect(viewer(page)).toHaveAttribute('data-bg', 'black');
  await viewer(page).locator('#vBg').tap();
  await expect(viewer(page)).toHaveAttribute('data-bg', 'white');
  await page.reload();
  await expect(viewer(page)).toHaveAttribute('data-bg', 'white');
});

test('[T-27] 1화 읽음, 2화·3화 읽는 중', async ({ page }) => {
  await throughThird(page);
  const first = work(page).locator('.ep[data-ep="1"]');
  await expect(first).toHaveAttribute('data-state', 'done');
  await expect(first.locator('.st')).toHaveText('읽음');
  for (const no of [2, 3]) {
    await expect(work(page).locator(`.ep[data-ep="${no}"]`)).toHaveAttribute('data-state', 'reading');
  }
  await first.tap();
  await onEpisode(page, 1);
  await expect.poll(() => y(page)).toBe(0);
});

test('[T-28] 이어 보기는 마지막으로 연 3화', async ({ page }) => {
  await throughThird(page);
  await expect(work(page).locator('#readBtn')).toHaveText('이어 보기 · 3화');
});

test('[T-30] 서재에 이어 보기 카드', async ({ page }) => {
  await throughThird(page);
  await work(page).locator('.backbtn').tap();
  await expect(page).toHaveURL('/');
  await expect(page.locator('#lib:visible #resumeText')).toHaveText(/^3화/);
  await page.locator('#lib:visible #resume').tap();
  await onEpisode(page, 3);
});

test('[T-31] 새로 고쳐도 기록이 남는다', async ({ page }) => {
  await throughThird(page);
  await work(page).locator('.backbtn').tap();
  await expect(page.locator('#lib:visible #resume')).toBeVisible();
  await page.reload();
  await expect(page.locator('#lib:visible #resume')).toHaveAttribute('href', '/w/music/3');
});

test('[T-32] 뒤로 가기를 하면 뷰어가 닫힌다', async ({ page }) => {
  await page.goto('/');
  await page.locator('#lib a[href="/w/music"]').tap();
  await work(page).locator('#readBtn').tap();
  await onEpisode(page, 1);
  await page.goBack();
  await expect(page).toHaveURL('/w/music');
  await expect(work(page)).toBeVisible();
  await expect(page.locator('#viewer:visible')).toHaveCount(0);
  await page.goBack();
  await expect(page).toHaveURL('/');
  await expect(page.locator('#lib:visible')).toBeVisible();
});

test('[T-36] 뷰어 띠가 320 폭에 들어온다', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await openEpisode(page);
  await page.evaluate(() => document.fonts.ready);
  const rows = viewer(page).locator('.vrow');
  await expect(rows).toHaveCount(2);
  expect(await rows.evaluateAll(items => items.every(row =>
    row.scrollWidth <= row.clientWidth + 1 && row.getBoundingClientRect().right <= innerWidth
  ))).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test.describe('컴퓨터', () => {
  test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1 });

  test('[T-37] 넓은 화면에서 컷 폭 720', async ({ page }) => {
    await openEpisode(page);
    await expect(cuts(page).first()).toHaveCSS('width', '720px');
    const first = await cuts(page).first().boundingBox();
    expect(first!.x).toBe((1280 - 720) / 2);
  });
});
