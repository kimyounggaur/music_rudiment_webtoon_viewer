import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { readLibrary } from '@/lib/admin-data';
import { isAdmin } from '@/lib/session';
import { AdminBack } from '../../elements';
import { WorkForm } from '../../work-controls';

async function NewWork() {
  if (!await isAdmin()) redirect('/admin/login');
  const lib = await readLibrary();
  return (
    <main className="adm-stack">
      <AdminBack />
      <h1>새 작품</h1>
      <section className="adm-card adm-stack">
        <WorkForm rev={lib.rev} />
        <p className="adm-note">표지는 작품을 만든 뒤 고를 수 있어요. 따로 고르지 않으면 첫 화의 첫 컷을 사용해요.</p>
      </section>
    </main>
  );
}

export default function Page() {
  return <Suspense fallback={null}><NewWork /></Suspense>;
}
