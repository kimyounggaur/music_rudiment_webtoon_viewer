import { describe, expect, it } from 'vitest';
import { autoScrollStep, barFill, scrollForFill } from './reader';

describe('자동 읽기 및 진행 막대 (V-17)', () => {
  it.each([['slow', 40], ['normal', 80], ['fast', 160]] as const)(
    '초당 속도와 일치한다 (%s)', (speed, distance) => {
      expect(autoScrollStep(1000, speed)).toEqual({ pixels: distance, remainder: 0 });
    }
  );
  it('프레임당 이동량이 1px 미만이면 다음 프레임에 더한다', () => {
    let fraction = 0;
    let total = 0;
    for (let frame = 0; frame < 125; frame++) {
      const { pixels, remainder } = autoScrollStep(8, 'slow', fraction);
      total += pixels;
      fraction = remainder;
    }
    expect(total + fraction).toBeCloseTo(40);
    expect(fraction).toBeLessThan(1);
  });
  it('스크롤 거리와 진행 비율을 왕복 변환한다', () => {
    for (const y of [0, 3, 857, 1019, 1803]) {
      expect(scrollForFill(barFill(y, 2500, 697), 2500, 697)).toBe(y);
    }
  });
  it('시작 전, 끝 이후, 스크롤되지 않는 화면의 위치를 제한한다', () => {
    expect(scrollForFill(-0.1, 1300, 400)).toBe(0);
    expect(scrollForFill(1.1, 1300, 400)).toBe(900);
    expect(scrollForFill(0.9, 400, 900)).toBe(0);
  });
});
