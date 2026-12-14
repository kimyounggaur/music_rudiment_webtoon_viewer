import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { isAdmin } from '@/lib/session';
import { addWork, logout } from './actions';
export default function AdminPage() {
  return (<Suspense fallback={<p>확인 중…</p>}><Inner /></Suspense>);
}
async function Inner() {
  if (!(await isAdmin())) redirect('/admin/login');
  return (
    <main>
      <h1 data-t="admin">관리 홈</h1>
      <form action={addWork}><input name="slug" /><input name="title" /><button type="submit">새 작품</button></form>
      <form action={logout}><button type="submit">나가기</button></form>
    </main>
  );
}
