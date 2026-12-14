import { describe, expect, it } from 'vitest';
import {
  checkSlug,
  isEpisodeId,
  isWorkId,
  newEpisodeId,
  newFileToken,
  newManifestSecret,
  newRevSuffix,
  newWorkId,
  parseEpisodeNo,
  randomString,
} from './ids';

describe('randomString', () => {
  it('요청한 길이의 영문 소문자와 숫자만 만든다', () => {
    for (const n of [1, 4, 8, 32, 100]) {
      const s = randomString(n);
      expect(s).toHaveLength(n);
      expect(s).toMatch(/^[a-z0-9]+$/);
    }
  });

  it('정해진 바이트를 넣으면 정해진 글자가 나온다(0→a, 25→z, 26→0, 35→9, 36→a, 71→9, 72→a, 100→2)', () => {
    const rb = () => new Uint8Array([0, 25, 26, 35, 36, 71, 72, 100]);
    expect(randomString(8, rb)).toBe('az09a9a2');
  });

  it('252 이상의 바이트는 버린다', () => {
    let call = 0;
    const rb = (n: number) => {
      call++;
      const a = new Uint8Array(n);
      a.fill(call === 1 ? 255 : 1); // 첫 번째는 전부 버려지고, 두 번째에서 'b'가 나온다
      return a;
    };
    expect(randomString(3, rb)).toBe('bbb');
    expect(call).toBe(2);
  });

  it('값을 못 만드는 상황이면 무한히 돌지 않고 오류를 낸다', () => {
    const rb = (n: number) => new Uint8Array(n).fill(255);
    expect(() => randomString(3, rb)).toThrow();
  });

  it('1만 번 만들어도 겹치지 않는다(8글자)', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 10000; i++) seen.add(randomString(8));
    expect(seen.size).toBe(10000);
  });
});

describe('ID', () => {
  it('작품ID, 화ID, 파일 이름, 판 이름 끝, 비밀 문자열의 모양', () => {
    expect(newWorkId()).toMatch(/^w_[a-z0-9]{8}$/);
    expect(newEpisodeId()).toMatch(/^e_[a-z0-9]{8}$/);
    expect(newFileToken()).toMatch(/^[a-z0-9]{8}$/);
    expect(newRevSuffix()).toMatch(/^[a-z0-9]{4}$/);
    expect(newManifestSecret()).toMatch(/^[a-z0-9]{32}$/);
    expect(isWorkId(newWorkId())).toBe(true);
    expect(isEpisodeId(newEpisodeId())).toBe(true);
    expect(isWorkId('e_abcdefgh')).toBe(false);
    expect(isWorkId('w_ABCDEFGH')).toBe(false);
    expect(isEpisodeId('e_abc')).toBe(false);
  });
});

describe('checkSlug (5-4)', () => {
  it('쓸 수 있는 주소', () => {
    for (const s of ['abc', 'my-toon', 'a1b', 'toon-2', 'a'.repeat(40)]) expect(checkSlug(s)).toEqual({ ok: true });
  });
  it('길이는 3~40자', () => {
    expect(checkSlug('ab').ok).toBe(false);
    expect(checkSlug('a'.repeat(41)).ok).toBe(false);
    expect(checkSlug('').ok).toBe(false);
  });
  it('영문 소문자, 숫자, 하이픈만', () => {
    for (const s of ['My-Toon', 'my_toon', 'my toon', '내툰내툰', 'my.toon', 'a/b/c']) {
      const r = checkSlug(s);
      expect(r.ok).toBe(false);
    }
  });
  it('처음과 끝의 하이픈, 이어진 하이픈은 안 된다', () => {
    expect(checkSlug('-abc').ok).toBe(false);
    expect(checkSlug('abc-').ok).toBe(false);
    expect(checkSlug('a--b').ok).toBe(false);
  });
  it('까닭을 한국어로 알려 준다', () => {
    const r = checkSlug('ab');
    expect(r.ok === false && r.reason).toContain('3~40자');
  });
});

describe('parseEpisodeNo', () => {
  it('1부터의 자연수만', () => {
    expect(parseEpisodeNo('1')).toBe(1);
    expect(parseEpisodeNo('12')).toBe(12);
    expect(parseEpisodeNo('999999')).toBe(999999);
    for (const s of ['0', '01', '-1', '1.5', '1e3', '', 'abc', '1000000', ' 1']) expect(parseEpisodeNo(s)).toBeNull();
  });
});
