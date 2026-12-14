import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { getWork } from '@/lib/data';

type P = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { slug } = await params;
  const work = await getWork(slug);
  return { title: work ? work.title : '없는 작품', openGraph: { title: work?.title ?? '' } };
}

export default function WorkPage({ params }: P) {
  return (
    <Suspense fallback={<p>불러오는 중…</p>}>
      <WorkBody params={params} />
    </Suspense>
  );
}

async function WorkBody({ params }: P) {
  const { slug } = await params;
  const work = await getWork(slug);
  if (!work) notFound();
  return <h1 data-t="work">{work.title}</h1>;
}
