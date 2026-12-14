import { handleUpload, type HandleUploadBody } from '@vercel/blob/client';
import { allowedContentTypesFor, isAllowedUploadPath } from '@/core/keys';
import { GRANT_MAX_BYTES } from '@/core/upload-rules';
import { isAdmin } from '@/lib/session';
import { getSetupStatus } from '@/server/storage';

/** U-11. 올리기 허가는 이미지 한 장에만 유효하다. 목록 저장은 별도 서버 액션이 맡는다. */
export async function POST(request: Request) {
  if (!(await isAdmin())) {
    return Response.json({ error: '관리자만 올릴 수 있어요' }, { status: 401 });
  }
  let body: HandleUploadBody;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: '요청을 읽지 못했어요' }, { status: 400 });
  }
  if (body?.type !== 'blob.generate-client-token'
    || typeof body.payload?.pathname !== 'string'
    || !isAllowedUploadPath(body.payload.pathname)) {
    return Response.json({ error: '올릴 수 없는 경로예요' }, { status: 400 });
  }
  if (getSetupStatus().kind !== 'blob') {
    return Response.json({ error: 'Blob 저장소가 연결되지 않았어요' }, { status: 503 });
  }
  try {
    const response = await handleUpload({
      request, body,
      onBeforeGenerateToken: async (pathname) => {
        if (!(await isAdmin()) || !isAllowedUploadPath(pathname)) {
          throw new Error('올릴 수 없는 경로예요');
        }
        return {
          allowedContentTypes: allowedContentTypesFor(pathname),
          maximumSizeInBytes: GRANT_MAX_BYTES,
          addRandomSuffix: false,
          allowOverwrite: false,
          // 이미지 캐시는 저장소 기본값을 쓴다(설계서 7-1).
          validUntil: Date.now() + 60 * 60 * 1000,
        };
      },
    });
    return Response.json(response, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return Response.json({ error: '올리기 허가를 만들지 못했어요. 저장소 연결을 확인해 주세요.' }, { status: 400 });
  }
}
