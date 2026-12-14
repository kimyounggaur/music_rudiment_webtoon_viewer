import Link from 'next/link';
import type { LibraryWork, Status } from '@/core/manifest';
import { imageUrl } from '@/lib/data';

export function WorkCover({ work, big = false }: { work: LibraryWork; big?: boolean }) {
  const style = 'adm-cover' + (big ? ' is-big' : '');
  return work.cover
    ? <picture><img className={style} alt="" src={imageUrl(work.cover.key)} width={work.cover.w} height={work.cover.h} /></picture>
    : <span className={style} aria-hidden>{Array.from(work.title)[0]}</span>;
}

export function Badge({ status }: { status: Status }) {
  return status === 'public'
    ? <span className="adm-pill is-public">공개</span>
    : <span className="adm-pill">준비 중</span>;
}

export function AdminBack() {
  return <Link className="adm-back" href="/admin">‹ 관리 홈</Link>;
}
