'use client';

import { useSyncExternalStore } from 'react';
import {
  defaultStore, parseStore, serializeStore, STORAGE_KEY, type ProgressStore,
} from '@/core/progress';

// 서버/첫 렌더링은 기록이 없는 같은 스냅숏이다. 브라우저의 값은 수화 후 읽는다.
const initial = defaultStore();
let snapshot = initial;
let serialized: string | null = null;
let memoryOnly = false;
const subscribers = new Set<() => void>();

export function readProgressStore(): ProgressStore {
  if (typeof window === 'undefined') return initial;
  if (memoryOnly) return snapshot;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (serialized !== raw) {
      serialized = raw;
      snapshot = parseStore(raw);
    }
  } catch {
    memoryOnly = true;
  }
  return snapshot;
}

function notify() {
  subscribers.forEach(listener => listener());
}

function syncTabs(event: StorageEvent) {
  if (!memoryOnly && (event.key === STORAGE_KEY || event.key === null)) notify();
}

function subscribe(listener: () => void) {
  if (!subscribers.size) window.addEventListener('storage', syncTabs);
  subscribers.add(listener);
  return () => {
    subscribers.delete(listener);
    if (!subscribers.size) window.removeEventListener('storage', syncTabs);
  };
}

export function updateProgress(change: (value: ProgressStore) => ProgressStore) {
  const next = change(readProgressStore());
  const raw = serializeStore(next);
  if (serialized === raw) return;
  serialized = raw;
  snapshot = next;
  if (!memoryOnly) {
    try {
      window.localStorage.setItem(STORAGE_KEY, raw);
    } catch {
      // 저장 공간이 가득 찼거나 차단돼도 현재 탭에서 계속 읽을 수 있다.
      memoryOnly = true;
    }
  }
  notify();
}

export function useProgress() {
  return useSyncExternalStore(subscribe, readProgressStore, () => initial);
}

const getBg = () => readProgressStore().bg;
const getInitialBg = () => initial.bg;
const getKeepAwake = () => readProgressStore().keepAwake;
const getInitialKeepAwake = () => initial.keepAwake;

export function useProgressBg() {
  return useSyncExternalStore(subscribe, getBg, getInitialBg);
}

export function useKeepAwake() {
  return useSyncExternalStore(subscribe, getKeepAwake, getInitialKeepAwake);
}
