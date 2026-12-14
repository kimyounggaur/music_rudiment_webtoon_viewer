import { describe, expect, it } from 'vitest';
import {
  StaleRevError,
  assertNotStale,
  formatRevTime,
  isRevName,
  latestRev,
  nextRevName,
  revFromKey,
  revsToDelete,
} from './rev';

const K = (rev: string): string => `data/secretsecretsecret/library/${rev}.json`;

describe('판 이름', () => {
  it('UTC로 초까지 적는다', () => {
    expect(formatRevTime(new Date('2026-12-14T18:45:12Z'))).toBe('20261214T184512Z');
    // 한국 시각 2026-12-15 03:45:12 는 UTC로 18:45:12 (전날)
    expect(formatRevTime(new Date('2026-12-15T03:45:12+09:00'))).toBe('20261214T184512Z');
    expect(formatRevTime(new Date('2026-01-02T03:04:05Z'))).toBe('20260102T030405Z');
  });

  it('모양을 검사한다', () => {
    expect(isRevName('20261214T184512Z-p0q1')).toBe(true);
    for (const s of ['20261214T184512Z', '20261214T184512Z-P0Q1', '20261214T184512-p0q1', 'x', '']) {
      expect(isRevName(s), s).toBe(false);
    }
  });

  it('새 판 이름 = 시각 + 끝 글자', () => {
    expect(nextRevName(new Date('2026-12-14T18:45:12Z'), 'p0q1')).toBe('20261214T184512Z-p0q1');
  });

  it('끝 글자가 모양에 안 맞으면 오류', () => {
    expect(() => nextRevName(new Date(), 'ABCD')).toThrow();
    expect(() => nextRevName(new Date(), 'abc')).toThrow();
  });

  it('같은 초에 다시 저장해도 최신 판보다 뒤에 온다', () => {
    const now = new Date('2026-12-14T18:45:12Z');
    const first = nextRevName(now, 'zzzz');
    const second = nextRevName(now, 'aaaa', first); // 끝 글자가 더 앞이어도
    expect(second > first).toBe(true);
    expect(second).toBe('20261214T184513Z-aaaa');
  });

  it('시계가 뒤처져 있어도 최신 판보다 뒤에 온다', () => {
    const latest = '20261214T190000Z-abcd';
    const name = nextRevName(new Date('2026-12-14T18:00:00Z'), 'aaaa', latest);
    expect(name > latest).toBe(true);
    expect(name.startsWith('20261214T190001Z')).toBe(true);
  });

  it('같은 초라도 끝 글자가 더 뒤면 그대로 쓴다', () => {
    const now = new Date('2026-12-14T18:45:12Z');
    expect(nextRevName(now, 'bbbb', '20261214T184512Z-aaaa')).toBe('20261214T184512Z-bbbb');
  });

  it('최신 판이 없으면(null) 그대로', () => {
    expect(nextRevName(new Date('2026-12-14T18:45:12Z'), 'aaaa', null)).toBe('20261214T184512Z-aaaa');
  });
});

describe('판 고르기', () => {
  it('경로에서 판 이름을 뽑는다', () => {
    expect(revFromKey(K('20261214T184512Z-p0q1'))).toBe('20261214T184512Z-p0q1');
    expect(revFromKey('data/x/library/readme.json')).toBeNull();
    expect(revFromKey('data/x/library/20261214T184512Z-p0q1.txt')).toBeNull();
  });

  it('가장 뒤의 판이 최신이다(순서가 섞여 들어와도)', () => {
    const keys = [K('20261214T184512Z-p0q1'), K('20261214T184600Z-aaaa'), K('20261213T000000Z-zzzz')];
    expect(latestRev(keys)).toBe('20261214T184600Z-aaaa');
    expect(latestRev([])).toBeNull();
    expect(latestRev(['data/x/library/readme.json'])).toBeNull();
  });

  it('최근 5판을 남기고 나머지를 지울 목록으로 돌려준다', () => {
    const revs = ['01', '02', '03', '04', '05', '06', '07'].map((d) => `202612${d}T000000Z-aaaa`);
    const keys = revs.map(K);
    expect(revsToDelete([...keys].reverse())).toEqual([K(revs[0]), K(revs[1])]);
    expect(revsToDelete(keys.slice(0, 5))).toEqual([]);
    expect(revsToDelete(keys, 7)).toEqual([]);
    expect(revsToDelete(keys, 0)).toHaveLength(7);
  });

  it('판 이름이 아닌 파일은 지울 목록에 넣지 않는다', () => {
    const keys = ['data/x/library/memo.json', ...['01', '02', '03'].map((d) => K(`202612${d}T000000Z-aaaa`))];
    expect(revsToDelete(keys, 1)).toEqual([K('20261201T000000Z-aaaa'), K('20261202T000000Z-aaaa')]);
  });
});

describe('저장 전 확인 (5-2)', () => {
  it('내가 시작한 판이 아직 최신이면 통과', () => {
    expect(() => assertNotStale('20261214T184512Z-p0q1', '20261214T184512Z-p0q1')).not.toThrow();
    expect(() => assertNotStale(null, null)).not.toThrow();
  });
  it('다른 창에서 먼저 저장했으면 멈춘다', () => {
    expect(() => assertNotStale('20261214T184512Z-p0q1', '20261214T185000Z-zzzz')).toThrow(StaleRevError);
    expect(() => assertNotStale(null, '20261214T185000Z-zzzz')).toThrow(StaleRevError);
    expect(() => assertNotStale('20261214T184512Z-p0q1', null)).toThrow(StaleRevError);
  });
});
