import { expect, test } from '@playwright/test';
import { authEnv } from './test-env';
import { login } from './helpers';

test('관리자 인증 전 차단, 로그인 지연, 쿠키 속성, 로그아웃',async ({page,request,context}) => {
  const res = await request.get('/admin');
  expect(await res.text()).not.toContain('작품 관리');
  await page.goto('/admin');
  await expect(page).toHaveURL(/\/admin\/login$/);
  await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute('content', /noindex/);
  await page.getByTestId('password').fill('wrong');
  const start = Date.now();
  await page.getByTestId('login').click();
  await expect(page.getByTestId('login-error')).toHaveText('비밀번호가 맞지 않아요');
  expect(Date.now()-start).toBeGreaterThanOrEqual(950);
  await login(page);
  const cookie = (await context.cookies()).find(c=>c.name === 'toon_admin')!;
  expect(cookie).toMatchObject({httpOnly:true, secure:true, sameSite:'Lax'});
  expect(cookie.expires-Date.now()/1000).toBeCloseTo(14*86400,-2);
  expect(cookie.value).not.toContain(authEnv.ADMIN_PASSWORD);
  await page.getByTestId('logout').click();
  await expect(page).toHaveURL(/\/admin\/login$/);
  await page.goto('/admin');
  await expect(page).toHaveURL(/\/admin\/login$/);
});
test('변조한 인증 쿠키로 관리 화면에 들어갈 수 없음',async ({page,context}) => {
  await context.addCookies([{name:'toon_admin',value:'invalid',url:'http://127.0.0.1:3100'}]);
  await page.goto('/admin/diagnostics');
  await expect(page).toHaveURL(/\/admin\/login$/);
});
