import { cacheLife, cacheTag } from 'next/cache';
import { readJson } from './store';
export type Work = { slug: string; title: string };
export type Library = { works: Work[] };
export async function getLibrary(): Promise<Library> {
  'use cache: remote';
  cacheLife('max');
  cacheTag('library');
  return (await readJson<Library>('library.json')) ?? { works: [] };
}
export async function getWork(slug: string): Promise<Work | null> {
  'use cache: remote';
  cacheLife('max');
  cacheTag('library');
  const lib = await getLibrary();
  return lib.works.find((w) => w.slug === slug) ?? null;
}
