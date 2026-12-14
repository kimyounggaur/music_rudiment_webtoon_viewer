// 올리기의 규칙 (U-01, U-03, U-11)과 용량 표시.
import { naturalCompare } from './natural-sort';

export const UPLOAD_LIMITS = {
  maxFiles: 30, // U-01 한 번에 30장까지(제안값)
  maxFileBytes: 30 * 1000 * 1000, // U-01 한 장 30MB까지(제안값). 1MB는 100만 바이트로 센다(1-4와 같다).
  types: ['image/png', 'image/jpeg', 'image/webp'] as readonly string[],
} as const;

/** U-11 올리기 허가: 사본 한 장은 5MB까지(제안값) */
export const GRANT_MAX_BYTES = 5 * 1000 * 1000;

/** 긴 원고를 나눈 뒤의 컷 수. 한 번에 고를 수 있는 원본 장수와 별도다. */
export const MAX_CUTS_PER_EPISODE = 200;

export type PickedFile = { name: string; size: number; type: string };
export type Rejected = { file: PickedFile; reason: string };
export type SelectionResult = { accepted: PickedFile[]; rejected: Rejected[] };

const EXT_TYPE: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
};

/** 파일 형식 표시가 비어 있으면(일부 기기) 이름의 확장자로 짐작한다. */
export function typeOf(file: PickedFile): string {
  if (file.type) return file.type.toLowerCase();
  const m = /\.([A-Za-z0-9]+)$/.exec(file.name);
  return m ? (EXT_TYPE[(m[1] ?? '').toLowerCase()] ?? '') : '';
}

/**
 * U-01, U-02. 고른 파일에서 쓸 수 있는 것을 가려 이름의 숫자 순으로 놓는다.
 * alreadyHave: 이미 골라 둔 장 수(더 고를 때 30장 한도에 넣는다).
 */
export function validateSelection(files: readonly PickedFile[], alreadyHave = 0): SelectionResult {
  const accepted: PickedFile[] = [];
  const rejected: Rejected[] = [];
  const sorted = [...files].sort((a, b) => naturalCompare(a.name, b.name));
  for (const f of sorted) {
    if (!UPLOAD_LIMITS.types.includes(typeOf(f))) {
      rejected.push({ file: f, reason: '지원하지 않는 형식이에요(PNG, JPEG, WebP만)' });
    } else if (f.size <= 0) {
      rejected.push({ file: f, reason: '비어 있는 파일이에요' });
    } else if (f.size > UPLOAD_LIMITS.maxFileBytes) {
      rejected.push({ file: f, reason: '한 장이 30MB를 넘어요' });
    } else if (alreadyHave + accepted.length >= UPLOAD_LIMITS.maxFiles) {
      rejected.push({ file: f, reason: '한 번에 30장까지만 고를 수 있어요' });
    } else {
      accepted.push(f);
    }
  }
  return { accepted, rejected };
}

/** 용량 표시. 1KB는 1,000바이트(받은 원고 4,388,395바이트 = 4.39MB와 같은 계산). */
export function formatBytes(n: number): string {
  if (!Number.isFinite(n) || n < 0) return '-';
  if (n >= 999_500_000) return `${(n / 1e9).toFixed(2)}GB`;
  const kb = Math.round(n / 1000);
  if (kb >= 1000) return `${(n / 1e6).toFixed(2)}MB`;
  if (n >= 1000) return `${kb}KB`;
  return `${n}B`;
}

/** 미리 보기의 한 줄: "원본 4.39MB → 159KB" */
export const describeShrink = (originalBytes: number, copyBytes: number): string =>
  `원본 ${formatBytes(originalBytes)} → ${formatBytes(copyBytes)}`;
