import type { MetadataRoute } from 'next';
import { getLibrary } from '@/lib/data';
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const {site} = await getLibrary();
  return {
    name:site.title, short_name:site.title, description:site.description || '세로로 읽는 웹툰 서재',
    start_url:'/', lang:'ko', display:'standalone', background_color:'#F3F4F7', theme_color:'#2F4BFF',
    icons:[
      { src:'/icon-192.png',type:'image/png',sizes:'192x192' },
      { src:'/icon-512.png',type:'image/png',sizes:'512x512' },
      { src:'/maskable-512.png',type:'image/png',sizes:'512x512',purpose:'maskable' },
    ],
  };
}
