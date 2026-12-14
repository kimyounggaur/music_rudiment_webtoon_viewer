'use server';
import { redirect } from 'next/navigation';
import { getSession, samePassword } from './session';

export async function login(_previous: string, data: FormData) {
  const session = await getSession();
  if (!session) return '아직 안 갖춰졌어요';
  const attempt = data.get('password');
  if (typeof attempt !== 'string' || !samePassword(attempt, process.env.ADMIN_PASSWORD!)) {
    await new Promise(resolve => setTimeout(resolve, 1000));
    return '비밀번호가 맞지 않아요';
  }
  session.admin = true;
  await session.save();
  redirect('/admin');
}
export async function logout() {
  const session = await getSession();
  if (session?.admin === true) session.destroy();
  redirect('/admin/login');
}
