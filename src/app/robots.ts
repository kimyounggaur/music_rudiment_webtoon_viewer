import type { MetadataRoute } from 'next';
import { getLibrary } from '@/lib/data';
import { siteUrl } from '@/core/seo';

export default async function robots(): Promise<MetadataRoute.Robots> {
  const { site } = await getLibrary();
  if (!site.indexable) return {rules:{userAgent:'*',disallow:'/'}};
  return { rules:{userAgent:'*',allow:'/',disallow:['/admin','/api','/local-img']}, sitemap:siteUrl(process.env)+'/sitemap.xml' };
}
