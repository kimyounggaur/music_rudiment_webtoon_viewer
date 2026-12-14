import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { readLibrary } from '@/lib/admin-data';
import { isAdmin } from '@/lib/session';
import { AdminBack } from '../elements';
import { SiteForm } from '../work-controls';

async function SiteSettings() {
  if (!await isAdmin()) redirect('/admin/login');
  const library = await readLibrary();
  return (
    <main className="adm-stack">
      <AdminBack />
      <h1>사이트 설정</h1>
      <SiteForm site={library.site} rev={library.rev} />
    </main>
  );
}

export default function Page() {
  return <Suspense fallback={null}><SiteSettings /></Suspense>;
}
