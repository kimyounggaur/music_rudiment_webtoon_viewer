import type { VisibleWork } from './manifest';

export function siteUrl(env: Record<string,string|undefined>) {
  for (const raw of [env.SITE_URL?.trim(), env.VERCEL_PROJECT_PRODUCTION_URL?.trim() && 'https://' + env.VERCEL_PROJECT_PRODUCTION_URL.trim()]) {
    if (!raw) continue;
    try {
      const url = new URL(raw);
      const local = ['localhost','127.0.0.1','[::1]'].includes(url.hostname);
      if ((url.protocol === 'https:' || (local && url.protocol === 'http:')) && !url.username && !url.password) return url.origin;
    } catch { /* 설정 오류일 때 시스템 도메인을 우선한다. */ }
  }
  return 'http://localhost:3000';
}
export function catalogUrls(base: string, indexable: boolean, catalog: VisibleWork[]) {
  if (!indexable) return [];
  const out: { url:string; lastModified?:string }[] = [{url:base + '/'}];
  for (const { work, episodes } of catalog) {
    const visible = episodes.filter(ep => ep.status === 'public');
    if (work.status !== 'public' || !visible.length) continue;
    const url = base + '/w/' + work.slug;
    const latest = visible.map(ep => ep.publishedAt || '').sort().at(-1);
    out.push({url,lastModified: latest || undefined});
    for (const ep of visible) out.push({url:url+'/'+ep.no,lastModified:ep.publishedAt || undefined});
  }
  return out;
}
