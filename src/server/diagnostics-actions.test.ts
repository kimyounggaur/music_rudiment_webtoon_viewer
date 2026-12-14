import { beforeEach, describe, expect, it, vi } from 'vitest';
import { checkStorageAction, probeStorageAction } from '@/app/admin/diagnostics/actions';
import { isAdmin } from '@/lib/session';
import { MemoryStorage } from './storage-memory';

const endpoint = 'https://unit-test.example';
class MockBlob extends MemoryStorage {
  probeBaseUrl = vi.fn(async () => endpoint);
}
let storage: MockBlob;
vi.mock('@/lib/session', () => ({ isAdmin: vi.fn() }));
vi.mock('@/server/storage', () => ({
  getSetupStatus: () => ({ kind: 'blob' }),
  getStorage: () => storage,
}));

beforeEach(() => {
  storage = new MockBlob(endpoint);
  vi.mocked(isAdmin).mockResolvedValue(true);
});

describe('관리자 점검 결과에는 연결 정보나 비밀 값이 없다', () => {
  it('로그인과 항목 이름을 검사한 뒤에만 저장소를 호출한다', async () => {
    const list = vi.spyOn(storage, 'listKeys');
    vi.mocked(isAdmin).mockResolvedValue(false);
    expect(await checkStorageAction('save-then-read')).toHaveProperty('error');
    expect(await probeStorageAction()).toBe('denied');
    vi.mocked(isAdmin).mockResolvedValue(true);
    expect(await checkStorageAction('알 수 없는 이름')).toHaveProperty('error');
    expect(list).not.toHaveBeenCalled();
    expect(storage.probeBaseUrl).not.toHaveBeenCalled();
  });

  it('주소 일치, 불일치, 비교 실패를 구별한다', async () => {
    expect(await probeStorageAction()).toBe('match');
    storage.probeBaseUrl.mockResolvedValueOnce('https://another.example');
    expect(await probeStorageAction()).toBe('different');
    storage.probeBaseUrl.mockRejectedValueOnce(new Error('감춰야 하는 서버 오류'));
    expect(await probeStorageAction()).toBe('unavailable');
  });

  it('실제 목록에는 손대지 않고 쓰기 직후 새 판을 확인한다', async () => {
    await storage.writeText('data/real/library/unchanged.json', '원래 목록');
    const result = await checkStorageAction('save-then-read');
    expect(result).toMatchObject({ result: { id: 'save-then-read', ok: true } });
    expect(await storage.listKeys('')).toEqual(['data/real/library/unchanged.json']);
  });

  it('저장소의 원시 오류는 한국어 안내로 교체한다', async () => {
    vi.spyOn(storage, 'writeText').mockRejectedValue(new Error('감춰야 하는 서버 오류'));
    const result = await checkStorageAction('save-then-read');
    expect(result).toMatchObject({ result: { ok: false, detail: expect.stringContaining('새 판') } });
    expect(JSON.stringify(result)).not.toContain('감춰야 하는 서버 오류');
  });
});
