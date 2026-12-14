import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { planCover, planThumb, type Focus } from '@/core/copy-plan';
import type { ImageRef } from '@/core/manifest';
import { checkOriginal, makeSmall, uploadCover, type Copy, type Driver, type SmallKind } from './pipeline';
import './upload.css';

type FileButtonProps = {
  children: ReactNode;
  testId: string;
  disabled?: boolean;
  multiple?: boolean;
  primary?: boolean;
  onPick: (files: File[]) => void;
};

const subscribe = () => () => {};
const clientReady = () => true;
const serverReady = () => false;

export function FileButton({ children, testId, disabled, multiple, primary, onPick }: FileButtonProps) {
  // 자바스크립트가 준비되기 전 파일을 고르면 원고 선택이 사라지므로 잠시 입력을 막는다.
  const ready = useSyncExternalStore(subscribe, clientReady, serverReady);
  return (
    <label className={'adm-btn up-pick' + (primary ? ' is-primary' : '')}>
      {children}
      <input type="file" accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
        multiple={multiple} disabled={!ready || disabled} data-testid={testId}
        onChange={event => {
          const files = Array.from(event.currentTarget.files ?? []);
          event.currentTarget.value = '';
          if (files.length) onPick(files);
        }}
      />
    </label>
  );
}

/** 현재 화면에 쓰는 동안만 브라우저 메모리에서 그림의 주소를 빌린다. */
export function Preview({ source, alt, className }: { source: string | Blob; alt: string; className?: string }) {
  const ref = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const img = ref.current;
    if (!img || typeof source === 'string') return;
    const url = URL.createObjectURL(source);
    img.src = url;
    return () => URL.revokeObjectURL(url);
  }, [source]);
  return <picture className={className}><img ref={ref} src={typeof source === 'string' ? source : undefined} alt={alt} /></picture>;
}

type Original = { file: File; w: number; h: number };
type CropPickerProps = {
  kind: SmallKind;
  onActive?: (active: boolean) => void;
  onSave: (copy: Copy) => Promise<void>;
  disabled?: boolean;
};

export function CropPicker({ kind, disabled, onSave, onActive }: CropPickerProps) {
  const [original, setOriginal] = useState<Original>();
  const [focus, setFocus] = useState<Focus>({ fx: 0.5, fy: 0 });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const isCover = kind === 'cover';
  const label = isCover ? '표지' : '썸네일';
  const plan = isCover ? planCover : planThumb;
  const crop = original && plan(original.w, original.h, focus).crop;

  async function choose([file]: File[]) {
    setError('');
    setBusy(true);
    onActive?.(true);
    try {
      await checkOriginal(file);
      const bitmap = await createImageBitmap(file);
      const { width: w, height: h } = bitmap;
      bitmap.close();
      const { crop } = plan(w, h);
      setFocus({ fx: 0.5, fy: h > crop.h ? crop.y / (h - crop.h) : 0 });
      setOriginal({ file, w, h });
    } catch (e) {
      onActive?.(!!original);
      setError(e instanceof Error && !(e instanceof DOMException) ? e.message : '그림을 열지 못했어요. 다시 골라 주세요.');
    } finally {
      setBusy(false);
    }
  }

  async function chooseArea() {
    if (!original) return;
    setBusy(true);
    setError('');
    try {
      const copy = await makeSmall(original.file, kind, focus);
      await onSave(copy);
      setOriginal(undefined);
      onActive?.(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : '그림을 저장하지 못했어요.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="up-picker">
      <FileButton testId={kind + '-pick'} disabled={busy || disabled} onPick={choose}>
        {label} 바꾸기
      </FileButton>
      {original && crop && (
        <fieldset className="up-crop" disabled={busy || disabled}>
          <legend>{label}에 들어갈 부분을 골라 주세요</legend>
          <p className="adm-note">그림 위의 틀을 끌거나 아래 막대를 움직여 보세요.</p>
          <div className="up-stage"
            style={{ width: 'min(100%, 326px, ' + (320 * original.w / original.h) + 'px)', aspectRatio: original.w + '/' + original.h }}
            onPointerDown={event => {
              if (busy || disabled) return;
              event.currentTarget.setPointerCapture(event.pointerId);
              const box = event.currentTarget.getBoundingClientRect();
              drag.current = {
                x: (event.clientX - box.left) / box.width * original.w - crop.x,
                y: (event.clientY - box.top) / box.height * original.h - crop.y,
              };
            }}
            onPointerMove={event => {
              if (!drag.current || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
              const box = event.currentTarget.getBoundingClientRect();
              const value = (x: number) => Math.max(0, Math.min(x, 1));
              setFocus({
                fx: value(((event.clientX - box.left) / box.width * original.w - drag.current.x) / (original.w - crop.w || 1)),
                fy: value(((event.clientY - box.top) / box.height * original.h - drag.current.y) / (original.h - crop.h || 1)),
              });
            }}
            onLostPointerCapture={() => { drag.current = null; }}
          >
            <Preview source={original.file} alt={label + ' 자르기 미리 보기'} />
            <div className="up-frame" style={{
              left: 100 * crop.x / original.w + '%', top: 100 * crop.y / original.h + '%',
              width: 100 * crop.w / original.w + '%', height: 100 * crop.h / original.h + '%',
            }} />
          </div>
          {(['fx', 'fy'] as const).map(axis => {
            const fixed = axis === 'fx' ? original.w === crop.w : original.h === crop.h;
            const percent = Math.round(100 * focus[axis]);
            return (
              <label key={axis} className="up-range">
                {axis === 'fx' ? '가로' : '세로'}
                <input type="range" min={0} max={100} value={percent} disabled={fixed}
                  aria-label={label + (axis === 'fx' ? ' 가로' : ' 세로')} aria-valuetext={percent + '%'}
                  onChange={e => setFocus({ ...focus, [axis]: e.currentTarget.valueAsNumber / 100 })}
                />
                <span>{fixed ? '고정' : percent + '%'}</span>
              </label>
            );
          })}
          <div className="adm-row">
            <button type="button" className="adm-btn is-primary" data-testid={kind + '-apply'} onClick={chooseArea}>
              {isCover ? '표지 저장' : '썸네일 적용'}
            </button>
            <button type="button" className="adm-btn" onClick={() => { setOriginal(undefined); setError(''); onActive?.(false); }}>취소</button>
          </div>
        </fieldset>
      )}
      {busy && <p className="adm-note" role="status">그림을 처리하고 있어요…</p>}
      {error && <p className="adm-error" role="alert">{error}</p>}
    </div>
  );
}

export function CoverPicker({ workId, driver, onSave }: {
  workId: string; driver: Driver; onSave: (cover: ImageRef) => Promise<void>;
}) {
  return <CropPicker kind="cover" disabled={driver === 'none'} onSave={async copy => onSave(await uploadCover(driver, workId, copy))} />;
}
