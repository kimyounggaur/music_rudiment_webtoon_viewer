'use server';
import { redirect } from 'next/navigation';
import { updateTag } from 'next/cache';
import { timingSafeEqual } from 'node:crypto';
import { getSession, isAdmin } from '@/lib/session';
import { readJson, writeJson } from '@/lib/store';
import type { Library } from '@/lib/data';
function same(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
export async function login(_prev: { error?: string } | undefined, formData: FormData) {
  const pw = String(formData.get('password') ?? '');
  if (!process.env.ADMIN_PASSWORD || !same(pw, process.env.ADMIN_PASSWORD)) {
    await new Promise((r) => setTimeout(r, 1000));
    return { error: '비밀번호가 맞지 않아요' };
  }
  const s = await getSession();
  s.admin = true;
  await s.save();
  redirect('/admin');
}
export async function logout() {
  const s = await getSession();
  s.destroy();
  redirect('/admin/login');
}
export async function addWork(formData: FormData) {
  if (!(await isAdmin())) throw new Error('forbidden');
  const lib = (await readJson<Library>('library.json')) ?? { works: [] };
  lib.works.push({ slug: String(formData.get('slug')), title: String(formData.get('title')) });
  await writeJson('library.json', lib);
  updateTag('library');
}
