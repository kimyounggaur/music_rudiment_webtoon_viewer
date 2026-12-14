import { describe, expect, it } from 'vitest';
import {
  chooseCopyFormat,
  copyExt,
  copyMime,
  copyQuality,
  planCopy,
  planCover,
  planThumb,
} from './copy-plan';

describe('planCopy (R-01, R-04)', () => {
  it('받은 원고(1512×2688)는 1080×1920 한 장이 된다', () => {
    const p = planCopy(1512, 2688);
    expect(p.outW).toBe(1080);
    expect(p.outH).toBe(1920);
    expect(p.pieces).toHaveLength(1);
    expect(p.pieces[0]).toEqual({ index: 0, srcY: 0, srcH: 2688, outY: 0, outH: 1920 });
  });

  it('원본이 1080보다 좁으면 폭을 그대로 둔다', () => {
    const p = planCopy(720, 1280);
    expect(p.outW).toBe(720);
    expect(p.outH).toBe(1280);
  });

  it('높이가 2000을 넘으면 같은 높이로 나눈다', () => {
    const p = planCopy(1080, 4000);
    expect(p.pieces.map((x) => x.outH)).toEqual([2000, 2000]);
    const q = planCopy(1080, 4001);
    expect(q.pieces.map((x) => x.outH)).toEqual([1334, 1334, 1333]);
  });

  it('높이 2000은 나누지 않고, 2001은 둘로 나눈다', () => {
    expect(planCopy(1080, 2000).pieces).toHaveLength(1);
    expect(planCopy(1080, 2001).pieces.map((x) => x.outH)).toEqual([1001, 1000]);
  });

  it('조각들은 빈틈 없이 이어지고 원본 끝까지 간다', () => {
    const p = planCopy(1512, 6000);
    expect(p.outH).toBe(4286);
    let y = 0;
    let srcEnd = 0;
    for (const piece of p.pieces) {
      expect(piece.outY).toBe(y);
      expect(piece.srcY).toBeCloseTo(srcEnd, 9);
      y += piece.outH;
      srcEnd = piece.srcY + piece.srcH;
    }
    expect(y).toBe(p.outH);
    expect(srcEnd).toBeCloseTo(6000, 9);
  });

  it('여러 크기에서도 조각은 2000 이하이고 높이 차이는 1화소 이내다', () => {
    const sizes: Array<[number, number]> = [
      [1080, 1], [1, 1], [3000, 3000], [1500, 29999], [1080, 7999], [640, 90000], [1081, 12345], [2160, 100],
    ];
    for (const [w, h] of sizes) {
      const p = planCopy(w, h);
      const hs = p.pieces.map((x) => x.outH);
      expect(Math.max(...hs)).toBeLessThanOrEqual(2000);
      expect(Math.max(...hs) - Math.min(...hs)).toBeLessThanOrEqual(1);
      expect(hs.reduce((a, b) => a + b, 0)).toBe(p.outH);
      expect(p.outW).toBe(Math.min(1080, w));
    }
  });

  it('0이나 소수는 받지 않는다', () => {
    expect(() => planCopy(0, 100)).toThrow(RangeError);
    expect(() => planCopy(100, 0)).toThrow(RangeError);
    expect(() => planCopy(100.5, 100)).toThrow(RangeError);
  });
});

describe('형식 고르기 (R-02)', () => {
  it('WebP가 나오면 WebP, PNG 등이 나오면 JPEG', () => {
    expect(chooseCopyFormat('image/webp')).toBe('webp');
    expect(chooseCopyFormat('image/png')).toBe('jpeg');
    expect(chooseCopyFormat('')).toBe('jpeg');
    expect(chooseCopyFormat(null)).toBe('jpeg');
    expect(chooseCopyFormat(undefined)).toBe('jpeg');
  });
  it('확장자, 형식 이름, 품질', () => {
    expect(copyExt('webp')).toBe('webp');
    expect(copyExt('jpeg')).toBe('jpg');
    expect(copyMime('webp')).toBe('image/webp');
    expect(copyMime('jpeg')).toBe('image/jpeg');
    expect(copyQuality('webp')).toBe(0.8);
    expect(copyQuality('jpeg')).toBe(0.85);
  });
});

describe('planThumb (U-04)', () => {
  it('1080×1920 첫 컷: 한 변 648, 가로 가운데(216), 위에서 8%(154)', () => {
    const t = planThumb(1080, 1920);
    expect(t.crop).toEqual({ x: 216, y: 154, w: 648, h: 648 });
    expect(t.outW).toBe(240);
    expect(t.outH).toBe(240);
  });

  it('가로로 긴 그림은 한 변을 높이에 맞춘다', () => {
    const t = planThumb(1080, 500);
    expect(t.crop).toEqual({ x: 290, y: 0, w: 500, h: 500 });
  });

  it('자르는 자리는 그림 밖으로 나가지 않는다', () => {
    for (const [w, h] of [[1080, 700], [300, 300], [1080, 1920], [1, 1], [1000, 660]] as const) {
      const { crop } = planThumb(w, h);
      expect(crop.x).toBeGreaterThanOrEqual(0);
      expect(crop.y).toBeGreaterThanOrEqual(0);
      expect(crop.x + crop.w).toBeLessThanOrEqual(w);
      expect(crop.y + crop.h).toBeLessThanOrEqual(h);
    }
  });

  it('자리를 직접 고르면(2단계) 그 위치를 쓴다', () => {
    expect(planThumb(1080, 1920, { fx: 0, fy: 0 }).crop).toMatchObject({ x: 0, y: 0 });
    expect(planThumb(1080, 1920, { fx: 1, fy: 1 }).crop).toMatchObject({ x: 432, y: 1272 });
    expect(planThumb(1080, 1920, { fx: 9, fy: -3 }).crop).toMatchObject({ x: 432, y: 0 });
  });
});

describe('planCover (P-03)', () => {
  it('세로로 긴 그림은 폭 전체, 맨 위에서 3:4', () => {
    const c = planCover(1080, 1920);
    expect(c.crop).toEqual({ x: 0, y: 0, w: 1080, h: 1440 });
    expect(c.outW).toBe(480);
    expect(c.outH).toBe(640);
  });

  it('가로로 긴 그림은 높이 전체, 가로 가운데에서 3:4', () => {
    expect(planCover(1600, 900).crop).toEqual({ x: 463, y: 0, w: 675, h: 900 });
  });

  it('이미 3:4면 그대로', () => {
    expect(planCover(480, 640).crop).toEqual({ x: 0, y: 0, w: 480, h: 640 });
  });

  it('자리를 고르면 그 위치를 쓴다', () => {
    expect(planCover(1080, 1920, { fx: 0.5, fy: 1 }).crop).toEqual({ x: 0, y: 480, w: 1080, h: 1440 });
  });
});
