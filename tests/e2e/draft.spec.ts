import { expect, test } from '@playwright/test';
import type { Library, WorkManifest } from '../../src/core/manifest';
import { STORAGE_KEY } from '../../src/core/progress';
import { login } from './helpers';

type Export = { library: Library; works: WorkManifest[] };

function draft(data: Export) {
  const work = data.library.works.find(w => w.slug === 'rhythm')!;
  const episode = data.works.find(m => m.workId === work.id)!.episodes.find(ep => ep.no === 2)!;
  return { work, episode };
}

test('서재·작품·뷰어의 HTML과 RSC에서 준비 중인 제목과 이미지 경로를 제외한다', async ({ page, request }) => {
  await login(page);
  const data = await (await page.request.get('/admin/export')).json() as Export;
  const { work, episode } = draft(data);
  expect(episode.status).toBe('draft');
  const protectedTexts = ['SECRET-DRAFT-EPISODE', 'SECRET-DRAFT-WORK', 'NO-PUBLIC-EPISODES',
    'img/' + work.id + '/' + episode.id + '/'];
  for (const w of data.library.works) {
    if (w.slug === 'hidden' || w.slug === 'empty') protectedTexts.push('img/' + w.id + '/');
  }
  for (const path of ['/', '/w/rhythm', '/w/rhythm/1', '/w/rhythm/2', '/w/hidden', '/w/empty']) {
    for (const rsc of [false, true]) {
      // Next follows its RSC variant redirect, adding _rsc if required.
      const response = await request.get(path, { headers: rsc ? { RSC: '1' } : {} });
      expect(response.headers()['content-type']).toContain(rsc ? 'text/x-component' : 'text/html');
      const raw = await response.text();
      for (const text of protectedTexts) expect(raw, path).not.toContain(text);
      if (!rsc && ['/w/hidden', '/w/empty'].includes(path)) {
        expect(raw).toContain('없는 작품');
        expect(raw).toContain('noindex');
      }
    }
  }
  const key = work.id + '/' + episode.id;
  await page.addInitScript(({ key, name }) => {
    const entry = { cut: 1, ratio: 0.2, pct: 31, done: false, at: new Date().toISOString() };
    localStorage.setItem(name, JSON.stringify({ prog: { [key]: entry }, last: key }));
  }, { key, name: STORAGE_KEY });
  await page.goto('/');
  await expect(page.locator('#lib a[href="/w/rhythm/2"]')).toHaveCount(0);
  await page.goto('/w/rhythm/2');
  await expect(page).toHaveURL('/w/rhythm');
  await expect(page.locator('#readBtn')).toHaveAttribute('href', '/w/rhythm/1');
});

test('준비 중인 화를 공개했다가 감추면 첫 공개일은 유지된다', async ({ page, request }) => {
  await login(page);
  await page.getByTestId('admin-work-rhythm').click();
  const toggle = page.getByTestId('toggle-ep-2');
  const current = async () => draft(await (await page.request.get('/admin/export')).json()).episode;
  let date: string | null = null;
  try {
    await expect(toggle).toHaveText('공개로 바꾸기');
    await toggle.click();
    await expect(toggle).toHaveText('준비 중으로 바꾸기');
    date = (await current()).publishedAt;
    expect(date).toBeTruthy();
    expect(await (await request.get('/w/rhythm')).text()).toContain('SECRET-DRAFT-EPISODE');
  } finally {
    if ((await current()).status === 'public') {
      await toggle.click();
      await expect(toggle).toHaveText('공개로 바꾸기');
    }
  }
  expect((await current()).publishedAt).toEqual(date);
  expect(await (await request.get('/w/rhythm')).text()).not.toContain('SECRET-DRAFT-EPISODE');
});
