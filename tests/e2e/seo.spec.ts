import {test,expect} from '@playwright/test';
import { authEnv } from './test-env';

test('검색용 목록과 로봇 규칙은 공개 항목만 내보낸다',async ({request,baseURL})=>{
  const xml = await (await request.get('/sitemap.xml')).text();
  for(const path of ['/', '/w/music', '/w/music/3', '/w/rhythm/1']) expect(xml).toContain('<loc>'+baseURL+path+'</loc>');
  expect(xml).not.toMatch(/\/w\/(empty|hidden|rhythm\/2)|\/admin|SECRET-DRAFT/);
  const robots = await (await request.get('/robots.txt')).text();
  for (const path of ['/admin','/api','/local-img']) expect(robots).toContain('Disallow: '+path);
  expect(robots).toContain('Sitemap: '+baseURL+'/sitemap.xml');
});
test('공유 주소와 표지, 표지가 없을 때 썸네일, 비밀 값과 초안 제외',async({page,baseURL})=>{
  for (const [path,title,asset] of [['/w/music','오선 위의 하루 · 툰서랍','cover-'],['/w/music/1','오선 위의 하루 1화 · 툰서랍','cover-'],['/w/rhythm/1','리듬 탐험대 1화 · 툰서랍','thumb-']]) {
    const response = await page.goto(path);
    const raw = await response!.text();
    for(const value of Object.values(authEnv)) expect(raw).not.toContain(value);
    const og = (prop:string) => page.locator('meta[property="og:'+prop+'"]');
    await expect(og('title')).toHaveAttribute('content',title);
    await expect(og('url')).toHaveAttribute('content',baseURL+path);
    await expect(og('image')).toHaveAttribute('content',new RegExp('^https?://.+/'+asset));
    await expect(og('description')).toHaveAttribute('content',/.+/);
    await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute('content','summary_large_image');
  }
  await page.goto('/w/unknown-book');
  await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute('content',/noindex/);
  await expect(page.locator('meta[property="og:image"]')).toHaveCount(0);
});
