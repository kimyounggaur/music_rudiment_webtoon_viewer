'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { bulkNumberErrors, type BulkGroup } from '@/core/bulk';
import { newEpisodeId } from '@/core/ids';
import type { Status } from '@/core/manifest';
import { describeShrink, MAX_CUTS_PER_EPISODE } from '@/core/upload-rules';
import { readBulk, type Manuscript } from '@/lib/bulk-source';
import { addEpisodeAction } from '@/lib/episode-actions';
import { makeCopies, uploadEpisode, type Copy, type Driver } from '@/lib/upload/pipeline';
import styles from './bulk.module.css';

type Snapshot = { rev: string; hasCover: boolean; episodes: { no: number; id: string }[] };
type Props = { workId: string; driver: Driver; snapshot: Snapshot };
type Group = BulkGroup<Manuscript>;
type Row = Group & {
  id: string;
  title: string;
  cuts: number;
  originals: number;
  copies: number;
  warning?: string;
};

/** 미리 보기에는 크기만 남기고, 전송할 때에만 한 화의 사본을 모은다. */
async function convert(group: Group, signal: AbortSignal, progress: (index: number) => void, output?: Copy[]) {
  let originals = 0;
  let copies = 0;
  let cuts = 0;
  for (const [index, source] of group.files.entries()) {
    signal.throwIfAborted();
    progress(index + 1);
    const parts = await makeCopies(await source.read(signal), signal);
    cuts += parts.length;
    if (cuts > MAX_CUTS_PER_EPISODE) throw new Error('한 화는 나눈 조각을 합해 200컷까지 올릴 수 있어요.');
    originals += source.size;
    copies += parts.reduce((sum, part) => sum + part.blob.size, 0);
    output?.push(...parts);
  }
  return { originals, copies, cuts };
}

function message(error: unknown) {
  return error instanceof Error && /[가-힣]/.test(error.message)
    ? error.message : '파일이나 네트워크 연결을 확인한 뒤 다시 시도해 주세요.';
}

const subscribe = () => () => {};
const clientReady = () => true;
const serverReady = () => false;
export default function BulkForm({ workId, driver, snapshot }: Props) {
  const router = useRouter();
  const ready = useSyncExternalStore(subscribe, clientReady, serverReady);
  const zip = useRef<HTMLInputElement>(null);
  const folder = useRef<HTMLInputElement>(null);
  const controller = useRef<AbortController | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [ignored, setIgnored] = useState(0);
  const [status, setStatus] = useState<Status>('draft');
  const [phase, setPhase] = useState<'preview' | 'upload' | null>(null);
  const [info, setInfo] = useState('');
  const [error, setError] = useState('');
  const [local, setLocal] = useState(snapshot);
  const known = snapshot.rev > local.rev ? snapshot : local;
  const saved = new Set(known.episodes.map(e => e.id));
  const remaining = rows.filter(row => !saved.has(row.id));
  const issues = bulkNumberErrors(rows.map(row => row.number), known.episodes.map(e => e.no));
  const invalid = rows.some((row, i) => !saved.has(row.id) && issues[i]);
  const complete = rows.length > 0 && remaining.length === 0;
  const busy = phase !== null;
  const disconnected = driver === 'none';
  const returnPath = `/admin/works/${workId}`;

  useEffect(() => () => controller.current?.abort(), []);

  function update(id: string, change: Partial<Row>) {
    setRows(previous => previous.map(row => row.id === id ? { ...row, ...change } : row));
  }

  async function select(input: HTMLInputElement, mode: 'zip' | 'folder') {
    const files = Array.from(input.files ?? []);
    input.value = '';
    if (!files.length || controller.current || disconnected) return;
    const job = controller.current = new AbortController();
    setStatus('draft');
    setError('');
    setRows([]);
    setPhase('preview');
    setInfo('원고를 화별로 나누는 중…');
    let label = '';
    try {
      const plan = await readBulk(files, mode, job.signal);
      const next: Row[] = [];
      for (const [i, group] of plan.groups.entries()) {
        label = group.folder || '맨 위 폴더';
        const summary = await convert(group, job.signal, n =>
          setInfo(`미리 보기 ${i + 1}/${plan.groups.length} · ${label} · ${n}/${group.files.length}장`));
        next.push({ ...group, ...summary, id: newEpisodeId(), title: '' });
      }
      job.signal.throwIfAborted();
      setIgnored(plan.ignored);
      setRows(next);
    } catch (error) {
      if (!job.signal.aborted) setError([label, message(error)].filter(Boolean).join(' · '));
    } finally {
      setInfo('');
      setPhase(null);
      controller.current = null;
    }
  }

  async function submit() {
    if (controller.current || invalid || !remaining.length || disconnected) return;
    const job = controller.current = new AbortController();
    setError('');
    setPhase('upload');
    let latest = known;
    let current = '';
    try {
      for (const row of remaining) {
        job.signal.throwIfAborted();
        current = `${row.number}화`;
        const cuts: Copy[] = [];
        await convert(row, job.signal, n => setInfo(`${current} · 사본 만들기 ${n}/${row.files.length}장`), cuts);
        const images = await uploadEpisode({
          driver, workId, episodeId: row.id, cuts, needCover: !latest.hasCover, signal: job.signal,
          onProgress: p => setInfo(`${current} · 파일 올리기 ${p.doneFiles}/${p.totalFiles}`),
        });
        job.signal.throwIfAborted();
        setInfo(`${current} · 목록 저장 중…`);
        const no = Number(row.number);
        const result = await addEpisodeAction({
          workId, episodeId: row.id, expectedRev: latest.rev || null, no, title: row.title, status, ...images,
        });
        if (!result.ok) throw new Error(result.error);
        latest = {
          rev: result.rev,
          hasCover: result.hasCover,
          episodes: [...latest.episodes, { no, id: row.id }],
        };
        setLocal(latest);
        update(row.id, { files: [], warning: result.warning });
      }
    } catch (error) {
      // 응답이 끊겨도 서버에서 이미 저장된 화 ID는 다음 시도에서 제외한다.
      router.refresh();
      setError(job.signal.aborted ? '올리기를 멈췄어요.' : `${current} · ${message(error)}`);
    } finally {
      setInfo('');
      setPhase(null);
      controller.current = null;
    }
  }

  return (
    <>
      <section className="adm-card adm-stack">
        <h2>원고 고르기</h2>
        <div>
          <p>한 화씩 폴더에 담아 주세요. 폴더 이름의 첫 숫자가 화 번호가 돼요.</p>
          <p className="adm-note">원고가 바로 들어 있으면 한 화로 묶어요. 한 화에 30장, 한 장에 30MB까지 가능해요.</p>
        </div>
        <input ref={zip} hidden disabled={!ready || busy || disconnected} type="file" aria-label="ZIP 파일" accept=".zip,application/zip"
          data-testid="bulk-zip" onChange={e => select(e.currentTarget, 'zip')} />
        <input ref={folder} hidden disabled={!ready || busy || disconnected} type="file" aria-label="원고 폴더" multiple webkitdirectory=""
          data-testid="bulk-folder" onChange={e => select(e.currentTarget, 'folder')} />
        <div className="adm-row">
          <button className="adm-btn is-primary" disabled={!ready || busy || disconnected} onClick={() => zip.current?.click()}>ZIP 고르기</button>
          <button className="adm-btn" disabled={!ready || busy || disconnected} onClick={() => folder.current?.click()}>폴더 고르기</button>
        </div>
        {disconnected && <p className="adm-error" role="alert" data-testid="bulk-disconnected">저장소가 연결되지 않았어요. 관리 홈의 저장소 점검에서 연결 상태를 확인해 주세요.</p>}
        <p className="adm-note">휴대폰에서 폴더가 열리지 않으면 ZIP을 고르거나 <Link className={styles.link}
          href={`${returnPath}/new`}>한 화씩 올려 주세요.</Link></p>
      </section>
      {rows.length > 0 && (
        <>
          <div className="adm-row is-between">
            <h2>미리 보기 · 총 {rows.length}화</h2>
            <span className="adm-note">폴더 등 제외한 항목 {ignored}개</span>
          </div>
          <ol className={styles.rows}>
            {rows.map((row, index) => {
              const done = saved.has(row.id);
              const issue = done ? '' : issues[index];
              return (
                <li className={`adm-card ${styles.row}`} key={row.id} data-testid="bulk-row">
                  <div className="adm-row is-between">
                    <strong>{row.folder || '맨 위 폴더'}</strong>
                    <span className="adm-note">{row.cuts}컷 · {describeShrink(row.originals, row.copies)}</span>
                  </div>
                  {done ? (
                    <div className="adm-row">
                      <span className="adm-pill is-public">{row.number}화 저장 완료</span>
                      <span>{row.title}</span>
                    </div>
                  ) : (
                    <div className={styles.fields}>
                      <label className="adm-field">화 번호
                        <input type="text" inputMode="numeric" value={row.number} maxLength={6}
                          aria-invalid={!!issue} aria-describedby={issue ? row.id : undefined} disabled={busy}
                          onChange={e => update(row.id, { number: e.target.value })} />
                      </label>
                      <label className="adm-field">제목
                        <input type="text" placeholder="선택 사항" value={row.title} maxLength={200} disabled={busy}
                          onChange={e => update(row.id, { title: e.target.value })} />
                      </label>
                    </div>
                  )}
                  {issue && <p id={row.id} className="adm-error" aria-live="polite">{issue}</p>}
                  {row.warning && <p className="adm-error">{row.warning}</p>}
                </li>
              );
            })}
          </ol>
          {!known.hasCover && !complete && (
            <p className="adm-note">첫 화의 첫 컷으로 작품 표지를 만들어요. 준비 중인 화로 만든 표지도 작품을 공개하면 독자에게 보여요. 필요하면 작품 관리에서 먼저 바꿔 주세요.</p>
          )}
          {!complete && (
            <label className={`adm-field ${styles.status}`}>남은 {remaining.length}화의 공개 상태
              <select data-testid="bulk-status" value={status} disabled={busy}
                onChange={e => setStatus(e.target.value === 'public' ? 'public' : 'draft')}>
                <option value="draft">준비 중</option>
                <option value="public">공개</option>
              </select>
            </label>
          )}
        </>
      )}
      <div className="adm-stack" aria-live="polite">
        {info && <p className="adm-result">{info}</p>}
        {error && !complete && (
          <div>
            <p className="adm-error" data-testid="bulk-error">{error}</p>
            {rows.length > 0 && <p className="adm-note">저장한 화는 건너뛰고 이어서 올릴 수 있어요. 남은 파일은 작업 후 관리 홈에서 정리해 주세요.</p>}
          </div>
        )}
        {complete && <p className="adm-result" data-testid="bulk-complete">총 {rows.length}화를 저장했어요.</p>}
      </div>
      {busy ? (
        <button className="adm-btn" onClick={() => controller.current?.abort()}>멈추기</button>
      ) : complete ? (
        <Link href={returnPath} className="adm-btn is-primary">화 목록 확인하기</Link>
      ) : rows.length > 0 && (
        <button className="adm-btn is-primary" disabled={invalid || disconnected} data-testid="bulk-submit" onClick={submit}>
          {error ? '이어서 올리기' : `${remaining.length}화 올리기`}
        </button>
      )}
    </>
  );
}
