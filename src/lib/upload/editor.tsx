'use client';

import { useEffect, useRef, useState } from 'react';
import { newEpisodeId, newFileToken, parseEpisodeNo } from '@/core/ids';
import type { Episode, ImageRef, Status } from '@/core/manifest';
import { sortByName } from '@/core/natural-sort';
import { describeShrink, formatBytes, MAX_CUTS_PER_EPISODE, validateSelection } from '@/core/upload-rules';
import { addEpisodeAction, deleteEpisodeAction, updateEpisodeAction } from '@/lib/episode-actions';
import { CropPicker, FileButton, Preview } from './crop';
import { makeCopies, makeSmall, uploadEpisode, type Copy, type Driver, type Progress } from './pipeline';

type EditorProps = {
  workId: string;
  driver: Driver;
  expectedRev: string | null;
  needCover: boolean;
  otherNumbers: number[];
  initialNo: number;
  initial?: Episode;
  urls: string[];
  thumbUrl?: string;
};
type Cut = {
  id: string;
  data: Copy | ImageRef;
  preview: string | Blob;
  source?: { id: string; name: string; bytes: number; total: number; piece: number; count: number };
};
type EditorError = { scope: 'copy' | 'submit'; message: string };
function friendlyError(error: unknown, fallback: string) {
  return error instanceof Error && /[가-힣]/.test(error.message) ? error.message : fallback;
}
const sizeOf = (data: Copy | ImageRef) => 'blob' in data ? data.blob.size : data.bytes;
const total = (items: Cut[]) => items.reduce((sum, c) => sum + sizeOf(c.data), 0);
const tooMany = '한 화는 긴 그림을 나눈 조각을 포함해 200컷까지 가능해요.';

export function EpisodeEditor(props: EditorProps) {
  const { initial, initialNo, otherNumbers, driver, needCover, expectedRev, workId, urls, thumbUrl } = props;
  const home = '/admin/works/' + workId;
  const [cuts, setCuts] = useState<Cut[]>(() => initial?.cuts.map((data, index) => ({
    id: data.key, data, preview: urls[index],
  })) ?? []);
  const [no, setNo] = useState(String(initialNo));
  const [title, setTitle] = useState(initial?.title ?? '');
  const [status, setStatus] = useState<Status>(initial?.status ?? 'public');
  const [thumb, setThumb] = useState<Copy | ImageRef | undefined>(initial?.thumb);
  const [cover, setCover] = useState<Copy>();
  const [unchangedThumb, setUnchangedThumb] = useState(false);
  const [phase, setPhase] = useState<'idle'|'copy'|'upload'|'save'|'delete'>('idle');
  const [step, setStep] = useState('');
  const [error, setError] = useState<EditorError | null>(null);
  const [progress, setProgress] = useState<Progress>();
  const [fractions, setFractions] = useState(new Map<Copy, number>());
  const [pickingThumb, setPickingThumb] = useState(false);
  const [commitNotice, setCommitNotice] = useState('');
  const [stale, setStale] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const editingId = useRef(initial?.id);
  const uploaded = useRef(new WeakMap<Copy, ImageRef>());
  const busy = phase !== 'idle';
  const parsed = parseEpisodeNo(no);
  const noError = !parsed ? '화 번호는 1부터 999999까지의 정수로 적어 주세요.'
    : otherNumbers.includes(parsed) ? no + '화는 이미 있어요.' : '';
  const sourceFiles = new Map(cuts.flatMap(c => c.source ? [[c.source.id, c.source] as const] : []));
  const originalSize = [...sourceFiles.values()].reduce((sum, file) => sum + file.bytes, 0);
  const episodeSize = total(cuts) + (thumb ? sizeOf(thumb) : 0);

  useEffect(() => () => controller.current?.abort(), []);

  async function applyCuts(next: Cut[], replaceFirst: boolean, signal: AbortSignal) {
    if (next.length > MAX_CUTS_PER_EPISODE) throw new Error(tooMany);
    if (cuts[0]?.id !== next[0]?.id) {
      const first = next[0]?.data;
      if (!first && !initial) {
        setThumb(undefined);
        setCover(undefined);
      } else if (first && 'blob' in first && (!initial || replaceFirst)) {
        const small = await makeSmall(first.blob, 'thumb');
        const front = needCover ? await makeSmall(first.blob, 'cover') : undefined;
        signal.throwIfAborted();
        setThumb(small);
        setCover(front);
        setUnchangedThumb(false);
      } else if (initial) {
        setUnchangedThumb(true);
      }
    }
    signal.throwIfAborted();
    setCuts(next);
  }

  async function changeCuts(build: (signal: AbortSignal) => Promise<Cut[]>, replaceFirst = false) {
    const current = controller.current = new AbortController();
    setPhase('copy');
    setProgress(undefined);
    setError(null);
    setStep('미리 보기를 준비하고 있어요.');
    try {
      const next = await build(current.signal);
      current.signal.throwIfAborted();
      await applyCuts(next, replaceFirst, current.signal);
    } catch (e) {
      setError({
        scope: 'copy',
        message: current.signal.aborted ? '사본 만들기를 취소했어요.' : friendlyError(e, '사본을 만들지 못했어요.'),
      });
    } finally {
      setPhase('idle');
    }
  }

  function pick(files: File[], replace?: number) {
    const prior = replace === undefined ? sourceFiles.size : sourceFiles.size - Number(
      !!cuts[replace].source && cuts.filter(c => c.source?.id === cuts[replace].source?.id).length === 1,
    );
    const { rejected } = validateSelection(files, prior);
    if (rejected.length) {
      setError({ scope: 'copy', message: rejected.map(({ file, reason }) => file.name + ' · ' + reason).join(' / ') });
      return;
    }
    void changeCuts(async signal => {
      const additions: Cut[] = [];
      const sorted = sortByName(files, file => file.name);
      for (const [index, file] of sorted.entries()) {
        setStep('사본 만들기 · ' + (index + 1) + ' / ' + sorted.length + '장');
        const pieces = await makeCopies(file, signal);
        const id = newFileToken();
        const bytes = pieces.reduce((n, piece) => n + piece.blob.size, 0);
        pieces.forEach((data, i) => additions.push({
          id: id + '-' + i, data, preview: data.blob,
          source: { id, name: file.name, bytes: file.size, total: bytes, piece: i + 1, count: pieces.length },
        }));
        if (cuts.length + additions.length - Number(replace !== undefined) > MAX_CUTS_PER_EPISODE) {
          throw new Error(tooMany);
        }
      }
      const next = [...cuts];
      if (replace === undefined) next.push(...additions);
      else next.splice(replace, 1, ...additions);
      return next;
    }, replace === 0);
  }

  function move(index: number, offset: -1 | 0 | 1) {
    void changeCuts(async () => {
      const next = [...cuts];
      const [cut] = next.splice(index, 1);
      if (offset) next.splice(index + offset, 0, cut);
      return next;
    });
  }

  function finish(result: { ok: boolean; error?: string; warning?: string; stale?: boolean }) {
    if (!result.ok) {
      setError({ scope: 'submit', message: result.error || '저장하지 못했어요.' });
      if (result.stale) setStale(true);
    } else if (result.warning) {
      setCommitNotice(result.warning);
    } else {
      // 성공한 뒤에는 브라우저의 오래된 편집 상태로 돌아가지 않도록 새 목록으로 교체한다.
      window.location.replace(home);
    }
  }

  async function save() {
    if (busy || pickingThumb || !parsed || noError || !cuts.length || !thumb) return;
    const current = controller.current = new AbortController();
    setPhase('upload');
    setFractions(new Map());
    setProgress(undefined);
    setError(null);
    let uploadStarted = false;
    try {
      const episodeId = editingId.current ??= newEpisodeId();
      const images = await uploadEpisode({
        driver, workId, episodeId, cuts: cuts.map(c => c.data), thumb, needCover, cover,
        uploaded: uploaded.current, signal: current.signal,
        onProgress: value => { uploadStarted = true; setProgress(value); },
        onFileProgress: (copy, value) => setFractions(previous => new Map(previous).set(copy, value)),
      });
      current.signal.throwIfAborted();
      setPhase('save');
      const action = initial ? updateEpisodeAction : addEpisodeAction;
      finish(await action({ workId, episodeId, expectedRev, no: parsed, title: title.trim(), status, ...images }));
    } catch (e) {
      const base = current.signal.aborted
        ? '올리기를 취소했어요.'
        : friendlyError(e, '저장 결과를 확인하지 못했어요. 작품 관리에서 확인해 주세요.');
      const suffix = uploadStarted ? ' 목록에 없는 파일은 관리 홈에서 ‘남은 파일 찾기’로 지울 수 있어요.' : '';
      setError({ scope: 'submit', message: base + suffix });
    } finally {
      setPhase('idle');
    }
  }

  async function remove() {
    if (!initial || busy || !window.confirm(initial.no + '화와 컷 ' + initial.cuts.length + '장이 지워져요. 되돌릴 수 없어요.')) return;
    setPhase('delete');
    setError(null);
    try {
      finish(await deleteEpisodeAction({ workId, episodeId: initial.id, expectedRev }));
    } catch {
      setError({ scope: 'submit', message: '삭제 결과를 확인하지 못했어요. 작품 관리에서 확인해 주세요.' });
    } finally {
      setPhase('idle');
    }
  }

  if (commitNotice) return (
    <section className="adm-card adm-stack">
      <p role="status">{commitNotice}</p>
      <a className="adm-btn is-primary" href={home}>작품 관리로</a>
    </section>
  );

  return (
    <div className="adm-stack">
      <section className="adm-card adm-stack">
        <div className="adm-row is-between">
          <h2>컷 순서 <span className="adm-note">{cuts.length}컷</span></h2>
          {!!cuts.length && <FileButton testId="ep-files" multiple disabled={busy} onPick={pick}>＋ 더하기</FileButton>}
        </div>
        {!cuts.length && <div className="up-empty">
          <FileButton testId="ep-files" multiple primary disabled={busy} onPick={pick}>이미지 고르기</FileButton>
          <p className="adm-note">PNG · JPEG · WebP · 한 장 30MB, 한 번에 30장까지</p>
        </div>}
        <p className="adm-note">파일 이름의 숫자 순으로 놓아요. 원본은 따로 보관해 주세요. 여기서는 보기용 사본만 올려요.</p>
        {phase === 'copy' && <div className="adm-row">
          <span role="status">{step}</span>
          <button className="adm-btn" onClick={() => controller.current?.abort()}>취소</button>
        </div>}
        {error?.scope === 'copy' && <p className="adm-error" data-testid="copy-error" role="alert">{error.message}</p>}
        {!!cuts.length && <ol className="up-list">
          {cuts.map(({ id, data, source, preview }, i) => (
            <li key={id} data-testid="ep-cut">
              <span className="adm-number">{String(i + 1).padStart(2, '0')}</span>
              <Preview source={preview} className="up-photo" alt={i + 1 + '번째 컷'} />
              <div className="up-detail">
                <strong>{source?.name ?? '저장된 컷'}</strong>
                {source && <p className="up-size">{describeShrink(source.bytes, source.total)}</p>}
                {phase === 'upload' && 'blob' in data && (
                  <progress className="up-file-progress" value={fractions.get(data) ?? 0} max={1} aria-label={i + 1 + '번째 컷 전송'} />
                )}
                <p className="adm-note">{source && source.count > 1 && ('조각 ' + source.piece + '/' + source.count + ' · ')}
                  {data.w} × {data.h} · {formatBytes(sizeOf(data))}</p>
              </div>
              <div className="up-controls">
                <button className="adm-btn" disabled={busy || !i} onClick={() => move(i, -1)} aria-label={i + 1 + '번째 컷 위로'}>↑</button>
                <button className="adm-btn" disabled={busy || i === cuts.length - 1} onClick={() => move(i, 1)} aria-label={i + 1 + '번째 컷 아래로'}>↓</button>
                <FileButton testId={'replace-' + (i + 1)} disabled={busy} onPick={files => pick(files, i)}>바꾸기</FileButton>
                <button className="adm-btn" disabled={busy} onClick={() => move(i, 0)} aria-label={i + 1 + '번째 컷 빼기'}>빼기</button>
              </div>
            </li>
          ))}
        </ol>}
        {initial && unchangedThumb && <p className="adm-note">썸네일은 그대로예요. 바꾸려면 아래에서 ‘썸네일 바꾸기’를 눌러 주세요.</p>}
      </section>
      {thumb && <section className="adm-card adm-stack">
        <div className="up-summary">
          <Preview className="up-thumb" source={'blob' in thumb ? thumb.blob : thumbUrl!} alt="화 썸네일" />
          <div><h2>썸네일</h2><p className="adm-note">240 × 240 · {formatBytes(sizeOf(thumb))}</p></div>
          {cover && <><Preview className="up-cover" source={cover.blob} alt="작품 표지" />
            <div><h2>첫 표지</h2><p className="adm-note">480 × 640 · 자동 생성</p>{status === 'draft' && <p className="adm-note">이 화가 준비 중이어도 이 표지는 작품을 공개하면 보여요. 필요하면 작품 관리에서 바꿔 주세요.</p>}</div></>}
        </div>
        {initial && <CropPicker kind="thumb" onActive={setPickingThumb} disabled={busy} onSave={async copy => {
          setThumb(copy);
          setUnchangedThumb(false);
        }} />}
        <div className="adm-row is-between">
          <span className="adm-note">{originalSize > 0 && '선택한 원본 ' + formatBytes(originalSize) + ' · '}썸네일 포함</span>
          <strong data-testid="ep-bytes">{cuts.length}컷 · {formatBytes(episodeSize)}</strong>
        </div>
      </section>}
      <section className="adm-card adm-stack">
        <h2>화 정보</h2>
        <div className="adm-fields">
          <label className="adm-field">화 번호
            <input data-testid="ep-number" type="number" inputMode="numeric" min="1" max="999999" value={no}
              disabled={busy} onChange={e => setNo(e.target.value)} aria-invalid={!!noError} />
            {noError && <span className="adm-error" aria-live="polite">{noError}</span>}
          </label>
          <label className="adm-field">상태
            <select data-testid="ep-status" value={status} disabled={busy} onChange={e => setStatus(e.target.value as Status)}>
              <option value="public">공개</option><option value="draft">준비 중</option>
            </select>
          </label>
          <label className="adm-field adm-wide">제목 (선택)
            <input data-testid="ep-title" maxLength={200} placeholder="제목 없이도 저장할 수 있어요" value={title}
              disabled={busy} onChange={e => setTitle(e.target.value)} />
          </label>
        </div>
        {!cuts.length && <p className="adm-note">한 컷 이상 넣어야 저장할 수 있어요.</p>}
        {pickingThumb && <p className="adm-note">먼저 썸네일을 적용하거나 자르기를 취소해 주세요.</p>}
        {driver === 'none' && <p className="adm-error">저장소가 연결되지 않았어요.</p>}
        {error?.scope === 'submit' && <p className="adm-error" role="alert" data-testid="ep-error">{error.message}</p>}
        {stale && <button className="adm-btn" onClick={() => window.location.reload()}>최신 목록 다시 불러오기</button>}
        {phase === 'upload' && progress && (
          <div className="up-progress">
            <progress value={progress.doneBytes} max={progress.totalBytes || 1} aria-label="업로드 진행률" />
            <div className="adm-row is-between">
              <span role="status">{progress.doneFiles} / {progress.totalFiles}개 · {formatBytes(progress.doneBytes)} / {formatBytes(progress.totalBytes)}</span>
              <button className="adm-btn" onClick={() => controller.current?.abort()}>취소</button>
            </div>
          </div>
        )}
        {(phase === 'save' || phase === 'delete') && <p role="status">목록을 저장하고 있어요…</p>}
        <div className="adm-row is-between">
          <button className="adm-btn is-primary up-save" data-testid="ep-save" onClick={save}
            disabled={busy || pickingThumb || stale || !cuts.length || !!noError || driver === 'none'}>{initial ? '저장하기' : '올리기'}</button>
          {initial && <button data-testid="ep-delete" className="adm-btn is-danger" disabled={busy || stale} onClick={remove}>지우기</button>}
        </div>
      </section>
    </div>
  );
}
