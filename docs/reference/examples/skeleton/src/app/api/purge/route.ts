import { revalidateTag } from 'next/cache';
import { isAdmin } from '@/lib/session';
export async function POST() {
  if (!(await isAdmin())) return new Response('no', { status: 401 });
  revalidateTag('library', 'max');
  return Response.json({ ok: true });
}
