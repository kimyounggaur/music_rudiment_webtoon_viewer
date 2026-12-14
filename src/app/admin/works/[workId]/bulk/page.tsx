import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { Suspense } from 'react';
import { isWorkId } from '@/core/ids';
import { readLibrary, readWork } from '@/lib/admin-data';
import { isAdmin } from '@/lib/session';
import { getSetupStatus } from '@/server/storage';
import BulkForm from './bulk-form';

type Props = { params: Promise<{ workId: string }> };

export default function BulkPage(props: Props) {
  return <Suspense fallback={<p>불러오는 중…</p>}><BulkContent {...props} /></Suspense>;
}

async function BulkContent({ params }: Props) {
  if (!(await isAdmin())) redirect('/admin/login');
  const { workId } = await params;
  if (!isWorkId(workId)) notFound();
  const work = (await readLibrary()).works.find(w => w.id === workId);
  if (!work) notFound();
  const { episodes, rev } = await readWork(workId);
  const { kind } = getSetupStatus();
  return (
    <main className="adm-stack">
      <Link className="adm-back" href={`/admin/works/${workId}`}>‹ 작품 관리</Link>
      <header className="adm-top">
        <h1>여러 화 한꺼번에 올리기</h1>
        <span className="adm-note">{work.title}</span>
      </header>
      <BulkForm key={workId} workId={workId} driver={kind} snapshot={{
        rev, hasCover: !!work.cover, episodes: episodes.map(({ no, id }) => ({ no, id })),
      }} />
    </main>
  );
}
