// POST /api/upload — 관리자의 브라우저가 이미지를 저장소로 "직접" 올리기 전에, 올려도 된다는 허가(토큰)를 받는 곳.
// 단계 9에서 이 모양대로 src/app/api/upload/route.ts를 만든다.
//
// 확인한 것: @vercel/blob 2.9.0의 형식(타입)에 맞는다(tsc 통과). onUploadCompleted를 주지 않으면 저장소가 이 주소로 완료 알림을 보내지 않는다(SDK 코드로 확인).
// 확인하지 못한 것: 진짜 저장소에 올리는 동작(단계 4·9의 직접 확인).
import { handleUpload, type HandleUploadBody } from '@vercel/blob/client';
import { NextResponse } from 'next/server';
import { allowedContentTypesFor, isAllowedUploadPath } from '@/core/keys';
import { GRANT_MAX_BYTES } from '@/core/upload-rules';
import { isAdmin } from '@/lib/session'; // 단계 3에서 만든다(관리자 로그인 확인)

export async function POST(request: Request): Promise<NextResponse> {
  // 로그인하지 않은 사람에게는 허가를 주지 않는다. 쿠키가 없거나 고쳐졌으면 여기서 막힌다.
  if (!(await isAdmin())) {
    return NextResponse.json({ error: '관리자만 올릴 수 있어요' }, { status: 401 });
  }

  let body: HandleUploadBody;
  try {
    body = (await request.json()) as HandleUploadBody;
  } catch {
    return NextResponse.json({ error: '요청을 읽지 못했어요' }, { status: 400 });
  }

  try {
    const json = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname) => {
        // 정해진 모양의 경로(img/w_…/e_…/NN-토큰.webp 등)만 허가한다. 목록 파일(data/…)이나 다른 곳에는 올릴 수 없다.
        if (!isAllowedUploadPath(pathname)) throw new Error('올릴 수 없는 경로예요');
        return {
          allowedContentTypes: allowedContentTypesFor(pathname), // 확장자에 맞는 종류만
          maximumSizeInBytes: GRANT_MAX_BYTES, // 파일 하나 5MB까지(보기용 사본은 보통 수백 KB)
          addRandomSuffix: false, // 경로는 앱이 정한 이름 그대로
          allowOverwrite: false, // 같은 이름에 덮어쓰지 않는다
          cacheControlMaxAge: 60 * 60 * 24 * 365, // 이름이 바뀌지 않는 이미지이므로 길게 둔다(1년)
        };
      },
      // onUploadCompleted는 일부러 쓰지 않는다: 개발 중(localhost)에는 동작하지 않고, 목록 파일은 서버 액션이 따로 쓴다.
    });
    return NextResponse.json(json);
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : '허가를 만들지 못했어요' }, { status: 400 });
  }
}
