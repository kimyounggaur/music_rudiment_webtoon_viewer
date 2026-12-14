import { afterEach, describe, expect, it, vi } from 'vitest';
import { isAllowedUploadPath } from '@/core/keys';
import type { ImageRef } from '@/core/manifest';
import { checkOriginal, uploadEpisode, type Copy, type Progress } from './pipeline';

const target = { driver: 'local', workId: 'w_01234567', episodeId: 'e_abcdefgh', needCover: false } as const;
const stored: ImageRef = { key: 'img/w_01234567/e_abcdefgh/10-1234test.jpg', w: 120, h: 80, bytes: 15 };
const makeCopy = (type = 'image/webp'): Copy => ({ blob: new Blob(['abc'], { type }), w: 110, h: 90 });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('브라우저 → 저장소', () => {
  it('형식 표시가 그림이어도 내용이 다르면 디코딩 전 거절', async () => {
    await expect(checkOriginal(new File(['plain text'], 'a.jpg', { type: 'image/jpeg' }))).rejects.toThrow('그림 파일');
  });

  it('최대 세 개씩 올리고 서버에 보낼 순서와 기존 참조를 보존한다', async () => {
    const logs: Progress[] = [];
    let busy = 0;
    let maximum = 0;
    const send = vi.fn(async () => {
      maximum = Math.max(++busy, maximum);
      await Promise.resolve();
      busy--;
      return new Response(null, { status: 201 });
    });
    vi.stubGlobal('fetch', send);
    const uploaded = new WeakMap<Copy, ImageRef>();
    const input = {
      ...target, uploaded, cuts: [makeCopy(), stored, makeCopy('image/jpeg'), makeCopy()],
      thumb: makeCopy('image/jpeg'), cover: makeCopy('image/jpeg'),
      onProgress: (log: Progress) => logs.push(log),
    };
    const result = await uploadEpisode(input);
    expect(maximum).toBe(3);
    expect(send).toHaveBeenCalledTimes(5);
    expect(logs.at(-1)).toEqual({ totalBytes: 15, doneBytes: 15, doneFiles: 5, totalFiles: 5 });
    expect(result.cuts[1]).toEqual(stored);
    expect(result.cuts[0].key).toMatch(/\/01-.+\.webp$/);
    expect(result.cuts[2].key).toMatch(/\/03-.+\.jpg$/);
    expect(result.thumb.key).toContain('/thumb-');
    expect(result.cover?.key).toContain('/cover-');
    for (const file of [...result.cuts, result.thumb, result.cover!]) expect(isAllowedUploadPath(file.key)).toBe(true);
    expect(await uploadEpisode(input)).toEqual(result);
    expect(send).toHaveBeenCalledTimes(5);
  });

  it('두 번 실패한 뒤 다시 누르면 성공한 사본은 보내지 않는다', async () => {
    vi.useFakeTimers();
    let fail = true;
    const send = vi.fn(async (url: string) => {
      const key = new URL(url, 'https://example.com').searchParams.get('key')!;
      return new Response(null, { status: fail && key.includes('thumb-') ? 503 : 201 });
    });
    vi.stubGlobal('fetch', send);
    const input = { ...target, uploaded: new WeakMap<Copy, ImageRef>(), cuts: [makeCopy()], thumb: makeCopy('image/jpeg') };
    const rejected = expect(uploadEpisode(input)).rejects.toThrow(/두 번/);
    await vi.runAllTimersAsync();
    await rejected;
    expect(send).toHaveBeenCalledTimes(3);
    expect(send.mock.calls[1][0]).not.toBe(send.mock.calls[2][0]);
    fail = false;
    await uploadEpisode(input);
    expect(send).toHaveBeenCalledTimes(4);
    expect(send.mock.calls[3][0]).toContain('thumb-');
  });

  it('취소한 화와 빈 화는 전송하지 않는다', async () => {
    const send = vi.fn();
    vi.stubGlobal('fetch', send);
    const input = { ...target, cuts: [makeCopy()], thumb: makeCopy('image/jpeg') };
    await expect(uploadEpisode({ ...input, signal: AbortSignal.abort() })).rejects.toThrow();
    await expect(uploadEpisode({ ...input, cuts: [] })).rejects.toThrow('컷');
    expect(send).not.toHaveBeenCalled();
  });
});
