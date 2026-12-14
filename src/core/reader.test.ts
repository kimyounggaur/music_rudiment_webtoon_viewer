import { describe, expect, it } from 'vitest';
import {
  TOP_SPACER,
  anchorAt,
  barFill,
  cutHeight,
  cutNumberAt,
  cutWidth,
  initialBars,
  layoutCuts,
  nextBars,
  readProgress,
  scrollTopFor,
  type BarsState,
} from './reader';

const four = Array.from({ length: 4 }, () => ({ w: 1080, h: 1920 }));

describe('컷 배치 (V-01, V-02, V-04)', () => {
  it('컷의 폭은 화면 폭, 최대 720', () => {
    expect(cutWidth(390)).toBe(390);
    expect(cutWidth(320)).toBe(320);
    expect(cutWidth(1000)).toBe(720);
    expect(cutWidth(720)).toBe(720);
    expect(cutWidth(0)).toBe(0);
  });

  it('높이는 정수로 반올림한다', () => {
    expect(cutHeight(390, { w: 1080, h: 1920 })).toBe(693); // 693.33
    expect(cutHeight(720, { w: 1080, h: 1920 })).toBe(1280);
    expect(cutHeight(375, { w: 1080, h: 1920 })).toBe(667); // 666.67
  });

  it('390 폭 4컷: 첫 컷은 띠 아래(53)에서 시작하고 컷 사이에 틈이 없다', () => {
    const l = layoutCuts(four, 390);
    expect(l.width).toBe(390);
    expect(l.heights).toEqual([693, 693, 693, 693]);
    expect(l.tops).toEqual([53, 746, 1439, 2132]);
    expect(l.cutsEnd).toBe(2825);
    for (let i = 0; i < 3; i++) expect(l.tops[i]! + l.heights[i]!).toBe(l.tops[i + 1]);
    expect(l.tops[0]).toBe(TOP_SPACER);
  });

  it('넓은 화면(1000)에서는 720 폭', () => {
    const l = layoutCuts(four, 1000);
    expect(l.width).toBe(720);
    expect(l.tops).toEqual([53, 1333, 2613, 3893]);
    expect(l.cutsEnd).toBe(5173);
  });

  it('크기가 다른 컷이 섞여도 틈이 없고 높이는 모두 정수', () => {
    const l = layoutCuts([{ w: 1080, h: 1920 }, { w: 1080, h: 1500 }, { w: 720, h: 1001 }, { w: 1080, h: 2000 }], 361);
    for (let i = 0; i < l.tops.length - 1; i++) expect(l.tops[i]! + l.heights[i]!).toBe(l.tops[i + 1]);
    for (const h of l.heights) expect(Number.isInteger(h)).toBe(true);
  });

  it('컷이 없으면 빈 배치', () => {
    expect(layoutCuts([], 390)).toEqual({ width: 390, heights: [], tops: [], cutsEnd: 53 });
  });
});

describe('읽던 자리 (V-08, V-09, V-13)', () => {
  const l = layoutCuts(four, 390);

  it('맨 위나 띠 자리에서는 첫 컷의 0', () => {
    expect(anchorAt(0, l)).toEqual({ cut: 0, ratio: 0 });
    expect(anchorAt(53, l)).toEqual({ cut: 0, ratio: 0 });
    expect(anchorAt(-30, l)).toEqual({ cut: 0, ratio: 0 }); // 아이폰의 끝 튕김
  });

  it('컷 안의 위치를 0~1로', () => {
    const a = anchorAt(53 + 693 / 2, l);
    expect(a.cut).toBe(0);
    expect(a.ratio).toBeCloseTo(0.5, 2);
    expect(anchorAt(746, l)).toEqual({ cut: 1, ratio: 0 });
    expect(anchorAt(745.6, l).cut).toBe(1); // 0.5px 앞부터 다음 컷으로 친다
    expect(anchorAt(745, l).cut).toBe(0);
  });

  it('맨 끝을 넘으면 마지막 컷의 1', () => {
    expect(anchorAt(l.cutsEnd, l)).toEqual({ cut: 3, ratio: 1 });
    expect(anchorAt(l.cutsEnd + 500, l)).toEqual({ cut: 3, ratio: 1 });
  });

  it('저장한 자리로 돌아가기: 컷 번호와 비율에서 스크롤 위치를 되찾는다', () => {
    for (const y of [53, 100, 746, 1000, 1439, 2000, 2132, 2800]) {
      const back = scrollTopFor(anchorAt(y, l), l);
      expect(Math.abs(back - y), `y=${y}`).toBeLessThanOrEqual(1);
    }
  });

  it('범위를 벗어난 컷 번호는 맨 위로', () => {
    expect(scrollTopFor({ cut: 9, ratio: 0.5 }, l)).toBe(0);
    expect(scrollTopFor({ cut: -1, ratio: 0.5 }, l)).toBe(0);
    expect(scrollTopFor({ cut: 1, ratio: 2 }, l)).toBe(746 + 693);
  });

  it('V-13: 화면 폭이 바뀌어도(390 → 720) 같은 컷의 같은 자리', () => {
    const wide = layoutCuts(four, 1000);
    for (const y of [60, 500, 900, 1600, 2500]) {
      const a = anchorAt(y, l);
      const y2 = scrollTopFor(a, wide);
      const b = anchorAt(y2, wide);
      expect(b.cut).toBe(a.cut);
      expect(Math.abs(b.ratio - a.ratio)).toBeLessThan(0.003);
    }
  });
});

describe('위 띠의 n / N 컷', () => {
  const l = layoutCuts(four, 390);
  it('화면 가운데 선이 걸친 컷', () => {
    expect(cutNumberAt(0, 844, l)).toBe(1); // 가운데 선 422, 둘째 컷은 746부터
    expect(cutNumberAt(400, 844, l)).toBe(2); // 822
    expect(cutNumberAt(2000, 844, l)).toBe(4); // 2422 ≥ 2132
    expect(cutNumberAt(-100, 844, l)).toBe(1);
    expect(cutNumberAt(0, 844, layoutCuts([], 390))).toBe(0);
  });
});

describe('읽은 정도와 읽음 (V-10, V-11)', () => {
  const l = layoutCuts(four, 390); // cutsEnd 2825
  const vh = 844; // 끝 = 1981

  it('맨 위는 0%, 중간은 비율, 끝은 100%와 읽음', () => {
    expect(readProgress(0, vh, l)).toEqual({ pct: 0, done: false });
    expect(readProgress(990, vh, l)).toEqual({ pct: 50, done: false });
    expect(readProgress(1978, vh, l)).toEqual({ pct: 100, done: false }); // 끝에서 3px 앞
    expect(readProgress(1979, vh, l)).toEqual({ pct: 100, done: true }); // 끝에서 2px 앞
    expect(readProgress(1981, vh, l)).toEqual({ pct: 100, done: true });
    expect(readProgress(3000, vh, l)).toEqual({ pct: 100, done: true });
  });

  it('올라갔다 내려와도 %는 내려가지 않고, 읽음은 그대로다', () => {
    const a = readProgress(1500, vh, l);
    const b = readProgress(100, vh, l, a.pct, a.done);
    expect(b.pct).toBe(a.pct);
    const c = readProgress(1981, vh, l, 10, false);
    const d = readProgress(0, vh, l, c.pct, c.done);
    expect(d).toEqual({ pct: 100, done: true });
  });

  it('끝 튕김(음수)에서도 0 아래로 가지 않는다', () => {
    expect(readProgress(-40, vh, l).pct).toBe(0);
  });

  it('한 화면에 다 들어가는 짧은 화는 열자마자 읽음', () => {
    const short = layoutCuts([{ w: 1080, h: 1000 }], 390);
    expect(readProgress(0, 844, short).done).toBe(true);
  });
});

describe('진행 막대', () => {
  it('0~1', () => {
    expect(barFill(0, 5000, 800)).toBe(0);
    expect(barFill(2100, 5000, 800)).toBe(0.5);
    expect(barFill(9999, 5000, 800)).toBe(1);
    expect(barFill(-50, 5000, 800)).toBe(0);
    expect(barFill(0, 800, 800)).toBe(1);
    expect(barFill(0, 500, 800)).toBe(1);
  });
});

describe('띠의 보임/숨김 (V-05, V-06)', () => {
  const MAX = 5000;
  const run = (events: Parameters<typeof nextBars>[1][], start: BarsState = initialBars()): BarsState =>
    events.reduce(nextBars, start);

  it('열면 보인다', () => {
    expect(nextBars({ visible: false, lastY: 900 }, { type: 'open', y: 300 })).toEqual({ visible: true, lastY: 300 });
  });

  it('6px 넘게 내려 읽으면 들어간다', () => {
    expect(run([{ type: 'scroll', y: 100, max: MAX, quiet: false }]).visible).toBe(false);
  });

  it('6px 이하로 움직이면 그대로다', () => {
    const s = run([{ type: 'scroll', y: 6, max: MAX, quiet: false }]);
    expect(s.visible).toBe(true);
    expect(s.lastY).toBe(0); // 기준 위치도 안 바뀐다
  });

  it('맨 위 40px 안에서는 들어가지 않는다(기준 위치는 옮긴다)', () => {
    const s = run([{ type: 'scroll', y: 30, max: MAX, quiet: false }]);
    expect(s.visible).toBe(true);
    expect(s.lastY).toBe(30);
  });

  it('위로 올려도 띠가 나오지 않는다(누르거나 끝에 닿거나 초점이 갈 때만)', () => {
    const s = run([
      { type: 'scroll', y: 800, max: MAX, quiet: false },
      { type: 'scroll', y: 500, max: MAX, quiet: false },
    ]);
    expect(s.visible).toBe(false);
    expect(s.lastY).toBe(500);
  });

  it('끝 60px 안에서는 들어가지 않고, 끝에 닿으면 나온다', () => {
    expect(run([{ type: 'scroll', y: MAX - 61, max: MAX, quiet: false }]).visible).toBe(false);
    expect(run([{ type: 'scroll', y: MAX - 60, max: MAX, quiet: false }]).visible).toBe(true);
    const s = run([
      { type: 'scroll', y: 2000, max: MAX, quiet: false },
      { type: 'scroll', y: MAX, max: MAX, quiet: false },
    ]);
    expect(s.visible).toBe(true);
  });

  it('프로그램이 위치를 맞추는 동안(quiet)에는 들어가지 않는다. 끝에 닿았을 때 나오는 것은 그대로다', () => {
    expect(run([{ type: 'scroll', y: 2000, max: MAX, quiet: true }]).visible).toBe(true);
    expect(run([{ type: 'scroll', y: MAX, max: MAX, quiet: true }], { visible: false, lastY: 0 }).visible).toBe(true);
  });

  it('settle은 기준 위치만 맞춘다', () => {
    const s = run([{ type: 'settle', y: 1200 }, { type: 'scroll', y: 1203, max: MAX, quiet: false }]);
    expect(s).toEqual({ visible: true, lastY: 1200 });
  });

  it('누르면 번갈아 나오고 들어간다. 초점이 가면 나온다', () => {
    expect(run([{ type: 'tap' }]).visible).toBe(false);
    expect(run([{ type: 'tap' }, { type: 'tap' }]).visible).toBe(true);
    expect(run([{ type: 'focus' }], { visible: false, lastY: 0 }).visible).toBe(true);
  });
});
