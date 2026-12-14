import { SNIFF_MIME, sniffImageType } from '@/core/image-sniff';
import { allowedContentTypesFor, isAllowedUploadPath } from '@/core/keys';
import { GRANT_MAX_BYTES } from '@/core/upload-rules';
import { isAdmin } from '@/lib/session';
import { getSetupStatus, getStorage } from '@/server/storage';
import { AlreadyExistsError } from '@/server/storage-types';

function fail(status: number, error: string) {
  return Response.json({ error }, { status });
}

// Content-Length가 없는 요청도 허용 범위 안에서만 읽는다.
async function readCopy(request: Request): Promise<Uint8Array | null> {
  if (Number(request.headers.get('content-length')) > GRANT_MAX_BYTES) return null;
  if (!request.body) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  const reader = request.body.getReader();
  let length = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > GRANT_MAX_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks, length);
}

export async function POST(request: Request) {
  if (getSetupStatus().kind !== 'local') return new Response(null, { status: 404 });
  if (!(await isAdmin())) return fail(401, '관리자만 올릴 수 있어요');
  const key = new URL(request.url).searchParams.get('key');
  if (!key || !isAllowedUploadPath(key)) return fail(400, '올릴 수 없는 경로예요');
  const type = request.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase();
  if (!type || !allowedContentTypesFor(key).includes(type)) return fail(415, '파일 형식이 맞지 않아요');

  try {
    const bytes = await readCopy(request);
    if (bytes === null) return fail(413, '사본 한 장은 5MB 이하여야 해요');
    const format = sniffImageType(bytes);
    if (!format || SNIFF_MIME[format] !== type) return fail(415, '이미지의 실제 형식이 맞지 않아요');
    await getStorage().writeBytes(key, bytes, type);
    return Response.json({ ok: true });
  } catch (error) {
    if (error instanceof AlreadyExistsError) return fail(409, '이미 있는 파일이에요');
    return fail(500, '사본을 저장하지 못했어요. 다시 시도해 주세요.');
  }
}
