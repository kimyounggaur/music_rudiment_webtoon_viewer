// 뷰어의 자리 계산 (V-01~V-13). 시안(prototype/index.html)의 계산식을 순수한 함수로 옮긴 것이다.
// 화면(DOM)을 만지지 않는다. 화면 코드는 "읽은 값"을 넘겨 주고 "계산 결과"만 받아 쓴다.

export const TOP_SPACER = 53; // V-04: 위 띠의 높이만큼 비워 첫 컷이 띠 아래에서 시작한다
export const MAX_CUT_WIDTH = 720; // V-02
export const BAR_HIDE_DELTA = 6; // V-05: 6px 넘게 내려 읽으면 띠가 들어간다
export const BAR_TOP_ZONE = 40; // V-05: 맨 위 40px 안에서는 들어가지 않는다
export const BAR_END_ZONE = 60; // V-05: 끝 60px 안에서는 들어가지 않고, 들어오면 나온다
export const DONE_SLACK = 2; // V-10: 끝에서 2px 앞이면 '읽음'
export const SAVE_INTERVAL_MS = 400; // V-08: 읽는 동안 0.4초에 한 번 저장

export type CutSize = { w: number; h: number };
export type Layout = {
  width: number; // 컷의 폭
  heights: number[]; // 컷마다 높이(정수)
  tops: number[]; // 컷마다 스크롤 영역 안에서의 위쪽 위치(첫 컷은 TOP_SPACER)
  cutsEnd: number; // 마지막 컷의 끝 위치
};
export type Anchor = { cut: number; ratio: number };

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** V-02: 화면 폭이고 최대 720px */
export const cutWidth = (viewportW: number): number => Math.max(0, Math.min(viewportW, MAX_CUT_WIDTH));

/** V-01: 폭 × 세로 ÷ 가로를 반올림한 정수. 소수 높이가 쌓이면 컷 사이에 실금이 보일 수 있다. */
export const cutHeight = (width: number, c: CutSize): number => Math.round((width * c.h) / c.w);

export function layoutCuts(cuts: readonly CutSize[], viewportW: number, spacer: number = TOP_SPACER): Layout {
  const width = cutWidth(viewportW);
  const heights = cuts.map((c) => cutHeight(width, c));
  const tops: number[] = [];
  let y = spacer;
  for (const h of heights) {
    tops.push(y);
    y += h;
  }
  return { width, heights, tops, cutsEnd: y };
}

/** V-08: 화면 맨 위(스크롤 위치 y)에 걸린 컷의 번호(0부터)와 그 컷 안에서의 위치(0~1) */
export function anchorAt(y: number, layout: Layout): Anchor {
  for (let i = layout.tops.length - 1; i >= 0; i--) {
    const top = layout.tops[i] ?? 0;
    if (y >= top - 0.5 || i === 0) {
      const h = layout.heights[i] ?? 1;
      return { cut: i, ratio: clamp((y - top) / h, 0, 1) };
    }
  }
  return { cut: 0, ratio: 0 };
}

/** V-09, V-13: 저장해 둔 자리(또는 화면이 바뀌기 전의 자리)로 가기 위한 스크롤 위치 */
export function scrollTopFor(a: Anchor, layout: Layout): number {
  const top = layout.tops[a.cut];
  const h = layout.heights[a.cut];
  if (top === undefined || h === undefined) return 0;
  return Math.round(top + clamp(a.ratio, 0, 1) * h);
}

/** 위 띠의 "n / N 컷": 화면 가운데 선이 걸친 컷(1부터). 컷이 없으면 0 */
export function cutNumberAt(y: number, viewportH: number, layout: Layout): number {
  if (layout.tops.length === 0) return 0;
  const mid = y + viewportH / 2;
  let n = 1;
  layout.tops.forEach((top, i) => {
    if (mid >= top) n = i + 1;
  });
  return n;
}

/**
 * V-10, V-11: 읽은 정도(%)와 '읽음'.
 * 마지막 컷의 끝이 화면 아래에 닿을 때를 100으로 하고, 한 번 오른 값은 내려가지 않으며, 한번 읽음이면 그대로다.
 */
export function readProgress(
  y: number,
  viewportH: number,
  layout: Layout,
  prevPct = 0,
  prevDone = false,
): { pct: number; done: boolean } {
  const denom = Math.max(1, layout.cutsEnd - viewportH);
  const pct = Math.max(prevPct, Math.round(Math.min(1, y / denom) * 100));
  const done = prevDone || y >= denom - DONE_SLACK;
  return { pct, done };
}

/** 아래 띠의 진행 막대(0~1): 스크롤 영역 전체에서 어디쯤인가 */
export function barFill(y: number, scrollHeight: number, clientHeight: number): number {
  const max = scrollHeight - clientHeight;
  return max > 0 ? clamp(y / max, 0, 1) : 1;
}

// ---------------------------------------------------------------- 띠(위·아래)의 보임/숨김 (V-05, V-06)

export type BarsState = { visible: boolean; lastY: number };
export type BarsEvent =
  | { type: 'open'; y: number } // 뷰어를 열었다
  | { type: 'scroll'; y: number; max: number; quiet: boolean } // 스크롤했다. max = 스크롤 영역 높이 - 화면 높이
  | { type: 'tap' } // 그림을 한 번 눌렀다(단추를 누른 것은 빼고)
  | { type: 'focus' } // 띠 안의 단추로 초점이 갔다(키보드)
  | { type: 'settle'; y: number }; // 프로그램이 스크롤 위치를 맞춘 직후(열기, 화면 크기 바뀜)가 끝났다

export const initialBars = (y = 0): BarsState => ({ visible: true, lastY: y });

export function nextBars(s: BarsState, e: BarsEvent): BarsState {
  switch (e.type) {
    case 'open':
      return { visible: true, lastY: e.y };
    case 'tap':
      return { ...s, visible: !s.visible };
    case 'focus':
      return { ...s, visible: true };
    case 'settle':
      return { ...s, lastY: e.y };
    case 'scroll': {
      let { visible, lastY } = s;
      // quiet: 프로그램이 위치를 맞추는 동안에는 띠를 건드리지 않는다
      if (!e.quiet && Math.abs(e.y - lastY) > BAR_HIDE_DELTA) {
        if (e.y > lastY && e.y > BAR_TOP_ZONE && e.y < e.max - BAR_END_ZONE) visible = false; // 내려 읽기 시작
        lastY = e.y;
      }
      if (e.y >= e.max - BAR_END_ZONE) visible = true; // 끝에 닿으면 나온다
      return { visible, lastY };
    }
  }
}

// V-17. 단위는 CSS px/s. 매 프레임 남은 소수점은 다음 프레임까지 보관한다.
export const AUTO_SPEEDS = { slow: 40, normal: 80, fast: 160 } as const;
export type AutoSpeed = keyof typeof AUTO_SPEEDS;

export function autoScrollStep(elapsedMs: number, speed: AutoSpeed, remainder = 0) {
  const delta = Math.max(0, elapsedMs) * AUTO_SPEEDS[speed] / 1000 + remainder;
  const pixels = Math.floor(delta);
  return { pixels, remainder: delta - pixels };
}

/** barFill의 역계산. 막대 밖을 누르거나 글이 짧아도 범위를 벗어나지 않는다. */
export function scrollForFill(fill: number, scrollHeight: number, clientHeight: number): number {
  return Math.round(clamp(fill, 0, 1) * Math.max(0, scrollHeight - clientHeight));
}
