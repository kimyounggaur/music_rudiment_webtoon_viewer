// 저장소 구현과 독립적인 점검 결과 형식과 호출 수 집계.
export type OpCounts = { list: number; read: number; write: number; delete: number };
export type SelfTestResult = { id: string; name: string; ok: boolean; detail?: string; ms: number; ops: OpCounts };

export function sumOps(results: readonly SelfTestResult[]): OpCounts {
  return results.reduce<OpCounts>(
    (a, r) => ({ list: a.list + r.ops.list, read: a.read + r.ops.read, write: a.write + r.ops.write, delete: a.delete + r.ops.delete }),
    { list: 0, read: 0, write: 0, delete: 0 },
  );
}
