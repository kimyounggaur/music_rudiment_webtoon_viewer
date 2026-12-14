import { parseEpisodeNo } from './ids';
import { naturalCompare } from './natural-sort';
import { UPLOAD_LIMITS, typeOf } from './upload-rules';

export type BulkSource = {
  path: string;
  size: number;
  directory?: boolean;
  symlink?: boolean;
  encrypted?: boolean;
};

export type BulkGroup<T> = { folder: string; number: string; files: T[] };

export function folderNumber(folder: string): string {
  const digits = /[0-9]+/.exec(folder)?.[0].replace(/^0+/, '') ?? '';
  return parseEpisodeNo(digits) === null ? '' : digits;
}

/** ZIP의 신고 용량과 풀리고 있는 실제 용량을 모두 제한한다. */
export function checkBulkBytes(declared: number, actual?: number) {
  if (!Number.isSafeInteger(declared) || declared < 1) {
    throw new Error('파일이 비어 있거나 크기를 읽을 수 없어요.');
  }
  if (declared > UPLOAD_LIMITS.maxFileBytes) {
    throw new Error('원고 한 장의 크기가 30MB를 넘어요.');
  }
  if (actual !== undefined && (!Number.isSafeInteger(actual) || actual < 0 || actual > declared)) {
    throw new Error('압축을 푼 파일이 ZIP에 기록된 크기보다 커요.');
  }
}

/** 경로는 분류에만 쓰고 실제 파일 이름이나 저장 경로로 보내지 않는다. */
function imagePath(source: BulkSource): string[] | null {
  const path = source.path.replaceAll('\\', '/');
  const parts = path.split('/');
  if (path.startsWith('/') || path.includes('\0') || parts.some(p => p === '..' || /^[a-z]:/i.test(p))) {
    throw new Error('안전하지 않은 경로가 있어요. 상위 폴더 경로나 절대 경로를 빼 주세요.');
  }
  if (source.directory || source.symlink || path.endsWith('/')) return null;
  const names = parts.filter(p => p !== '' && p !== '.');
  if (names.some(p => p.startsWith('.') || p === '__MACOSX')) return null;
  const name = names.at(-1) ?? '';
  if (!UPLOAD_LIMITS.types.includes(typeOf({ name, size: source.size, type: '' }))) return null;
  if (source.encrypted) throw new Error('암호를 해제한 ZIP을 골라 주세요.');
  checkBulkBytes(source.size);
  return names;
}

/** 맥에서 압축한 바깥 폴더와 폴더 선택 시 붙는 공통 경로를 걷어 낸다. */
export function groupBulk<T extends BulkSource>(sources: readonly T[]) {
  const images: Array<{ source: T; parts: string[] }> = [];
  for (const source of sources) {
    const parts = imagePath(source);
    if (parts) images.push({ source, parts });
  }
  const ignored = sources.length - images.length;
  let common = 0;
  while (images.length && images.every(({ parts }) =>
    parts.length > common + 1 && parts[common] === images[0].parts[common]
  )) common++;

  const byFolder = new Map<string, typeof images>();
  for (const image of images) {
    const folder = image.parts.length > common + 1 ? image.parts[common] : '';
    const members = byFolder.get(folder) ?? [];
    members.push(image);
    if (members.length > UPLOAD_LIMITS.maxFiles) {
      throw new Error('한 화에 원고는 30장까지 담을 수 있어요. 폴더 구성을 확인해 주세요.');
    }
    byFolder.set(folder, members);
  }
  const groups: BulkGroup<T>[] = [];
  for (const [child, members] of byFolder) {
    const folder = child || members[0].parts[common - 1] || '';
    members.sort((a, b) => naturalCompare(a.parts.at(-1)!, b.parts.at(-1)!) ||
      naturalCompare(a.source.path, b.source.path));
    groups.push({ folder, number: folderNumber(folder), files: members.map(entry => entry.source) });
  }
  groups.sort((a, b) => naturalCompare(a.folder, b.folder));
  return { groups, ignored };
}

export function bulkNumberErrors(numbers: readonly string[], saved: readonly number[]) {
  const taken = new Set(saved);
  const counts = new Map<string, number>();
  for (const value of numbers) counts.set(value, (counts.get(value) ?? 0) + 1);
  return numbers.map(value => {
    const no = parseEpisodeNo(value);
    if (!no) return '1~999999 사이의 화 번호를 적어 주세요.';
    if (taken.has(no)) return `${no}화는 이미 있어요.`;
    if (counts.get(value)! > 1) return '선택한 화의 번호가 겹쳐요.';
    return '';
  });
}
