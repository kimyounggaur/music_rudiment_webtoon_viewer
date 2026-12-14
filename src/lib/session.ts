import { connection } from 'next/server';
import { createHmac, timingSafeEqual, createHash } from 'node:crypto';
import { cookies } from 'next/headers';
import { getIronSession } from 'iron-session';
import { getSetupStatus } from '@/server/storage';

export function ready() {
  const state = getSetupStatus();
  return !state.problem && !state.invalid.length;
}
export function samePassword(a: string, b: string) {
  const digest = (s: string) => createHash('sha256').update(s).digest();
  return timingSafeEqual(digest(a), digest(b));
}
export async function getSession() {
  await connection();
  const store = await cookies();
  if (!ready()) return null;
  // 비밀번호 또는 세션 열쇠 중 하나만 바꾸어도 이미 발급한 세션을 열 수 없다.
  const password = createHmac('sha256', process.env.SESSION_PASSWORD!)
    .update(process.env.ADMIN_PASSWORD!).digest('hex');
  const ttl = 14 * 24 * 60 * 60;
  return getIronSession<{admin?: boolean}>(store, {
    cookieName:'toon_admin', password, ttl,
    cookieOptions:{httpOnly:true, secure:process.env.NODE_ENV === 'production', sameSite:'lax', path:'/', maxAge:ttl},
  });
}
export async function isAdmin(): Promise<boolean> {
  return (await getSession())?.admin === true;
}
