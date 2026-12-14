import { describe, it, expect } from 'vitest';
import { chooseDriver, getManifestSecret, getSetupStatus, makeStorage } from './storage';
import { blobStorageFromEnv } from './storage-blob';
import { MemoryStorage } from './storage-memory';
import { updateLibrary, updateWorkManifest } from './manifest-io';
import { addWork } from '@/core/manifest';
import { readLibrary, readWork } from '@/lib/admin-data';
const token = 'vercel_blob_rw_abc123_secret'; // 시험 전용
describe('환경에 맞는 저장소', () => {
  it.each([
    [{}, 'local'], [{ BLOB_READ_WRITE_TOKEN: token }, 'local'],
    [{ NODE_ENV:'production' }, 'none'],
    [{ NODE_ENV:'production', BLOB_READ_WRITE_TOKEN: token }, 'blob'],
    [{ STORAGE_DRIVER:'local', VERCEL:'1' }, 'none'],
    [{ STORAGE_DRIVER:'local', NODE_ENV:'production' }, 'local'],
    [{ STORAGE_DRIVER:'blob' }, 'none'],
    [{ STORAGE_DRIVER:'blob', BLOB_READ_WRITE_TOKEN:token }, 'blob'],
    [{ STORAGE_DRIVER:'other' }, 'none'],
  ] as const)('드라이버 %j → %s', (env, result) => expect(chooseDriver(env).kind).toBe(result));
  it('설정 전에는 읽기만 가능', async () => {
    const { storage } = makeStorage({ NODE_ENV:'production' });
    expect(await storage.listKeys('img/')).toEqual([]);
    expect(await storage.readText('a')).toBeNull();
    await expect(storage.writeText('a','b')).rejects.toThrow('연결');
    await expect(storage.deleteKeys([])).rejects.toThrow('연결');
    expect(getManifestSecret({ MANIFEST_SECRET:'bad' }).value).toBeNull();
  });
  it('토큰과 직접 지정 주소', () => {
    expect(blobStorageFromEnv({}).storage).toBeNull();
    const env = { BLOB_READ_WRITE_TOKEN: token };
    const auto = blobStorageFromEnv(env);
    expect(auto).toMatchObject({ baseFrom:'token' });
    expect(auto.storage?.imageUrl('p')).toBe('https://abc123.public.blob.vercel-storage.com/p');
    expect(blobStorageFromEnv({ ...env, IMAGE_BASE_URL:'https://example.org' })).toMatchObject({baseFrom:'env'});
  });
  it('메모리 저장소의 서재와 작품을 함께 읽는다', async () => {
    const s = new MemoryStorage(), secret = 'test-only-manifest', id = 'w_a1234567';
    await updateLibrary(s, secret, lib => addWork(lib, { id, title:'시험', slug:'test' }, new Date().toISOString()));
    await updateWorkManifest(s, secret, id, work => work);
    expect((await readLibrary(s,secret)).works[0].id).toBe(id);
    expect((await readWork(id,s,secret)).rev).toBeTruthy();
  });
});

describe('설정 준비 상태 분리', () => {
  const auth = {
    NODE_ENV: 'production',
    ADMIN_PASSWORD: 'test-only-admin-16',
    SESSION_PASSWORD: 'test-only-session-password-32-chars',
  };
  const secret = 'test_only_manifest_secret';

  it('환경 변수가 비어 있으면 로그인과 저장소 모두 미준비 상태다', () => {
    const status = getSetupStatus({ NODE_ENV: 'production' });
    expect(status.authReady).toBe(false);
    expect(status.kind).toBe('none');
    expect(status.invalid).toEqual(['ADMIN_PASSWORD', 'SESSION_PASSWORD', 'MANIFEST_SECRET', 'BLOB_READ_WRITE_TOKEN']);
    expect(status.problem).toBeTruthy();
  });

  it('비밀번호와 세션 열쇠가 짧으면 로그인 준비가 되지 않는다', () => {
    const status = getSetupStatus({ NODE_ENV: 'production', ADMIN_PASSWORD: 'short', SESSION_PASSWORD: 'short' });
    expect(status.authReady).toBe(false);
    expect(status.authInvalid).toEqual(['ADMIN_PASSWORD', 'SESSION_PASSWORD']);
  });

  it('로그인 설정만 있으면 저장소 연결 전에도 로그인해 점검 화면에 들어갈 수 있다', () => {
    const missingToken = getSetupStatus(auth);
    expect(missingToken.authReady).toBe(true);
    expect(missingToken.kind).toBe('none');
    expect(missingToken.invalid).toEqual(['MANIFEST_SECRET', 'BLOB_READ_WRITE_TOKEN']);
    expect(missingToken.problem).toBeTruthy();

    const badUrl = getSetupStatus({
      ...auth, MANIFEST_SECRET: secret, BLOB_READ_WRITE_TOKEN: token, IMAGE_BASE_URL: 'not-a-url',
    });
    expect(badUrl.authReady).toBe(true);
    expect(badUrl.kind).toBe('none');
    expect(badUrl.invalid).toEqual(['IMAGE_BASE_URL']);
    expect(badUrl.problem).toContain('IMAGE_BASE_URL');
  });

  it('운영 Blob 설정이 모두 갖춰지면 오류가 없다', () => {
    const status = getSetupStatus({ ...auth, MANIFEST_SECRET: secret, BLOB_READ_WRITE_TOKEN: token });
    expect(status.authReady).toBe(true);
    expect(status.kind).toBe('blob');
    expect(status.baseFrom).toBe('token');
    expect(status.invalid).toEqual([]);
    expect(status.problem).toBeUndefined();
  });
});
