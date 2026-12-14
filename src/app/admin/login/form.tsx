'use client';
import { useActionState } from 'react';
import { login } from '@/lib/auth-actions';
export function LoginForm() {
  const [error, action, pending] = useActionState(login, '');
  return <form action={action} className="adm-stack">
    <label>비밀번호<input name="password" type="password" autoComplete="current-password" data-testid="password" required aria-invalid={!!error} aria-describedby="login-hint" /></label>
    <div id="login-hint" aria-live="polite">
      {error ? <p className="adm-error" data-testid="login-error">{error}</p> : <p className="adm-note">이 기기에서 14일 동안 로그인을 유지해요.</p>}
    </div>
    <button className="adm-btn is-primary" style={{width:"100%"}} type="submit" data-testid="login" disabled={pending}>{pending?'확인하는 중…':'들어가기'}</button>
  </form>;
}
