import { describe, expect, it } from 'vitest';
import {
  allowedContentTypesFor,
  coverKey,
  cutKey,
  episodeImagePrefix,
  imageUrl,
  isAllowedUploadPath,
  isValidManifestSecret,
  manifestKey,
  manifestPrefix,
  thumbKey,
  workImagePrefix,
} from './keys';

const SECRET = 'abcdefghijklmnop0123456789abcdef';

describe('경로 만들기 (5-1)', () => {
  it('컷, 썸네일, 표지', () => {
    expect(cutKey('w_8f3k2m9q', 'e_5d7h1n4z', 1, 'q1w2e3r4', 'webp')).toBe('img/w_8f3k2m9q/e_5d7h1n4z/01-q1w2e3r4.webp');
    expect(cutKey('w_8f3k2m9q', 'e_5d7h1n4z', 12, 'q1w2e3r4', 'jpg')).toBe('img/w_8f3k2m9q/e_5d7h1n4z/12-q1w2e3r4.jpg');
    expect(cutKey('w_8f3k2m9q', 'e_5d7h1n4z', 100, 'q1w2e3r4', 'jpg')).toBe('img/w_8f3k2m9q/e_5d7h1n4z/100-q1w2e3r4.jpg');
    expect(thumbKey('w_8f3k2m9q', 'e_5d7h1n4z', '9z8y7x6w')).toBe('img/w_8f3k2m9q/e_5d7h1n4z/thumb-9z8y7x6w.jpg');
    expect(coverKey('w_8f3k2m9q', 'a1b2c3d4')).toBe('img/w_8f3k2m9q/cover-a1b2c3d4.jpg');
    expect(workImagePrefix('w_8f3k2m9q')).toBe('img/w_8f3k2m9q/');
    expect(episodeImagePrefix('w_8f3k2m9q', 'e_5d7h1n4z')).toBe('img/w_8f3k2m9q/e_5d7h1n4z/');
  });

  it('목록 파일의 경로', () => {
    expect(manifestPrefix(SECRET, { kind: 'library' })).toBe(`data/${SECRET}/library/`);
    expect(manifestKey(SECRET, { kind: 'work', workId: 'w_8f3k2m9q' }, '20261214T184512Z-p0q1')).toBe(
      `data/${SECRET}/work-w_8f3k2m9q/20261214T184512Z-p0q1.json`,
    );
  });

  it('비밀 문자열이 짧거나 이상하면 경로를 만들지 않는다', () => {
    expect(() => manifestPrefix('short', { kind: 'library' })).toThrow();
    expect(() => manifestPrefix('has/slash/xxxxxxxxxxxxxxxx', { kind: 'library' })).toThrow();
    expect(() => manifestPrefix('', { kind: 'library' })).toThrow();
    expect(isValidManifestSecret(SECRET)).toBe(true);
    expect(isValidManifestSecret('../../etc/passwd/xxxxxxx')).toBe(false);
  });

  it('이미지 주소는 바탕 주소와 경로를 슬래시 하나로 잇는다', () => {
    expect(imageUrl('https://x.public.blob.vercel-storage.com', 'img/a.webp')).toBe(
      'https://x.public.blob.vercel-storage.com/img/a.webp',
    );
    expect(imageUrl('https://x.test/', '/img/a.webp')).toBe('https://x.test/img/a.webp');
    expect(imageUrl('https://x.test///', 'img/a.webp')).toBe('https://x.test/img/a.webp');
  });
});

describe('올리기 허가 경로 검사 (U-11)', () => {
  it('컷, 썸네일, 표지 경로는 허용한다', () => {
    for (const p of [
      'img/w_8f3k2m9q/e_5d7h1n4z/01-q1w2e3r4.webp',
      'img/w_8f3k2m9q/e_5d7h1n4z/99-q1w2e3r4.jpg',
      'img/w_8f3k2m9q/e_5d7h1n4z/100-q1w2e3r4.webp',
      'img/w_8f3k2m9q/e_5d7h1n4z/thumb-9z8y7x6w.jpg',
      'img/w_8f3k2m9q/cover-a1b2c3d4.jpg',
    ]) {
      expect(isAllowedUploadPath(p), p).toBe(true);
    }
  });

  it('목록 파일, 다른 폴더, 위로 거슬러 오르는 경로, 이상한 이름은 막는다', () => {
    for (const p of [
      `data/${SECRET}/library/20261214T184512Z-p0q1.json`,
      'img/w_8f3k2m9q/e_5d7h1n4z/01-q1w2e3r4.png',
      'img/w_8f3k2m9q/e_5d7h1n4z/01-q1w2e3r4.webp.html',
      'img/w_8f3k2m9q/../data/x.webp',
      'img/w_8f3k2m9q/e_5d7h1n4z/1-q1w2e3r4.webp',
      'img/w_8f3k2m9q/e_5d7h1n4z/01-Q1W2E3R4.webp',
      'img/w_8f3k2m9q/cover-a1b2c3d4.webp',
      'img/w_8f3k2m9q/e_5d7h1n4z/thumb-9z8y7x6w.webp',
      'img/W_8F3K2M9Q/cover-a1b2c3d4.jpg',
      '/img/w_8f3k2m9q/cover-a1b2c3d4.jpg',
      'img/w_8f3k2m9q/cover-a1b2c3d4.jpg\n',
      'img/w_8f3k2m9q/cover-a1b2c3d4.jpg/extra',
      '',
    ]) {
      expect(isAllowedUploadPath(p), JSON.stringify(p)).toBe(false);
    }
  });

  it('확장자로 허용 형식을 정한다', () => {
    expect(allowedContentTypesFor('img/x/y/01-aaaaaaaa.webp')).toEqual(['image/webp']);
    expect(allowedContentTypesFor('img/x/y/01-aaaaaaaa.jpg')).toEqual(['image/jpeg']);
    expect(allowedContentTypesFor('img/x/y/01-aaaaaaaa.png')).toEqual([]);
  });
});
