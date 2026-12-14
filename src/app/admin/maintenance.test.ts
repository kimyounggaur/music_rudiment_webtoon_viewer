import { describe, expect, it } from 'vitest';
import { addEpisode, addWork, totalBytes, updateWork } from '@/core/manifest';
import { coverKey, cutKey, thumbKey } from '@/core/keys';
import { planThumb, planCover } from '@/core/copy-plan';
import { updateLibrary, updateWorkManifest } from '@/server/manifest-io';
import { MemoryStorage } from '@/server/storage-memory';
import { cleanOrphans, scanOrphans, snapshot, validCover } from './maintenance';

const secret = 'test-only-manifest-secret';
const id = 'w_12345678';
const episode = 'e_12345678';
const now = '2026-12-14T03:00:00Z';
const cover = { key: coverKey(id, 'aaaa1111'), w: 480, h: 640, bytes: 100 };
const extra = coverKey(id, 'bbbb2222');
const thumb = { key: thumbKey(id, episode, 'cccc3333'), w: 240, h: 240, bytes: 50 };
const cut = { key: cutKey(id, episode, 1, 'dddd4444', 'jpg'), w: 1080, h: 1920, bytes: 350 };

async function fixture() {
  const storage = new MemoryStorage();
  await updateLibrary(storage, secret, lib => addWork(lib, { id, slug: 'book', title: '책', cover }, now));
  await updateWorkManifest(storage, secret, id, m =>
    addEpisode(m, { id: episode, status: 'draft', thumb, cuts: [cut] }, now));
  for (const key of [cover.key, thumb.key, cut.key, extra, 'data/keep.jpg', 'contract-test/image.jpg']) {
    await storage.writeBytes(key, new Uint8Array([1, 2, 3]));
  }
  return storage;
}

describe('관리 홈과 파일 청소', () => {
  it('표지, 준비 중인 화의 썸네일과 컷을 모두 세고 다른 파일은 세지 않는다', async () => {
    const storage = await fixture();
    const { library, works } = await snapshot(storage, secret);
    expect(totalBytes(library, works)).toBe(500);
    const before = await storage.listKeys('');
    const scan = await scanOrphans(storage, secret);
    expect(scan.sample).toEqual([extra]);
    expect(await cleanOrphans(storage, secret, scan.token)).toBe(1);
    expect(await storage.listKeys('')).toEqual(before.filter(k => k !== extra));
  });

  it('발견한 파일이 나중에 표지로 등록되면 기존 확인으로는 지우지 않는다', async () => {
    const storage = await fixture();
    const scan = await scanOrphans(storage, secret);
    await updateLibrary(storage, secret, lib => updateWork(lib, id, { cover: { ...cover, key: extra } }));
    expect(await cleanOrphans(storage, secret, scan.token)).toBeNull();
    expect(await storage.listKeys('img/')).toContain(extra);
    expect((await scanOrphans(storage, secret)).sample).toEqual([cover.key]);
  });

  it('다른 저장소의 목록 열쇠로 이미지 전체를 비울 수 없다', async () => {
    const storage = await fixture();
    await expect(scanOrphans(storage, 'wrong-secret-test-only')).rejects.toThrow('서재 목록');
    expect(await storage.listKeys('img/')).toHaveLength(4);
  });

  it('다른 작품의 표지, 컷, 크기가 잘못된 파일을 거절한다', () => {
    expect(validCover(id, cover)).toBe(true);
    expect(validCover('w_87654321', cover)).toBe(false);
    expect(validCover(id, { ...cover, key: cut.key })).toBe(false);
    expect(validCover(id, { ...cover, bytes: 5_000_001 })).toBe(false);
    expect(validCover(id, { ...cover, h: 639 })).toBe(false);
  });

  it('슬라이더 경계를 벗어나도 원본 안에서 자른다', () => {
    expect(planCover(1080, 1920, { fx: 2, fy: 2 }).crop).toEqual({ x: 0, y: 480, w: 1080, h: 1440 });
    expect(planThumb(1080, 1920, { fx: -1, fy: 2 }).crop).toEqual({ x: 0, y: 1272, w: 648, h: 648 });
  });
});
