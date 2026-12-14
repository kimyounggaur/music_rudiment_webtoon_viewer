'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { setBg } from '@/core/progress';
import { MAX_CUT_WIDTH, scrollForFill, TOP_SPACER, type AutoSpeed, type CutSize } from '@/core/reader';
import { updateProgress, useProgress } from '@/lib/use-progress';
import { useReading } from './use-reading';
import { AutoButton, AwakeButton } from './reading-tools';

type Props = {
  progressKey: string;
  slug: string;
  workTitle: string;
  no: number;
  title: string;
  cuts: Array<CutSize & { src: string }>;
  prev: number | null;
  next: number | null;
};

function seek(percent: number) {
  const { scrollHeight, clientHeight } = document.documentElement;
  const top = scrollForFill(percent / 100, scrollHeight, clientHeight);
  window.scrollTo({ top, behavior: 'instant' });
}

export function Viewer({ progressKey, slug, workTitle, no, title, cuts, prev, next }: Props) {
  const list = `/w/${slug}`;
  const router = useRouter();
  const { rootRef, showBars, toggleBars } = useReading(progressKey, cuts);
  const { bg, keepAwake } = useProgress();
  const [speed, setSpeed] = useState<AutoSpeed>('normal');

  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !(event.target instanceof HTMLSelectElement)) router.replace(list);
    };
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [list, router]);

  return (
    <main id="viewer" ref={rootRef} data-bg={bg} data-bars="on"
      aria-label={`${workTitle} · ${no}화${title && ' · ' + title}`}>
      <header className="vbar vbar-top" onFocus={showBars}>
        <div className="vrow">
          <Link id="vBack" className="vbtn" href={list} replace aria-label="화 목록으로" prefetch={false}>
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20">
              <path d="M12 4l-6 6 6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </Link>
          <h1 className="vtitle" title={`${workTitle} · ${no}화 ${title}`}>
            <b id="vNo">{no}화</b><span id="vTitle">{title}</span>
          </h1>
          <span className="vcount" id="vCount">1 / {cuts.length} 컷</span>
          <AutoButton speed={speed} />
          <AwakeButton enabled={keepAwake} />
          <button id="vBg" type="button" className="vbtn" aria-label="배경색 바꾸기"
            title="배경색 바꾸기" aria-pressed={bg === 'white'}
            onClick={() => updateProgress(s => setBg(s, s.bg === 'black' ? 'white' : 'black'))}>배경</button>
        </div>
      </header>
      <div aria-hidden="true" style={{ height: TOP_SPACER }} />
      <div id="vCuts" style={{ maxWidth: MAX_CUT_WIDTH }} onClick={toggleBars}>
        {cuts.map(({ src, w, h }, i) => (
          <picture className="cut" key={src} style={{ aspectRatio: `${w}/${h}` }}>
            <img width={w} height={h} src={src} alt={`${no}화 ${i + 1}번째 컷`} decoding="async"
              loading={i ? 'lazy' : 'eager'} fetchPriority={i ? 'auto' : 'high'} />
          </picture>
        ))}
      </div>
      <section className="vend" aria-labelledby="vEndK">
        <h2 id="vEndK">{no}화 끝{!next && ' · 지금은 여기까지가 마지막 화예요'}</h2>
        {next && <Link id="vEndNext" href={`${list}/${next}`} scroll={false} prefetch={false}
          replace>다음 화 보기</Link>}
        <Link id="vEndList" href={list} prefetch={false} replace>화 목록으로</Link>
      </section>
      <footer className="vbar vbar-bottom" onFocus={showBars}>
        <input type="range" id="vProgress" className="vprog" role="slider" aria-label="읽는 위치"
          min={0} max={100} step={1} defaultValue={0} aria-valuenow={0}
          onInput={event => seek(event.currentTarget.valueAsNumber)} />
        <nav className="vrow vnav" aria-label="화 이동">
          {prev ? <Link className="vbtn" id="vPrev" href={`${list}/${prev}`} prefetch={false}
            scroll={false} replace>‹ 이전 화</Link>
            : <button className="vbtn" id="vPrev" disabled>‹ 이전 화</button>}
          <Link className="vbtn" id="vList" href={list} replace prefetch={false}>목록</Link>
          <label className="speed-control">
            <span>속도</span>
            <select id="vSpeed" value={speed} aria-label="자동 읽기 속도" title="자동 읽기 속도"
              onChange={event => setSpeed(event.currentTarget.value as AutoSpeed)}>
              <option value="slow">천천히</option>
              <option value="normal">보통</option>
              <option value="fast">빠르게</option>
            </select>
          </label>
          {next ? <Link className="vbtn" id="vNext" href={`${list}/${next}`} prefetch={false}
            scroll={false} replace>다음 화 ›</Link>
            : <button className="vbtn" id="vNext" disabled>다음 화 ›</button>}
        </nav>
      </footer>
    </main>
  );
}
