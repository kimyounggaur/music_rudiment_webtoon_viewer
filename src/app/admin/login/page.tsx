import { Suspense } from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { isAdmin } from '@/lib/session';
import { getSetupStatus } from '@/server/storage';
import { LoginForm } from './form';

async function LoginPanel() {
  if (await isAdmin()) redirect('/admin');
  const { problem, invalid } = getSetupStatus();
  return <main className="adm-card adm-stack" style={{width:'100%',maxWidth:390,margin:'10svh auto'}}>
    <Link href="/" className="adm-row" style={{font:'400 26px var(--display)',width:'fit-content',minHeight:44}}>
      <picture><img alt="" src="/icon.svg" width="34" height="34" /></picture>툰서랍
    </Link>
    <h1>관리자 로그인</h1>
    {problem || invalid.length ? <section data-testid="setup">
      <h2>아직 안 갖춰졌어요</h2>
      <p className="adm-note">서버에서 다음 설정을 확인해 주세요.</p>
      <ul>{invalid.map(name => <li key={name}><code>{name}</code></li>)}</ul>
      {problem && <p className="adm-error">{problem}</p>}
    </section> : <LoginForm />}
    <Link href="/" className="adm-back">‹ 서재로 돌아가기</Link>
  </main>;
}
export default function LoginPage() {
  return <Suspense fallback={<p>로그인을 확인하고 있어요…</p>}><LoginPanel /></Suspense>;
}
