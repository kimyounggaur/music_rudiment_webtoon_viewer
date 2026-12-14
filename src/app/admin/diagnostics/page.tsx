import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import { isAdmin } from '@/lib/session';
import { getSetupStatus } from '@/server/storage';
import { listSelfTestChecks } from '@/server/storage-selftest';
import Diagnostics from './diagnostics';
import './diagnostics.css';

async function StoragePage() {
  if (!(await isAdmin())) redirect('/admin/login');
  const { kind, variables, invalid, baseFrom, problem } = getSetupStatus();
  const labels = { local: '내 컴퓨터 폴더', blob: 'Vercel Blob', none: '연결 안 됨' };
  return (
    <main className="adm-stack">
      <Link href="/admin" className="adm-back">‹ 관리 홈</Link>
      <div className="adm-top">
        <h1>저장소 점검</h1>
        <span className="adm-pill">{labels[kind]}</span>
      </div>
      <section className="adm-card adm-stack" aria-label="저장소 설정">
        <h2>연결 설정</h2>
        <dl className="diag-vars">
          {Object.entries(variables).map(([name, present]) => {
            const optional = name === 'SITE_URL' || name === 'IMAGE_BASE_URL';
            const local = name === 'BLOB_READ_WRITE_TOKEN' && kind === 'local';
            return (
              <div key={name}>
                <dt><code>{name}</code></dt>
                <dd className={invalid.includes(name) ? 'adm-error' : 'adm-note'}>
                  {present ? '있음' : '없음'}
                  {invalid.includes(name) && present ? ' · 형식 확인' : optional ? ' · 선택' : local ? ' · 로컬 불필요' : ''}
                </dd>
              </div>
            );
          })}
        </dl>
        {kind === 'blob' && <p className="adm-note">이미지 바탕 주소는 {baseFrom === 'env' ? 'IMAGE_BASE_URL 설정을 사용해요.' : '저장소 토큰에서 알아내요.'}</p>}
        {problem && <p className="adm-error">{problem}</p>}
      </section>
      {kind !== 'none' && <Diagnostics checks={listSelfTestChecks()} blob={kind === 'blob'} />}
    </main>
  );
}

export default function Page() {
  return <Suspense fallback={null}><StoragePage /></Suspense>;
}
