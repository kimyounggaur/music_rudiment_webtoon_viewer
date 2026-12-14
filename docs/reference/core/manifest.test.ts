import { describe, expect, it } from 'vitest';
import {
  DuplicateEpisodeNoError,
  DuplicateSlugError,
  ManifestError,
  NotFoundError,
  addEpisode,
  addWork,
  emptyLibrary,
  emptyWork,
  episodeBytes,
  episodeKeys,
  findWorkBySlug,
  isEpisodeNoTaken,
  isSlugTaken,
  nextEpisodeNo,
  parseLibrary,
  parseWork,
  publicEpisodeByNo,
  publicEpisodes,
  removeEpisode,
  removeWork,
  removedKeys,
  sortEpisodes,
  totalBytes,
  updateEpisode,
  updateSite,
  updateWork,
  visibleWorks,
  type ImageRef,
  type Library,
  type WorkManifest,
} from './manifest';

const NOW = '2026-12-14T09:00:00Z';
const LATER = '2026-12-15T09:00:00Z';
const img = (key: string, bytes = 1000, w = 1080, h = 1920): ImageRef => ({ key, w, h, bytes });
const thumb = (id: string): ImageRef => img(`img/w_aaaaaaaa/${id}/thumb-aaaaaaaa.jpg`, 10_000, 240, 240);
const cuts = (id: string, n = 2): ImageRef[] =>
  Array.from({ length: n }, (_, i) => img(`img/w_aaaaaaaa/${id}/0${i + 1}-aaaaaaaa.webp`, 150_000));

function library(): Library {
  let lib = emptyLibrary();
  lib = addWork(lib, { id: 'w_aaaaaaaa', slug: 'my-toon', title: '내 툰' }, NOW);
  return lib;
}
function work(): WorkManifest {
  let w = emptyWork('w_aaaaaaaa');
  w = addEpisode(w, { id: 'e_00000001', thumb: thumb('e_00000001'), cuts: cuts('e_00000001') }, NOW);
  w = addEpisode(w, { id: 'e_00000002', thumb: thumb('e_00000002'), cuts: cuts('e_00000002', 3) }, NOW);
  return w;
}

describe('읽을 때의 검사', () => {
  it('설계서 5-2의 예시 모양을 읽는다', () => {
    const lib = parseLibrary({
      schema: 1,
      rev: '20261214T184500Z-k3x9',
      site: { title: '툰서랍', description: '', indexable: true },
      works: [
        {
          id: 'w_8f3k2m9q', slug: 'my-toon', title: '작품 제목', author: '', summary: '',
          cover: { key: 'img/w_8f3k2m9q/cover-a1b2c3d4.jpg', w: 480, h: 640, bytes: 40000 },
          status: 'public', order: 1, createdAt: '2026-12-14T09:00:00Z',
        },
      ],
    });
    expect(lib.works[0]?.slug).toBe('my-toon');
    const w = parseWork({
      schema: 1, rev: '20261214T184512Z-p0q1', workId: 'w_8f3k2m9q',
      episodes: [
        {
          id: 'e_5d7h1n4z', no: 1, title: '', status: 'public', publishedAt: '2026-12-14T09:10:00Z',
          thumb: { key: 'img/w_8f3k2m9q/e_5d7h1n4z/thumb-9z8y7x6w.jpg', w: 240, h: 240, bytes: 12000 },
          bytes: 171042,
          cuts: [{ key: 'img/w_8f3k2m9q/e_5d7h1n4z/01-q1w2e3r4.webp', w: 1080, h: 1920, bytes: 159042 }],
        },
      ],
    });
    expect(w.episodes[0]?.cuts).toHaveLength(1);
  });

  it('저장했다가 다시 읽어도 같다', () => {
    const lib = library();
    expect(parseLibrary(JSON.parse(JSON.stringify(lib)))).toEqual(lib);
    const w = work();
    expect(parseWork(JSON.parse(JSON.stringify(w)))).toEqual(w);
  });

  it('모양이 틀리면 어디가 틀렸는지 알려 주며 멈춘다', () => {
    expect(() => parseLibrary(null)).toThrow(ManifestError);
    expect(() => parseLibrary({ schema: 2 })).toThrow(/지원하지 않는 판/);
    expect(() => parseLibrary({ schema: 1, rev: 'x', site: {}, works: [] })).toThrow(/site\.title/);
    const bad = JSON.parse(JSON.stringify(library())) as Record<string, unknown>;
    (bad.works as Array<Record<string, unknown>>)[0]!.status = 'secret';
    expect(() => parseLibrary(bad)).toThrow(/works\[0\]\.status/);
    expect(() => parseWork({ schema: 1, rev: 'x', workId: 'w', episodes: [{ id: 'e', no: 1, cuts: [] }] })).toThrow(ManifestError);
    const w = JSON.parse(JSON.stringify(work())) as { episodes: Array<Record<string, unknown>> };
    w.episodes[0]!.cuts = [];
    expect(() => parseWork(w)).toThrow(/컷이 하나도 없어요/);
    const w2 = JSON.parse(JSON.stringify(work())) as { episodes: Array<Record<string, unknown>> };
    w2.episodes[0]!.no = 0;
    expect(() => parseWork(w2)).toThrow(/1 이상/);
    const w3 = JSON.parse(JSON.stringify(work())) as { episodes: Array<Record<string, unknown>> };
    (w3.episodes[0]!.thumb as Record<string, unknown>).w = 1.5;
    expect(() => parseWork(w3)).toThrow(/정수/);
  });
});

describe('작품 고치기', () => {
  it('새 작품: 순서는 다음 번호, 기본은 공개, 제목의 앞뒤 공백은 지운다', () => {
    let lib = library();
    lib = addWork(lib, { id: 'w_bbbbbbbb', slug: 'second', title: '  두 번째  ' }, NOW);
    expect(lib.works.map((w) => w.order)).toEqual([1, 2]);
    expect(lib.works[1]).toMatchObject({ title: '두 번째', status: 'public', author: '', summary: '', cover: null, createdAt: NOW });
  });

  it('같은 주소, 이상한 주소, 빈 제목, 같은 ID는 막는다', () => {
    const lib = library();
    expect(() => addWork(lib, { id: 'w_bbbbbbbb', slug: 'my-toon', title: 'x' }, NOW)).toThrow(DuplicateSlugError);
    expect(() => addWork(lib, { id: 'w_bbbbbbbb', slug: 'My Toon', title: 'x' }, NOW)).toThrow(ManifestError);
    expect(() => addWork(lib, { id: 'w_bbbbbbbb', slug: 'ok-slug', title: '   ' }, NOW)).toThrow(/제목/);
    expect(() => addWork(lib, { id: 'w_aaaaaaaa', slug: 'ok-slug', title: 'x' }, NOW)).toThrow(/작품ID/);
  });

  it('고쳐도 원래 값은 그대로다', () => {
    const lib = library();
    const next = updateWork(lib, 'w_aaaaaaaa', { title: '새 제목', summary: '소개' });
    expect(next.works[0]).toMatchObject({ title: '새 제목', summary: '소개', slug: 'my-toon' });
    expect(lib.works[0]?.title).toBe('내 툰');
  });

  it('주소를 바꿀 때는 다른 작품이 쓰는 주소를 막고, 자기 주소는 그대로 써도 된다', () => {
    let lib = library();
    lib = addWork(lib, { id: 'w_bbbbbbbb', slug: 'second', title: '둘' }, NOW);
    expect(() => updateWork(lib, 'w_bbbbbbbb', { slug: 'my-toon' })).toThrow(DuplicateSlugError);
    expect(() => updateWork(lib, 'w_bbbbbbbb', { slug: 'second' })).not.toThrow();
    expect(updateWork(lib, 'w_bbbbbbbb', { slug: 'third' }).works[1]?.slug).toBe('third');
    expect(isSlugTaken(lib, 'my-toon')).toBe(true);
    expect(isSlugTaken(lib, 'my-toon', 'w_aaaaaaaa')).toBe(false);
    expect(findWorkBySlug(lib, 'second')?.id).toBe('w_bbbbbbbb');
    expect(findWorkBySlug(lib, 'nope')).toBeUndefined();
  });

  it('없는 작품을 고치면 오류, 지우면 지운 작품을 알려 준다', () => {
    const lib = library();
    expect(() => updateWork(lib, 'w_zzzzzzzz', { title: 'x' })).toThrow(NotFoundError);
    const r = removeWork(lib, 'w_aaaaaaaa');
    expect(r.library.works).toHaveLength(0);
    expect(r.removed?.slug).toBe('my-toon');
    expect(removeWork(lib, 'w_zzzzzzzz').removed).toBeNull();
  });

  it('사이트 설정', () => {
    const lib = updateSite(emptyLibrary(), { title: '내 서랍', indexable: false });
    expect(lib.site).toEqual({ title: '내 서랍', description: '', indexable: false });
  });
});

describe('화 고치기', () => {
  it('번호는 자동으로 다음 번호, 용량은 컷과 썸네일의 합, 공개 화는 publishedAt이 찍힌다', () => {
    const w = work();
    expect(w.episodes.map((e) => e.no)).toEqual([1, 2]);
    expect(w.episodes[0]?.bytes).toBe(2 * 150_000 + 10_000);
    expect(w.episodes[1]?.bytes).toBe(3 * 150_000 + 10_000);
    expect(w.episodes[0]?.publishedAt).toBe(NOW);
    expect(nextEpisodeNo(w)).toBe(3);
    expect(nextEpisodeNo(emptyWork('w_aaaaaaaa'))).toBe(1);
    expect(episodeBytes(cuts('e_x'), thumb('e_x'))).toBe(310_000);
  });

  it('번호를 건너뛰어 정할 수 있고, 목록은 늘 번호 순이다', () => {
    let w = work();
    w = addEpisode(w, { id: 'e_00000010', no: 10, thumb: thumb('e_00000010'), cuts: cuts('e_00000010') }, NOW);
    w = addEpisode(w, { id: 'e_00000005', no: 5, thumb: thumb('e_00000005'), cuts: cuts('e_00000005') }, NOW);
    expect(w.episodes.map((e) => e.no)).toEqual([1, 2, 5, 10]);
    expect(nextEpisodeNo(w)).toBe(11);
  });

  it('같은 번호는 막고(P-14), 컷이 없거나 번호가 이상하면 안 된다', () => {
    const w = work();
    expect(() => addEpisode(w, { id: 'e_00000009', no: 2, thumb: thumb('e_9'), cuts: cuts('e_9') }, NOW)).toThrow(DuplicateEpisodeNoError);
    expect(() => addEpisode(w, { id: 'e_00000009', thumb: thumb('e_9'), cuts: [] }, NOW)).toThrow(/컷이 하나도/);
    expect(() => addEpisode(w, { id: 'e_00000009', no: 0, thumb: thumb('e_9'), cuts: cuts('e_9') }, NOW)).toThrow(/1 이상/);
    expect(() => addEpisode(w, { id: 'e_00000009', no: 1.5, thumb: thumb('e_9'), cuts: cuts('e_9') }, NOW)).toThrow(ManifestError);
    expect(() => addEpisode(w, { id: 'e_00000001', no: 9, thumb: thumb('e_9'), cuts: cuts('e_9') }, NOW)).toThrow(/화ID/);
    expect(isEpisodeNoTaken(w, 1)).toBe(true);
    expect(isEpisodeNoTaken(w, 1, 'e_00000001')).toBe(false);
    expect(isEpisodeNoTaken(w, 7)).toBe(false);
  });

  it('준비 중으로 올리면 publishedAt이 비고, 공개로 바꾸는 순간 찍힌다. 다시 준비 중으로 돌려도 지우지 않는다', () => {
    let w = emptyWork('w_aaaaaaaa');
    w = addEpisode(w, { id: 'e_00000001', status: 'draft', thumb: thumb('e_1'), cuts: cuts('e_1') }, NOW);
    expect(w.episodes[0]?.publishedAt).toBeNull();
    w = updateEpisode(w, 'e_00000001', { status: 'public' }, LATER);
    expect(w.episodes[0]?.publishedAt).toBe(LATER);
    w = updateEpisode(w, 'e_00000001', { status: 'draft' }, '2027-01-01T00:00:00Z');
    expect(w.episodes[0]?.publishedAt).toBe(LATER);
    w = updateEpisode(w, 'e_00000001', { status: 'public' }, '2027-02-01T00:00:00Z');
    expect(w.episodes[0]?.publishedAt).toBe(LATER);
  });

  it('번호와 제목 고치기, 번호가 겹치면 막는다', () => {
    const w = work();
    const a = updateEpisode(w, 'e_00000001', { title: '  첫 화  ', no: 7 }, NOW);
    expect(a.episodes.map((e) => [e.no, e.title])).toEqual([[2, ''], [7, '첫 화']]);
    expect(() => updateEpisode(w, 'e_00000001', { no: 2 }, NOW)).toThrow(DuplicateEpisodeNoError);
    expect(() => updateEpisode(w, 'e_00000001', { no: 1 }, NOW)).not.toThrow();
    expect(() => updateEpisode(w, 'e_zzzzzzzz', { title: 'x' }, NOW)).toThrow(NotFoundError);
  });

  it('컷을 바꾸면 용량을 다시 센다. 빈 목록은 안 된다', () => {
    const w = work();
    const a = updateEpisode(w, 'e_00000001', { cuts: [img('img/w_aaaaaaaa/e_00000001/01-bbbbbbbb.webp', 50_000)] }, NOW);
    expect(a.episodes[0]?.bytes).toBe(60_000);
    expect(() => updateEpisode(w, 'e_00000001', { cuts: [] }, NOW)).toThrow(/컷이 하나도/);
  });

  it('지우면 지운 화를 알려 주고, 파일 경로를 모두 모을 수 있다(U-10)', () => {
    const w = work();
    const r = removeEpisode(w, 'e_00000002');
    expect(r.work.episodes.map((e) => e.no)).toEqual([1]);
    expect(r.removed?.no).toBe(2);
    expect(episodeKeys(r.removed!)).toHaveLength(1 + 3);
    expect(episodeKeys(r.removed!)[0]).toContain('thumb-');
    expect(removeEpisode(w, 'e_zzzzzzzz').removed).toBeNull();
  });

  it('컷을 갈아 끼운 뒤 지울 옛 파일만 골라낸다(U-10)', () => {
    const w = work();
    const before = w.episodes[0]!;
    const fresh = img('img/w_aaaaaaaa/e_00000001/02-zzzzzzzz.webp', 150_000);
    const after = updateEpisode(w, 'e_00000001', { cuts: [before.cuts[0]!, fresh] }, NOW).episodes[0]!;
    expect(removedKeys(before, after)).toEqual([before.cuts[1]!.key]);
    expect(removedKeys(before, before)).toEqual([]);
  });

  it('원래 목록은 고쳐지지 않는다', () => {
    const w = work();
    const snapshot = JSON.stringify(w);
    updateEpisode(w, 'e_00000001', { title: 'x', no: 9 }, NOW);
    removeEpisode(w, 'e_00000001');
    addEpisode(w, { id: 'e_00000003', thumb: thumb('e_3'), cuts: cuts('e_3') }, NOW);
    expect(JSON.stringify(w)).toBe(snapshot);
  });
});

describe('독자 화면용으로 걸러내기', () => {
  it('준비 중인 화는 빠지고, 번호 순이다', () => {
    let w = work();
    w = addEpisode(w, { id: 'e_00000003', status: 'draft', thumb: thumb('e_3'), cuts: cuts('e_3') }, NOW);
    expect(publicEpisodes(w).map((e) => e.no)).toEqual([1, 2]);
    expect(sortEpisodes(publicEpisodes(w), 'new').map((e) => e.no)).toEqual([2, 1]);
    expect(sortEpisodes(publicEpisodes(w), 'old').map((e) => e.no)).toEqual([1, 2]);
  });

  it('V-16: 준비 중이거나 없는 화의 주소는 null', () => {
    let w = work();
    w = addEpisode(w, { id: 'e_00000003', status: 'draft', thumb: thumb('e_3'), cuts: cuts('e_3') }, NOW);
    expect(publicEpisodeByNo(w, 1)?.id).toBe('e_00000001');
    expect(publicEpisodeByNo(w, 3)).toBeNull();
    expect(publicEpisodeByNo(w, 99)).toBeNull();
  });

  it('서재에는 공개 작품 중 공개된 화가 있는 것만, order 순으로 나온다', () => {
    let lib = library();
    lib = addWork(lib, { id: 'w_bbbbbbbb', slug: 'empty-one', title: '화 없음' }, NOW);
    lib = addWork(lib, { id: 'w_cccccccc', slug: 'draft-work', title: '준비 중 작품', status: 'draft' }, NOW);
    lib = addWork(lib, { id: 'w_dddddddd', slug: 'only-draft-eps', title: '준비 중 화만' }, NOW);
    lib = addWork(lib, { id: 'w_eeeeeeee', slug: 'last-one', title: '마지막' }, NOW);
    lib = updateWork(lib, 'w_eeeeeeee', { order: 0 });
    const m = new Map<string, WorkManifest>();
    m.set('w_aaaaaaaa', work());
    m.set('w_bbbbbbbb', emptyWork('w_bbbbbbbb'));
    m.set('w_cccccccc', work());
    m.set('w_dddddddd', addEpisode(emptyWork('w_dddddddd'), { id: 'e_00000001', status: 'draft', thumb: thumb('e_1'), cuts: cuts('e_1') }, NOW));
    m.set('w_eeeeeeee', work());
    const v = visibleWorks(lib, m);
    expect(v.map((x) => x.work.slug)).toEqual(['last-one', 'my-toon']);
    expect(v[1]?.episodes).toHaveLength(2);
    // 일반 객체로 넘겨도 된다
    const obj = Object.fromEntries(m);
    expect(visibleWorks(lib, obj).map((x) => x.work.slug)).toEqual(['last-one', 'my-toon']);
  });

  it('작품의 목록이 아직 없으면(읽지 못했으면) 서재에서 뺀다', () => {
    expect(visibleWorks(library(), new Map())).toEqual([]);
  });

  it('쓰는 용량 = 모든 화(준비 중 포함)와 표지의 합', () => {
    let lib = library();
    lib = updateWork(lib, 'w_aaaaaaaa', { cover: img('img/w_aaaaaaaa/cover-aaaaaaaa.jpg', 40_000, 480, 640) });
    let w = work();
    w = addEpisode(w, { id: 'e_00000003', status: 'draft', thumb: thumb('e_3'), cuts: cuts('e_3', 1) }, NOW);
    expect(totalBytes(lib, [w])).toBe(310_000 + 460_000 + 160_000 + 40_000);
    expect(totalBytes(emptyLibrary(), [])).toBe(0);
  });
});
