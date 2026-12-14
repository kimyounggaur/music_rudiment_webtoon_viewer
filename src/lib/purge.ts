import { updateTag, revalidateTag } from 'next/cache';

type Selection = { library?: boolean; workIds?: readonly string[] };
function tags({ library, workIds = [] }: Selection) {
  return [...(library ? ['library'] : []), ...new Set(workIds.map(id => 'work-' + id))];
}
export function purgeReaderCaches(selection: Selection) {
  for (const tag of tags(selection)) updateTag(tag);
}
export function revalidateReaderCaches(selection: Selection) {
  for (const tag of tags(selection)) revalidateTag(tag, 'max');
}
