import { cookies } from 'next/headers';
import { getIronSession, type SessionOptions } from 'iron-session';
export type SessionData = { admin?: boolean };
export function sessionOptions(): SessionOptions {
  return {
    cookieName: 'toon_admin',
    password: process.env.SESSION_PASSWORD ?? '',
    ttl: 60 * 60 * 24 * 14,
    cookieOptions: { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax' },
  };
}
export async function getSession() {
  return getIronSession<SessionData>(await cookies(), sessionOptions());
}
export async function isAdmin() {
  const s = await getSession();
  return s.admin === true;
}
