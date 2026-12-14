import type { MetadataRoute } from 'next';
import { getLibrary, getCatalog } from '@/lib/data';
import { catalogUrls, siteUrl } from '@/core/seo';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { site } = await getLibrary();
  return site.indexable ? catalogUrls(siteUrl(process.env),true,await getCatalog()) : [];
}
