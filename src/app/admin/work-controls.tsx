'use client';

import { useRouter } from 'next/navigation';
import { useId, useState, useTransition, type ReactNode } from 'react';
import type { LibraryWork, Site, Status } from '@/core/manifest';
import {
  cleanAction, deleteWorkAction, refreshReaderAction,
  saveSiteAction, saveWorkAction, scanAction, toggleStatusAction, type Result,
} from './work-actions';

function useAdminAction() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [result, setResult] = useState<Result>({});

  function run(request: () => Promise<Result>) {
    if (pending) return;
    setResult({});
    start(async () => {
      try {
        const next = await request();
        setResult(next);
        if (next.stale) router.refresh();
        if (next.to) {
          if (next.success) window.alert(next.success);
          router.replace(next.to);
        }
      } catch {
        setResult({ error: '연결이 끊겼어요. 화면을 새로고침한 뒤 저장 여부를 확인해 주세요.' });
      }
    });
  }
  return { run, result, pending };
}

function Notice({ result }: { result: Result }) {
  const message = result.field ? '' : result.error || result.success;
  return <div aria-live="polite" className={result.error ? 'adm-error' : 'adm-result'}
    data-testid="admin-result" hidden={!message}>{message}</div>;
}

function Field({ name, label, result, note, wide, children, prefix }: {
  prefix: string;
  name: string; label: string; result: Result; note?: ReactNode; wide?: boolean; children: ReactNode;
}) {
  return (
    <div className={wide ? 'adm-field adm-wide' : 'adm-field'}>
      <label htmlFor={prefix + name}>{label}</label>
      {children}
      <div id={prefix + name + '-help'} aria-live="polite" className="adm-note">
        {result.field === name
          ? <span data-testid="field-error" className="adm-error">{result.error}</span> : note}
      </div>
    </div>
  );
}

type WorkDetails = Pick<LibraryWork, 'id' | 'title' | 'slug' | 'author' | 'summary' | 'status'>;

export function WorkForm({ rev, work }: { rev: string; work?: WorkDetails }) {
  const { result, run, pending } = useAdminAction();
  const prefix = useId();
  const props = (name: string) => ({
    name, id: prefix + name, 'data-testid': 'work-' + name,
    'aria-describedby': prefix + name + '-help', 'aria-invalid': result.field === name,
  });
  return (
    <form className="adm-stack" onSubmit={event => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      if (work && data.get('slug') !== work.slug &&
          !window.confirm('작품 주소를 바꾸면 옛 주소는 열리지 않아요. 바꿀까요?')) return;
      run(() => saveWorkAction(work?.id ?? null, rev, data));
    }}>
      <fieldset key={JSON.stringify(work) || rev} className="adm-fields" disabled={pending}>
        <Field prefix={prefix} label="작품 제목" name="title" result={result}>
          <input {...props('title')} maxLength={100} required defaultValue={work?.title} />
        </Field>
        <Field prefix={prefix} label="지은이" name="author" result={result}>
          <input {...props('author')} maxLength={80} defaultValue={work?.author} placeholder="이름 또는 필명" />
        </Field>
        <Field prefix={prefix} label="작품 주소" name="slug" result={result}
          note={<>영문 소문자, 숫자, 하이픈으로 3~40자<br />{work ? '바꾸면 옛 주소는 열리지 않아요.' : '예시 주소 /w/my-toon'}</>}>
          <input {...props('slug')} maxLength={40} required defaultValue={work?.slug}
            placeholder="my-toon" spellCheck={false} autoCapitalize="none" autoCorrect="off" />
        </Field>
        <Field prefix={prefix} label="공개 상태" name="status" result={result} note="공개한 화가 있어야 서재에 보여요.">
          <select {...props('status')} defaultValue={work?.status ?? 'public'}>
            <option value="public">공개</option><option value="draft">준비 중</option>
          </select>
        </Field>
        <Field prefix={prefix} label="작품 소개" name="summary" result={result} wide>
          <textarea {...props('summary')} maxLength={1000} defaultValue={work?.summary} rows={3} />
        </Field>
      </fieldset>
      <div className="adm-row">
        <button className="adm-btn is-primary" disabled={pending} data-testid="save-work">
          {pending ? '저장 중…' : work ? '작품 정보 저장' : '작품 만들기'}
        </button>
        <Notice result={result} />
      </div>
    </form>
  );
}

export function SiteForm({ rev, site }: { rev: string; site: Site }) {
  const prefix = useId();
  const { result, run, pending } = useAdminAction();
  return (
    <form className="adm-card adm-stack" onSubmit={event => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      run(() => saveSiteAction(rev, data));
    }}>
      <fieldset key={rev} className="adm-stack" disabled={pending}>
        <Field prefix={prefix} label="사이트 제목" name="title" result={result}>
          <input name="title" id={prefix + 'title'} data-testid="site-title" required maxLength={40} defaultValue={site.title}
            aria-describedby={prefix + 'title-help'} aria-invalid={result.field === 'title'} />
        </Field>
        <Field prefix={prefix} label="한 줄 설명" name="description" result={result} note="서재와 링크 미리보기에 사용할 설명을 200자 이내로 적어 주세요.">
          <input name="description" id={prefix + 'description'} data-testid="site-description" maxLength={200} defaultValue={site.description}
            aria-describedby={prefix + 'description-help'} aria-invalid={result.field === 'description'} />
        </Field>
        <div>
          <label className="adm-check">
            <input type="checkbox" data-testid="site-indexable" name="indexable" defaultChecked={site.indexable} />
            검색에 나오게 하기
          </label>
          <p className="adm-note">끄면 검색 엔진에 제외를 요청해요. 공개된 작품은 주소로 계속 읽을 수 있어요.</p>
        </div>
      </fieldset>
      <div className="adm-row">
        <button className="adm-btn is-primary" data-testid="save-site" disabled={pending}>
          {pending ? '저장 중…' : '설정 저장'}
        </button>
        <Notice result={result} />
      </div>
    </form>
  );
}

export function ToggleEpisode({ id, epId, rev, status, no }: {
  id: string; epId: string; rev: string; status: Status; no: number;
}) {
  const { result, run, pending } = useAdminAction();
  return (
    <div>
      <button data-testid={'toggle-ep-' + no} className="adm-btn" disabled={pending}
        onClick={() => run(() => toggleStatusAction(id, epId, rev))}>
        {pending ? '바꾸는 중…' : status === 'draft' ? '공개로 바꾸기' : '준비 중으로 바꾸기'}
      </button>
      <Notice result={result} />
    </div>
  );
}

export function DeleteWork({ id, rev, workRev, title, count, cuts }: {
  id: string; rev: string; workRev: string; title: string; count: number; cuts: number;
}) {
  const { result, run, pending } = useAdminAction();
  return (
    <div className="adm-row">
      <button className="adm-btn is-danger" data-testid="delete-work" disabled={pending} onClick={() => {
        if (!window.confirm('「' + title + '」 작품과 표지, 전체 ' + count + '화, 컷 ' + cuts + '장이 지워져요. 되돌릴 수 없어요. 지울까요?')) return;
        run(() => deleteWorkAction(id, rev, workRev));
      }}>작품 지우기</button>
      <Notice result={result} />
    </div>
  );
}

export function Tools() {
  const { result, run, pending } = useAdminAction();
  const { scan } = result;
  return (
    <div className="adm-stack">
      <div className="adm-tools">
        <button className="adm-btn" disabled={pending} onClick={() => run(refreshReaderAction)}>독자 화면 새로고침</button>
        <button className="adm-btn" data-testid="scan-orphans" disabled={pending} onClick={() => run(scanAction)}>남은 파일 찾기</button>
      </div>
      {pending && <span role="status" className="adm-note">저장소를 확인하고 있어요…</span>}
      {scan && <div className="adm-stack">
        <strong role="status">남은 파일 {scan.count}개</strong>
        {scan.count > 0 && <>
          <ul className="adm-note">{scan.sample.map(key => <li key={key}><code>{key}</code></li>)}</ul>
          <p>올리는 중인 창이 열려 있지 않은지 확인하세요. 올리는 중인 화의 파일도 남은 파일로 보입니다.</p>
          <button className="adm-btn is-danger" data-testid="clean-orphans" disabled={pending} onClick={() => {
            if (window.confirm('다른 창에서 올리는 중인 파일이 없나요? 남은 파일 ' + scan.count + '개를 지우면 되돌릴 수 없어요.')) {
              run(() => cleanAction(scan.token));
            }
          }}>남은 파일 지우기</button>
        </>}
      </div>}
      <Notice result={result} />
    </div>
  );
}
