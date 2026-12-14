'use client';

import { selectTheme, useSavedTheme, useTheme, type Theme } from '@/lib/theme';
import { useProgressBg } from '@/lib/use-progress';

const sunIcon = (
  <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M19.07 4.93l-1.42 1.42M6.35 17.65l-1.42 1.42" />
  </svg>
);

const moonIcon = (
  <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M20.4 15.5A8.5 8.5 0 0 1 8.5 3.6 8.5 8.5 0 1 0 20.4 15.5Z" />
  </svg>
);

function HeaderThemeSwitch() {
  const selected = useTheme();
  return (
    <div className="theme-switch" role="group" aria-label="화면 모드">
      <button type="button" className="theme-option" data-testid="theme-light"
        aria-label="화이트 모드" title="화이트 모드" aria-pressed={selected === 'light'}
        onClick={() => selectTheme('light')}>
        {sunIcon}
      </button>
      <button type="button" className="theme-option" data-testid="theme-dark"
        aria-label="다크 모드" title="다크 모드" aria-pressed={selected === 'dark'}
        onClick={() => selectTheme('dark')}>
        {moonIcon}
      </button>
    </div>
  );
}

function ViewerThemeButton() {
  const saved = useSavedTheme();
  const storedBg = useProgressBg();
  // 뷰어에서 아직 화면 모드를 고르지 않은 기존 독자의 배경 설정도 존중한다.
  const selected: Theme = saved ?? (storedBg === 'white' ? 'light' : 'dark');
  const next: Theme = selected === 'dark' ? 'light' : 'dark';
  const label = next === 'light' ? '화이트 모드로 바꾸기' : '다크 모드로 바꾸기';
  return (
    <button id="vBg" type="button" className="vbtn"
      data-testid={next === 'light' ? 'theme-light' : 'theme-dark'}
      aria-label={label} title={label}
      onClick={() => selectTheme(next)}>
      {next === 'light' ? sunIcon : moonIcon}
    </button>
  );
}

export function ThemeSwitch({ viewer = false }: { viewer?: boolean }) {
  return viewer ? <ViewerThemeButton /> : <HeaderThemeSwitch />;
}
