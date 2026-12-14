import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { isEpisodeId, isWorkId } from '@/core/ids';
import { nextEpisodeNo } from '@/core/manifest';
import { readLibrary, readWork } from '@/lib/admin-data';
import { imageUrl } from '@/lib/data';
import { isAdmin } from '@/lib/session';
import { getSetupStatus } from '@/server/storage';
import { EpisodeEditor } from './editor';

export async function EpisodePage({ params }: { params: Promise<{ workId: string; episodeId?: string }> }) {
  if (!await isAdmin()) redirect('/admin/login');
  const { workId, episodeId } = await params;
  if (!isWorkId(workId) || (episodeId && !isEpisodeId(episodeId))) notFound();
  const book = (await readLibrary()).works.find(item => item.id === workId);
  if (!book) notFound();
  const work = await readWork(workId);
  const episode = work.episodes.find(item => item.id === episodeId);
  if (episodeId && !episode) notFound();
  const others = work.episodes.filter(item => item.id !== episodeId).map(item => item.no);
  return (
    <main className="adm-stack">
      <Link href={'/admin/works/' + workId} className="adm-back">‹ 작품 관리</Link>
      <header className="adm-top">
        <h1>{episode ? episode.no + '화 고치기' : '새 화 올리기'}</h1>
        <p className="adm-note">{book.title}</p>
      </header>
      <EpisodeEditor key={workId + '/' + (episodeId ?? 'new')}
        workId={workId} expectedRev={work.rev || null} driver={getSetupStatus().kind} otherNumbers={others}
        initialNo={episode?.no ?? nextEpisodeNo(work)} initial={episode} needCover={!book.cover && !episode}
        urls={episode ? episode.cuts.map(c => imageUrl(c.key)) : []}
        thumbUrl={episode ? imageUrl(episode.thumb.key) : undefined}
      />
    </main>
  );
}
