import { COPY_RULES, COVER_RULES, THUMB_RULES } from '@/core/copy-plan';
import { isEpisodeId, isWorkId, parseEpisodeNo } from '@/core/ids';
import { episodeImagePrefix, isAllowedUploadPath, workImagePrefix } from '@/core/keys';
import {
  addEpisode, episodeKeys, ManifestError, NotFoundError, removeEpisode, removedKeys,
  updateEpisode, updateWork, type Episode, type ImageRef, type Status,
} from '@/core/manifest';
import { assertNotStale, isRevName } from '@/core/rev';
import { GRANT_MAX_BYTES, MAX_CUTS_PER_EPISODE } from '@/core/upload-rules';
import { loadLibrary, loadWork, updateLibrary, updateWorkManifest } from './manifest-io';
import type { Storage } from './storage-types';

export type EpisodeTarget = { workId: string; episodeId: string; expectedRev: string | null };
export type EpisodeInput = EpisodeTarget & {
  no: number;
  title: string;
  status: Status;
  cuts: ImageRef[];
  thumb: ImageRef;
  cover?: ImageRef | null;
};
export type EpisodeChange =
  | { mode: 'add' | 'update'; input: EpisodeInput }
  | { mode: 'delete'; input: EpisodeTarget };

function checkTarget(input: EpisodeTarget) {
  if (!input || typeof input.workId !== 'string' || !isWorkId(input.workId)
    || typeof input.episodeId !== 'string' || !isEpisodeId(input.episodeId)) {
    throw new ManifestError('작품이나 화의 주소가 올바르지 않아요');
  }
  const rev = input.expectedRev;
  if (rev !== null && (typeof rev !== 'string' || (rev !== '' && !isRevName(rev)))) {
    throw new ManifestError('어느 판을 고칠지 확인할 수 없어요. 새로 불러와 주세요.');
  }
}

// 브라우저의 원래 파일명, 미리 보기 URL 등은 목록에 넣지 않는다.
function cleanRef(ref: ImageRef, role: 'cut' | 'thumb' | 'cover', prefix: string): ImageRef {
  if (!ref || typeof ref.key !== 'string' || !isAllowedUploadPath(ref.key)
      || !ref.key.startsWith(prefix)) {
    throw new ManifestError('이 작품과 화에 속하는 이미지로 다시 올려 주세요');
  }
  const { key, w, h, bytes } = ref;
  const name = key.slice(prefix.length);
  if (![w, h, bytes].every((x) => Number.isSafeInteger(x) && x > 0) || bytes > GRANT_MAX_BYTES) {
    throw new ManifestError('이미지의 가로·세로와 용량을 확인해 주세요');
  }
  if (role === 'cut' && (!/^\d{2,3}-/.test(name)
    || w > COPY_RULES.maxWidth || h > COPY_RULES.maxPieceHeight)) {
    throw new ManifestError('컷의 이름이나 사본 크기가 맞지 않아요');
  }
  if (role === 'thumb' && (!name.startsWith('thumb-') || w !== THUMB_RULES.size || h !== THUMB_RULES.size)) {
    throw new ManifestError('썸네일은 240×240 JPEG로 올려 주세요');
  }
  if (role === 'cover' && (!name.startsWith('cover-') || w !== COVER_RULES.w || h !== COVER_RULES.h)) {
    throw new ManifestError('표지는 480×640 JPEG로 올려 주세요');
  }
  return { key, w, h, bytes };
}

function cleanEpisode(input: EpisodeInput) {
  const { no, title, status, workId, episodeId } = input;
  if (!Number.isSafeInteger(no) || parseEpisodeNo(String(no)) !== no) {
    throw new ManifestError('화 번호는 1~999999 사이의 정수로 적어 주세요');
  }
  if (typeof title !== 'string' || title.length > 200) throw new ManifestError('화 제목은 200자까지 적을 수 있어요');
  if (status !== 'public' && status !== 'draft') throw new ManifestError('공개 상태를 선택해 주세요');
  if (!Array.isArray(input.cuts) || !input.cuts.length || input.cuts.length > MAX_CUTS_PER_EPISODE) {
    throw new ManifestError(`한 화에 컷을 1~${MAX_CUTS_PER_EPISODE}장 넣어 주세요`);
  }
  const prefix = episodeImagePrefix(workId, episodeId);
  const cuts = Array.from(input.cuts, (ref) => cleanRef(ref, 'cut', prefix));
  const thumb = cleanRef(input.thumb, 'thumb', prefix);
  if (new Set(cuts.map((cut) => cut.key)).size !== cuts.length) {
    throw new ManifestError('같은 컷 파일이 여러 번 들어 있어요');
  }
  return { no, title: title.trim(), status, cuts, thumb };
}

/** 잘못된 옛 목록에 다른 화의 경로가 섞여 있어도 그 파일은 지우지 않는다. */
export function obsoleteFiles(workId: string, before: Episode, after?: Episode): string[] {
  const prefix = episodeImagePrefix(workId, before.id);
  const candidates = after ? removedKeys(before, after) : episodeKeys(before);
  return [...new Set(candidates.filter((key) => isAllowedUploadPath(key) && key.startsWith(prefix)))];
}

/**
 * U-07, U-10. 검증 → 작품 목록 한 판 확정 → 표지 보완 → 독자 화면 갱신 → 옛 이미지 정리.
 * 목록이 확정된 뒤의 부수 작업 오류는 성공 결과에 경고로 돌려 중복 등록을 막는다.
 */
export async function publishEpisode(
  storage: Storage,
  secret: string,
  change: EpisodeChange,
  invalidate: (workId: string) => void,
) {
  checkTarget(change.input);
  const { workId, episodeId, expectedRev } = change.input;
  const data = change.mode === 'delete' ? null : cleanEpisode(change.input);
  const cover = change.mode === 'add' && change.input.cover != null
    ? cleanRef(change.input.cover, 'cover', workImagePrefix(workId))
    : null;
  const { value: library, rev: libraryRev } = await loadLibrary(storage, secret);
  const work = library.works.find((w) => w.id === workId);
  if (!work) throw new NotFoundError('작품');
  let hasCover = !!work.cover;

  const prefix = episodeImagePrefix(workId, episodeId);
  if (data) {
    const available = new Set(await storage.listKeys(prefix));
    if (![data.thumb, ...data.cuts].every(({ key }) => available.has(key))) {
      // 다른 창에서 컷을 바꾼 경우에는 재전송 대신 새 판을 불러오도록 한다.
      assertNotStale(expectedRev || null, (await loadWork(storage, secret, workId)).rev);
      throw new ManifestError('아직 올라오지 않은 이미지가 있어요. 다시 시도해 주세요.');
    }
    if (cover && !hasCover && !(await storage.listKeys(cover.key)).includes(cover.key)) {
      throw new ManifestError('표지를 찾지 못했어요. 다시 올려 주세요.');
    }
  }

  let obsolete: string[] = [];
  const { rev } = await updateWorkManifest(storage, secret, workId, (current) => {
    const now = new Date().toISOString();
    if (change.mode === 'add' && data) return addEpisode(current, { id: episodeId, ...data }, now);
    const before = current.episodes.find((e) => e.id === episodeId);
    if (!before) throw new NotFoundError('화');
    if (!data) {
      obsolete = obsoleteFiles(workId, before);
      return removeEpisode(current, episodeId).work;
    }
    const next = updateEpisode(current, episodeId, data, now);
    const after = next.episodes.find((e) => e.id === episodeId);
    if (!after) throw new NotFoundError('화');
    obsolete = obsoleteFiles(workId, before, after);
    return next;
  }, expectedRev || null);

  const warnings: string[] = [];
  if (cover && !hasCover) {
    try {
      await updateLibrary(storage, secret, (lib) => updateWork(lib, workId, { cover }), libraryRev);
      hasCover = true;
    } catch {
      warnings.push('화는 저장했지만 자동 표지를 넣지 못했어요. 작품 관리에서 표지를 확인해 주세요.');
    }
  }
  try {
    invalidate(workId);
  } catch {
    warnings.push('목록은 바뀌었어요. 관리 홈에서 독자 화면을 새로고침해 주세요.');
  }
  if (obsolete.length) {
    try {
      await storage.deleteKeys(obsolete);
    } catch {
      let count = obsolete.length;
      try {
        const remaining = new Set(await storage.listKeys(prefix));
        count = obsolete.filter((key) => remaining.has(key)).length;
      } catch {
        warnings.push(`파일 ${count}개의 삭제 여부를 확인하지 못했어요. 관리 홈에서 남은 파일을 찾아 주세요.`);
        count = 0;
      }
      if (count) {
        const done = change.mode === 'delete' ? '화는 지워졌고' : '화는 저장됐고';
        warnings.push(`${done} 파일 ${count}개는 못 지웠어요. 관리 홈에서 남은 파일을 찾아 주세요.`);
      }
    }
  }
  return { ok: true as const, rev, hasCover, warning: warnings.join(' ') || undefined };
}
