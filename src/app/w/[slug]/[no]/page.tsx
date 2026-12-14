import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { parseEpisodeNo } from '@/core/ids';
import { publicEpisodeByNo } from '@/core/manifest';
import { epKey } from '@/core/progress';
import { getWorkBySlug, imageUrl } from '@/lib/data';
import { Viewer } from '@/reader/viewer';
import '@/reader/viewer.css';

export { viewerMetadata as generateMetadata } from '@/lib/seo';

type Props = { params: Promise<{ slug: string; no: string }> };

async function Episode({ params }: Props) {
  const { slug, no } = await params;
  const home = `/w/${encodeURIComponent(slug)}`;
  const number = parseEpisodeNo(no);
  const entry = await getWorkBySlug(slug);
  if (!entry || number === null) redirect(home);

  const { work, episodes } = entry;
  // 서버에서 공개된 화만 남긴 목록으로 링크와 이미지 주소를 모두 결정한다.
  const current = publicEpisodeByNo({ schema: 1, rev: '', workId: work.id, episodes }, number);
  if (!current) redirect(home);
  const index = episodes.findIndex(e => e.id === current.id);
  const id = epKey(work.id, current.id);
  return (
    <Viewer key={id} progressKey={id}
      slug={work.slug} workTitle={work.title} no={current.no} title={current.title}
      cuts={current.cuts.map(({ key, w, h }) => ({ src: imageUrl(key), w, h }))}
      prev={episodes[index - 1]?.no ?? null} next={episodes[index + 1]?.no ?? null} />
  );
}

export default function ViewerPage({ params }: Props) {
  return (
    <Suspense fallback={<p className="reader-wait" role="status">컷을 불러오고 있어요</p>}>
      <Episode params={params} />
    </Suspense>
  );
}
