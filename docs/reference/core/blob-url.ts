// 이미지의 "바탕 주소"를 정하는 규칙.
//  1) 환경 변수 IMAGE_BASE_URL이 있으면 그것을 쓴다(저장소를 옮기거나 내 도메인을 쓸 때).
//  2) 없으면 Vercel Blob의 읽기·쓰기 토큰에서 알아낸다.
//     @vercel/blob 2.9.0의 코드가 주소를 만드는 규칙과 같다:
//       토큰 모양  vercel_blob_rw_<저장소ID>_<비밀>
//       공개 파일  https://<저장소ID>.public.blob.vercel-storage.com/<경로>
//     이 규칙은 SDK 코드로 확인했다. 진짜 저장소에서 맞는지는 단계 4의 저장소 점검 화면이 확인한다.

/** 토큰에서 저장소 ID를 뽑는다. 모양이 다르면 null */
export function parseBlobStoreId(token: string): string | null {
  const parts = token.trim().split('_');
  if (parts.length < 5 || parts[0] !== 'vercel' || parts[1] !== 'blob') return null;
  const id = parts[3] ?? '';
  return /^[A-Za-z0-9]{4,64}$/.test(id) ? id : null;
}

/** 공개 저장소의 바탕 주소(끝에 / 없음). 토큰 모양이 다르면 null */
export function blobPublicBaseUrl(token: string): string | null {
  const id = parseBlobStoreId(token);
  return id ? `https://${id}.public.blob.vercel-storage.com` : null;
}

/** 끝의 /를 지우고, http(s) 주소가 아니면 null */
export function normalizeBaseUrl(raw: string): string | null {
  const s = raw.trim().replace(/\/+$/, '');
  try {
    const u = new URL(s);
    return u.protocol === 'https:' || u.protocol === 'http:' ? s : null;
  } catch {
    return null;
  }
}

export type BaseUrlResult = { url: string; from: 'env' | 'token' } | { url: null; problem: string };

export function resolveImageBase(env: Record<string, string | undefined>): BaseUrlResult {
  const raw = env.IMAGE_BASE_URL?.trim();
  if (raw) {
    const url = normalizeBaseUrl(raw);
    return url ? { url, from: 'env' } : { url: null, problem: 'IMAGE_BASE_URL이 올바른 주소(https://…)가 아니에요' };
  }
  const token = env.BLOB_READ_WRITE_TOKEN?.trim();
  if (!token) return { url: null, problem: '저장소가 연결되지 않았어요(BLOB_READ_WRITE_TOKEN이 없어요)' };
  const url = blobPublicBaseUrl(token);
  return url
    ? { url, from: 'token' }
    : { url: null, problem: '토큰에서 저장소 주소를 알아내지 못했어요. IMAGE_BASE_URL을 직접 넣어 주세요' };
}
