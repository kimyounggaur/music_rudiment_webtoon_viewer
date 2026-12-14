import { describe, expect, it } from 'vitest';
import {
  MAX_ENTRIES,
  clearProgress,
  defaultStore,
  epKey,
  epState,
  openEpisode,
  parseStore,
  percentLabel,
  pickLibraryResume,
  pickResume,
  pruneStore,
  recordPosition,
  resumeLabel,
  serializeStore,
  setBg,
  setSort,
  startScrollTop,
  type EpRef,
  type ProgressStore,
} from './progress';
import { layoutCuts } from './reader';

const W = 'w_aaaaaaaa';
const eps: EpRef[] = [
  { id: 'e_00000001', no: 1 },
  { id: 'e_00000002', no: 2 },
  { id: 'e_00000003', no: 3 },
];
const k = (n: number): string => epKey(W, `e_0000000${n}`);
const T = (n: number): string => `2026-12-14T10:00:${String(n).padStart(2, '0')}Z`;

function withState(entries: Record<number, 'reading' | 'done'>, last: number | null = null): ProgressStore {
  let s = defaultStore();
  for (const [n, st] of Object.entries(entries)) {
    s = recordPosition(s, k(Number(n)), { cut: 1, ratio: 0.4, pct: st === 'done' ? 100 : 40, done: st === 'done' }, T(Number(n)));
  }
  return { ...s, last: last === null ? null : k(last) };
}

describe('저장된 글 읽기 (5-3)', () => {
  it('비었거나 망가졌으면 기본값, 오류는 없다', () => {
    for (const raw of [null, undefined, '', 'not json', '[]', '"x"', '123', 'null']) {
      expect(parseStore(raw as string | null | undefined)).toEqual(defaultStore());
    }
  });

  it('저장했다가 읽으면 같다', () => {
    let s = openEpisode(defaultStore(), k(1), T(1));
    s = recordPosition(s, k(1), { cut: 2, ratio: 0.41, pct: 47, done: false }, T(2));
    s = setBg(setSort(s, 'old'), 'white');
    expect(parseStore(serializeStore(s))).toEqual(s);
  });

  it('쓸 수 없는 항목만 버리고 나머지는 살린다', () => {
    const raw = JSON.stringify({
      prog: {
        a: { cut: 1, ratio: 0.5, pct: 30, done: false, at: T(1) },
        b: { cut: 'x', ratio: 0.5 },
        c: null,
        d: { cut: 2, ratio: 9, pct: 999, done: 'yes', at: 5 },
      },
      last: 'zzz',
      bg: 'purple',
      sort: 'old',
    });
    const s = parseStore(raw);
    expect(Object.keys(s.prog).sort()).toEqual(['a', 'd']);
    expect(s.prog.d).toEqual({ cut: 2, ratio: 1, pct: 100, done: false, at: '' });
    expect(s.last).toBeNull(); // 없는 키를 가리키는 last는 버린다
    expect(s.bg).toBe('black');
    expect(s.sort).toBe('old');
  });
});

describe('기록하기 (V-08, V-10, V-11)', () => {
  it('열면 0%의 "읽는 중"이 되고 마지막으로 연 화가 된다', () => {
    const s = openEpisode(defaultStore(), k(2), T(1));
    expect(epState(s, k(2))).toBe('reading');
    expect(s.last).toBe(k(2));
    expect(percentLabel(s, k(2))).toBe('읽는 중 0%');
    expect(epState(s, k(1))).toBe('new');
    expect(percentLabel(s, k(1))).toBe('');
  });

  it('다시 열어도 읽은 자리는 그대로다', () => {
    let s = recordPosition(defaultStore(), k(1), { cut: 2, ratio: 0.4, pct: 50, done: false }, T(1));
    s = openEpisode(s, k(1), T(2));
    expect(s.prog[k(1)]).toEqual({ cut: 2, ratio: 0.4, pct: 50, done: false, at: T(2) });
  });

  it('%는 올라가기만 하고 읽음은 한번 되면 그대로다. 자리는 늘 최신이다', () => {
    let s = recordPosition(defaultStore(), k(1), { cut: 3, ratio: 1, pct: 100, done: true }, T(1));
    s = recordPosition(s, k(1), { cut: 0, ratio: 0.1, pct: 3, done: false }, T(2));
    expect(s.prog[k(1)]).toMatchObject({ cut: 0, ratio: 0.1, pct: 100, done: true });
    expect(percentLabel(s, k(1))).toBe('읽음');
  });

  it('이상한 값은 범위 안으로 맞춘다', () => {
    const s = recordPosition(defaultStore(), k(1), { cut: -3.7, ratio: 5, pct: 140.4, done: false }, T(1));
    expect(s.prog[k(1)]).toMatchObject({ cut: 0, ratio: 1, pct: 100 });
  });

  it('읽은 기록 지우기: 배경·정렬은 남긴다', () => {
    const s = clearProgress(setBg(setSort(withState({ 1: 'done' }, 1), 'old'), 'white'));
    expect(s).toEqual({ prog: {}, last: null, bg: 'white', sort: 'old', keepAwake: false });
  });

  it('원래 값은 고쳐지지 않는다', () => {
    const s = defaultStore();
    openEpisode(s, k(1), T(1));
    recordPosition(s, k(1), { cut: 1, ratio: 0.5, pct: 10, done: false }, T(1));
    expect(s).toEqual(defaultStore());
  });
});

describe('200개 한도 (5-3)', () => {
  it('넘으면 오래된 것부터 지운다. 방금 쓴 것은 지우지 않는다', () => {
    let s = defaultStore();
    for (let i = 0; i < MAX_ENTRIES + 5; i++) {
      s = recordPosition(s, `w/e_${String(i).padStart(4, '0')}`, { cut: 0, ratio: 0, pct: 1, done: false }, `2026-12-14T10:00:00.${String(i).padStart(4, '0')}Z`);
    }
    expect(Object.keys(s.prog)).toHaveLength(MAX_ENTRIES);
    expect(s.prog['w/e_0000']).toBeUndefined();
    expect(s.prog['w/e_0004']).toBeUndefined();
    expect(s.prog['w/e_0005']).toBeDefined();
    expect(s.prog[`w/e_${String(MAX_ENTRIES + 4).padStart(4, '0')}`]).toBeDefined();
  });

  it('가장 오래된 것이어도 방금 쓴 것과 마지막으로 연 화는 남긴다', () => {
    let s = defaultStore();
    for (let i = 1; i <= 4; i++) s = recordPosition(s, `w/e_${i}`, { cut: 0, ratio: 0, pct: 1, done: false }, T(10 + i));
    const pruned = pruneStore({ ...s, last: 'w/e_1' }, 2, 'w/e_2');
    expect(Object.keys(pruned.prog).sort()).toEqual(['w/e_1', 'w/e_2']);
  });

  it('한도 안이면 그대로 돌려준다', () => {
    const s = withState({ 1: 'reading' });
    expect(pruneStore(s)).toBe(s);
  });
});

describe('다시 열 때의 시작 자리 (V-09)', () => {
  const layout = layoutCuts(Array.from({ length: 4 }, () => ({ w: 1080, h: 1920 })), 390);
  it('첫 컷을 내리지 않고 나갔다 돌아오면 위 띠 아래에서 시작한다', () => {
    const opened = openEpisode(defaultStore(), k(1), T(1));
    expect(startScrollTop(opened, k(1), layout)).toBe(0);
  });
  it('읽는 중이면 그 자리, 읽은 화나 처음 여는 화는 맨 위', () => {
    let s = recordPosition(defaultStore(), k(1), { cut: 1, ratio: 0.5, pct: 30, done: false }, T(1));
    expect(startScrollTop(s, k(1), layout)).toBe(Math.round(746 + 0.5 * 693));
    expect(startScrollTop(s, k(2), layout)).toBe(0);
    s = recordPosition(s, k(1), { cut: 3, ratio: 1, pct: 100, done: true }, T(2));
    expect(startScrollTop(s, k(1), layout)).toBe(0);
  });
});

describe('이어 볼 화 (V-12)', () => {
  it('기록이 없으면 첫 화', () => {
    const c = pickResume(defaultStore(), W, eps);
    expect(c).toEqual({ kind: 'first', epId: 'e_00000001', no: 1 });
    expect(resumeLabel(c!)).toBe('첫 화 보기');
  });

  it('공개된 화가 없으면 null', () => {
    expect(pickResume(defaultStore(), W, [])).toBeNull();
  });

  it('① 마지막으로 연 화가 읽는 중이면 그 화', () => {
    const s = withState({ 1: 'reading', 3: 'reading' }, 3);
    const c = pickResume(s, W, eps);
    expect(c).toEqual({ kind: 'resume', epId: 'e_00000003', no: 3 });
    expect(resumeLabel(c!)).toBe('이어 보기 · 3화');
  });

  it('② 마지막 화가 읽음이면, 읽는 중인 화 가운데 가장 앞 번호', () => {
    const s = withState({ 1: 'done', 2: 'reading', 3: 'reading' }, 1);
    expect(pickResume(s, W, eps)).toMatchObject({ kind: 'resume', no: 2 });
  });

  it('③ 읽은 화가 있고 읽는 중이 없으면 아직 안 읽은 가장 앞 번호', () => {
    const s = withState({ 1: 'done', 3: 'done' }, 3);
    expect(pickResume(s, W, eps)).toMatchObject({ kind: 'resume', no: 2 });
  });

  it('모두 읽었으면 처음부터 다시', () => {
    const s = withState({ 1: 'done', 2: 'done', 3: 'done' }, 3);
    const c = pickResume(s, W, eps);
    expect(c).toEqual({ kind: 'restart', epId: 'e_00000001', no: 1 });
    expect(resumeLabel(c!)).toBe('1화부터 다시 보기');
  });

  it('첫 화의 번호가 1이 아니어도 그 번호를 쓴다', () => {
    const e2: EpRef[] = [{ id: 'e_00000001', no: 5 }, { id: 'e_00000002', no: 6 }];
    const s = withState({ 1: 'done', 2: 'done' });
    expect(resumeLabel(pickResume(s, W, e2)!)).toBe('5화부터 다시 보기');
  });

  it('지워졌거나 준비 중으로 바뀐 화(eps에 없는 화)는 고르지 않는다', () => {
    const s = withState({ 1: 'reading', 2: 'reading' }, 1);
    expect(pickResume(s, W, eps.slice(1))).toMatchObject({ kind: 'resume', no: 2 });
  });

  it('다른 작품에서 마지막으로 연 화는 이 작품의 ①로 치지 않는다', () => {
    const s: ProgressStore = {
      ...withState({ 1: 'reading', 2: 'reading' }),
      last: epKey('w_bbbbbbbb', 'e_00000009'),
    };
    expect(pickResume(s, W, eps)).toMatchObject({ kind: 'resume', no: 1 });
  });

  it('eps의 순서가 뒤섞여 들어와도 같다', () => {
    const s = withState({ 1: 'done' }, 1);
    expect(pickResume(s, W, [...eps].reverse())).toMatchObject({ kind: 'resume', no: 2 });
  });
});

describe('서재의 이어 보기 카드 (S-1)', () => {
  const works = [{ workId: W, eps }];
  it('기록이 없으면 카드가 없다', () => {
    expect(pickLibraryResume(defaultStore(), works)).toBeNull();
  });
  it('읽는 중인 화가 있으면 "읽는 중" 카드', () => {
    const s = withState({ 2: 'reading' }, 2);
    expect(pickLibraryResume(s, works)).toEqual({ workId: W, epId: 'e_00000002', no: 2, state: 'reading' });
  });
  it('읽은 다음에 안 읽은 화가 있으면 "다음 화" 카드', () => {
    const s = withState({ 1: 'done' }, 1);
    expect(pickLibraryResume(s, works)).toEqual({ workId: W, epId: 'e_00000002', no: 2, state: 'next' });
  });
  it('모두 읽었으면 카드가 없다', () => {
    const s = withState({ 1: 'done', 2: 'done', 3: 'done' }, 3);
    expect(pickLibraryResume(s, works)).toBeNull();
  });
  it('마지막으로 읽은 작품이 서재에 없으면 카드가 없다', () => {
    const s: ProgressStore = { ...withState({ 1: 'reading' }), last: epKey('w_zzzzzzzz', 'e_00000001') };
    expect(pickLibraryResume(s, works)).toBeNull();
  });
});

describe('화면 켜 두기 (V-17)', () => {
  it('기존 기록에 설정이 없으면 꺼 두고 읽던 자리를 지킨다', () => {
    const old = { prog: { abc: { cut: 1, ratio: 0.3 } }, last: 'abc', sort: 'old' };
    expect(parseStore(JSON.stringify(old))).toMatchObject({ ...old, keepAwake: false });
    expect(parseStore('{"keepAwake":"true"}').keepAwake).toBe(false);
  });

  it('선택한 값을 저장하고 읽은 기록을 지운 뒤에도 유지한다', () => {
    const saved = serializeStore({ ...defaultStore(), keepAwake: true });
    expect(clearProgress(parseStore(saved)).keepAwake).toBe(true);
  });
});
