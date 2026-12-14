import { cacheLife, cacheTag } from 'next/cache';
import { findWorkBySlug, visibleWorks, type VisibleWork } from '@/core/manifest';
import { getStorage } from '@/server/storage';
import { readLibrary, readWork } from './admin-data';

export async function getLibrary() {
  'use cache: remote';
  cacheLife('max');
  cacheTag('library');
  return readLibrary();
}
export async function getWork(workId: string) {
  'use cache: remote';
  cacheLife('max');
  cacheTag('work-' + workId);
  return readWork(workId);
}
export async function getWorkBySlug(slug: string): Promise<VisibleWork | null> {
  const lib = await getLibrary();
  const work = findWorkBySlug(lib, slug);
  if (work?.status !== 'public') return null;
  return visibleWorks(lib, new Map([[work.id, await getWork(work.id)]]))[0] ?? null;
}
export async function getCatalog(): Promise<VisibleWork[]> {
  const lib = await getLibrary();
  const all = await Promise.all(lib.works.filter(w => w.status === 'public')
    .map(async w => [w.id, await getWork(w.id)] as const));
  return visibleWorks(lib, new Map(all));
}
export function imageUrl(key: string) { return getStorage().imageUrl(key); }
