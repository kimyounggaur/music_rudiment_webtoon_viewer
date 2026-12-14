import { createHash } from 'node:crypto';
import { episodeKeys, type ImageRef } from '@/core/manifest';
import { isAllowedUploadPath, workImagePrefix } from '@/core/keys';
import { COVER_RULES } from '@/core/copy-plan';
import { GRANT_MAX_BYTES } from '@/core/upload-rules';
import { loadLibrary, loadWork } from '@/server/manifest-io';
import type { Storage } from '@/server/storage-types';

export async function snapshot(storage: Storage, secret: string) {
  const { value: library } = await loadLibrary(storage, secret);
  const works = await Promise.all(library.works.map(async ({ id }) =>
    (await loadWork(storage, secret, id)).value));
  return { library, works };
}

async function unreferenced(storage: Storage, secret: string) {
  // Take the inventory first. Files uploaded while we are reading the manifests
  // must not become new deletion candidates in this pass.
  const files = await storage.listKeys('img/');
  const { library, works } = await snapshot(storage, secret);
  if (!library.rev && files.length) throw new Error('저장된 서재 목록을 찾을 수 없어요.');
  const used = new Set(library.works.flatMap(w => w.cover ? [w.cover.key] : []));
  for (const work of works) {
    for (const ep of work.episodes) {
      for (const key of episodeKeys(ep)) used.add(key);
    }
  }
  return files.filter(k => k.startsWith('img/') && /\.(?:webp|jpe?g|png)$/i.test(k) && !used.has(k));
}

function digest(keys: string[]) {
  return createHash('sha256').update(JSON.stringify(keys)).digest('hex');
}

export async function scanOrphans(storage: Storage, secret: string) {
  const keys = await unreferenced(storage, secret);
  return { count: keys.length, sample: keys.slice(0, 4), token: digest(keys) };
}

export async function cleanOrphans(storage: Storage, secret: string, token: string) {
  const keys = await unreferenced(storage, secret);
  // The browser only confirms the inspected set. Always derive actual paths
  // from current storage, even if the number of files appears unchanged.
  if (digest(keys) !== token) return null;
  if (keys.length) await storage.deleteKeys(keys);
  return keys.length;
}

export function validCover(workId: string, ref: ImageRef): boolean {
  return !!ref && typeof ref.key === 'string' && isAllowedUploadPath(ref.key)
    && ref.key.startsWith(workImagePrefix(workId) + 'cover-')
    && ref.w === COVER_RULES.w && ref.h === COVER_RULES.h
    && Number.isSafeInteger(ref.bytes) && ref.bytes > 0 && ref.bytes <= GRANT_MAX_BYTES;
}
