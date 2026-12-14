import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { allowedContentTypesFor, isAllowedUploadPath } from '@/core/keys';
import { chooseDriver, localRoot } from '@/server/storage';
import { safeRelative } from '@/server/storage-local';

export async function GET(_: Request, { params }: { params: Promise<{key:string[]}> }) {
  const missing = () => new Response(null, { status: 404 });
  if (chooseDriver(process.env).kind !== 'local') return missing();
  const key = (await params).key.join('/');
  if (!isAllowedUploadPath(key)) return missing();
  try {
    const file = await readFile(path.join(localRoot(), safeRelative(key)));
    return new Response(new Uint8Array(file), { headers: {
      'Content-Type': allowedContentTypesFor(key)[0],
      'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store',
    } });
  } catch { return missing(); }
}
