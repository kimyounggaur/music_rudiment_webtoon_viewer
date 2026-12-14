import { describe, it, expect } from 'vitest';
import { chooseDriver, getManifestSecret, makeStorage } from './storage';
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
