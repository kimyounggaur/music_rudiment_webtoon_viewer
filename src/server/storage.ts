import { isValidManifestSecret } from '@/core/keys';
import { blobStorageFromEnv } from './storage-blob';
import { LocalStorage } from './storage-local';
import type { Storage } from './storage-types';

type Env = Record<string, string | undefined>;
type Driver = { kind: 'local' } | { kind: 'blob' } | { kind: 'none'; problem: string };
const none = (problem = '저장소가 연결되지 않았어요') => ({ kind: 'none' as const, problem });
export function chooseDriver(env: Env): Driver {
  const driver = env.STORAGE_DRIVER?.trim() || (env.NODE_ENV === 'production' || env.VERCEL ? 'blob' : 'local');
  if (driver === 'local') return env.VERCEL ? none('Vercel에서는 내 컴퓨터 폴더를 쓸 수 없어요') : { kind: 'local' };
  if (driver === 'blob') return env.BLOB_READ_WRITE_TOKEN?.trim() ? { kind: 'blob' } : none();
  return none('STORAGE_DRIVER는 local 또는 blob으로 지정해 주세요');
}

export function getManifestSecret(env: Env = process.env) {
  const value = env.MANIFEST_SECRET ?? '';
  return isValidManifestSecret(value) ? { value, problem: undefined } :
    { value: null, problem: value ? 'MANIFEST_SECRET은 영문·숫자·밑줄·하이픈 16~128자여야 해요' : 'MANIFEST_SECRET이 없어요' };
}
export function requireSecret(): string {
  const secret = getManifestSecret();
  if (!secret.value) throw new Error(secret.problem);
  return secret.value;
}
function disconnected(problem: string): Storage {
  const reject = async () => { throw new Error(problem); };
  return { listKeys: async () => [], readText: async () => null, writeText: reject, writeBytes: reject, deleteKeys: reject, imageUrl: () => '' };
}
export function localRoot() { return process.env.LOCAL_STORAGE_DIR || '.local-storage'; }
export function makeStorage(env: Env) {
  const selected = chooseDriver(env);
  if (selected.kind === 'local') return { kind: 'local' as const, storage: new LocalStorage(env.LOCAL_STORAGE_DIR || '.local-storage') };
  if (selected.kind === 'blob') {
    const blob = blobStorageFromEnv(env);
    if (blob.storage) return { kind: 'blob' as const, ...blob };
    return { ...none(blob.problem), storage: disconnected(blob.problem) };
  }
  return { ...selected, storage: disconnected(selected.problem) };
}
let driver: ReturnType<typeof makeStorage> | undefined;
const current = () => driver ??= makeStorage(process.env);
export function getStorage(): Storage { return current().storage; }
export function getSetupStatus() {
  const source = current();
  const variables = {
    ADMIN_PASSWORD: !!process.env.ADMIN_PASSWORD,
    SESSION_PASSWORD: !!process.env.SESSION_PASSWORD,
    MANIFEST_SECRET: !!process.env.MANIFEST_SECRET,
    BLOB_READ_WRITE_TOKEN: !!process.env.BLOB_READ_WRITE_TOKEN,
    IMAGE_BASE_URL: !!process.env.IMAGE_BASE_URL,
    SITE_URL: !!process.env.SITE_URL,
  };
  const invalid: string[] = [];
  if ((process.env.ADMIN_PASSWORD?.length ?? 0) < 16) invalid.push('ADMIN_PASSWORD');
  if ((process.env.SESSION_PASSWORD?.length ?? 0) < 32) invalid.push('SESSION_PASSWORD');
  if (!getManifestSecret().value) invalid.push('MANIFEST_SECRET');
  if (source.kind === 'none' && !variables.BLOB_READ_WRITE_TOKEN) invalid.push('BLOB_READ_WRITE_TOKEN');
  return {
    kind: source.kind, variables, invalid,
    baseFrom: source.kind === 'blob' ? source.baseFrom : undefined,
    problem: source.kind === 'none' ? source.problem : getManifestSecret().problem,
  };
}
