import { useLayoutEffect, useRef } from 'react';
import {
  anchorAt, barFill, cutNumberAt, initialBars, layoutCuts, nextBars, readProgress,
  SAVE_INTERVAL_MS, scrollTopFor, type BarsEvent, type CutSize,
} from '@/core/reader';
import { openEpisode, recordPosition, startScrollTop } from '@/core/progress';
import { readProgressStore, updateProgress } from '@/lib/use-progress';

// 스크롤마다 이미지 트리 전체를 렌더링하지 않고 바뀌는 표시 세 곳만 갱신한다.
// Next.js가 이전 페이지를 숨겨 둘 수 있으므로 현재 뷰어 안에서만 요소를 찾는다.
export function useReading(key: string, cuts: CutSize[]) {
  const rootRef = useRef<HTMLElement>(null);
  const command = useRef<(event: BarsEvent) => void>(() => {});

  useLayoutEffect(() => {
    const root = rootRef.current!;
    const sheet = root.querySelector<HTMLElement>('#vCuts')!;
    const rows = sheet.querySelectorAll<HTMLElement>('.cut');
    const count = root.querySelector<HTMLElement>('#vCount')!;
    const range = root.querySelector<HTMLInputElement>('#vProgress')!;
    const documentBox = document.documentElement;
    let layout = layoutCuts(cuts, sheet.clientWidth);
    let bars = initialBars();
    let y = 0;
    let quiet = true;
    let frame = 0;
    let saveTimer: number | undefined;
    let dirty = false;
    let progress = { done: false, pct: 0 };
    let savedAt = 0;
    const updateBars = (event: BarsEvent) => {
      bars = nextBars(bars, event);
      root.dataset.bars = bars.visible ? 'on' : 'off';
    };
    command.current = updateBars;

    const flush = () => {
      window.clearTimeout(saveTimer);
      saveTimer = undefined;
      if (!dirty) return;
      savedAt = performance.now();
      const position = { ...anchorAt(y, layout), ...progress };
      updateProgress(s => recordPosition(s, key, position, new Date().toISOString()));
      dirty = false;
    };

    const paint = () => {
      y = Math.max(0, window.scrollY);
      const { clientHeight: height, scrollHeight } = documentBox;
      const fill = barFill(y, scrollHeight, height);
      const index = cutNumberAt(y, height, layout);
      const text = `${index} / ${cuts.length} 컷`;
      if (count.textContent !== text) count.textContent = text;
      range.value = String(Math.round(fill * 100));
      range.setAttribute('aria-valuenow', range.value);
      range.style.setProperty('--fill', `${fill * 100}%`);
      const seeking = range.matches(':active, :focus-visible');
      if (seeking) updateBars({ type: 'settle', y });
      updateBars({ type: 'scroll', y, max: scrollHeight - height, quiet: quiet || seeking });
      progress = readProgress(y, height, layout, progress.pct, progress.done);
      dirty = true;
      const delay = savedAt + SAVE_INTERVAL_MS - performance.now();
      if (delay <= 0) flush();
      else if (saveTimer === undefined) saveTimer = window.setTimeout(flush, delay);
    };

    const place = (target: number) => {
      quiet = true;
      rows.forEach((row, i) => {
        row.style.height = `${layout.heights[i]}px`;
      });
      window.scrollTo({ top: target, behavior: 'instant' });
      paint();
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        quiet = false;
        updateBars({ type: 'settle', y: window.scrollY });
        root.dataset.ready = 'true';
      });
    };

    const resize = () => {
      // 회전 중 브라우저가 먼저 scrollY를 줄일 수 있다. 직전 화면의 좌표를 사용한다.
      const position = anchorAt(y, layout);
      layout = layoutCuts(cuts, sheet.clientWidth);
      place(y === 0 ? 0 : scrollTopFor(position, layout));
    };
    const scroll = () => {
      if (layout.width !== sheet.clientWidth) resize();
      else paint();
    };
    const visibilityChanged = () => {
      if (document.hidden) flush();
    };

    const start = startScrollTop(readProgressStore(), key, layout);
    updateProgress(s => openEpisode(s, key, new Date().toISOString()));
    updateBars({ type: 'open', y: start });
    place(start);
    flush();
    window.addEventListener('scroll', scroll, { passive: true });
    window.addEventListener('resize', resize);
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', visibilityChanged);
    return () => {
      window.removeEventListener('scroll', scroll);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', visibilityChanged);
      cancelAnimationFrame(frame);
      delete root.dataset.ready;
      flush();
    };
  }, [key, cuts]);

  return {
    rootRef,
    showBars: () => command.current({ type: 'focus' }),
    toggleBars: () => command.current({ type: 'tap' }),
  };
}
