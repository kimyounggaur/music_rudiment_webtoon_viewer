// 저장소 약속의 "계약 시험". 어떤 저장소(메모리, 내 폴더, Blob, R2)든 같은 항목(storage-checks.ts)을 통과해야 한다.
// 새 저장소를 만들면 이 함수에 넣어 돌린다. 진짜 저장소에서 돌릴 때는 항목마다 자기 폴더만 쓰고 끝나면 지운다.
// (배포된 앱에서는 이 시험 대신 /admin/diagnostics 화면이 같은 항목을 돌린다.)
import { afterEach, beforeEach, describe, it } from 'vitest';
import { cleanupContext, newCheckContext, storageChecks, type CheckContext, type CheckScope } from './storage-checks';
import type { Storage } from './storage-types';

export type StorageFactory = () => Promise<{ storage: Storage; cleanup?: () => Promise<void> }>;

export function defineStorageContract(name: string, make: StorageFactory, opts: { many?: number } = {}): void {
  describe(`저장소 계약: ${name}`, () => {
    let storage: Storage;
    let cleanup: (() => Promise<void>) | undefined;
    let ctx: CheckContext;
    let scope: CheckScope = 'files';

    beforeEach(async () => {
      const made = await make();
      storage = made.storage;
      cleanup = made.cleanup;
      ctx = newCheckContext();
    });

    afterEach(async () => {
      try {
        await cleanupContext(storage, ctx, scope);
      } finally {
        await cleanup?.();
      }
    });

    for (const check of storageChecks({ many: opts.many ?? 30 })) {
      it(check.name, async () => {
        scope = check.scope;
        await check.run(storage, ctx);
      });
    }
  });
}
