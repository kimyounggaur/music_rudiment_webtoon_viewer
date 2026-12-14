// 메모리에만 있는 저장소. 시험용이다.
import { imageUrl } from '../core/keys';
import { AlreadyExistsError, type Storage } from './storage-types';

export class MemoryStorage implements Storage {
  private readonly files = new Map<string, Uint8Array>();
  constructor(private readonly baseUrl = 'https://img.test') {}

  async listKeys(prefix: string): Promise<string[]> {
    return [...this.files.keys()].filter((k) => k.startsWith(prefix)).sort();
  }
  async readText(key: string): Promise<string | null> {
    const b = this.files.get(key);
    return b ? new TextDecoder().decode(b) : null;
  }
  async writeText(key: string, text: string): Promise<void> {
    await this.writeBytes(key, new TextEncoder().encode(text));
  }
  async writeBytes(key: string, bytes: Uint8Array): Promise<void> {
    if (this.files.has(key)) throw new AlreadyExistsError(key);
    this.files.set(key, bytes.slice());
  }
  async deleteKeys(keys: readonly string[]): Promise<void> {
    for (const k of keys) this.files.delete(k);
  }
  imageUrl(key: string): string {
    return imageUrl(this.baseUrl, key);
  }
  /** 시험에서 저장된 파일 수를 볼 때 쓴다 */
  get size(): number {
    return this.files.size;
  }
}
