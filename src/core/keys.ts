// 저장소 안의 경로(5-1)를 만드는 함수와, 올리기 허가(U-11)에서 쓰는 경로 검사.

export type CutExt = 'webp' | 'jpg';

const pad = (n: number): string => String(n).padStart(2, '0');

export const cutKey = (workId: string, epId: string, index1: number, token: string, ext: CutExt): string =>
  `img/${workId}/${epId}/${pad(index1)}-${token}.${ext}`;
export const thumbKey = (workId: string, epId: string, token: string): string =>
  `img/${workId}/${epId}/thumb-${token}.jpg`;
export const coverKey = (workId: string, token: string): string => `img/${workId}/cover-${token}.jpg`;

export const workImagePrefix = (workId: string): string => `img/${workId}/`;
export const episodeImagePrefix = (workId: string, epId: string): string => `img/${workId}/${epId}/`;

/** 목록 파일의 한 묶음. 서재는 'library', 작품은 'work-작품ID' */
export type ManifestScope = { kind: 'library' } | { kind: 'work'; workId: string };
const scopeDir = (s: ManifestScope): string => (s.kind === 'library' ? 'library' : `work-${s.workId}`);

/** 비밀 문자열은 경로 한 칸이 된다. 16자 이상, 영문·숫자·밑줄·하이픈만. */
export const isValidManifestSecret = (s: string): boolean => /^[A-Za-z0-9_-]{16,128}$/.test(s);

function mustBeSecret(secret: string): void {
  if (!isValidManifestSecret(secret)) {
    throw new Error('목록 경로의 비밀 문자열이 없거나 모양이 맞지 않아요(영문·숫자·밑줄·하이픈 16자 이상)');
  }
}

export function manifestPrefix(secret: string, scope: ManifestScope): string {
  mustBeSecret(secret);
  return `data/${secret}/${scopeDir(scope)}/`;
}
export const manifestKey = (secret: string, scope: ManifestScope, rev: string): string =>
  `${manifestPrefix(secret, scope)}${rev}.json`;

/** 이미지 주소 = 바탕 주소 + 경로 (7-2). 슬래시가 겹치거나 빠지지 않게 한다. */
export function imageUrl(base: string, key: string): string {
  return `${base.replace(/\/+$/, '')}/${key.replace(/^\/+/, '')}`;
}

const W = 'w_[a-z0-9]{8}';
const E = 'e_[a-z0-9]{8}';
const T = '[a-z0-9]{8}';
const UPLOAD_RE = new RegExp(
  `^img/${W}/(?:cover-${T}\\.jpg|${E}/(?:\\d{2,3}-${T}\\.(?:webp|jpg)|thumb-${T}\\.jpg))$`,
);

/**
 * U-11: 올리기 허가를 내줄 수 있는 경로인가. 브라우저가 보내온 경로를 서버가 그대로 믿으면 안 된다.
 * 이미지 경로(컷, 썸네일, 표지)만 허용하고 목록 파일(data/…)이나 이상한 경로는 막는다.
 */
export const isAllowedUploadPath = (pathname: string): boolean => UPLOAD_RE.test(pathname);

/** 경로의 확장자로 허용할 형식을 정한다. webp 경로에는 WebP만, jpg 경로에는 JPEG만. */
export function allowedContentTypesFor(pathname: string): string[] {
  if (pathname.endsWith('.webp')) return ['image/webp'];
  if (pathname.endsWith('.jpg')) return ['image/jpeg'];
  return [];
}
