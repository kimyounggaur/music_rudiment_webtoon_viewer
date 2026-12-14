import { describe, expect, it } from 'vitest';
import { blobPublicBaseUrl, normalizeBaseUrl, parseBlobStoreId, resolveImageBase } from './blob-url';

const TOKEN = 'vercel_blob_rw_a1B2c3D4e5F6g7H8_AbCdEfGhIjKlMnOpQrStUvWxYz0123456789';

describe('토큰에서 저장소 주소 알아내기', () => {
  it('저장소 ID는 네 번째 조각', () => {
    expect(parseBlobStoreId(TOKEN)).toBe('a1B2c3D4e5F6g7H8');
    expect(parseBlobStoreId(`  ${TOKEN}\n`)).toBe('a1B2c3D4e5F6g7H8');
  });

  it('공개 저장소의 바탕 주소', () => {
    expect(blobPublicBaseUrl(TOKEN)).toBe('https://a1B2c3D4e5F6g7H8.public.blob.vercel-storage.com');
  });

  it('모양이 다르면 null', () => {
    for (const bad of ['', 'abc', 'vercel_blob_rw_', 'vercel_blob_rw_abc', 'other_blob_rw_abcd1234_secret', 'vercel_blob_rw_a b_secret', 'vercel_blob_rw_a/b/c_secret', 'vercel_blob_rw__secret_x']) {
      expect(parseBlobStoreId(bad), bad).toBeNull();
      expect(blobPublicBaseUrl(bad), bad).toBeNull();
    }
  });
});

describe('바탕 주소 정하기', () => {
  it('IMAGE_BASE_URL이 있으면 그것(끝의 / 정리)', () => {
    expect(resolveImageBase({ IMAGE_BASE_URL: 'https://img.example.com//', BLOB_READ_WRITE_TOKEN: TOKEN })).toEqual({
      url: 'https://img.example.com',
      from: 'env',
    });
  });

  it('없으면 토큰에서', () => {
    expect(resolveImageBase({ BLOB_READ_WRITE_TOKEN: TOKEN })).toEqual({
      url: 'https://a1B2c3D4e5F6g7H8.public.blob.vercel-storage.com',
      from: 'token',
    });
    expect(resolveImageBase({ IMAGE_BASE_URL: '  ', BLOB_READ_WRITE_TOKEN: TOKEN }).url).not.toBeNull();
  });

  it('둘 다 없거나 잘못되면 이유를 돌려준다', () => {
    const none = resolveImageBase({});
    expect(none.url).toBeNull();
    expect(none).toMatchObject({ problem: expect.stringContaining('연결되지 않았어요') });
    expect(resolveImageBase({ IMAGE_BASE_URL: 'not a url' })).toMatchObject({ url: null, problem: expect.stringContaining('IMAGE_BASE_URL') });
    expect(resolveImageBase({ IMAGE_BASE_URL: 'ftp://x.example.com' }).url).toBeNull();
    expect(resolveImageBase({ BLOB_READ_WRITE_TOKEN: 'weird' })).toMatchObject({ url: null, problem: expect.stringContaining('IMAGE_BASE_URL을 직접') });
  });

  it('normalizeBaseUrl', () => {
    expect(normalizeBaseUrl('https://a.b/')).toBe('https://a.b');
    expect(normalizeBaseUrl('http://localhost:3000')).toBe('http://localhost:3000');
    expect(normalizeBaseUrl('/relative')).toBeNull();
  });
});
