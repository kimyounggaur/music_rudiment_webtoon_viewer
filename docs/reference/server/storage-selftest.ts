// 저장소 점검 화면(/admin/diagnostics)이 쓰는 점검 실행기.
// 점검 항목(storage-checks.ts)을 하나씩 돌리고, 결과와 "저장소 작업을 몇 번 썼는지"를 돌려준다.
// 점검마다 자기 폴더(contract-test/…)와 자기 목록 폴더(data/selftest…)만 쓰고, 끝나면 지운다.
// 항목 하나를 서버 액션 한 번으로 돌리면, 점검이 길어져도 한 번의 요청이 짧게 끝나고 화면에 진행이 보인다.
import { cleanupContext, newCheckContext, storageChecks, type StorageCheck } from './storage-checks';
import type { Storage } from './storage-types';

export type OpCounts = { list: number; read: number; write: number; delete: number };
export type SelfTestResult = { id: string; name: string; ok: boolean; detail?: string; ms: number; ops: OpCounts };

/** 저장소 약속을 감싸서 부른 횟수를 센다 */
export class CountingStorage implements Storage {
  readonly ops: OpCounts = { list: 0, read: 0, write: 0, delete: 0 };
  constructor(private readonly inner: Storage) {}
  async listKeys(prefix: string): Promise<string[]> {
    this.ops.list++;
    return this.inner.listKeys(prefix);
  }
  async readText(key: string): Promise<string | null> {
    this.ops.read++;
    return this.inner.readText(key);
  }
  async writeText(key: string, text: string): Promise<void> {
    this.ops.write++;
    return this.inner.writeText(key, text);
  }
  async writeBytes(key: string, bytes: Uint8Array, contentType: string): Promise<void> {
    this.ops.write++;
    return this.inner.writeBytes(key, bytes, contentType);
  }
  async deleteKeys(keys: readonly string[]): Promise<void> {
    this.ops.delete++;
    return this.inner.deleteKeys(keys);
  }
  imageUrl(key: string): string {
    return this.inner.imageUrl(key);
  }
}

export const SELFTEST_MANY = 5; // 점검 화면에서는 "여러 파일" 항목을 5개로 줄여 저장소 작업을 아낀다

export function listSelfTestChecks(opts: { many?: number } = {}): { id: string; name: string }[] {
  return storageChecks({ many: opts.many ?? SELFTEST_MANY }).map(({ id, name }) => ({ id, name }));
}

async function runCheck(storage: Storage, check: StorageCheck): Promise<SelfTestResult> {
  const counting = new CountingStorage(storage);
  const ctx = newCheckContext();
  const t0 = Date.now();
  let ok = true;
  let detail: string | undefined;
  try {
    await check.run(counting, ctx);
  } catch (e) {
    ok = false;
    detail = e instanceof Error ? e.message : String(e);
  }
  try {
    await cleanupContext(counting, ctx, check.scope);
  } catch (e) {
    const msg = `정리하지 못한 점검 파일이 남았을 수 있어요(contract-test/ 와 data/selftest… 아래): ${e instanceof Error ? e.message : String(e)}`;
    detail = detail ? `${detail} / ${msg}` : msg;
    ok = false;
  }
  return { id: check.id, name: check.name, ok, detail, ms: Date.now() - t0, ops: counting.ops };
}

/** 항목 하나를 돌린다. 없는 id면 오류를 던진다. */
export async function runSelfTestCheck(storage: Storage, id: string, opts: { many?: number } = {}): Promise<SelfTestResult> {
  const check = storageChecks({ many: opts.many ?? SELFTEST_MANY }).find((c) => c.id === id);
  if (!check) throw new Error(`알 수 없는 점검 항목이에요: ${id}`);
  return runCheck(storage, check);
}

export function sumOps(results: readonly SelfTestResult[]): OpCounts {
  return results.reduce<OpCounts>(
    (a, r) => ({ list: a.list + r.ops.list, read: a.read + r.ops.read, write: a.write + r.ops.write, delete: a.delete + r.ops.delete }),
    { list: 0, read: 0, write: 0, delete: 0 },
  );
}

/** 전부 차례로 돌린다(시험과, 화면 밖에서 한 번에 돌릴 때) */
export async function runStorageSelfTest(
  storage: Storage,
  opts: { many?: number } = {},
): Promise<{ ok: boolean; results: SelfTestResult[]; ops: OpCounts }> {
  const results: SelfTestResult[] = [];
  for (const check of storageChecks({ many: opts.many ?? SELFTEST_MANY })) results.push(await runCheck(storage, check));
  return { ok: results.every((r) => r.ok), results, ops: sumOps(results) };
}
