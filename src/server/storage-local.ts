// 내 컴퓨터의 폴더에 두는 저장소. 개발할 때(진짜 저장소를 연결하기 전)와 시험에 쓴다. 서버에서만 쓴다.
// 이미지 주소는 앱의 개발용 경로(예: /local-img/…)로 나가고, 그 경로를 처리하는 코드는 개발 단계에서 만든다.
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { imageUrl } from '../core/keys';
import { AlreadyExistsError, type Storage } from './storage-types';

/** 경로가 폴더 밖으로 나가지 못하게 막는다(.., 절대 경로, 역슬래시, 빈 칸, NUL). */
export function safeRelative(key: string): string {
  if (key === '' || key.startsWith('/') || key.includes('\\') || key.includes('\0')) {
    throw new Error(`쓸 수 없는 경로예요: ${JSON.stringify(key)}`);
  }
  const parts = key.split('/');
  if (parts.some((p) => p === '' || p === '.' || p === '..')) {
    throw new Error(`쓸 수 없는 경로예요: ${JSON.stringify(key)}`);
  }
  return parts.join(path.sep);
}

async function walk(dir: string, rel: string, out: string[]): Promise<void> {
  let entries: import('node:fs').Dirent[];
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return;
    throw e;
  }
  for (const ent of entries) {
    const r = rel === '' ? ent.name : `${rel}/${ent.name}`;
    if (ent.isDirectory()) await walk(path.join(dir, ent.name), r, out);
    else out.push(r);
  }
}

export class LocalStorage implements Storage {
  constructor(
    private readonly root: string,
    private readonly publicBase = '/local-img',
  ) {}

  private abs(key: string): string {
    return path.join(this.root, safeRelative(key));
  }

  async listKeys(prefix: string): Promise<string[]> {
    const dirPart = prefix.slice(0, prefix.lastIndexOf('/') + 1); // 마지막 슬래시까지
    const startDir = dirPart === '' ? this.root : path.join(this.root, safeRelative(dirPart.replace(/\/$/, '')));
    const out: string[] = [];
    await walk(startDir, dirPart.replace(/\/$/, ''), out);
    return out.filter((k) => k.startsWith(prefix)).sort();
  }

  async readText(key: string): Promise<string | null> {
    try {
      return await fs.readFile(this.abs(key), 'utf8');
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw e;
    }
  }

  async writeText(key: string, text: string): Promise<void> {
    await this.writeBytes(key, new TextEncoder().encode(text));
  }

  async writeBytes(key: string, bytes: Uint8Array): Promise<void> {
    const p = this.abs(key);
    await fs.mkdir(path.dirname(p), { recursive: true });
    try {
      await fs.writeFile(p, bytes, { flag: 'wx' }); // 이미 있으면 실패
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'EEXIST') throw new AlreadyExistsError(key);
      throw e;
    }
  }

  async deleteKeys(keys: readonly string[]): Promise<void> {
    for (const k of keys) await fs.rm(this.abs(k), { force: true });
  }

  imageUrl(key: string): string {
    return imageUrl(this.publicBase, key);
  }
}
