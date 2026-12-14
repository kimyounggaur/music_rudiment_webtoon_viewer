import { describe, expect, it } from 'vitest';
import {
  GRANT_MAX_BYTES,
  UPLOAD_LIMITS,
  describeShrink,
  formatBytes,
  typeOf,
  validateSelection,
  type PickedFile,
} from './upload-rules';

const f = (name: string, size = 1_000_000, type = 'image/png'): PickedFile => ({ name, size, type });

describe('validateSelection (U-01, U-02)', () => {
  it('쓸 수 있는 파일을 이름의 숫자 순으로 놓는다', () => {
    const r = validateSelection([f('10.png'), f('2.png'), f('1.png')]);
    expect(r.accepted.map((x) => x.name)).toEqual(['1.png', '2.png', '10.png']);
    expect(r.rejected).toEqual([]);
  });

  it('PNG, JPEG, WebP만 받는다', () => {
    const r = validateSelection([f('a.gif', 10, 'image/gif'), f('b.pdf', 10, 'application/pdf'), f('c.webp', 10, 'image/webp')]);
    expect(r.accepted.map((x) => x.name)).toEqual(['c.webp']);
    expect(r.rejected.map((x) => x.file.name)).toEqual(['a.gif', 'b.pdf']);
    expect(r.rejected[0]?.reason).toContain('지원하지 않는 형식');
  });

  it('형식 표시가 비어 있으면 확장자로 짐작한다(대소문자 무시)', () => {
    expect(typeOf(f('A.PNG', 1, ''))).toBe('image/png');
    expect(typeOf(f('a.JPEG', 1, ''))).toBe('image/jpeg');
    expect(typeOf(f('a.jpg', 1, ''))).toBe('image/jpeg');
    expect(typeOf(f('a.webp', 1, ''))).toBe('image/webp');
    expect(typeOf(f('a.heic', 1, ''))).toBe('');
    expect(typeOf(f('noext', 1, ''))).toBe('');
    const r = validateSelection([f('1.png', 100, ''), f('2.heic', 100, '')]);
    expect(r.accepted).toHaveLength(1);
    expect(r.rejected).toHaveLength(1);
  });

  it('한 장 30MB까지, 빈 파일은 안 된다', () => {
    const ok = validateSelection([f('a.png', UPLOAD_LIMITS.maxFileBytes)]);
    expect(ok.accepted).toHaveLength(1);
    const big = validateSelection([f('a.png', UPLOAD_LIMITS.maxFileBytes + 1)]);
    expect(big.rejected[0]?.reason).toContain('30MB');
    const empty = validateSelection([f('a.png', 0)]);
    expect(empty.rejected[0]?.reason).toContain('비어');
  });

  it('한 번에 30장까지: 앞에서부터 30장을 받고 나머지는 돌려보낸다', () => {
    const files = Array.from({ length: 33 }, (_, i) => f(`${i + 1}.png`));
    const r = validateSelection(files);
    expect(r.accepted).toHaveLength(30);
    expect(r.accepted[29]?.name).toBe('30.png');
    expect(r.rejected.map((x) => x.file.name)).toEqual(['31.png', '32.png', '33.png']);
    expect(r.rejected[0]?.reason).toContain('30장');
  });

  it('이미 골라 둔 장 수도 한도에 넣는다', () => {
    const r = validateSelection([f('1.png'), f('2.png'), f('3.png')], 28);
    expect(r.accepted).toHaveLength(2);
    expect(r.rejected).toHaveLength(1);
  });
});

describe('용량 표시', () => {
  it('받은 원고와 사본의 값', () => {
    expect(formatBytes(4_388_395)).toBe('4.39MB');
    expect(formatBytes(159_042)).toBe('159KB');
    expect(formatBytes(795_210)).toBe('795KB');
    expect(formatBytes(1_960_000)).toBe('1.96MB');
  });
  it('경계값', () => {
    expect(formatBytes(0)).toBe('0B');
    expect(formatBytes(999)).toBe('999B');
    expect(formatBytes(1000)).toBe('1KB');
    expect(formatBytes(999_499)).toBe('999KB');
    expect(formatBytes(999_500)).toBe('1.00MB');
    expect(formatBytes(1_000_000)).toBe('1.00MB');
    expect(formatBytes(1_500_000_000)).toBe('1.50GB');
    expect(formatBytes(-1)).toBe('-');
    expect(formatBytes(Number.NaN)).toBe('-');
  });
  it('미리 보기 한 줄', () => {
    expect(describeShrink(4_388_395, 159_042)).toBe('원본 4.39MB → 159KB');
  });
  it('올리기 허가의 한도(U-11)', () => {
    expect(GRANT_MAX_BYTES).toBe(5_000_000);
  });
});
