import { describe, expect, it } from 'vitest';
import { StaleRevError, latestRev, revFromKey } from '../core/rev';
import { manifestPrefix } from '../core/keys';
import {
  ManifestError,
  addEpisode,
  addWork,
  emptyLibrary,
  emptyWork,
  type ImageRef,
} from '../core/manifest';
import {
  loadLibrary,
  loadWork,
  saveLibrary,
  saveWork,
  updateLibrary,
  updateWorkManifest,
} from './manifest-io';
import { MemoryStorage } from './storage-memory';
import { AlreadyExistsError, type Storage } from './storage-types';

const SECRET = 'abcdefghijklmnop0123456789abcdef';
const NOW = '2026-12-14T09:00:00Z';
const at = (s: number): Date => new Date(Date.UTC(2026, 11, 14, 9, 0, s));
const img = (key: string, bytes = 1000): ImageRef => ({ key, w: 1080, h: 1920, bytes });

describe('목록 저장 직후 다시 읽기 (0단계의 핵심 시험)', () => {
  it('아직 저장한 적 없으면 빈 서재와 rev=null', async () => {
    const s = new MemoryStorage();
    const r = await loadLibrary(s, SECRET);
    expect(r.rev).toBeNull();
    expect(r.value).toEqual(emptyLibrary());
  });

  it('저장하면 곧바로 새 내용이 읽힌다', async () => {
    const s = new MemoryStorage();
    const lib = addWork(emptyLibrary(), { id: 'w_aaaaaaaa', slug: 'my-toon', title: '내 툰' }, NOW);
    const saved = await saveLibrary(s, SECRET, lib, null, { now: at(0) });
    const again = await loadLibrary(s, SECRET);
    expect(again.rev).toBe(saved.rev);
    expect(again.value.works[0]?.title).toBe('내 툰');
    expect(again.value.rev).toBe(saved.rev);
  });

  it('두 번째 저장 뒤에는 두 번째 내용이 읽힌다(옛 내용이 나오지 않는다)', async () => {
    const s = new MemoryStorage();
    const a = await saveLibrary(s, SECRET, addWork(emptyLibrary(), { id: 'w_aaaaaaaa', slug: 'one', title: '하나' }, NOW), null, { now: at(0) });
    const b = await saveLibrary(s, SECRET, addWork(a.value, { id: 'w_bbbbbbbb', slug: 'two', title: '둘' }, NOW), a.rev, { now: at(5) });
    const r = await loadLibrary(s, SECRET);
    expect(r.rev).toBe(b.rev);
    expect(r.value.works.map((w) => w.slug)).toEqual(['one', 'two']);
  });

  it('같은 초에 두 번 저장해도(끝 글자가 거꾸로여도) 나중 것이 최신이다', async () => {
    const s = new MemoryStorage();
    const a = await saveLibrary(s, SECRET, emptyLibrary(), null, { now: at(0), suffix: () => 'zzzz' });
    const lib2 = addWork(a.value, { id: 'w_aaaaaaaa', slug: 'later', title: '나중' }, NOW);
    await saveLibrary(s, SECRET, lib2, a.rev, { now: at(0), suffix: () => 'aaaa' });
    expect((await loadLibrary(s, SECRET)).value.works[0]?.slug).toBe('later');
  });

  it('서재와 작품 목록은 서로 다른 묶음이다', async () => {
    const s = new MemoryStorage();
    await saveLibrary(s, SECRET, emptyLibrary(), null, { now: at(0) });
    const w = addEpisode(emptyWork('w_aaaaaaaa'), { id: 'e_00000001', thumb: img('t.jpg'), cuts: [img('c.webp')] }, NOW);
    await saveWork(s, SECRET, w, null, { now: at(1) });
    expect((await loadWork(s, SECRET, 'w_aaaaaaaa')).value.episodes).toHaveLength(1);
    expect((await loadWork(s, SECRET, 'w_bbbbbbbb')).value.episodes).toHaveLength(0);
    expect((await loadLibrary(s, SECRET)).value.works).toHaveLength(0);
  });
});

describe('덮어쓰지 않고 판을 쌓는다 (P-09)', () => {
  it('저장할 때마다 새 파일이 생기고, 7번 저장하면 최근 5판만 남는다', async () => {
    const s = new MemoryStorage();
    let rev: string | null = null;
    let lib = emptyLibrary();
    const revs: string[] = [];
    for (let i = 0; i < 7; i++) {
      lib = { ...lib, site: { ...lib.site, description: `${i}번째` } };
      const saved = await saveLibrary(s, SECRET, lib, rev, { now: at(i * 2) });
      rev = saved.rev;
      revs.push(saved.rev);
      lib = saved.value;
    }
    const keys = await s.listKeys(manifestPrefix(SECRET, { kind: 'library' }));
    expect(keys).toHaveLength(5);
    expect(keys.map((k) => revFromKey(k))).toEqual(revs.slice(2));
    expect(latestRev(keys)).toBe(revs[6]);
    expect((await loadLibrary(s, SECRET)).value.site.description).toBe('6번째');
  });

  it('쌓인 판은 백업이다: 이전 판의 내용이 파일로 남아 있다', async () => {
    const s = new MemoryStorage();
    const a = await saveLibrary(s, SECRET, addWork(emptyLibrary(), { id: 'w_aaaaaaaa', slug: 'one', title: '하나' }, NOW), null, { now: at(0) });
    await saveLibrary(s, SECRET, emptyLibrary(), a.rev, { now: at(3) });
    const keys = await s.listKeys(manifestPrefix(SECRET, { kind: 'library' }));
    expect(keys).toHaveLength(2);
    const old = JSON.parse((await s.readText(keys[0] as string)) as string) as { works: unknown[] };
    expect(old.works).toHaveLength(1);
  });
});

describe('다른 창에서 먼저 저장했을 때 (5-2)', () => {
  it('내가 시작한 판이 더 이상 최신이 아니면 저장을 멈추고 아무것도 쓰지 않는다', async () => {
    const s = new MemoryStorage();
    const base = await saveLibrary(s, SECRET, emptyLibrary(), null, { now: at(0) });
    // 창 A가 먼저 저장
    await saveLibrary(s, SECRET, addWork(base.value, { id: 'w_aaaaaaaa', slug: 'from-a', title: 'A' }, NOW), base.rev, { now: at(5) });
    const count = s.size;
    // 창 B는 base 판에서 시작했다
    await expect(
      saveLibrary(s, SECRET, addWork(base.value, { id: 'w_bbbbbbbb', slug: 'from-b', title: 'B' }, NOW), base.rev, { now: at(9) }),
    ).rejects.toBeInstanceOf(StaleRevError);
    expect(s.size).toBe(count);
    expect((await loadLibrary(s, SECRET)).value.works.map((w) => w.slug)).toEqual(['from-a']);
  });

  it('처음(목록이 없을 때) 시작한 두 창 가운데 나중 창은 막힌다', async () => {
    const s = new MemoryStorage();
    await saveLibrary(s, SECRET, emptyLibrary(), null, { now: at(0) });
    await expect(saveLibrary(s, SECRET, emptyLibrary(), null, { now: at(1) })).rejects.toBeInstanceOf(StaleRevError);
  });

  it('updateLibrary: 판을 주지 않으면 지금 최신 위에 고치고, 틀린 판을 주면 막는다', async () => {
    const s = new MemoryStorage();
    const first = await updateLibrary(s, SECRET, (l) => addWork(l, { id: 'w_aaaaaaaa', slug: 'one', title: '하나' }, NOW), undefined, { now: at(0) });
    const second = await updateLibrary(s, SECRET, (l) => addWork(l, { id: 'w_bbbbbbbb', slug: 'two', title: '둘' }, NOW), undefined, { now: at(3) });
    expect(second.value.works).toHaveLength(2);
    await expect(
      updateLibrary(s, SECRET, (l) => addWork(l, { id: 'w_cccccccc', slug: 'three', title: '셋' }, NOW), first.rev, { now: at(6) }),
    ).rejects.toBeInstanceOf(StaleRevError);
    await expect(
      updateLibrary(s, SECRET, (l) => addWork(l, { id: 'w_cccccccc', slug: 'three', title: '셋' }, NOW), second.rev, { now: at(7) }),
    ).resolves.toBeDefined();
  });

  it('updateWorkManifest: 같은 방식', async () => {
    const s = new MemoryStorage();
    const add = (id: string, no: number) => (w: ReturnType<typeof emptyWork>) =>
      addEpisode(w, { id, no, thumb: img(`${id}-t.jpg`), cuts: [img(`${id}-c.webp`)] }, NOW);
    const a = await updateWorkManifest(s, SECRET, 'w_aaaaaaaa', add('e_00000001', 1), undefined, { now: at(0) });
    await updateWorkManifest(s, SECRET, 'w_aaaaaaaa', add('e_00000002', 2), a.rev, { now: at(2) });
    await expect(updateWorkManifest(s, SECRET, 'w_aaaaaaaa', add('e_00000003', 3), a.rev, { now: at(4) })).rejects.toBeInstanceOf(StaleRevError);
    expect((await loadWork(s, SECRET, 'w_aaaaaaaa')).value.episodes.map((e) => e.no)).toEqual([1, 2]);
  });

  it('고치는 함수가 오류를 내면(예: 같은 화 번호) 아무것도 저장하지 않는다', async () => {
    const s = new MemoryStorage();
    const add = (id: string, no: number) => (w: ReturnType<typeof emptyWork>) =>
      addEpisode(w, { id, no, thumb: img(`${id}-t.jpg`), cuts: [img(`${id}-c.webp`)] }, NOW);
    await updateWorkManifest(s, SECRET, 'w_aaaaaaaa', add('e_00000001', 1), undefined, { now: at(0) });
    const count = s.size;
    await expect(updateWorkManifest(s, SECRET, 'w_aaaaaaaa', add('e_00000002', 1), undefined, { now: at(2) })).rejects.toThrow(/1화는 이미/);
    expect(s.size).toBe(count);
  });
});

describe('저장소가 말썽일 때', () => {
  class Flaky extends MemoryStorage {
    failDelete = false;
    collideOnce = 0;
    override async writeText(key: string, text: string): Promise<void> {
      if (this.collideOnce > 0) {
        this.collideOnce--;
        throw new AlreadyExistsError(key);
      }
      return super.writeText(key, text);
    }
    override async deleteKeys(keys: readonly string[]): Promise<void> {
      if (this.failDelete) throw new Error('지우기 실패');
      return super.deleteKeys(keys);
    }
  }

  it('옛 판을 지우다 실패해도 저장은 성공이다', async () => {
    const s = new Flaky();
    let rev: string | null = null;
    let lib = emptyLibrary();
    for (let i = 0; i < 6; i++) {
      if (i === 5) s.failDelete = true;
      const saved = await saveLibrary(s, SECRET, lib, rev, { now: at(i * 2) });
      rev = saved.rev;
      lib = saved.value;
    }
    expect((await loadLibrary(s, SECRET)).rev).toBe(rev);
    expect(await s.listKeys(manifestPrefix(SECRET, { kind: 'library' }))).toHaveLength(6); // 정리는 다음에
  });

  it('새 판 이름이 우연히 겹치면 끝 글자를 바꿔 다시 쓴다', async () => {
    const s = new Flaky();
    s.collideOnce = 2;
    let n = 0;
    const saved = await saveLibrary(s, SECRET, emptyLibrary(), null, { now: at(0), suffix: () => `a${n++}aa` });
    expect(saved.rev).toMatch(/-a2aa$/);
    expect((await loadLibrary(s, SECRET)).rev).toBe(saved.rev);
  });

  it('계속 겹치면 멈춘다', async () => {
    const s = new Flaky();
    s.collideOnce = 99;
    await expect(saveLibrary(s, SECRET, emptyLibrary(), null, { now: at(0) })).rejects.toBeInstanceOf(ManifestError);
  });

  it('파일 목록에는 있는데 읽지 못하면 조용히 넘어가지 않고 멈춘다', async () => {
    class Ghost extends MemoryStorage {
      override async readText(): Promise<string | null> {
        return null;
      }
    }
    const s = new Ghost();
    await saveLibrary(s, SECRET, emptyLibrary(), null, { now: at(0) });
    await expect(loadLibrary(s, SECRET)).rejects.toThrow(/읽지 못했어요/);
  });

  it('망가진 목록 파일은 알아보기 쉬운 오류로 멈춘다', async () => {
    const s: Storage = new MemoryStorage();
    await s.writeText(`${manifestPrefix(SECRET, { kind: 'library' })}20261214T000000Z-aaaa.json`, '{ 망가짐');
    await expect(loadLibrary(s, SECRET)).rejects.toThrow(/JSON이 아니에요/);
    const s2: Storage = new MemoryStorage();
    await s2.writeText(`${manifestPrefix(SECRET, { kind: 'library' })}20261214T000000Z-aaaa.json`, '{"schema":1}');
    await expect(loadLibrary(s2, SECRET)).rejects.toBeInstanceOf(ManifestError);
  });

  it('작품 목록의 작품ID가 다르면 멈춘다', async () => {
    const s = new MemoryStorage();
    await saveWork(s, SECRET, emptyWork('w_aaaaaaaa'), null, { now: at(0) });
    const k = (await s.listKeys(manifestPrefix(SECRET, { kind: 'work', workId: 'w_aaaaaaaa' })))[0] as string;
    const text = (await s.readText(k)) as string;
    const other = manifestPrefix(SECRET, { kind: 'work', workId: 'w_bbbbbbbb' }) + '20261214T000001Z-aaaa.json';
    await s.writeText(other, text);
    await expect(loadWork(s, SECRET, 'w_bbbbbbbb')).rejects.toThrow(/작품ID/);
  });

  it('비밀 문자열이 없으면 아무것도 읽거나 쓰지 않는다', async () => {
    const s = new MemoryStorage();
    await expect(loadLibrary(s, '')).rejects.toThrow(/비밀 문자열/);
    await expect(saveLibrary(s, 'short', emptyLibrary(), null)).rejects.toThrow(/비밀 문자열/);
    expect(s.size).toBe(0);
  });
});

describe('한 프로세스에서 같은 판으로 동시에 저장할 때', () => {
  it('먼저 저장한 요청만 반영하고 다음 저장도 정상적으로 진행한다', async () => {
    const s = new MemoryStorage();
    const edit = (title:string) => updateLibrary(s, SECRET, lib => ({ ...lib, site:{ ...lib.site, title } }), null);
    const results = await Promise.allSettled([edit('먼저'),edit('나중'),edit('마지막')]);
    expect(results.map(r=>r.status)).toEqual(['fulfilled','rejected','rejected']);
    for (const r of results.slice(1)) if (r.status==='rejected') expect(r.reason).toBeInstanceOf(StaleRevError);
    const fresh = await loadLibrary(s,SECRET);
    expect(fresh.value.site.title).toBe('먼저');
    const saved = await updateLibrary(s, SECRET, lib => lib, fresh.rev);
    expect(saved.rev).not.toEqual(fresh.rev);
  });
});
