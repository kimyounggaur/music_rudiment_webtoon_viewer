import { describe, expect, it } from 'vitest';
import { SNIFF_MIME, sniffImageType } from './image-sniff';

const bytes = (...n: number[]): Uint8Array => new Uint8Array(n);

describe('sniffImageType', () => {
  it('PNG', () => {
    expect(sniffImageType(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0))).toBe('png');
  });
  it('JPEG', () => {
    expect(sniffImageType(bytes(0xff, 0xd8, 0xff, 0xe0, 0, 0x10))).toBe('jpeg');
  });
  it('WebP', () => {
    expect(
      sniffImageType(bytes(0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50)),
    ).toBe('webp');
  });
  it('그 밖의 것과 너무 짧은 것은 null', () => {
    expect(sniffImageType(bytes())).toBeNull();
    expect(sniffImageType(bytes(0x89, 0x50))).toBeNull();
    expect(sniffImageType(bytes(0x47, 0x49, 0x46, 0x38, 0x39, 0x61))).toBeNull(); // GIF
    expect(sniffImageType(new TextEncoder().encode('<html>'))).toBeNull();
    // RIFF 이지만 WEBP 가 아님(WAV 등)
    expect(sniffImageType(bytes(0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x41, 0x56, 0x45))).toBeNull();
  });
  it('형식 이름', () => {
    expect(SNIFF_MIME.png).toBe('image/png');
    expect(SNIFF_MIME.jpeg).toBe('image/jpeg');
    expect(SNIFF_MIME.webp).toBe('image/webp');
  });
});
