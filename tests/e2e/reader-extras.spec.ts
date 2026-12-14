import { expect, test, type Page } from '@playwright/test';
import { STORAGE_KEY } from '../../src/core/progress';

async function openViewer(page: Page) {
  await page.goto('/w/music/1');
  const viewer = page.locator('#viewer[data-ready="true"]:visible');
  await expect(viewer).toBeVisible();
  return viewer;
}

function getScroll(page: Page) {
  return page.evaluate(() => window.scrollY);
}

test('홈 화면 설치 정보와 실제 PNG 해상도', async ({ request }) => {
  const response = await request.get('/manifest.webmanifest');
  expect(response.ok()).toBe(true);
  const manifest = await response.json();
  expect(manifest).toMatchObject({ name: '툰서랍', short_name: '툰서랍', start_url: '/', display: 'standalone' });
  expect(manifest.theme_color).toMatch(/^#2f4bff$/i);
  expect(manifest.background_color).toMatch(/^#f3f4f7$/i);
  for (const [path, size] of [
    ['/icon-192.png', 192], ['/icon-512.png', 512], ['/maskable-512.png', 512], ['/apple-icon.png', 180],
  ] as const) {
    if (size !== 180) {
      const descriptor = { src: path, sizes: `${size}x${size}`, type: 'image/png' };
      if (path.includes('maskable')) Object.assign(descriptor, { purpose: 'maskable' });
      expect(manifest.icons).toContainEqual(expect.objectContaining(descriptor));
    }
    const icon = await request.get(path);
    expect(icon.ok()).toBe(true);
    expect(icon.headers()['content-type']).toContain('image/png');
    const bytes = await icon.body();
    expect(bytes.subarray(1, 4).toString()).toEqual('PNG');
    // PNG의 IHDR에 기록된 폭과 높이도 확인한다.
    expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([size, size]);
  }
});

for (const [action, speed] of [['터치', 'slow'], ['휠', 'normal'], ['키보드', 'fast']]) {
  test(`자동으로 내려가다가 ${action} 입력을 받으면 멈춘다`, async ({ page }) => {
    const viewer = await openViewer(page);
    const auto = viewer.locator('#vAuto');
    await viewer.locator('#vSpeed').selectOption(speed);
    await expect(auto).toHaveAttribute('aria-pressed', 'false');
    await auto.tap();
    await expect(auto).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(() => getScroll(page)).toBeGreaterThan(20);
    if (action === '터치') await page.touchscreen.tap(195, 420);
    if (action === '휠') await page.mouse.wheel(0, 24);
    if (action === '키보드') await page.keyboard.press('a');
    await expect(auto).toHaveAttribute('aria-pressed', 'false');
    const [before, after] = await page.evaluate(async () => {
      const nextFrame = () => new Promise(resolve => requestAnimationFrame(resolve));
      // 휠의 마지막 스크롤 이벤트가 전달된 뒤 프레임 사이의 변화를 잰다.
      await nextFrame();
      await nextFrame();
      const start = window.scrollY;
      for (let i = 0; i < 6; i++) await nextFrame();
      return [start, window.scrollY];
    });
    expect(after).toEqual(before);
  });
}

test('진행 막대를 눌러 중간으로 이동하고 키보드로 처음과 끝으로 간다', async ({ page }) => {
  const viewer = await openViewer(page);
  const slider = viewer.getByRole('slider');
  const box = await slider.boundingBox();
  expect(box!.height).toBeGreaterThanOrEqual(44);
  await slider.click();
  await expect(slider).toHaveAttribute('aria-valuenow', '50');
  const max = await page.evaluate(() => document.documentElement.scrollHeight - document.documentElement.clientHeight);
  await expect.poll(async () => Math.abs(await getScroll(page) - max / 2)).toBeLessThanOrEqual(1);
  await slider.press('ArrowRight');
  await expect.poll(() => getScroll(page)).toBeGreaterThan(max / 2 + 1);
  await slider.press('ArrowLeft');
  await expect(slider).toHaveAttribute('aria-valuenow', '50');
  await slider.press('Home');
  await expect.poll(() => getScroll(page)).toBe(0);
  await slider.press('End');
  await expect.poll(() => getScroll(page)).toBe(max);
  await expect(viewer).toHaveAttribute('data-bars', 'on');
  await expect.poll(() => page.evaluate(name => {
    const value = JSON.parse(localStorage.getItem(name) ?? '{}');
    return value.prog?.[value.last]?.done;
  }, STORAGE_KEY)).toBe(true);
});

test('화면 켜 두기는 지원할 때만 보이고, 요청 거절 시에도 읽을 수 있다', async ({ page }) => {
  const errors: Error[] = [];
  page.on('pageerror', e => errors.push(e));
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'wakeLock', {
      value: {
        async request(mode: string) {
          document.documentElement.dataset.requestedLock = mode;
          throw new DOMException('모의 절전 상태', 'NotAllowedError');
        },
      },
    });
  });
  const viewer = await openViewer(page);
  const button = viewer.getByRole('button', { name: '화면 켜 두기' });
  await expect(button).toHaveAttribute('aria-pressed', 'false');
  await button.tap();
  await expect(page.locator('html')).toHaveAttribute('data-requested-lock', 'screen');
  await page.reload();
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('html')).toHaveAttribute('data-requested-lock', 'screen');
  await button.tap();
  await expect(button).toHaveAttribute('aria-pressed', 'false');
  expect(errors).toEqual([]);
});

test('화면 켜 두기를 지원하지 않는 기기에서는 단추를 감춘다', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'wakeLock', { value: undefined }));
  const viewer = await openViewer(page);
  await expect(viewer.locator('#vAwake')).toHaveCount(0);
});

test('저장 공간이 막혀도 작품을 읽고 다음 화로 갈 수 있다', async ({ page }) => {
  const errors: Error[] = [];
  page.on('pageerror', e => errors.push(e));
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() { throw new DOMException('기기 저장소 차단', 'SecurityError'); },
    });
  });
  const viewer = await openViewer(page);
  await viewer.locator('#vNext').tap();
  await expect(page).toHaveURL('/w/music/2');
  await expect(viewer.locator('#vNo')).toHaveText('2화');
  await expect(viewer.locator('#vCuts img').first()).toHaveJSProperty('naturalWidth', 1080);
  expect(errors).toEqual([]);
});

test('지원하지 않는 화 번호로 들어오면 작품 홈으로 이동한다', async ({ page }) => {
  for (const no of ['0', '99', 'abc']) {
    await page.goto(`/w/music/${no}`);
    await expect(page).toHaveURL('/w/music');
    await expect(page.locator('#work:visible #readBtn')).toBeVisible();
  }
});

test('끝에 닿으면 자동 읽기가 멈추고 위아래 띠가 보인다', async ({ page }) => {
  const viewer = await openViewer(page);
  await viewer.locator('#vSpeed').selectOption('fast');
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight - innerHeight - 55));
  await expect(viewer.locator('#vEndK')).toBeInViewport();
  await viewer.locator('#vAuto').tap();
  await expect.poll(() => page.evaluate(() =>
    document.documentElement.scrollHeight - innerHeight - window.scrollY
  )).toBeLessThanOrEqual(1);
  await expect(viewer.locator('#vAuto')).toHaveAttribute('aria-pressed', 'false');
  await expect(viewer).toHaveAttribute('data-bars', 'on');
});

test('동작 줄이기와 키보드 초점으로 숨은 띠를 다시 연다', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const viewer = await openViewer(page);
  await page.evaluate(() => window.scrollTo(0, 900));
  await expect(viewer).toHaveAttribute('data-bars', 'off');
  await expect(viewer.locator('.vbar').first()).toHaveCSS('transition-duration', '0s');
  await page.keyboard.press('Tab');
  await expect(viewer).toHaveAttribute('data-bars', 'on');
  await expect(viewer.locator('#vBack')).toBeInViewport();
});
