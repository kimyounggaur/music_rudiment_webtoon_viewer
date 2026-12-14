// 목록 파일의 새 판 쓰기와 최신 판 읽기 (P-09, 5-2). 저장소 약속(Storage) 위에 만든다.
//  - 읽기: 그 폴더의 파일 목록에서 가장 뒤의 판을 골라 읽는다.
//  - 쓰기: ① 내가 고치기 시작한 판이 지금도 최신인지 확인 ② 새 판 이름으로 새 파일 쓰기(덮어쓰지 않는다) ③ 최근 5판만 남기고 정리.
import { newRevSuffix } from '../core/ids';
import { manifestKey, manifestPrefix, type ManifestScope } from '../core/keys';
import {
  ManifestError,
  emptyLibrary,
  emptyWork,
  parseLibrary,
  parseWork,
  type Library,
  type WorkManifest,
} from '../core/manifest';
import { REV_KEEP, assertNotStale, latestRev, nextRevName, revsToDelete } from '../core/rev';
import { AlreadyExistsError, type Storage } from './storage-types';

export type Loaded<T> = { value: T; rev: string | null }; // rev가 null이면 "아직 저장된 적 없는 빈 목록"

async function loadLatest<T extends { rev: string }>(
  storage: Storage,
  secret: string,
  scope: ManifestScope,
  parse: (v: unknown) => T,
  empty: () => T,
): Promise<Loaded<T>> {
  const rev = latestRev(await storage.listKeys(manifestPrefix(secret, scope)));
  if (rev === null) return { value: empty(), rev: null };
  const text = await storage.readText(manifestKey(secret, scope, rev));
  // 파일 목록에는 있는데 읽지 못하면 조용히 옛 판으로 넘어가지 않고 멈춘다(저장 직후 읽기가 깨졌다는 신호다).
  if (text === null) throw new ManifestError(`목록 파일이 보이는데 읽지 못했어요: ${rev}`);
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new ManifestError(`목록 파일이 JSON이 아니에요: ${rev}`);
  }
  return { value: { ...parse(json), rev }, rev }; // 판 이름은 파일 이름이 기준이다
}

// 한 서버에서 같은 판을 본 두 저장 요청이 겹쳐도 최신 판 확인과 쓰기 사이에
// 다른 요청이 들어가지 않도록 한다. 서로 다른 작품의 쓰기는 동시에 진행한다.
const writing = new WeakMap<Storage, Map<string, Promise<void>>>();
async function inOrder<T>(storage: Storage, prefix: string, operation: () => Promise<T>): Promise<T> {
  const queues = writing.get(storage) ?? new Map<string, Promise<void>>();
  writing.set(storage, queues);
  const previous = queues.get(prefix) ?? Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>(resolve => { release = resolve; });
  queues.set(prefix, current);
  await previous;
  try {
    return await operation();
  } finally {
    release();
    if (queues.get(prefix) === current) queues.delete(prefix);
  }
}

async function saveNewRev<T extends { rev: string }>(
  storage: Storage,
  secret: string,
  scope: ManifestScope,
  next: T,
  baseRev: string | null,
  opts: { now?: Date; suffix?: () => string } = {},
): Promise<{ value: T; rev: string; pruned: number }> {
  return inOrder(storage, manifestPrefix(secret, scope), async () => {
    const keysBefore = await storage.listKeys(manifestPrefix(secret, scope));
    const latest = latestRev(keysBefore);
    assertNotStale(baseRev, latest);

    let rev = '';
    let value = next;
    let written = false;
    for (let attempt = 0; attempt < 4 && !written; attempt++) {
      rev = nextRevName(opts.now ?? new Date(), (opts.suffix ?? newRevSuffix)(), latest);
      value = { ...next, rev };
      try {
        await storage.writeText(manifestKey(secret, scope, rev), JSON.stringify(value));
        written = true;
      } catch (e) {
        if (!(e instanceof AlreadyExistsError)) throw e; // 이름이 우연히 겹쳤으면 끝 글자를 바꿔 다시
      }
    }
    if (!written) throw new ManifestError('새 판 이름을 정하지 못했어요. 잠시 뒤 다시 시도해 주세요');

    // 오래된 판 정리. 실패해도 저장은 이미 끝났으므로 오류로 만들지 않는다(다음 저장 때 다시 정리한다).
    let pruned = 0;
    try {
      const old = revsToDelete([...keysBefore, manifestKey(secret, scope, rev)], REV_KEEP);
      await storage.deleteKeys(old);
      pruned = old.length;
    } catch {
      /* 무시 */
    }
    return { value, rev, pruned };
  });
}

export const LIBRARY_SCOPE: ManifestScope = { kind: 'library' };
export const workScope = (workId: string): ManifestScope => ({ kind: 'work', workId });

export const loadLibrary = (storage: Storage, secret: string): Promise<Loaded<Library>> =>
  loadLatest(storage, secret, LIBRARY_SCOPE, parseLibrary, emptyLibrary);

export async function loadWork(storage: Storage, secret: string, workId: string): Promise<Loaded<WorkManifest>> {
  const r = await loadLatest(storage, secret, workScope(workId), parseWork, () => emptyWork(workId));
  if (r.value.workId !== workId) throw new ManifestError('작품 목록의 작품ID가 맞지 않아요');
  return r;
}

export const saveLibrary = (storage: Storage, secret: string, lib: Library, baseRev: string | null, opts?: Parameters<typeof saveNewRev>[5]) =>
  saveNewRev(storage, secret, LIBRARY_SCOPE, lib, baseRev, opts);

export const saveWork = (storage: Storage, secret: string, work: WorkManifest, baseRev: string | null, opts?: Parameters<typeof saveNewRev>[5]) =>
  saveNewRev(storage, secret, workScope(work.workId), work, baseRev, opts);

/**
 * "읽고, 고치고, 저장"을 한 번에. 서버 액션은 보통 이것을 쓴다.
 * expectedRev를 주면(고치기 화면이 열릴 때 받아 둔 판) 그 판이 지금도 최신일 때만 고친다.
 * 주지 않으면 지금 최신 판 위에 고친다(예: 새 화 더하기).
 */
export async function updateLibrary(
  storage: Storage,
  secret: string,
  change: (lib: Library) => Library,
  expectedRev?: string | null,
  opts?: Parameters<typeof saveNewRev>[5],
): Promise<{ value: Library; rev: string }> {
  const cur = await loadLibrary(storage, secret);
  if (expectedRev !== undefined) assertNotStale(expectedRev, cur.rev);
  const saved = await saveLibrary(storage, secret, change(cur.value), cur.rev, opts);
  return { value: saved.value, rev: saved.rev };
}

export async function updateWorkManifest(
  storage: Storage,
  secret: string,
  workId: string,
  change: (w: WorkManifest) => WorkManifest,
  expectedRev?: string | null,
  opts?: Parameters<typeof saveNewRev>[5],
): Promise<{ value: WorkManifest; rev: string }> {
  const cur = await loadWork(storage, secret, workId);
  if (expectedRev !== undefined) assertNotStale(expectedRev, cur.rev);
  const saved = await saveWork(storage, secret, change(cur.value), cur.rev, opts);
  return { value: saved.value, rev: saved.rev };
}
