import { describe, expect, it } from 'vitest';
import { MemoryStorage } from './storage-memory';
import { LIBRARY_SCOPE } from './manifest-io';
import { manifestPrefix } from '../core/keys';
import {
  CountingStorage,
  listSelfTestChecks,
  runSelfTestCheck,
  runStorageSelfTest,
  sumOps,
} from './storage-selftest';
import { AlreadyExistsError } from './storage-types';

describe('저장소 점검 실행기', () => {
  it('정상인 저장소는 모든 항목이 통과하고, 점검 파일을 하나도 남기지 않는다', async () => {
    const s = new MemoryStorage();
    const report = await runStorageSelfTest(s);
    expect(report.results.map((r) => `${r.ok ? '✓' : '✗'} ${r.name} ${r.detail ?? ''}`)).toEqual(
      report.results.map((r) => `✓ ${r.name} `),
    );
    expect(report.ok).toBe(true);
    expect(s.size).toBe(0);
  });

  it('항목 목록과 항목별 실행', async () => {
    const list = listSelfTestChecks();
    expect(list.length).toBeGreaterThanOrEqual(10);
    expect(new Set(list.map((c) => c.id)).size).toBe(list.length);
    const s = new MemoryStorage();
    const r = await runSelfTestCheck(s, 'save-then-read');
    expect(r).toMatchObject({ id: 'save-then-read', ok: true });
    expect(r.ops.write).toBeGreaterThanOrEqual(2);
    await expect(runSelfTestCheck(s, 'nope')).rejects.toThrow(/알 수 없는/);
  });

  it('저장소 작업을 센다(한 번 점검에 얼마나 쓰는지 알려 주기 위한 값)', async () => {
    const s = new MemoryStorage();
    const report = await runStorageSelfTest(s);
    const total = sumOps(report.results);
    expect(total).toEqual(report.ops);
    // 아래 값은 점검 항목을 바꾸면 달라진다. 화면과 문서에 적는 "약 n회"는 이 값을 따른다.
    console.log('저장소 점검 1회의 작업 수:', JSON.stringify(total));
    expect(total.write).toBeGreaterThan(10);
    expect(total.write).toBeLessThan(60);
    expect(total.list).toBeLessThan(80);
  });

  it('CountingStorage는 호출만 세고 결과는 그대로 돌려준다', async () => {
    const inner = new MemoryStorage();
    const c = new CountingStorage(inner);
    await c.writeText('a/1.json', 'x');
    await c.writeBytes('a/2.bin', new Uint8Array([1]), 'application/octet-stream');
    expect(await c.readText('a/1.json')).toBe('x');
    expect(await c.listKeys('a/')).toEqual(['a/1.json', 'a/2.bin']);
    await c.deleteKeys(['a/1.json']);
    expect(c.ops).toEqual({ list: 1, read: 1, write: 2, delete: 1 });
  });
});

describe('점검이 진짜 문제를 알아채는지', () => {
  it('덮어쓰기를 허용하는 저장소는 "다시 쓰면 막힌다" 항목에서 걸린다', async () => {
    class Overwriting extends MemoryStorage {
      private readonly map = new Map<string, string>();
      override async writeText(key: string, text: string): Promise<void> {
        this.map.set(key, text);
      }
      override async readText(key: string): Promise<string | null> {
        return this.map.get(key) ?? null;
      }
      override async listKeys(prefix: string): Promise<string[]> {
        return [...this.map.keys()].filter((k) => k.startsWith(prefix)).sort();
      }
      override async deleteKeys(keys: readonly string[]): Promise<void> {
        for (const k of keys) this.map.delete(k);
      }
    }
    const report = await runStorageSelfTest(new Overwriting());
    expect(report.ok).toBe(false);
    const failed = report.results.filter((r) => !r.ok).map((r) => r.id);
    expect(failed).toContain('no-overwrite');
  });

  it('파일 목록이 한 발 늦게 갱신되는 저장소는 "저장 직후 다시 읽기"에서 걸린다', async () => {
    class LaggyList extends MemoryStorage {
      private snapshot: string[] | null = null;
      private lastPrefix = '';
      override async listKeys(prefix: string): Promise<string[]> {
        const fresh = await super.listKeys(prefix);
        // 같은 폴더를 연달아 훑으면 직전 결과를 돌려준다(캐시된 목록 흉내)
        if (this.snapshot && this.lastPrefix === prefix && prefix.startsWith('data/')) return this.snapshot;
        this.snapshot = fresh;
        this.lastPrefix = prefix;
        return fresh;
      }
    }
    const report = await runStorageSelfTest(new LaggyList());
    expect(report.ok).toBe(false);
    expect(report.results.filter((r) => !r.ok).map((r) => r.id)).toEqual(expect.arrayContaining(['save-then-read']));
  });

  it('지우기가 안 되는 저장소는 알아챈다', async () => {
    class NoDelete extends MemoryStorage {
      override async deleteKeys(): Promise<void> {
        /* 아무것도 안 지움 */
      }
    }
    const report = await runStorageSelfTest(new NoDelete());
    expect(report.ok).toBe(false);
    expect(report.results.some((r) => !r.ok && /지우기|판만 남|정리하지 못한|남은 판/.test(`${r.name}${r.detail ?? ''}`))).toBe(true);
  });

  it('쓰기가 막힌 저장소(저장소 미연결)는 모든 쓰기 항목이 실패로 나온다', async () => {
    class ReadOnly extends MemoryStorage {
      override async writeText(): Promise<void> {
        throw new Error('저장소가 연결되지 않았어요');
      }
      override async writeBytes(): Promise<void> {
        throw new Error('저장소가 연결되지 않았어요');
      }
    }
    const report = await runStorageSelfTest(new ReadOnly());
    expect(report.ok).toBe(false);
    expect(report.results.find((r) => r.id === 'text-roundtrip')?.detail).toContain('연결되지 않았어요');
  });

  it('점검은 자기 폴더 밖의 파일을 건드리지 않는다', async () => {
    const s = new MemoryStorage();
    await s.writeText('data/real-secret-0123456789/library/20261214T000000Z-aaaa.json', '{"real":true}');
    await s.writeText('img/w_aaaaaaaa/cover-aaaaaaaa.jpg', 'x');
    const report = await runStorageSelfTest(s);
    expect(report.ok).toBe(true);
    expect(await s.listKeys('')).toEqual([
      'data/real-secret-0123456789/library/20261214T000000Z-aaaa.json',
      'img/w_aaaaaaaa/cover-aaaaaaaa.jpg',
    ]);
    void LIBRARY_SCOPE;
    void manifestPrefix;
    void AlreadyExistsError;
  });
});
