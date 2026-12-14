'use client';

import { selectTheme, useTheme, type Theme } from '@/lib/theme';
import { useProgress } from '@/lib/use-progress';

export function ThemeSwitch({ viewer = false }: { viewer?: boolean }) {
  const theme = useTheme();
  const { bg } = useProgress();
  // 뷰어에서 아직 화면 모드를 고르지 않은 기존 독자의 배경 설정도 존중한다.
  const selected: Theme = viewer ? (bg === 'white' ? 'light' : 'dark') : theme;
  return (
    <div className={'theme-switch' + (viewer ? ' is-viewer' : '')} role="group" aria-label="화면 모드">
      <button type="button" className="theme-option" data-testid="theme-light"
        id={viewer && selected === 'dark' ? 'vBg' : undefined}
        aria-label="화이트 모드" title="화이트 모드" aria-pressed={selected === 'light'}
        onClick={() => selectTheme('light')}>
        <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M19.07 4.93l-1.42 1.42M6.35 17.65l-1.42 1.42" />
        </svg>
      </button>
      <button type="button" className="theme-option" data-testid="theme-dark"
        id={viewer && selected === 'light' ? 'vBg' : undefined}
        aria-label="다크 모드" title="다크 모드" aria-pressed={selected === 'dark'}
        onClick={() => selectTheme('dark')}>
        <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M20.4 15.5A8.5 8.5 0 0 1 8.5 3.6 8.5 8.5 0 1 0 20.4 15.5Z" />
        </svg>
      </button>
    </div>
  );
}
