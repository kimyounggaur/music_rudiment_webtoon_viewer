// 관리자의 브라우저에서 보기용 사본(이미 만들어 둔 Blob)을 저장소로 직접 올리는 코드의 "예".
// 단계 9에서 이 모양대로 만든다. 브라우저에서만 실행되는 코드이다("use client" 파일에서 가져다 쓴다).
//
// 확인한 것: @vercel/blob 2.9.0의 형식(타입)에 맞는다(tsc 통과).
// 확인하지 못한 것: 진짜 저장소에 올리는 동작(단계 9의 직접 확인).
import { upload } from '@vercel/blob/client';

export type UploadJob = {
  /** 올릴 때마다 새 이름을 만든다(예: () => cutKey(workId, epId, no, newFileToken(), ext)). 다시 시도할 때 이름이 겹치지 않게 하려는 것이다. */
  makeKey: () => string;
  blob: Blob;
};
export type UploadProgress = { doneBytes: number; totalBytes: number; doneFiles: number; totalFiles: number };

/**
 * 여러 파일을 동시에 최대 concurrency개씩 올린다. 올린 경로를 입력과 같은 순서로 돌려준다.
 * 하나가 두 번 시도해도 안 되면 전체를 멈춘다(이미 올라간 파일은 "고아"로 남고, 단계 14의 정리 기능이 지운다).
 */
export async function uploadAll(
  jobs: readonly UploadJob[],
  onProgress: (p: UploadProgress) => void,
  opts: { concurrency?: number; handleUploadUrl?: string; signal?: AbortSignal } = {},
): Promise<string[]> {
  const { concurrency = 3, handleUploadUrl = '/api/upload', signal } = opts;
  const keys: string[] = new Array(jobs.length);
  const loaded: number[] = jobs.map(() => 0);
  const totalBytes = jobs.reduce((a, j) => a + j.blob.size, 0);
  let doneFiles = 0;
  let next = 0;
  let failed: unknown = null;

  const report = (): void =>
    onProgress({ doneBytes: loaded.reduce((a, b) => a + b, 0), totalBytes, doneFiles, totalFiles: jobs.length });

  async function worker(): Promise<void> {
    while (failed === null) {
      const i = next++;
      const job = jobs[i];
      if (!job) return;
      for (let attempt = 0; ; attempt++) {
        const key = job.makeKey();
        try {
          await upload(key, job.blob, {
            access: 'public',
            handleUploadUrl,
            contentType: job.blob.type,
            abortSignal: signal,
            onUploadProgress: (e) => {
              loaded[i] = Math.min(job.blob.size, e.loaded);
              report();
            },
          });
          keys[i] = key;
          loaded[i] = job.blob.size;
          doneFiles++;
          report();
          break;
        } catch (e) {
          loaded[i] = 0;
          if (signal?.aborted || attempt >= 1) {
            failed = e;
            return;
          }
          await new Promise((r) => setTimeout(r, 1000)); // 한 번 더, 새 이름으로
        }
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, jobs.length) }, () => worker()));
  if (failed !== null) throw failed;
  return keys;
}
