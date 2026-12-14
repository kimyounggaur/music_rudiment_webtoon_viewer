import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { MemoryStorage } from './storage-memory';
import { LocalStorage, safeRelative } from './storage-local';
import { defineStorageContract } from './storage-contract';

// 같은 계약 시험을 두 저장소에 돌린다. Blob 저장소를 만들면(단계 4) 여기에 한 줄을 더한다.
defineStorageContract('메모리', async () => ({ storage: new MemoryStorage() }));

defineStorageContract('내 폴더', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'toon-storage-'));
  return {
    storage: new LocalStorage(dir),
    cleanup: async () => {
      await fs.rm(dir, { recursive: true, force: true });
    },
  };
});

describe('내 폴더 저장소의 안전장치', () => {
  it('폴더 밖으로 나가는 경로는 막는다', () => {
    for (const bad of ['', '/abs/path', '../x', 'a/../../x', 'a//b', 'a/./b', 'a\\b', 'a\0b', '..', '.']) {
      expect(() => safeRelative(bad), JSON.stringify(bad)).toThrow();
    }
    expect(safeRelative('img/w_aaaaaaaa/cover-aaaaaaaa.jpg')).toBe(['img', 'w_aaaaaaaa', 'cover-aaaaaaaa.jpg'].join(path.sep));
  });

  it('나쁜 경로로 읽고 쓰려 하면 실패한다', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'toon-storage-'));
    try {
      const s = new LocalStorage(dir);
      await expect(s.writeText('../escape.json', 'x')).rejects.toThrow();
      await expect(s.readText('../escape.json')).rejects.toThrow();
      await expect(fs.stat(path.join(dir, '..', 'escape.json'))).rejects.toThrow();
    } finally {
      await fs.rm(dir, { recursive: true, force: true });
    }
  });

  it('이미지 주소는 개발용 경로로 나간다', () => {
    expect(new LocalStorage('/tmp/x').imageUrl('img/a.webp')).toBe('/local-img/img/a.webp');
    expect(new LocalStorage('/tmp/x', '/dev-img/').imageUrl('img/a.webp')).toBe('/dev-img/img/a.webp');
  });
});
