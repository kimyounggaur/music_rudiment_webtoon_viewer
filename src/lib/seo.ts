import type { Metadata } from 'next';
import type { ImageRef, Site } from '@/core/manifest';
import { parseEpisodeNo } from '@/core/ids';
import { siteUrl } from '@/core/seo';
import { getLibrary, getWorkBySlug, imageUrl } from './data';

const excluded: Metadata = { title:'없는 작품', robots:{index:false,follow:false} };
function metadata(site: Site, path: string, title: string, summary?: string, cover?: ImageRef): Metadata {
  const base = siteUrl(process.env);
  const url = new URL(path, base).href;
  const description = summary || site.description || '한 화씩 읽고, 읽던 자리에서 이어 보는 웹툰 서재';
  const image = cover
    ? { url: new URL(imageUrl(cover.key),base).href, width:cover.w, height:cover.h, alt:title }
    : { url: base + '/icon-512.png', width:512, height:512, alt:site.title };
  return {
    title, description, alternates:{canonical:url},
    robots: { index:site.indexable, follow:site.indexable },
    openGraph: { title, description, url, siteName:site.title, locale:'ko_KR', type:'website', images:[image] },
    twitter: { card:'summary_large_image', title, description, images:[image.url] },
  };
}
export async function homeMetadata(): Promise<Metadata> {
  const {site} = await getLibrary();
  return metadata(site, '/', site.title);
}
export async function workMetadata({ params }: {params:Promise<{slug:string}>}): Promise<Metadata> {
  const {slug} = await params;
  const entry = await getWorkBySlug(slug);
  if (!entry) return excluded;
  const {work, episodes} = entry;
  const {site} = await getLibrary();
  return metadata(site, '/w/'+slug, work.title+' · '+site.title, work.summary, work.cover ?? episodes[0].thumb);
}
export async function viewerMetadata({ params }: {params:Promise<{slug:string;no:string}>}): Promise<Metadata> {
  const {slug,no} = await params;
  const entry = await getWorkBySlug(slug);
  const ep = entry?.episodes.find(e => e.no === parseEpisodeNo(no));
  if (!entry || !ep) return excluded;
  const {work} = entry;
  const {site} = await getLibrary();
  return metadata(site,'/w/'+slug+'/'+no,work.title+' '+no+'화 · '+site.title,work.summary,work.cover ?? ep.thumb);
}
