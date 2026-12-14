import { describe, expect, it } from 'vitest';
import { naturalCompare, sortByName } from './natural-sort';

describe('naturalCompare (U-02)', () => {
  it('숫자는 크기 순으로 놓는다(1, 2, 10)', () => {
    expect(['10.png', '2.png', '1.png'].sort(naturalCompare)).toEqual(['1.png', '2.png', '10.png']);
  });

  it('글자 뒤의 숫자도 크기 순이다', () => {
    expect(naturalCompare('cut2.png', 'cut10.png')).toBeLessThan(0);
    expect(naturalCompare('cut10.png', 'cut2.png')).toBeGreaterThan(0);
  });

  it('한글 이름도 같다', () => {
    expect(['컷10.png', '컷2.png', '컷1.png'].sort(naturalCompare)).toEqual(['컷1.png', '컷2.png', '컷10.png']);
  });

  it('폰 사진 이름(IMG_0012)도 숫자 순이다', () => {
    expect(['IMG_0100.PNG', 'IMG_0012.PNG', 'IMG_0009.PNG'].sort(naturalCompare)).toEqual([
      'IMG_0009.PNG',
      'IMG_0012.PNG',
      'IMG_0100.PNG',
    ]);
  });

  it('앞에 0이 붙어도 크기로 견준다', () => {
    expect(['010.png', '002.png', '001.png'].sort(naturalCompare)).toEqual(['001.png', '002.png', '010.png']);
  });

  it('값이 같고 0의 개수만 다르면 늘 같은 순서로 정한다', () => {
    expect(naturalCompare('01.png', '1.png')).toBeLessThan(0);
    expect(naturalCompare('1.png', '01.png')).toBeGreaterThan(0);
  });

  it('대소문자는 무시하고 견주되, 완전히 같지 않으면 늘 같은 순서로 정한다', () => {
    expect(naturalCompare('B1.png', 'a2.png')).toBeGreaterThan(0);
    expect(naturalCompare('A1.png', 'a1.png')).not.toBe(0);
    expect(naturalCompare('A1.png', 'a1.png')).toBe(-naturalCompare('a1.png', 'A1.png'));
  });

  it('숫자가 글자보다 앞이고, 짧은 쪽이 앞이다', () => {
    expect(naturalCompare('1.png', 'a.png')).toBeLessThan(0);
    expect(naturalCompare('a', 'a1')).toBeLessThan(0);
  });

  it('매우 긴 숫자도 견줄 수 있다', () => {
    expect(naturalCompare('99999999999999999999.png', '100000000000000000000.png')).toBeLessThan(0);
  });

  it('같은 이름은 0', () => {
    expect(naturalCompare('a1.png', 'a1.png')).toBe(0);
    expect(naturalCompare('', '')).toBe(0);
  });
});

describe('sortByName', () => {
  it('원래 목록은 건드리지 않고 새 목록을 돌려준다', () => {
    const src = [{ name: '10' }, { name: '2' }, { name: '1' }];
    const out = sortByName(src, (x) => x.name);
    expect(out.map((x) => x.name)).toEqual(['1', '2', '10']);
    expect(src.map((x) => x.name)).toEqual(['10', '2', '1']);
  });
});
