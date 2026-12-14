import { expect, type Page } from '@playwright/test';
import { authEnv } from './test-env';

export async function login(page: Page) {
  await page.goto('/admin/login');
  await page.getByTestId('password').fill(authEnv.ADMIN_PASSWORD);
  await page.getByTestId('login').click();
  await expect(page.getByTestId('admin-home')).toBeVisible();
}
export async function createWork(page: Page, slug: string) {
  await page.goto('/admin/works/new');
  await page.getByTestId('work-title').fill(slug);
  await page.getByTestId('work-slug').fill(slug);
  await page.getByTestId('work-status').selectOption('public');
  await page.getByTestId('save-work').click();
  await expect(page).toHaveURL(/\/admin\/works\/w_[a-z0-9]{8}$/);
  return page.url().split('/').pop()!;
}
