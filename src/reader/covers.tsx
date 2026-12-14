import { imageUrl } from '@/lib/data';
import type { LibraryWork } from '@/core/manifest';

export function Cover({ work, priority = false }: { work: LibraryWork; priority?: boolean }) {
  if (!work.cover) {
    return (
      <span className="cv paper-cover" aria-hidden="true">
        <span>{Array.from(work.title)[0]}</span>
      </span>
    );
  }
  const { key, w, h } = work.cover;
  return (
    <picture className="cv">
      <img src={imageUrl(key)} width={w} height={h} alt={work.title + ' 표지'}
        loading={priority ? 'eager' : 'lazy'} decoding="async" />
    </picture>
  );
}
