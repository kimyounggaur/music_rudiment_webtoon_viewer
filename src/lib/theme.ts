'use client';

import { useSyncExternalStore } from 'react';
import { setBg } from '@/core/progress';
import { updateProgress } from '@/lib/use-progress';

export const THEME_KEY = 'toonseorap-theme-v1';
export type Theme = 'light' | 'dark';

const listeners = new Set<() => void>();
let memoryTheme: Theme | null = null;
let memoryOnly = false;
let mediaQuery: MediaQueryList | undefined;

const preferredColors = () => mediaQuery ??= window.matchMedia('(prefers-color-scheme: dark)');

function savedTheme(): Theme | null {
  if (memoryOnly) return memoryTheme;
  try {
    const value = window.localStorage.getItem(THEME_KEY);
    return value === 'light' || value === 'dark' ? value : null;
  } catch {
    return memoryTheme;
  }
}

function snapshot(): Theme {
  return savedTheme() ?? (preferredColors().matches ? 'dark' : 'light');
}

function syncRoot() {
  const theme = savedTheme();
  if (theme) document.documentElement.dataset.theme = theme;
  else delete document.documentElement.dataset.theme;
}

function notify() {
  listeners.forEach(listener => listener());
}

function storageChanged(event: StorageEvent) {
  if (event.key !== THEME_KEY && event.key !== null) return;
  syncRoot();
  notify();
}

function subscribe(listener: () => void) {
  const media = preferredColors();
  if (!listeners.size) {
    window.addEventListener('storage', storageChanged);
    media.addEventListener('change', notify);
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (!listeners.size) {
      window.removeEventListener('storage', storageChanged);
      media.removeEventListener('change', notify);
    }
  };
}

const serverTheme = (): Theme => 'light';
const serverSavedTheme = (): Theme | null => null;

export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, snapshot, serverTheme);
}

export function useSavedTheme(): Theme | null {
  return useSyncExternalStore(subscribe, savedTheme, serverSavedTheme);
}

export function selectTheme(theme: Theme) {
  memoryTheme = theme;
  try {
    window.localStorage.setItem(THEME_KEY, theme);
  } catch {
    // 저장이 차단돼도 현재 탭에서는 선택한 화면을 유지한다.
    memoryOnly = true;
  }
  document.documentElement.dataset.theme = theme;
  updateProgress(store => setBg(store, theme === 'light' ? 'white' : 'black'));
  notify();
}
