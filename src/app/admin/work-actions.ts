'use server';

import { checkSlug, isEpisodeId, isWorkId, newWorkId } from '@/core/ids';
import { isAllowedUploadPath, workImagePrefix } from '@/core/keys';
import {
  addWork, DuplicateSlugError, episodeKeys, removeWork, updateEpisode, updateSite,
  updateWork, type ImageRef,
} from '@/core/manifest';
import { assertNotStale, isRevName, StaleRevError } from '@/core/rev';
import { readLibrary, readWork } from '@/lib/admin-data';
import { purgeReaderCaches } from '@/lib/purge';
import { isAdmin } from '@/lib/session';
import { updateLibrary, updateWorkManifest } from '@/server/manifest-io';
import { getSetupStatus, getStorage, requireSecret } from '@/server/storage';
import { cleanOrphans, scanOrphans, validCover } from './maintenance';

export type Result = {
  error?: string;
  field?: string;
  stale?: boolean;
  success?: string;
  to?: string;
  scan?: Awaited<ReturnType<typeof scanOrphans>>;
};

const denied = { error: '로그인이 만료됐어요. 다시 로그인해 주세요.' };
const invalid = { error: '작품 정보를 확인한 뒤 다시 불러와 주세요.' };
const stale = { stale: true, error: '다른 창에서 먼저 고쳤어요. 다시 불러올게요.' };

function failure(e: unknown): Result {
  if (e instanceof StaleRevError) return stale;
  const problem = getSetupStatus().problem;
  if (problem) return { error: problem };
  return { error: '작업을 마치지 못했어요. 저장소 연결과 목록을 확인해 주세요.' };
}

function text(data: FormData, key: string) {
  const value = data.get(key);
  return typeof value === 'string' ? value.trim() : '';
}

function validRev(rev: string) {
  return typeof rev === 'string' && (rev === '' || isRevName(rev));
}

export async function saveWorkAction(id: string | null, rev: string, data: FormData): Promise<Result> {
  if (!await isAdmin()) return denied;
  if ((id !== null && (typeof id !== 'string' || !isWorkId(id))) || !validRev(rev)) return invalid;
  const title = text(data, 'title');
  const slug = text(data, 'slug');
  const author = text(data, 'author');
  const summary = text(data, 'summary');
  const status = text(data, 'status');
  if (!title || title.length > 100) return { field: 'title', error: '작품 제목을 1~100자로 적어 주세요.' };
  const check = checkSlug(slug);
  if (!check.ok) return { field: 'slug', error: check.reason };
  if (author.length > 80) return { field: 'author', error: '지은이는 80자까지 적을 수 있어요.' };
  if (summary.length > 1000) return { field: 'summary', error: '소개는 1,000자까지 적을 수 있어요.' };
  if (status !== 'public' && status !== 'draft') return { field: 'status', error: '공개 상태를 골라 주세요.' };
  try {
    const workId = id ?? newWorkId();
    const input = { title, slug, author, summary, status } as const;
    await updateLibrary(getStorage(), requireSecret(), lib => {
      if (id) return updateWork(lib, workId, input);
      return addWork(lib, { ...input, id: workId }, new Date().toISOString());
    }, rev || null);
    purgeReaderCaches({ library: true });
    return id ? { success: '작품 정보를 저장했어요.' } : { to: '/admin/works/' + workId };
  } catch (e) {
    if (e instanceof DuplicateSlugError) return { field: 'slug', error: '이미 다른 작품이 쓰고 있는 주소예요.' };
    return failure(e);
  }
}

export async function saveSiteAction(rev: string, data: FormData): Promise<Result> {
  if (!await isAdmin()) return denied;
  if (!validRev(rev)) return invalid;
  const title = text(data, 'title');
  const description = text(data, 'description');
  if (!title || title.length > 40) return { field: 'title', error: '사이트 제목을 1~40자로 적어 주세요.' };
  if (description.length > 200) return { field: 'description', error: '한 줄 설명은 200자까지 적을 수 있어요.' };
  try {
    await updateLibrary(getStorage(), requireSecret(), lib =>
      updateSite(lib, { title, description, indexable: data.get('indexable') === 'on' }), rev || null);
    purgeReaderCaches({ library: true });
    return { success: '사이트 설정을 저장했어요.' };
  } catch (e) { return failure(e); }
}

export async function toggleStatusAction(id: string, epId: string, rev: string): Promise<Result> {
  if (!await isAdmin()) return denied;
  if (typeof id !== 'string' || typeof epId !== 'string' || !isWorkId(id) || !isEpisodeId(epId) || !rev || !validRev(rev)) return invalid;
  try {
    if (!(await readLibrary()).works.some(w => w.id === id)) return invalid;
    await updateWorkManifest(getStorage(), requireSecret(), id, manifest => {
      const ep = manifest.episodes.find(e => e.id === epId);
      if (!ep) throw new StaleRevError();
      return updateEpisode(manifest, epId, { status: ep.status === 'draft' ? 'public' : 'draft' }, new Date().toISOString());
    }, rev);
    purgeReaderCaches({ library: true, workIds: [id] });
    return {};
  } catch (e) { return failure(e); }
}

export async function replaceCoverAction(id: string, rev: string, cover: ImageRef): Promise<Result> {
  if (!await isAdmin()) return denied;
  if (typeof id !== 'string' || !isWorkId(id) || !validRev(rev) || !rev || !validCover(id, cover)) return invalid;
  try {
    const storage = getStorage();
    if (!(await storage.listKeys(cover.key)).includes(cover.key)) {
      return { error: '올린 표지를 찾을 수 없어요. 다시 올려 주세요.' };
    }
    let old = '';
    const { key, w, h, bytes } = cover;
    await updateLibrary(storage, requireSecret(), lib => {
      const prev = lib.works.find(work => work.id === id)?.cover;
      if (prev && validCover(id, prev)) old = prev.key;
      return updateWork(lib, id, { cover: { key, w, h, bytes } });
    }, rev);
    purgeReaderCaches({ library: true });
    if (old && old !== key) {
      try { await storage.deleteKeys([old]); }
      catch { return { success: '표지는 바뀌었어요. 관리 홈에서 남은 파일 1개를 정리해 주세요.' }; }
    }
    return { success: '표지를 바꿨어요.' };
  } catch (e) { return failure(e); }
}

export async function deleteWorkAction(id: string, rev: string, workRev: string): Promise<Result> {
  if (!await isAdmin()) return denied;
  if (typeof id !== 'string' || !isWorkId(id) || !rev || !validRev(rev) || !validRev(workRev)) return invalid;
  try {
    const storage = getStorage();
    const book = await readWork(id);
    assertNotStale(workRev, book.rev);
    const keys = book.episodes.flatMap(episodeKeys);
    await updateLibrary(storage, requireSecret(), lib => {
      const { library, removed } = removeWork(lib, id);
      if (!removed) throw new StaleRevError();
      if (removed.cover) keys.push(removed.cover.key);
      return library;
    }, rev);
    purgeReaderCaches({ library: true, workIds: [id] });
    const images = keys.filter(key => isAllowedUploadPath(key) && key.startsWith(workImagePrefix(id)));
    try { if (images.length) await storage.deleteKeys(images); }
    catch { return { success: '작품을 지웠어요. 관리 홈에서 남은 파일을 확인해 주세요.', to: '/admin' }; }
    return { to: '/admin' };
  } catch (e) { return failure(e); }
}

export async function refreshReaderAction(): Promise<Result> {
  if (!await isAdmin()) return denied;
  const problem = getSetupStatus().problem;
  if (problem) return { error: problem };
  try {
    const library = await readLibrary();
    purgeReaderCaches({ library: true, workIds: library.works.map(w => w.id) });
    return { success: '독자 화면을 새로고침했어요.' };
  } catch (e) { return failure(e); }
}

export async function scanAction(): Promise<Result> {
  if (!await isAdmin()) return denied;
  const problem = getSetupStatus().problem;
  if (problem) return { error: problem };
  try { return { scan: await scanOrphans(getStorage(), requireSecret()) }; }
  catch { return { error: '목록을 확인하지 못했어요. 저장소와 목록 설정을 점검해 주세요.' }; }
}

export async function cleanAction(token: string): Promise<Result> {
  if (!await isAdmin()) return denied;
  const problem = getSetupStatus().problem;
  if (problem) return { error: problem };
  try {
    const count = await cleanOrphans(getStorage(), requireSecret(), token);
    if (count === null) return { error: '남은 파일이 바뀌었어요. 다시 찾아 주세요.' };
    return { success: '남은 파일 ' + count + '개를 지웠어요.' };
  } catch (e) { return failure(e); }
}
