// 작품ID·화ID·파일 이름의 무작위 글자(5-1, U-09)와 작품 주소(P-04, 5-4)의 규칙.

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';

/** 시험에서는 정해진 바이트를 돌려주는 함수를 넣을 수 있다. */
export type RandomBytes = (n: number) => Uint8Array;

export const cryptoRandomBytes: RandomBytes = (n) => {
  const a = new Uint8Array(n);
  globalThis.crypto.getRandomValues(a);
  return a;
};

/**
 * 영문 소문자와 숫자로 len글자를 만든다. 36글자에 고르게 나오도록 252 이상의 바이트는 버린다
 * (256을 36으로 나누면 남는 값이 있어 그냥 나머지를 쓰면 앞 글자가 더 자주 나온다).
 */
export function randomString(len: number, rb: RandomBytes = cryptoRandomBytes): string {
  let out = '';
  for (let round = 0; out.length < len; round++) {
    if (round > 200) throw new Error('무작위 값을 만들지 못했어요');
    const bytes = rb((len - out.length) * 2 + 4);
    for (const b of bytes) {
      if (b < 252 && out.length < len) out += ALPHABET[b % 36];
    }
  }
  return out;
}

export const newWorkId = (rb?: RandomBytes): string => `w_${randomString(8, rb)}`;
export const newEpisodeId = (rb?: RandomBytes): string => `e_${randomString(8, rb)}`;
/** 파일 이름에 붙이는 8글자(U-09). 원본 파일 이름은 쓰지 않는다. */
export const newFileToken = (rb?: RandomBytes): string => randomString(8, rb);
/** 판 이름 끝의 4글자 */
export const newRevSuffix = (rb?: RandomBytes): string => randomString(4, rb);
/** 목록 경로의 비밀 문자열(환경 변수에 넣을 값). 32글자. */
export const newManifestSecret = (rb?: RandomBytes): string => randomString(32, rb);

export const isWorkId = (s: string): boolean => /^w_[a-z0-9]{8}$/.test(s);
export const isEpisodeId = (s: string): boolean => /^e_[a-z0-9]{8}$/.test(s);

export type SlugCheck = { ok: true } | { ok: false; reason: string };

/**
 * 5-4 작품주소: 영문 소문자, 숫자, 하이픈 3~40자.
 * (내가 더한 규칙: 처음과 끝에 하이픈을 쓰지 않고, 하이픈을 이어 쓰지 않는다.)
 */
export function checkSlug(s: string): SlugCheck {
  if (s.length < 3 || s.length > 40) return { ok: false, reason: '3~40자로 적어 주세요' };
  if (!/^[a-z0-9-]+$/.test(s)) return { ok: false, reason: '영문 소문자, 숫자, 하이픈(-)만 쓸 수 있어요' };
  if (s.startsWith('-') || s.endsWith('-')) return { ok: false, reason: '처음과 끝에는 하이픈을 쓸 수 없어요' };
  if (s.includes('--')) return { ok: false, reason: '하이픈을 이어서 쓸 수 없어요' };
  return { ok: true };
}

/** 5-4 화번호: 1부터의 자연수. 주소에서 온 글자를 숫자로 바꾼다. 아니면 null. */
export function parseEpisodeNo(s: string): number | null {
  if (!/^[1-9][0-9]{0,5}$/.test(s)) return null;
  return Number(s);
}
