// Vercel Blob(공개 저장소)로 만든 저장소 구현의 "예". 단계 4에서 이 모양대로 src/server/storage-blob.ts를 만든다.
//
// 확인한 것: @vercel/blob 2.9.0의 형식(타입)에 맞는다(tsc 통과).
// 확인하지 못한 것: 진짜 저장소에서의 동작. 단계 4의 "계약 시험"(server/storage-contract.ts)이 그것을 확인한다.
import { BlobNotFoundError, del, head, list, put } from '@vercel/blob';
import { resolveImageBase } from '@/core/blob-url';
import { randomString } from '@/core/ids';
import { imageUrl } from '@/core/keys';
import { AlreadyExistsError, type Storage } from '@/server/storage-types';

export class BlobStorage implements Storage {
  /**
   * @param baseUrl  저장소의 공개 주소 바탕(끝에 / 없이). 예: https://abc123.public.blob.vercel-storage.com
   *                 환경 변수 IMAGE_BASE_URL이 있으면 그것, 없으면 토큰에서 알아낸다(core/blob-url.ts의 resolveImageBase).
   * @param token    생략하면 SDK가 환경 변수 BLOB_READ_WRITE_TOKEN을 쓴다.
   */
  constructor(
    private readonly baseUrl: string,
    private readonly token?: string,
  ) {}

  async listKeys(prefix: string): Promise<string[]> {
    const keys: string[] = [];
    let cursor: string | undefined;
    for (;;) {
      const page = await list({ prefix, cursor, limit: 1000, token: this.token });
      for (const b of page.blobs) keys.push(b.pathname);
      if (!page.hasMore || !page.cursor) break;
      cursor = page.cursor;
    }
    return keys.sort(); // 글자 코드 순. 메모리·폴더 저장소와 같은 순서여야 최신 판 고르기가 같다
  }

  async readText(key: string): Promise<string | null> {
    // 공개 저장소의 파일은 주소로 읽는다.
    // Next.js 16의 캐시 컴포넌트에서는 `use cache` 밖의 fetch는 저장되지 않으므로 cache 옵션을 따로 주지 않는다.
    // 캐시는 데이터 층(`use cache` + cacheTag)에서만 건다.
    const res = await fetch(this.imageUrl(key));
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`저장소에서 읽지 못했어요 (${res.status}): ${key}`);
    return res.text();
  }

  async writeText(key: string, text: string): Promise<void> {
    await this.putNew(key, text, 'application/json');
  }

  async writeBytes(key: string, bytes: Uint8Array, contentType: string): Promise<void> {
    await this.putNew(key, Buffer.from(bytes), contentType);
  }

  async deleteKeys(keys: readonly string[]): Promise<void> {
    for (let i = 0; i < keys.length; i += 100) {
      await del(keys.slice(i, i + 100), { token: this.token });
    }
  }

  imageUrl(key: string): string {
    return imageUrl(this.baseUrl, key);
  }

  /**
   * 저장소가 실제로 알려 주는 공개 주소의 바탕을 알아낸다: 작은 파일을 하나 올려 그 주소에서 바탕만 떼고, 파일은 지운다.
   * 저장소 점검 화면이 "앱이 쓰는 주소(this.baseUrl)"와 비교해 보여 준다. 다르면 환경 변수 IMAGE_BASE_URL로 바로잡는다.
   */
  async probeBaseUrl(): Promise<string> {
    const key = `contract-test/probe-${randomString(8)}.txt`;
    const res = await put(key, 'probe', {
      access: 'public',
      addRandomSuffix: false,
      allowOverwrite: false,
      contentType: 'text/plain',
      token: this.token,
    });
    try {
      return new URL(res.url).origin;
    } finally {
      await del(key, { token: this.token });
    }
  }

  // 덮어쓰지 않고 새로 만든다. 같은 이름이 이미 있어서 막힌 것인지는 오류 문장이 아니라 "정말 있는지"로 확인한다.
  private async putNew(key: string, body: string | Buffer, contentType: string): Promise<void> {
    try {
      await put(key, body, {
        access: 'public',
        addRandomSuffix: false,
        allowOverwrite: false,
        contentType,
        token: this.token,
      });
    } catch (e) {
      if (await this.exists(key)) throw new AlreadyExistsError(key);
      throw e;
    }
  }

  private async exists(key: string): Promise<boolean> {
    try {
      await head(key, { token: this.token });
      return true;
    } catch (e) {
      if (e instanceof BlobNotFoundError) return false;
      throw e;
    }
  }
}

/** 환경 변수로 저장소를 만든다. 만들 수 없으면 이유를 돌려준다(= 저장소가 연결되지 않았다) */
export function blobStorageFromEnv(
  env: Record<string, string | undefined> = process.env,
): { storage: BlobStorage; baseFrom: 'env' | 'token' } | { storage: null; problem: string } {
  const token = env.BLOB_READ_WRITE_TOKEN?.trim();
  if (!token) return { storage: null, problem: '저장소가 연결되지 않았어요(BLOB_READ_WRITE_TOKEN이 없어요)' };
  const base = resolveImageBase(env);
  if (base.url === null) return { storage: null, problem: base.problem };
  return { storage: new BlobStorage(base.url, token), baseFrom: base.from };
}
