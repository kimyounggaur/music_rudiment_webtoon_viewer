import Link from 'next/link';
import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { isWorkId } from '@/core/ids';
import { publicEpisodes, sortEpisodes } from '@/core/manifest';
import { formatBytes } from '@/core/upload-rules';
import { readLibrary, readWork } from '@/lib/admin-data';
import { imageUrl } from '@/lib/data';
import { isAdmin } from '@/lib/session';
import { getSetupStatus } from '@/server/storage';
import { AdminBack, Badge, WorkCover } from '../../elements';
import { CoverEditor } from '../../cover-editor';
import { DeleteWork, ToggleEpisode, WorkForm } from '../../work-controls';

type Props = { params: Promise<{ workId: string }> };

async function Manage({ params }: Props) {
  if (!await isAdmin()) redirect('/admin/login');
  const { workId } = await params;
  if (!isWorkId(workId)) redirect('/admin');
  const lib = await readLibrary();
  const work = lib.works.find(w => w.id === workId);
  if (!work) redirect('/admin');
  const manifest = await readWork(workId);
  const { id, title, status, summary, slug, author } = work;
  const eps = sortEpisodes(manifest.episodes, 'new');
  const visible = status === 'public' ? publicEpisodes(manifest).length : 0;
  const path = '/admin/works/' + workId;
  return (
    <main className="adm-stack" data-testid="work-admin">
      <nav className="adm-row is-between">
        <AdminBack />
        {visible > 0 && <Link className="adm-btn" href={'/w/' + slug} prefetch={false}>독자 화면 보기</Link>}
      </nav>

      <section className="adm-card adm-stack">
        <div className="adm-row">
          <WorkCover work={work} big />
          <div style={{ flex: '1 1 110px' }}>
            <h1>{title}</h1>
            <p className="adm-note">/w/{slug}</p>
            <div style={{ marginTop: 10 }}><Badge status={status} /></div>
          </div>
        </div>
        <CoverEditor id={id} rev={lib.rev} driver={getSetupStatus().kind} />
        {work.cover && <p className="adm-note">작품이 공개되면 이 표지가 서재와 링크 미리보기에 표시돼요.</p>}
        <details className="adm-fold">
          <summary data-testid="edit-work">작품 정보 고치기</summary>
          <WorkForm rev={lib.rev} work={{ id, title, status, summary, slug, author }} />
        </details>
      </section>

      <section className="adm-stack">
        <div className="adm-row is-between">
          <div>
            <h2>화 목록</h2>
            <p className="adm-note">독자에게 보이는 화 {visible}개 / 전체 {eps.length}개</p>
          </div>
          <div className="adm-row">
            <Link href={path + '/new'} data-testid="new-episode" className="adm-btn is-primary">새 화 올리기</Link>
            <Link href={path + '/bulk'} data-testid="bulk-episodes" className="adm-btn">여러 화 한꺼번에 올리기</Link>
          </div>
        </div>
        {status === 'draft' && <p className="adm-note">작품이 준비 중이라 공개된 화도 독자에게는 보이지 않아요.</p>}
        {!eps.length && <p className="adm-card">첫 화를 올려 보세요. 컷 순서와 공개 여부는 올리기 전에 확인할 수 있어요.</p>}
        {eps.length > 0 && <ol className="adm-list">
          {eps.map(ep => (
            <li key={ep.id}>
              <Link className="adm-entry" href={path + '/' + ep.id} prefetch={false} data-testid={'admin-ep-' + ep.no}>
                <span className="adm-number">{String(ep.no).padStart(2, '0')}</span>
                <picture><img className="adm-thumb" alt="" width={56} height={56} src={imageUrl(ep.thumb.key)} loading="lazy" /></picture>
                <span className="adm-caption">
                  <span className="adm-title">{ep.no}화{ep.title && ' · ' + ep.title}</span>
                  <span className="adm-note">컷 {ep.cuts.length}장 · {formatBytes(ep.bytes)}</span>
                </span>
              </Link>
              <div className="adm-ep-actions">
                <Badge status={ep.status} />
                <ToggleEpisode id={id} epId={ep.id} rev={manifest.rev} status={ep.status} no={ep.no} />
              </div>
            </li>
          ))}
        </ol>}
      </section>
      <DeleteWork id={id} rev={lib.rev} workRev={manifest.rev} title={title} count={eps.length}
        cuts={eps.reduce((sum, ep) => sum + ep.cuts.length, 0)} />
    </main>
  );
}

export default function Page({ params }: Props) {
  return <Suspense fallback={null}><Manage params={params} /></Suspense>;
}
