import {
  chooseCopyFormat, copyMime, copyQuality, planCopy, planCover, planThumb,
  SMALL_JPEG_QUALITY, type Focus, type Rect,
} from '@/core/copy-plan';
import { newFileToken } from '@/core/ids';
import { sniffImageType } from '@/core/image-sniff';
import { coverKey, cutKey, thumbKey } from '@/core/keys';
import type { ImageRef } from '@/core/manifest';
import { GRANT_MAX_BYTES, MAX_CUTS_PER_EPISODE, validateSelection } from '@/core/upload-rules';

export type Driver = 'local' | 'blob' | 'none';
export type Copy = { blob: Blob; w: number; h: number };
export type Progress = { doneFiles: number; totalFiles: number; doneBytes: number; totalBytes: number };
export type SmallKind = 'thumb' | 'cover';
type Transfer = {
  driver: Driver;
  workId: string;
  episodeId: string;
  signal?: AbortSignal;
  onProgress?: (progress: Progress) => void;
  onFileProgress?: (copy: Copy, fraction: number) => void;
  /** 이 편집 화면에서만 성공한 사본을 기억한다. 저장에 실패한 뒤 다시 눌러도 같은 사본은 한 번만 올린다. */
  uploaded?: WeakMap<Copy, ImageRef>;
};
type Job = { copy: Copy; key: () => string };

export async function checkOriginal(file: File) {
  const { rejected } = validateSelection([file]);
  if (rejected.length) throw new Error(rejected[0].reason);
  if (!sniffImageType(new Uint8Array(await file.slice(0, 12).arrayBuffer()))) {
    throw new Error('PNG, JPEG, WebP 그림 파일을 골라 주세요.');
  }
}

let jpegOnly = false;

function encode(canvas: HTMLCanvasElement, type: string, quality: number) {
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
}

async function draw(bitmap: ImageBitmap, crop: Rect, w: number, h: number, small = false): Promise<Copy> {
  const canvas = document.createElement('canvas');
  try {
    canvas.width = w;
    canvas.height = h;
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) throw new Error('그림을 줄일 공간이 부족해요. 한 번에 더 적게 선택해 주세요.');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, w, h);
    context.imageSmoothingQuality = 'high';
    context.drawImage(bitmap, crop.x, crop.y, crop.w, crop.h, 0, 0, w, h);
    let blob: Blob | null = null;
    if (!small && !jpegOnly) {
      blob = await encode(canvas, copyMime('webp'), copyQuality('webp'));
      jpegOnly = chooseCopyFormat(blob?.type) === 'jpeg';
    }
    if (small || jpegOnly) {
      blob = await encode(canvas, copyMime('jpeg'), small ? SMALL_JPEG_QUALITY : copyQuality('jpeg'));
      if (blob?.type !== copyMime('jpeg')) throw new Error('이 브라우저에서 JPEG 사본을 만들지 못했어요.');
    }
    if (!blob?.size) throw new Error('사본을 만들지 못했어요. 다른 그림을 골라 주세요.');
    if (blob.size > GRANT_MAX_BYTES) throw new Error('줄인 뒤에도 한 컷이 5MB를 넘어요.');
    return { blob, w, h };
  } finally {
    canvas.width = canvas.height = 0;
  }
}

async function decode(source: Blob) {
  try {
    return await createImageBitmap(source);
  } catch {
    throw new Error('그림을 열지 못했어요. 파일을 확인하거나 컴퓨터에서 다시 시도해 주세요.');
  }
}

/** 원본 전체 크기의 캔버스는 만들지 않는다. 오직 하나의 조각만 그린 뒤에 다음으로 진행한다. */
export async function makeCopies(file: File, signal?: AbortSignal): Promise<Copy[]> {
  await checkOriginal(file);
  signal?.throwIfAborted();
  const bitmap = await decode(file);
  try {
    const plan = planCopy(bitmap.width, bitmap.height);
    if (plan.pieces.length > MAX_CUTS_PER_EPISODE) throw new Error('한 화는 조각을 포함해 200컷까지 가능해요.');
    const result: Copy[] = [];
    for (const piece of plan.pieces) {
      signal?.throwIfAborted();
      result.push(await draw(bitmap, {
        x: 0, y: piece.srcY, w: bitmap.width, h: piece.srcH,
      }, plan.outW, piece.outH));
    }
    return result;
  } finally {
    bitmap.close();
  }
}

export async function makeSmall(source: Blob, kind: SmallKind, focus?: Focus): Promise<Copy> {
  const bitmap = await decode(source);
  try {
    const plan = (kind === 'thumb' ? planThumb : planCover)(bitmap.width, bitmap.height, focus);
    return await draw(bitmap, plan.crop, plan.outW, plan.outH, true);
  } finally {
    bitmap.close();
  }
}

async function send(
  driver: Driver, key: string, blob: Blob, signal: AbortSignal | undefined, report: (loaded: number) => void,
) {
  if (driver === 'local') {
    const result = await fetch('/api/local-upload?key=' + encodeURIComponent(key), {
      method: 'POST', headers: { 'Content-Type': blob.type }, body: blob, signal,
    });
    if (!result.ok) throw new Error('전송 실패');
  } else {
    const { upload } = await import('@vercel/blob/client');
    await upload(key, blob, {
      access: 'public', handleUploadUrl: '/api/upload', contentType: blob.type, abortSignal: signal,
      onUploadProgress: ({ loaded }) => report(loaded),
    });
  }
}

/** 최대 3개를 동시에 전송한다. 각 실패는 새 무작위 이름으로 한 번 더 시도한다. */
async function uploadAll(jobs: Job[], options: Transfer) {
  const { driver, signal, onProgress, onFileProgress, uploaded } = options;
  if (driver === 'none') throw new Error('저장소가 연결되지 않았어요.');
  const totalBytes = jobs.reduce((sum, job) => sum + job.copy.blob.size, 0);
  const loaded = jobs.map(() => 0);
  const refs: ImageRef[] = [];
  let next = 0;
  let doneFiles = 0;
  let failed = false;
  const report = () => onProgress?.({
    doneFiles, totalBytes, totalFiles: jobs.length, doneBytes: loaded.reduce((n, b) => n + b, 0),
  });

  async function worker() {
    while (!failed && !signal?.aborted && next < jobs.length) {
      const index = next++;
      const { copy, key } = jobs[index];
      const { blob, w, h } = copy;
      const prior = uploaded?.get(copy);
      if (prior) refs[index] = prior;
      for (let attempt = 0; !refs[index] && attempt < 2; attempt++) {
        if (signal?.aborted || failed) return;
        const path = key();
        try {
          await send(driver, path, blob, signal, n => {
            loaded[index] = Math.min(n, blob.size);
            onFileProgress?.(copy, loaded[index] / blob.size);
            report();
          });
          refs[index] = { key: path, w, h, bytes: blob.size };
          uploaded?.set(copy, refs[index]);
        } catch {
          loaded[index] = 0;
          onFileProgress?.(copy, 0);
          if (signal?.aborted || attempt === 1) {
            failed = true;
            return;
          }
          await new Promise(resolve => setTimeout(resolve, 1000));
        }
      }
      loaded[index] = blob.size;
      onFileProgress?.(copy, 1);
      doneFiles++;
      report();
    }
  }
  report();
  await Promise.all(Array.from({ length: Math.min(3, jobs.length) }, worker));
  signal?.throwIfAborted();
  if (failed) throw new Error('두 번 시도해도 파일을 올리지 못했어요. 로그인과 연결 상태를 확인해 주세요.');
  return refs;
}

export async function uploadCover(driver: Driver, workId: string, copy: Copy) {
  const [cover] = await uploadAll([{ copy, key: () => coverKey(workId, newFileToken()) }], {
    driver, workId, episodeId: '',
  });
  return cover;
}

type Input = Transfer & {
  cuts: (Copy | ImageRef)[];
  needCover: boolean;
  thumb?: Copy | ImageRef;
  cover?: Copy;
};

/** 원래 있던 컷은 그대로 두고, 새 컷과 작은 이미지만 전송한다. 서버에는 성공한 참조만 보낸다. */
export async function uploadEpisode(options: Input): Promise<{ cuts: ImageRef[]; thumb: ImageRef; cover?: ImageRef }> {
  const { workId, episodeId, cuts, needCover, signal } = options;
  if (!cuts.length || cuts.length > MAX_CUTS_PER_EPISODE) throw new Error('한 화에는 1~200컷을 넣어 주세요.');
  signal?.throwIfAborted();
  const first = cuts[0];
  const thumb = options.thumb ?? ('blob' in first ? await makeSmall(first.blob, 'thumb') : null);
  if (!thumb) throw new Error('썸네일로 쓸 파일을 골라 주세요.');
  const cover = options.cover ?? (needCover && 'blob' in first ? await makeSmall(first.blob, 'cover') : undefined);
  const jobs: Job[] = [];
  const enqueue = (image: Copy | ImageRef, key: () => string) => {
    if ('key' in image) return () => image;
    const index = jobs.push({ copy: image, key }) - 1;
    return (refs: ImageRef[]) => refs[index];
  };
  const cutRefs = cuts.map((cut, i) => enqueue(cut, () =>
    cutKey(workId, episodeId, i + 1, newFileToken(), 'blob' in cut && cut.blob.type === 'image/webp' ? 'webp' : 'jpg')));
  const thumbRef = enqueue(thumb, () => thumbKey(workId, episodeId, newFileToken()));
  const coverRef = cover && enqueue(cover, () => coverKey(workId, newFileToken()));
  const refs = await uploadAll(jobs, options);
  return { cuts: cutRefs.map(ref => ref(refs)), thumb: thumbRef(refs), ...(coverRef && { cover: coverRef(refs) }) };
}
