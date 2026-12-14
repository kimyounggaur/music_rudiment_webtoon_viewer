import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cutKey, coverKey, episodeImagePrefix, thumbKey } from '@/core/keys';
import { addWork, DuplicateEpisodeNoError, emptyLibrary, ManifestError } from '@/core/manifest';
import { StaleRevError } from '@/core/rev';
import { GRANT_MAX_BYTES, MAX_CUTS_PER_EPISODE } from '@/core/upload-rules';
import { loadLibrary, loadWork, saveLibrary } from './manifest-io';
import { MemoryStorage } from './storage-memory';
import { obsoleteFiles, publishEpisode, type EpisodeInput } from './episode-publication';

const secret = 'test_only_manifest_path';
const workId = 'w_abcdefgh';
const episodeId = 'e_abcdefgh';
const prefix = episodeImagePrefix(workId, episodeId);
const cover = { key: coverKey(workId, 'abcdefgh'), w: 480, h: 640, bytes: 84 };
const thumb = { key: thumbKey(workId, episodeId, 'abcdefgh'), w: 240, h: 240, bytes: 29 };
const cut = (i: number, id = episodeId) => ({
  key: cutKey(workId, id, i, 'abcdefgh', 'webp'), w: 1080, h: 1920, bytes: 180,
});
const input: EpisodeInput = {
  workId, episodeId, no: 1, title: ' 첫 화 ', status: 'public',
  cuts: [cut(1), cut(2)], thumb, cover, expectedRev: null,
};

let storage: MemoryStorage;
const invalidate = vi.fn();
const load = () => loadWork(storage, secret, workId);
const add = (changes: Partial<EpisodeInput> = {}) =>
  publishEpisode(storage, secret, { mode: 'add', input: { ...input, ...changes } }, invalidate);

beforeEach(async () => {
  storage = new MemoryStorage();
  invalidate.mockClear();
  const lib = addWork(emptyLibrary(), { id: workId, slug: 'one', title: '작품' }, new Date().toISOString());
  await saveLibrary(storage, secret, lib, null);
  for (const ref of [...input.cuts, thumb, cover]) await storage.writeText(ref.key, '시험용');
});

describe('U-07 화 전체를 한 번에 등록', () => {
  it('사본과 썸네일만 화 용량에 넣고 자동 표지는 작품에 저장한다', async () => {
    const extra = { ...cut(1), originalName: '저장하지 않는 이름.jpg' };
    const result = await add({ cuts: [extra, cut(2)] });
    expect(result.hasCover).toBe(true);
    expect(invalidate).toHaveBeenCalledExactlyOnceWith(workId);
    expect((await load()).value.episodes[0]).toMatchObject({ title: '첫 화', bytes: 389 });
    expect((await load()).value.episodes[0]?.cuts[0]).toEqual(cut(1));
    expect((await loadLibrary(storage, secret)).value.works[0]?.cover).toEqual(cover);
  });

  it('첫 화에서 쪼갠 컷의 최대 개수를 허용하고 빈 판 이름을 처리한다', async () => {
    expect(MAX_CUTS_PER_EPISODE).toBe(200);
    const cuts = Array.from({ length: MAX_CUTS_PER_EPISODE }, (_, i) => cut(i + 1));
    for (const ref of cuts.slice(2)) await storage.writeText(ref.key, '시험용');
    await add({ cuts, expectedRev: '' });
    expect((await load()).value.episodes[0]?.cuts).toHaveLength(200);
  });

  const bad: [string, Partial<EpisodeInput>][] = [
    ['다른 작품 ID', { workId: 'no' }],
    ['없는 작품', { workId: 'w_00000000', cuts: [{ ...cut(1), key: cutKey('w_00000000', episodeId, 1, 'abcdefgh', 'webp') }], thumb: { ...thumb, key: thumbKey('w_00000000', episodeId, 'abcdefgh') }, cover: null }],
    ['화 ID', { episodeId: 'no' }],
    ['제목', { title: '가'.repeat(201) }],
    ['주소에 쓸 수 없는 번호', { no: 1_000_000 }],
    ['소수', { no: 1.5 }],
    ['공개 상태', { status: 'other' as EpisodeInput['status'] }],
    ['컷 없음', { cuts: [] }],
    ['컷 초과', { cuts: Array.from({ length: 201 }, (_, i) => cut(i + 1)) }],
    ['반복 경로', { cuts: [cut(1), cut(1)] }],
    ['다른 화의 컷', { cuts: [cut(1, 'e_12345678')] }],
    ['컷 아닌 경로', { cuts: [thumb] }],
    ['썸네일 아닌 경로', { thumb: { ...thumb, key: cut(1).key } }],
    ['잘못된 썸네일 크기', { thumb: { ...thumb, h: 241 } }],
    ['잘못된 표지 크기', { cover: { ...cover, w: 482 } }],
    ['다른 작품의 표지', { cover: { ...cover, key: coverKey('w_12345678', 'abcdefgh') } }],
    ['컷 용량 초과', { cuts: [{ ...cut(1), bytes: GRANT_MAX_BYTES + 1 }] }],
    ['컷 너비 초과', { cuts: [{ ...cut(1), w: 1081 }] }],
    ['컷 높이 초과', { cuts: [{ ...cut(1), h: 2001 }] }],
    ['빈 파일', { cuts: [{ ...cut(1), bytes: 0 }] }],
    ['잘못된 용량', { cuts: [{ ...cut(1), bytes: NaN }] }],
    ['아직 올라오지 않은 컷', { cuts: [cut(1), cut(3)] }],
    ['아직 올라오지 않은 표지', { cover: { ...cover, key: coverKey(workId, '12345678') } }],
  ];
  it.each(bad)('%s 거절 뒤에는 목록이 바뀌지 않는다', async (_name, changes) => {
    await expect(add(changes)).rejects.toThrow(ManifestError);
    expect((await load()).rev).toBeNull();
    expect((await loadLibrary(storage, secret)).value.works[0]?.cover).toBeNull();
    expect(invalidate).not.toHaveBeenCalled();
  });

  it('같은 번호를 거절하고 표지를 덮어쓰지 않는다', async () => {
    const { rev } = await add();
    const otherId = 'e_12345678';
    const next = {
      episodeId: otherId, cuts: [cut(1, otherId)], expectedRev: rev,
      thumb: { ...thumb, key: thumbKey(workId, otherId, '12345678') },
      cover: { ...cover, key: coverKey(workId, '12345678') },
    };
    for (const ref of [...next.cuts, next.thumb, next.cover]) await storage.writeText(ref.key, '시험');
    await expect(add(next)).rejects.toThrow(DuplicateEpisodeNoError);
    await add({ ...next, no: 2 });
    expect((await loadLibrary(storage, secret)).value.works[0]?.cover).toEqual(cover);
  });
});

describe('U-10 화 수정과 삭제', () => {
  it('화 번호를 고쳐도 ID와 최초 공개일은 유지하고, 저장과 갱신을 마친 뒤 옛 파일만 지운다', async () => {
    const { rev } = await add();
    const before = (await load()).value.episodes[0];
    const replacement = { ...thumb, key: thumbKey(workId, episodeId, '12345678') };
    await storage.writeText(replacement.key, '새 썸네일');
    await storage.writeText(cut(3).key, '새 컷');
    const remove = vi.spyOn(storage, 'deleteKeys');
    const edited = { ...input, no: 3, cuts: [cut(3), cut(2)], status: 'draft' as const, expectedRev: rev, thumb: replacement };
    const result = await publishEpisode(storage, secret, { mode: 'update', input: edited }, invalidate);
    expect(result.warning).toBeUndefined();
    expect((await load()).value.episodes[0]).toMatchObject({
      id: before.id, publishedAt: before.publishedAt, no: 3, status: 'draft', cuts: edited.cuts, thumb: replacement,
    });
    expect(remove).toHaveBeenLastCalledWith([thumb.key, cut(1).key]);
    expect(remove.mock.invocationCallOrder.at(-1)).toBeGreaterThan(invalidate.mock.invocationCallOrder.at(-1)!);
    expect(await storage.listKeys(prefix)).toEqual([cut(2).key, cut(3).key, replacement.key]);
    await expect(publishEpisode(storage, secret, { mode: 'update', input: { ...input, expectedRev: rev } }, invalidate)).rejects.toThrow(StaleRevError);
    await expect(publishEpisode(storage, secret, { mode: 'delete', input: edited }, invalidate)).rejects.toThrow(StaleRevError);
    expect(await storage.listKeys(prefix)).toHaveLength(3);
    await publishEpisode(storage, secret, { mode: 'delete', input: { ...edited, expectedRev: result.rev } }, invalidate);
    expect((await load()).value.episodes).toEqual([]);
    expect(await storage.listKeys(prefix)).toEqual([]);
    expect(await storage.listKeys(cover.key)).toHaveLength(1);
  });

  it('엉뚱한 경로가 옛 목록에 섞여 있어도 다른 화와 목록 파일을 지우지 않는다', async () => {
    await add();
    const ep = (await load()).value.episodes[0];
    const old = { ...ep, cuts: [...ep.cuts, cut(1, 'e_12345678'), { ...cut(2), key: 'data/old.json' }] };
    expect(obsoleteFiles(workId, old, ep)).toEqual([]);
    expect(obsoleteFiles(workId, old)).toEqual([thumb.key, cut(1).key, cut(2).key]);
  });

  it('없는 화를 지울 수 없다', async () => {
    await expect(publishEpisode(storage, secret, { mode: 'delete', input }, invalidate)).rejects.toThrow(ManifestError);
    expect(await storage.listKeys(prefix)).toHaveLength(3);
  });

  it('일부 이미지를 지우지 못해도 목록은 확정하고 남은 수를 알린다', async () => {
    const { rev } = await add();
    const original = storage.deleteKeys.bind(storage);
    vi.spyOn(storage, 'deleteKeys').mockImplementation(async (keys) => {
      if (keys.length) {
        await original([keys[0]]);
        throw new Error('시험용 오류');
      }
    });
    const result = await publishEpisode(storage, secret, { mode: 'delete', input: { ...input, expectedRev: rev } }, invalidate);
    expect(result.ok).toBe(true);
    expect(result.warning).toContain('2개');
    expect((await load()).value.episodes).toEqual([]);
  });

  it('자동 표지 저장 실패를 조용히 무시하거나 중복 등록하지 않는다', async () => {
    const original = storage.writeText.bind(storage);
    vi.spyOn(storage, 'writeText').mockImplementation(async (key, text) => {
      if (key.includes('/library/')) throw new Error('실패');
      await original(key, text);
    });
    const result = await add();
    expect(result.hasCover).toBe(false);
    expect(result.warning).toContain('자동 표지');
    expect((await load()).value.episodes).toHaveLength(1);
  });
});
