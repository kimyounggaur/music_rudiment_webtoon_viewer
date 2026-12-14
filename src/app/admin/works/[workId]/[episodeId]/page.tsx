import { Suspense } from 'react';
import { EpisodePage } from '@/lib/upload/episode-page';

export default function Page({ params }: { params: Promise<{ workId: string; episodeId: string }> }) {
  return <Suspense fallback={null}><EpisodePage params={params} /></Suspense>;
}
