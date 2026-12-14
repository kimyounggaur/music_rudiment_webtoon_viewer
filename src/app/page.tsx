import Link from 'next/link';
import { getCatalog, getLibrary, imageUrl } from '@/lib/data';
import { Cover } from '@/reader/covers';
import { ResumeCard } from '@/reader/bookshelf';
import { ThemeSwitch } from '@/reader/theme-switch';
import '@/reader/books.css';

export { homeMetadata as generateMetadata } from '@/lib/seo';

export default async function Library() {
  const [{ site }, catalog] = await Promise.all([getLibrary(), getCatalog()]);
  const works = catalog.map(({ work, episodes }) => ({
    workId: work.id, title: work.title, slug: work.slug,
    eps: episodes.map(({ id, no, thumb }) => ({ id, no, thumb: imageUrl(thumb.key) })),
  }));

  return (
    <main id="lib" className="reader-page">
      <header className="top">
        <h1 className="logo">
          <picture><img width={32} height={32} alt="" src="/icon.svg" /></picture>
          <span>{site.title}</span>
        </h1>
        <div className="header-actions"><span className="label">서재</span><ThemeSwitch /></div>
      </header>
      {site.description && <p className="desc">{site.description}</p>}
      {works.length === 0 ? <p className="empty">준비 중이에요</p> : (
        <>
          <ResumeCard works={works} />
          <h2 className="sec">작품 <span>{catalog.length}</span></h2>
          <ul className="shelf">
            {catalog.map(({ work, episodes }, index) => (
              <li key={work.id}>
                <Link href={`/w/${work.slug}`} className="book" data-go="work" prefetch={false}>
                  <span className="tab">{episodes.length}화</span>
                  <Cover work={work} priority={index < 2} />
                  <span className="bt">{work.title}</span>
                  {work.summary && <span className="bm">{work.summary}</span>}
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  );
}
