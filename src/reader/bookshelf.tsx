'use client';

import Link from 'next/link';
import { sortEpisodes } from '@/core/manifest';
import {
  clearProgress, epKey, epState, percentLabel, pickLibraryResume, pickResume, resumeLabel, setSort,
  type EpRef,
} from '@/core/progress';
import { updateProgress, useProgress } from '@/lib/use-progress';

type Preview = EpRef & { thumb: string };
type ResumeWork = { workId: string; title: string; slug: string; eps: Preview[] };
type ListItem = Preview & { title: string; date: string; cutCount: number };

export function ResumeCard({ works }: { works: ResumeWork[] }) {
  const store = useProgress();
  const resume = pickLibraryResume(store, works);
  if (!resume) return null;
  const work = works.find(w => w.workId === resume.workId);
  const ep = work?.eps.find(e => e.id === resume.epId);
  if (!work || !ep) return null;
  const label = percentLabel(store, epKey(work.workId, ep.id)) || '아직 안 읽은 화';
  return (
    <Link className="resume" id="resume" href={`/w/${work.slug}/${ep.no}`} data-ep={ep.no}
      scroll={false} prefetch={false}>
      <picture><img src={ep.thumb} width={52} height={52} alt="" /></picture>
      <span>
        <span className="rk">이어 보기 · <span id="resumeText">{ep.no}화</span></span>
        <span className="rt">{work.title}</span>
        <span className="rp">{label}</span>
      </span>
      <span className="rgo">열기 ›</span>
    </Link>
  );
}

export function EpisodeList({ workId, slug, episodes }: {
  workId: string; slug: string; episodes: ListItem[];
}) {
  const store = useProgress();
  const target = pickResume(store, workId, episodes);
  const ordered = sortEpisodes(episodes, store.sort);
  return (
    <>
      {target && (
        <Link id="readBtn" className="reader-action" href={`/w/${slug}/${target.no}`}
          scroll={false} prefetch={false}>
          {resumeLabel(target)}
        </Link>
      )}
      <div className="listhead">
        <h2>전체 {episodes.length}화</h2>
        <button id="sortBtn" type="button" className="sortbtn"
          onClick={() => updateProgress(s => setSort(s, s.sort === 'new' ? 'old' : 'new'))}>
          {store.sort === 'new' ? '최신 화부터' : `${ordered[0].no}화부터`} <span aria-hidden="true">⇅</span>
        </button>
      </div>
      <ol className="eps" id="eps">
        {ordered.map(ep => {
          const key = epKey(workId, ep.id);
          return (
            <li key={ep.id} data-id={ep.no}>
              <Link className="ep" data-ep={ep.no} data-state={epState(store, key)}
                href={`/w/${slug}/${ep.no}`} scroll={false} prefetch={false}>
                <span className="no" aria-hidden="true">{String(ep.no).padStart(2, '0')}</span>
                <picture><img src={ep.thumb} width={60} height={60} alt="" loading="lazy" /></picture>
                <span>
                  <span className="et">{ep.no}화{ep.title && ` · ${ep.title}`}</span>
                  <span className="ed">{ep.date && `${ep.date} · `}컷 {ep.cutCount}장</span>
                </span>
                <span className="st">{percentLabel(store, key)}</span>
              </Link>
            </li>
          );
        })}
      </ol>
      <button type="button" className="linkbtn" id="resetBtn" aria-describedby="reset-note"
        onClick={() => updateProgress(clearProgress)}>읽은 기록 지우기</button>
      <p className="fine" id="reset-note">이 기기에 남은 모든 작품의 읽은 기록이 지워져요.</p>
    </>
  );
}
