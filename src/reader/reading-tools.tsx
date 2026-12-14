import { useEffect, useState, useSyncExternalStore } from 'react';
import { autoScrollStep, type AutoSpeed } from '@/core/reader';
import { updateProgress } from '@/lib/use-progress';

const noSubscription = () => () => {};
const supportsWakeLock = () => window.isSecureContext && !!navigator.wakeLock;

export function AwakeButton({ enabled }: { enabled: boolean }) {
  const supported = useSyncExternalStore(noSubscription, supportsWakeLock, () => false);

  useEffect(() => {
    if (!enabled || !supported) return;
    let stopped = false;
    let held: WakeLockSentinel | undefined;
    let requesting = false;
    const acquire = async () => {
      if (document.hidden || requesting || (held && !held.released)) return;
      requesting = true;
      try {
        const lock = await navigator.wakeLock.request('screen');
        if (stopped || document.hidden) await lock.release();
        else held = lock;
      } catch {
        // 저전력 모드, 기기 정책 등으로 거절되면 읽기는 그대로 계속한다.
      } finally {
        requesting = false;
      }
    };
    void acquire();
    document.addEventListener('visibilitychange', acquire);
    return () => {
      stopped = true;
      document.removeEventListener('visibilitychange', acquire);
      void held?.release().catch(() => {});
    };
  }, [supported, enabled]);

  if (!supported) return null;
  return (
    <button id="vAwake" type="button" className="vbtn" aria-label="화면 켜 두기"
      title="화면 켜 두기" aria-pressed={enabled}
      onClick={() => updateProgress(s => ({ ...s, keepAwake: !s.keepAwake }))}>
      <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24"
        fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" />
      </svg>
    </button>
  );
}

// 자동 읽기를 켰을 때만 프레임과 중단 이벤트를 구독한다.
export function AutoButton({ speed }: { speed: AutoSpeed }) {
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    let last = performance.now();
    let fraction = 0;
    const stop = () => {
      cancelAnimationFrame(frame);
      setPlaying(false);
    };
    const touch = (e: Event) => {
      const toggling = e.target instanceof Element && e.target.closest('#vAuto');
      if (toggling && (!(e instanceof KeyboardEvent) || e.key === 'Enter' || e.key === ' ')) return;
      stop();
    };
    const step = (time: number) => {
      const box = document.documentElement;
      const { remainder, pixels } = autoScrollStep(time - last, speed, fraction);
      last = time;
      fraction = remainder;
      if (pixels > 0) window.scrollBy({ top: pixels, behavior: 'instant' });
      if (window.scrollY >= box.scrollHeight - box.clientHeight - 1) stop();
      else frame = requestAnimationFrame(step);
    };

    frame = requestAnimationFrame(step);
    window.addEventListener('pointerdown', touch, { passive: true });
    window.addEventListener('touchstart', touch, { passive: true });
    window.addEventListener('wheel', stop, { passive: true });
    window.addEventListener('keydown', touch);
    document.addEventListener('visibilitychange', stop);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('pointerdown', touch);
      window.removeEventListener('touchstart', touch);
      window.removeEventListener('wheel', stop);
      window.removeEventListener('keydown', touch);
      document.removeEventListener('visibilitychange', stop);
    };
  }, [playing, speed]);

  return (
    <button id="vAuto" className="vbtn" type="button" aria-label="자동" aria-pressed={playing}
      title="자동으로 내려가기" onClick={() => setPlaying(p => !p)}>
      {playing ? '멈춤' : '자동'}
    </button>
  );
}
