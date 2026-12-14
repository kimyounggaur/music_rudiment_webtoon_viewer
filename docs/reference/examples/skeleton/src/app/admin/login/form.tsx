'use client';
import { useActionState } from 'react';
import { login } from '../actions';
export function LoginForm() {
  const [state, action, pending] = useActionState(login, undefined);
  return (<form action={action}><input name="password" type="password" /><button disabled={pending}>들어가기</button>{state?.error && <p role="alert">{state.error}</p>}</form>);
}
