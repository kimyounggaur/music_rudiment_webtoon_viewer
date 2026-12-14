import type { FileEntry } from '@zip.js/zip.js';
import { checkBulkBytes, groupBulk, type BulkSource } from '@/core/bulk';
import { typeOf } from '@/core/upload-rules';

export type Manuscript = BulkSource & { read: (signal: AbortSignal) => Promise<File> };

/** 현재 한 장만 풀면서 실제 바이트 수를 확인한다. 신고된 크기로 미리 메모리를 할당하지 않는다. */
async function unpack(entry: FileEntry, signal: AbortSignal): Promise<File> {
  const size = entry.uncompressedSize;
  checkBulkBytes(size);
  const chunks: ArrayBuffer[] = [];
  let actual = 0;
  const target = new WritableStream<Uint8Array>({
    write(chunk) {
      signal.throwIfAborted();
      actual += chunk.byteLength;
      checkBulkBytes(size, actual);
      chunks.push(new Uint8Array(chunk).buffer);
    },
  });
  await entry.getData(target, { signal, checkCrc32: true, useWebWorkers: false });
  if (actual !== size) throw new Error('압축을 푼 크기가 맞지 않아요. ZIP을 다시 만들어 주세요.');
  const name = entry.filename.split(/[\\/]/).at(-1)!;
  return new File(chunks, name, { type: typeOf({ name, size, type: '' }) });
}

async function archiveSources(file: File, signal: AbortSignal) {
  const { ZipReader, BlobReader, ERR_UNSAFE_FILENAME } = await import('@zip.js/zip.js');
  // BlobReader는 선택한 ZIP에서 필요한 위치만 읽는다. 각 항목의 실제 압축 풀기는 read까지 미룬다.
  const reader = new ZipReader(new BlobReader(file));
  const sources: Manuscript[] = [];
  try {
    for await (const entry of reader.getEntriesGenerator({ signal })) {
      sources.push({
        path: entry.filename,
        size: entry.uncompressedSize,
        directory: entry.directory,
        symlink: entry.symlink,
        encrypted: entry.encrypted,
        read: async signal => {
          if (entry.directory) throw new Error('폴더는 이미지로 열 수 없어요.');
          try {
            return await unpack(entry, signal);
          } catch {
            signal.throwIfAborted();
            throw new Error('원고를 풀지 못했어요. 압축 파일과 한 장당 30MB 제한을 확인해 주세요.');
          }
        },
      });
    }
  } catch (error) {
    signal.throwIfAborted();
    if (error instanceof Error && error.message === ERR_UNSAFE_FILENAME) {
      throw new Error('상위 폴더 경로나 절대 경로를 뺀 ZIP을 골라 주세요.');
    }
    throw new Error('ZIP을 읽지 못했어요. 압축 파일을 확인해 주세요.');
  } finally {
    await reader.close();
  }
  return sources;
}

export async function readBulk(files: File[], mode: 'zip' | 'folder', signal: AbortSignal) {
  signal.throwIfAborted();
  const sources: Manuscript[] = mode === 'zip'
    ? await archiveSources(files[0], signal)
    : files.map(file => ({
        path: file.webkitRelativePath || file.name,
        size: file.size,
        read: async () => file,
      }));
  const plan = groupBulk(sources);
  if (!plan.groups.length) {
    throw new Error(`가져올 그림이 없어요. PNG, JPEG, WebP 파일을 넣어 주세요. (제외한 항목 ${plan.ignored}개)`);
  }
  return plan;
}
