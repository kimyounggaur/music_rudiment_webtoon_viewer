import Link from 'next/link';
import { Suspense } from 'react';
import { getWorkBySlug, imageUrl } from '@/lib/data';
import { Cover } from '@/reader/covers';
import { EpisodeList } from '@/reader/bookshelf';
import { ThemeSwitch } from '@/reader/theme-switch';
import '@/reader/books.css';

export { workMetadata as generateMetadata } from '@/lib/seo';

type Props = { params: Promise<{ slug: string }> };

function dateLabel(value: string | null) {
  if (!value || !Number.isFinite(Date.parse(value))) return '';
  const date = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Seoul', month: '2-digit', day: '2-digit',
  });
  return date.format(new Date(value)).replace('/', '.');
}

async function WorkDetails({ params }: Props) {
  const { slug } = await params;
  const entry = await getWorkBySlug(slug);
  if (!entry) {
    return <h1 className="empty">없는 작품</h1>;
  }
  const { work, episodes } = entry;
  const rows = episodes.map(({ no, title, id, thumb, publishedAt, cuts }) => ({
    id, no, title, thumb: imageUrl(thumb.key), date: dateLabel(publishedAt), cutCount: cuts.length,
  }));

  return (
    <>
      <div className="hero">
        <Cover work={work} priority />
        <div>
          <h1>{work.title}</h1>
          {work.author && <p className="by">{work.author}</p>}
        </div>
      </div>
      {work.summary && <p className="desc">{work.summary}</p>}
      <EpisodeList workId={work.id} slug={work.slug} episodes={rows} />
    </>
  );
}

export default function WorkPage({ params }: Props) {
  return (
    <main id="work" className="reader-page">
      <header className="work-top">
        <Link className="backbtn" href="/" prefetch={false}>‹ 서재</Link>
        <ThemeSwitch />
      </header>
      <Suspense fallback={<p className="empty" role="status">작품을 불러오고 있어요</p>}>
        <WorkDetails params={params} />
      </Suspense>
    </main>
  );
}
