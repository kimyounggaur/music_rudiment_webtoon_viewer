// 목록 파일(5-2)의 모양, 읽을 때의 검사, 그리고 목록을 고치는 순수한 함수들.
// 모든 고치는 함수는 받은 값을 바꾸지 않고 새 값을 돌려준다. 저장소를 부르지 않는다.
import { checkSlug } from './ids';

export type Status = 'public' | 'draft'; // P-05: 공개 / 준비 중

/** 저장소 안의 경로(key)와 크기. 주소 전체가 아니라 경로만 적는다(7-4에서 저장소를 옮기기 쉽게). */
export type ImageRef = { key: string; w: number; h: number; bytes: number };

export type Episode = {
  id: string;
  no: number;
  title: string;
  status: Status;
  publishedAt: string | null;
  thumb: ImageRef;
  bytes: number; // 컷 용량의 합 + 썸네일 용량
  cuts: ImageRef[];
};
export type WorkManifest = { schema: 1; rev: string; workId: string; episodes: Episode[] };

export type LibraryWork = {
  id: string;
  slug: string;
  title: string;
  author: string;
  summary: string;
  cover: ImageRef | null;
  status: Status;
  order: number;
  createdAt: string;
};
export type Site = { title: string; description: string; indexable: boolean };
export type Library = { schema: 1; rev: string; site: Site; works: LibraryWork[] };

export class ManifestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ManifestError';
  }
}
export class DuplicateSlugError extends ManifestError {
  constructor(slug: string) {
    super(`"${slug}" 주소는 이미 다른 작품이 쓰고 있어요`);
    this.name = 'DuplicateSlugError';
  }
}
export class DuplicateEpisodeNoError extends ManifestError {
  constructor(no: number) {
    super(`${no}화는 이미 있어요`);
    this.name = 'DuplicateEpisodeNoError';
  }
}
export class NotFoundError extends ManifestError {
  constructor(what: string) {
    super(`${what}을(를) 찾을 수 없어요`);
    this.name = 'NotFoundError';
  }
}

export const DEFAULT_SITE: Site = { title: '툰서랍', description: '', indexable: true };

/** 저장한 적 없는 빈 서재. rev는 저장할 때 정해진다. */
export const emptyLibrary = (): Library => ({ schema: 1, rev: '', site: { ...DEFAULT_SITE }, works: [] });
export const emptyWork = (workId: string): WorkManifest => ({ schema: 1, rev: '', workId, episodes: [] });

// ---------------------------------------------------------------- 읽을 때의 검사

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v);

function fail(path: string, why: string): never {
  throw new ManifestError(`${path}: ${why}`);
}
function rec(v: unknown, path: string): Rec {
  if (!isRec(v)) fail(path, '객체가 아니에요');
  return v;
}
function str(v: unknown, path: string): string {
  if (typeof v !== 'string') fail(path, '글자가 아니에요');
  return v;
}
function int(v: unknown, path: string): number {
  if (typeof v !== 'number' || !Number.isInteger(v)) fail(path, '정수가 아니에요');
  return v;
}
function bool(v: unknown, path: string): boolean {
  if (typeof v !== 'boolean') fail(path, 'true/false가 아니에요');
  return v;
}
function arr(v: unknown, path: string): unknown[] {
  if (!Array.isArray(v)) fail(path, '목록이 아니에요');
  return v;
}
function status(v: unknown, path: string): Status {
  if (v !== 'public' && v !== 'draft') fail(path, '"public" 또는 "draft"여야 해요');
  return v;
}

function parseImage(v: unknown, path: string): ImageRef {
  const o = rec(v, path);
  const w = int(o.w, `${path}.w`);
  const h = int(o.h, `${path}.h`);
  const bytes = int(o.bytes, `${path}.bytes`);
  if (w < 1 || h < 1) fail(path, '가로·세로는 1 이상이어야 해요');
  if (bytes < 0) fail(`${path}.bytes`, '0 이상이어야 해요');
  return { key: str(o.key, `${path}.key`), w, h, bytes };
}

function parseEpisode(v: unknown, path: string): Episode {
  const o = rec(v, path);
  const cuts = arr(o.cuts, `${path}.cuts`).map((c, i) => parseImage(c, `${path}.cuts[${i}]`));
  if (cuts.length === 0) fail(`${path}.cuts`, '컷이 하나도 없어요');
  const no = int(o.no, `${path}.no`);
  if (no < 1) fail(`${path}.no`, '1 이상이어야 해요');
  const publishedAt = o.publishedAt === null ? null : str(o.publishedAt, `${path}.publishedAt`);
  return {
    id: str(o.id, `${path}.id`),
    no,
    title: str(o.title, `${path}.title`),
    status: status(o.status, `${path}.status`),
    publishedAt,
    thumb: parseImage(o.thumb, `${path}.thumb`),
    bytes: int(o.bytes, `${path}.bytes`),
    cuts,
  };
}

function checkSchema(o: Rec, path: string): void {
  if (o.schema !== 1) fail(`${path}.schema`, '지원하지 않는 판 형식이에요(1만 읽을 수 있어요)');
}

/** 저장소에서 읽은 글을 서재 목록으로 바꾼다. 모양이 틀리면 ManifestError. */
export function parseLibrary(value: unknown): Library {
  const o = rec(value, '서재');
  checkSchema(o, '서재');
  const site = rec(o.site, '서재.site');
  const works = arr(o.works, '서재.works').map((w, i): LibraryWork => {
    const p = `서재.works[${i}]`;
    const x = rec(w, p);
    return {
      id: str(x.id, `${p}.id`),
      slug: str(x.slug, `${p}.slug`),
      title: str(x.title, `${p}.title`),
      author: str(x.author, `${p}.author`),
      summary: str(x.summary, `${p}.summary`),
      cover: x.cover === null ? null : parseImage(x.cover, `${p}.cover`),
      status: status(x.status, `${p}.status`),
      order: int(x.order, `${p}.order`),
      createdAt: str(x.createdAt, `${p}.createdAt`),
    };
  });
  return {
    schema: 1,
    rev: str(o.rev, '서재.rev'),
    site: {
      title: str(site.title, '서재.site.title'),
      description: str(site.description, '서재.site.description'),
      indexable: bool(site.indexable, '서재.site.indexable'),
    },
    works,
  };
}

/** 저장소에서 읽은 글을 작품별 목록으로 바꾼다. 모양이 틀리면 ManifestError. */
export function parseWork(value: unknown): WorkManifest {
  const o = rec(value, '작품');
  checkSchema(o, '작품');
  return {
    schema: 1,
    rev: str(o.rev, '작품.rev'),
    workId: str(o.workId, '작품.workId'),
    episodes: arr(o.episodes, '작품.episodes').map((e, i) => parseEpisode(e, `작품.episodes[${i}]`)),
  };
}

// ---------------------------------------------------------------- 서재(작품) 고치기

export type NewWork = {
  id: string;
  slug: string;
  title: string;
  author?: string;
  summary?: string;
  cover?: ImageRef | null;
  status?: Status;
};
export type WorkPatch = Partial<Pick<LibraryWork, 'slug' | 'title' | 'author' | 'summary' | 'cover' | 'status' | 'order'>>;

export const isSlugTaken = (lib: Library, slug: string, exceptId?: string): boolean =>
  lib.works.some((w) => w.slug === slug && w.id !== exceptId);
export const findWorkBySlug = (lib: Library, slug: string): LibraryWork | undefined =>
  lib.works.find((w) => w.slug === slug);

function mustHaveTitle(title: string): string {
  const t = title.trim();
  if (t === '') throw new ManifestError('작품 제목을 적어 주세요');
  return t;
}
function mustBeFreeSlug(lib: Library, slug: string, exceptId?: string): void {
  const c = checkSlug(slug);
  if (!c.ok) throw new ManifestError(c.reason);
  if (isSlugTaken(lib, slug, exceptId)) throw new DuplicateSlugError(slug);
}

export function addWork(lib: Library, input: NewWork, nowIso: string): Library {
  const title = mustHaveTitle(input.title);
  mustBeFreeSlug(lib, input.slug);
  if (lib.works.some((w) => w.id === input.id)) throw new ManifestError('같은 작품ID가 이미 있어요');
  const order = lib.works.reduce((m, w) => Math.max(m, w.order), 0) + 1;
  const work: LibraryWork = {
    id: input.id,
    slug: input.slug,
    title,
    author: input.author ?? '',
    summary: input.summary ?? '',
    cover: input.cover ?? null,
    status: input.status ?? 'public',
    order,
    createdAt: nowIso,
  };
  return { ...lib, works: [...lib.works, work] };
}

export function updateWork(lib: Library, id: string, patch: WorkPatch): Library {
  const cur = lib.works.find((w) => w.id === id);
  if (!cur) throw new NotFoundError('작품');
  const next: LibraryWork = { ...cur, ...patch };
  if (patch.title !== undefined) next.title = mustHaveTitle(patch.title);
  if (patch.slug !== undefined && patch.slug !== cur.slug) mustBeFreeSlug(lib, patch.slug, id);
  return { ...lib, works: lib.works.map((w) => (w.id === id ? next : w)) };
}

export function removeWork(lib: Library, id: string): { library: Library; removed: LibraryWork | null } {
  const removed = lib.works.find((w) => w.id === id) ?? null;
  return { library: { ...lib, works: lib.works.filter((w) => w.id !== id) }, removed };
}

export const updateSite = (lib: Library, patch: Partial<Site>): Library => ({ ...lib, site: { ...lib.site, ...patch } });

// ---------------------------------------------------------------- 화 고치기

/** 한 화의 용량 = 컷 용량의 합 + 썸네일 용량 */
export const episodeBytes = (cuts: readonly ImageRef[], thumb: ImageRef): number =>
  cuts.reduce((s, c) => s + c.bytes, 0) + thumb.bytes;

/** P-14: 자동으로 다음 번호 */
export const nextEpisodeNo = (work: WorkManifest): number => work.episodes.reduce((m, e) => Math.max(m, e.no), 0) + 1;
export const isEpisodeNoTaken = (work: WorkManifest, no: number, exceptId?: string): boolean =>
  work.episodes.some((e) => e.no === no && e.id !== exceptId);

const byNo = (a: Episode, b: Episode): number => a.no - b.no;

export type NewEpisode = {
  id: string;
  no?: number;
  title?: string;
  status?: Status;
  thumb: ImageRef;
  cuts: ImageRef[];
};

/** U-06 ②: 올리기가 모두 끝난 뒤 목록에 화를 더한다. P-14: 같은 번호는 막는다. */
export function addEpisode(work: WorkManifest, input: NewEpisode, nowIso: string): WorkManifest {
  if (input.cuts.length === 0) throw new ManifestError('컷이 하나도 없는 화는 만들 수 없어요');
  if (work.episodes.some((e) => e.id === input.id)) throw new ManifestError('같은 화ID가 이미 있어요');
  const no = input.no ?? nextEpisodeNo(work);
  if (!Number.isInteger(no) || no < 1) throw new ManifestError('화 번호는 1 이상의 정수여야 해요');
  if (isEpisodeNoTaken(work, no)) throw new DuplicateEpisodeNoError(no);
  const st = input.status ?? 'public';
  const ep: Episode = {
    id: input.id,
    no,
    title: (input.title ?? '').trim(),
    status: st,
    publishedAt: st === 'public' ? nowIso : null,
    thumb: input.thumb,
    bytes: episodeBytes(input.cuts, input.thumb),
    cuts: input.cuts,
  };
  return { ...work, episodes: [...work.episodes, ep].sort(byNo) };
}

export type EpisodePatch = Partial<{ no: number; title: string; status: Status; thumb: ImageRef; cuts: ImageRef[] }>;

/** 번호·제목·상태·컷·썸네일을 고친다. 처음 공개가 되는 순간에 publishedAt을 적고, 준비 중으로 되돌려도 지우지 않는다. */
export function updateEpisode(work: WorkManifest, id: string, patch: EpisodePatch, nowIso: string): WorkManifest {
  const cur = work.episodes.find((e) => e.id === id);
  if (!cur) throw new NotFoundError('화');
  if (patch.no !== undefined) {
    if (!Number.isInteger(patch.no) || patch.no < 1) throw new ManifestError('화 번호는 1 이상의 정수여야 해요');
    if (isEpisodeNoTaken(work, patch.no, id)) throw new DuplicateEpisodeNoError(patch.no);
  }
  if (patch.cuts !== undefined && patch.cuts.length === 0) throw new ManifestError('컷이 하나도 없는 화는 만들 수 없어요');
  const next: Episode = {
    ...cur,
    no: patch.no ?? cur.no,
    title: patch.title !== undefined ? patch.title.trim() : cur.title,
    status: patch.status ?? cur.status,
    thumb: patch.thumb ?? cur.thumb,
    cuts: patch.cuts ?? cur.cuts,
  };
  next.bytes = episodeBytes(next.cuts, next.thumb);
  if (next.status === 'public' && next.publishedAt === null) next.publishedAt = nowIso;
  return { ...work, episodes: work.episodes.map((e) => (e.id === id ? next : e)).sort(byNo) };
}

export function removeEpisode(work: WorkManifest, id: string): { work: WorkManifest; removed: Episode | null } {
  const removed = work.episodes.find((e) => e.id === id) ?? null;
  return { work: { ...work, episodes: work.episodes.filter((e) => e.id !== id) }, removed };
}

/** 화 하나가 저장소에 갖고 있는 파일의 경로 전부(U-10: 화를 지울 때 목록에서 먼저 빼고 이 파일들을 지운다) */
export const episodeKeys = (ep: Episode): string[] => [ep.thumb.key, ...ep.cuts.map((c) => c.key)];

/** 고치기 전에는 있었는데 고친 뒤에는 없는 파일의 경로(U-10: 컷을 바꾸면 목록을 고친 뒤 옛 파일을 지운다) */
export function removedKeys(before: Episode, after: Episode): string[] {
  const keep = new Set(episodeKeys(after));
  return episodeKeys(before).filter((k) => !keep.has(k));
}

// ---------------------------------------------------------------- 독자 화면용으로 걸러내기

/** 공개된 화만, 번호 순(작은 것부터)으로 */
export const publicEpisodes = (work: WorkManifest): Episode[] =>
  work.episodes.filter((e) => e.status === 'public').sort(byNo);

export const sortEpisodes = <T extends Pick<Episode, 'no'>>(eps: readonly T[], dir: 'new' | 'old'): T[] =>
  [...eps].sort((a, b) => (dir === 'new' ? b.no - a.no : a.no - b.no));

/** V-16: 독자가 연 주소의 화. 준비 중이거나 없으면 null(작품 홈으로 보낸다) */
export const publicEpisodeByNo = (work: WorkManifest, no: number): Episode | null =>
  work.episodes.find((e) => e.no === no && e.status === 'public') ?? null;

export type VisibleWork = { work: LibraryWork; episodes: Episode[] };

/**
 * S-1: 서재에 나오는 작품 = 공개 상태이고, 공개된 화가 하나 이상 있는 작품.
 * manifests에는 작품ID별 작품 목록을 넣는다. 정렬은 order, 같으면 만든 시각.
 */
export function visibleWorks(
  lib: Library,
  manifests: ReadonlyMap<string, WorkManifest> | Readonly<Record<string, WorkManifest | undefined>>,
): VisibleWork[] {
  const get = (id: string): WorkManifest | undefined => (manifests instanceof Map ? manifests.get(id) : (manifests as Record<string, WorkManifest | undefined>)[id]);
  const out: VisibleWork[] = [];
  for (const w of lib.works) {
    if (w.status !== 'public') continue;
    const m = get(w.id);
    if (!m) continue;
    const episodes = publicEpisodes(m);
    if (episodes.length > 0) out.push({ work: w, episodes });
  }
  return out.sort((a, b) =>
    a.work.order !== b.work.order ? a.work.order - b.work.order : a.work.createdAt < b.work.createdAt ? -1 : a.work.createdAt > b.work.createdAt ? 1 : 0,
  );
}

/** S-5 "쓰는 용량": 모든 화(준비 중 포함)의 용량과 표지 용량의 합. 목록 파일은 세지 않는다. */
export function totalBytes(lib: Library, manifests: readonly WorkManifest[]): number {
  const eps = manifests.reduce((s, m) => s + m.episodes.reduce((t, e) => t + e.bytes, 0), 0);
  const covers = lib.works.reduce((s, w) => s + (w.cover?.bytes ?? 0), 0);
  return eps + covers;
}
