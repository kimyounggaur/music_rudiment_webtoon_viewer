import { isAdmin } from '@/lib/session';
import { getSetupStatus, getStorage, requireSecret } from '@/server/storage';
import { snapshot } from '../maintenance';

const unavailable = () => new Response('목록을 읽을 수 없어요. 저장소 연결을 확인해 주세요.', {
  status: 503, headers: { 'Content-Type': 'text/plain;charset=UTF-8', 'Cache-Control': 'no-store' },
});

export async function GET() {
  if (!await isAdmin()) return new Response(null, { status: 401 });
  if (getSetupStatus().kind === 'none') return unavailable();
  try {
    const data = await snapshot(getStorage(), requireSecret());
    const exportedAt = new Date().toISOString();
    const date = exportedAt.slice(0, 10).replaceAll('-', '');
    return Response.json({ schema: 1, exportedAt, ...data }, {
      headers: {
        'Content-Disposition': `attachment; filename="toon-drawer-list-${date}.json"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch {
    return unavailable();
  }
}
