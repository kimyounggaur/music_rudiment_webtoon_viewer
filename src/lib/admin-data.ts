import { emptyLibrary, emptyWork } from '@/core/manifest';
import { loadLibrary, loadWork } from '@/server/manifest-io';
import { getManifestSecret, getStorage } from '@/server/storage';
import type { Storage } from '@/server/storage-types';

// 같은 읽기 코드를 관리자 화면에서는 직접, 독자 화면에서는 태그가 붙은 캐시 안에서 사용한다.
export async function readLibrary(storage: Storage = getStorage(), secret = getManifestSecret().value) {
  return secret ? (await loadLibrary(storage, secret)).value : emptyLibrary();
}
export async function readWork(workId: string, storage: Storage = getStorage(), secret = getManifestSecret().value) {
  return secret ? (await loadWork(storage, secret, workId)).value : emptyWork(workId);
}
