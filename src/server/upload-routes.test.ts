import { getPayloadFromClientToken } from '@vercel/blob/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET as exportList } from '@/app/admin/export/route';
import { POST as upload } from '@/app/api/upload/route';
import { POST as local } from '@/app/api/local-upload/route';
import { GRANT_MAX_BYTES } from '@/core/upload-rules';
import { addEpisodeAction, deleteEpisodeAction, updateEpisodeAction } from '@/lib/episode-actions';
import { isAdmin } from '@/lib/session';
import { MemoryStorage } from './storage-memory';
import type { EpisodeInput } from './episode-publication';

// 실제 저장소·비밀번호를 쓰지 않는다. 허가의 서명과 해석만 설치된 SDK에서 처리한다.
let storage: MemoryStorage;
let driver: 'local' | 'blob' | 'none';
vi.mock('@/lib/session', () => ({ isAdmin: vi.fn() }));
vi.mock('@/lib/purge', () => ({ purgeReaderCaches: vi.fn() }));
vi.mock('@/server/storage', () => ({
  getSetupStatus: () => ({
    kind: driver,
    problem: driver === 'none' ? '저장소가 연결되지 않았어요' : undefined,
  }),
  getStorage: () => storage,
  requireSecret: () => 'only_for_test_123456',
}));

const cut = 'img/w_abcdefgh/e_abcdefgh/01-abcdefgh.webp';
const thumb = 'img/w_abcdefgh/e_abcdefgh/thumb-abcdefgh.jpg';
const jpeg = Uint8Array.of(255, 216, 255);
const requestGrant = (pathname: string) => upload(new Request('https://example.test/api/upload', {
  method: 'POST',
  body: JSON.stringify({
    type: 'blob.generate-client-token',
    payload: { pathname, multipart: false, clientPayload: null },
  }),
}));
const uploadLocal = (key = thumb, type = 'image/jpeg', body: BodyInit = jpeg) =>
  local(new Request('https://example.test/api/local-upload?key=' + encodeURIComponent(key), {
    method: 'POST', headers: { 'Content-Type': type }, body,
  }));

beforeEach(() => {
  vi.stubEnv('BLOB_READ_WRITE_TOKEN', 'vercel_blob_rw_testonly_example');
  storage = new MemoryStorage();
  driver = 'local';
  vi.mocked(isAdmin).mockResolvedValue(true);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe('올리기 권한', () => {
  it('로그인하지 않으면 허가, 로컬 쓰기, 화 추가·수정·삭제를 모두 거절한다', async () => {
    vi.mocked(isAdmin).mockResolvedValue(false);
    expect((await requestGrant(cut)).status).toBe(401);
    expect((await uploadLocal()).status).toBe(401);
    for (const mutate of [addEpisodeAction, updateEpisodeAction, deleteEpisodeAction]) {
      const result = await mutate({} as EpisodeInput);
      expect(result).toMatchObject({ ok: false, error: expect.stringContaining('로그인') });
    }
    expect(storage.size).toBe(0);
  });

  it('로컬 모드에서는 진짜 올리기 허가를 내주지 않고 Blob 모드에서는 로컬 쓰기를 막는다', async () => {
    expect((await requestGrant(cut)).status).toBe(503);
    driver = 'blob';
    expect((await uploadLocal()).status).toBe(404);
    expect(storage.size).toBe(0);
  });

  it('저장소가 연결되지 않았으면 목록 내보내기와 화 저장을 거절한다', async () => {
    driver = 'none';
    expect((await exportList()).status).toBe(503);
    expect(await addEpisodeAction({} as EpisodeInput)).toMatchObject({ ok: false, error: expect.stringContaining('연결') });
  });

  it('알 수 없는 요청과 목록 경로는 거절한다', async () => {
    driver = 'blob';
    expect((await upload(new Request('https://example.test', { method: 'POST', body: 'x' }))).status).toBe(400);
    expect((await requestGrant('data/test/library/latest.json')).status).toBe(400);
    driver = 'local';
    expect((await uploadLocal('data/test/library/latest.json')).status).toBe(400);
  });

  it.each([[cut, 'image/webp'], [thumb, 'image/jpeg']])('%s 허가의 경로·형식·한도와 만료 시각', async (key, mime) => {
    driver = 'blob';
    const start = Date.now();
    const grant = await requestGrant(key);
    expect(grant.status).toBe(200);
    expect(grant.headers.get('cache-control')).toBe('no-store');
    const payload = getPayloadFromClientToken((await grant.json()).clientToken);
    expect(payload).toMatchObject({
      pathname: key, allowedContentTypes: [mime], maximumSizeInBytes: GRANT_MAX_BYTES,
      allowOverwrite: false, addRandomSuffix: false,
    });
    expect(payload.validUntil).toBeGreaterThanOrEqual(start + 3_600_000);
    expect(payload.validUntil).toBeLessThanOrEqual(Date.now() + 3_600_000);
    expect(payload).not.toHaveProperty('onUploadCompleted');
    expect(payload).not.toHaveProperty('cacheControlMaxAge');
  });
});

describe('개발용 직접 전송', () => {
  it('확장자, Content-Type, 실제 파일 형식이 맞아야 한다', async () => {
    expect((await uploadLocal(cut)).status).toBe(415);
    expect((await uploadLocal(cut, 'image/webp')).status).toBe(415);
    expect(storage.size).toBe(0);
  });
  it('실제 전송 크기가 5MB보다 크면 중단한다', async () => {
    expect((await uploadLocal(thumb, 'image/jpeg', new Uint8Array(GRANT_MAX_BYTES + 1))).status).toBe(413);
    expect(storage.size).toBe(0);
  });
  it('한 번 올린 경로를 다시 쓰지 않는다', async () => {
    expect((await uploadLocal()).status).toBe(200);
    expect((await uploadLocal()).status).toBe(409);
    expect(storage.size).toBe(1);
  });
});
