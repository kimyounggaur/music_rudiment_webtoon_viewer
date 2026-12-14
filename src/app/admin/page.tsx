import Link from 'next/link';
import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { totalBytes } from '@/core/manifest';
import { formatBytes } from '@/core/upload-rules';
import { readLibrary, readWork } from '@/lib/admin-data';
import { logout } from '@/lib/auth-actions';
import { isAdmin } from '@/lib/session';
import { getSetupStatus } from '@/server/storage';
import { Badge, WorkCover } from './elements';
import { Tools } from './work-controls';

function Usage({ bytes }: { bytes: number }) {
  return (
    <section className="adm-card adm-stack">
      <div className="adm-row is-between">
        <h2>쓰는 용량</h2><strong className="adm-stat">{formatBytes(bytes)}</strong>
      </div>
      <div className="adm-meters">
        {([['저장 기준', 500_000_000, '500MB'], ['무료 한도', 1_000_000_000, '1GB']] as const).map(([title, max, unit]) => {
          const pct = 100 * bytes / max;
          return (
            <div key={title}>
              <div className="adm-row is-between adm-note">
                <span>{title} {unit}</span><span>{pct.toFixed(1)}%</span>
              </div>
              <div className={'adm-meter' + (pct >= 100 ? ' is-full' : '')} role="meter"
                aria-label={title} aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.min(bytes, max)}
                aria-valuetext={formatBytes(bytes) + ' / ' + unit}>
                <span style={{ width: Math.min(100, pct) + '%' }} />
              </div>
            </div>
          );
        })}
      </div>
      {bytes >= 500_000_000 && <p className="adm-error">저장 기준에 도달했어요. 저장소 이전이나 요금제 변경을 검토하세요.</p>}
      <div className="adm-note">
        <p>표지와 준비 중인 화를 포함해요. 목록 파일과 남은 파일은 빠져 있어요.</p>
        <p><a className="adm-link" href="https://vercel.com/dashboard" target="_blank" rel="noreferrer">Vercel 대시보드 ↗</a>
          에서 프로젝트 → Usage를 열어 월 전송량 5GB와 단순 작업 5,000회 기준도 확인하세요.</p>
      </div>
    </section>
  );
}

async function Dashboard() {
  if (!await isAdmin()) redirect('/admin/login');
  const setup = getSetupStatus();
  const data = await (async () => {
    try {
      const library = await readLibrary();
      const manifests = await Promise.all(library.works.map(w => readWork(w.id)));
      return { library, manifests };
    } catch { return null; }
  })();
  return (
    <main className="adm-stack" data-testid="admin-home">
      <header className="adm-top">
        <span className="adm-brand">{data?.library.site.title ?? '툰서랍'}</span>
        <div className="adm-row">
          <Link className="adm-btn" href="/">서재 보기</Link>
          <form action={logout}><button className="adm-btn" data-testid="logout">나가기</button></form>
        </div>
      </header>

      <div className="adm-row is-between">
        <h1>작품 관리</h1>
        <Link className="adm-btn is-primary" href="/admin/works/new" data-testid="new-work">
          <span aria-hidden>＋</span> 새 작품
        </Link>
      </div>
      {!data || setup.kind === 'none' || setup.problem
        ? <p className="adm-card adm-error">{setup.problem || '목록을 불러오지 못했어요. 저장소 점검에서 연결 상태를 확인해 주세요.'}</p>
        : !data.library.works.length
          ? <p className="adm-card">아직 작품이 없어요. 새 작품을 만들고 첫 화를 올려 보세요.</p>
          : <ul className="adm-list">
              {data.library.works.map((work, i) => (
                <li key={work.id}>
                  <Link className="adm-entry" data-testid={'admin-work-' + work.slug} href={'/admin/works/' + work.id} prefetch={false}>
                    <WorkCover work={work} />
                    <span className="adm-caption">
                      <span className="adm-title">{work.title}</span>
                      <span className="adm-note">/w/{work.slug} · 전체 {data.manifests[i].episodes.length}화</span>
                    </span>
                    <Badge status={work.status} /><span aria-hidden>›</span>
                  </Link>
                </li>
              ))}
            </ul>}

      {data && !setup.problem && <Usage bytes={totalBytes(data.library, data.manifests)} />}
      <section className="adm-card adm-stack">
        <h2>사이트와 저장소</h2>
        <div className="adm-tools">
          <Link className="adm-btn" href="/admin/site">사이트 설정</Link>
          <Link className="adm-btn" href="/admin/diagnostics" prefetch={false}>저장소 점검</Link>
        </div>
        <Tools />
        <div className="adm-row">
          <a className="adm-btn" href="/admin/export" download>목록 내려받기</a>
          <span className="adm-note">서재와 모든 화의 정보가 담긴 JSON 파일이에요. 그림 파일은 제외해요.</span>
        </div>
      </section>
    </main>
  );
}

export default function Page() {
  return <Suspense fallback={null}><Dashboard /></Suspense>;
}
