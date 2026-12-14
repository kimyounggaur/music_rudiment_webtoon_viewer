'use server';

import { ManifestError } from '@/core/manifest';
import { StaleRevError } from '@/core/rev';
import { purgeReaderCaches } from '@/lib/purge';
import { isAdmin } from '@/lib/session';
import {
  publishEpisode, type EpisodeChange, type EpisodeInput, type EpisodeTarget,
} from '@/server/episode-publication';
import { getSetupStatus, getStorage, requireSecret } from '@/server/storage';

export type EpisodeResult =
  | { ok: true; rev: string; warning?: string; hasCover: boolean }
  | { ok: false; error: string; stale?: boolean };

const denied = { ok: false, error: '관리자 로그인이 필요해요. 다시 로그인해 주세요.' } as const;

async function save(change: EpisodeChange): Promise<EpisodeResult> {
  try {
    const setup = getSetupStatus();
    if (setup.kind === 'none' || setup.problem) {
      return { ok: false, error: setup.problem ?? '저장소가 연결되지 않았어요' };
    }
    return await publishEpisode(getStorage(), requireSecret(), change, (workId) => {
      purgeReaderCaches({ library: true, workIds: [workId] });
    });
  } catch (error) {
    if (error instanceof StaleRevError) {
      return { ok: false, error: '다른 창에서 먼저 고쳤어요. 다시 불러올게요', stale: true };
    }
    if (error instanceof ManifestError) return { ok: false, error: error.message };
    return { ok: false, error: '화 목록을 저장하지 못했어요. 저장소 연결을 확인해 주세요.' };
  }
}

export async function addEpisodeAction(input: EpisodeInput): Promise<EpisodeResult> {
  if (!(await isAdmin())) return denied;
  return save({ mode: 'add', input });
}

export async function updateEpisodeAction(input: EpisodeInput): Promise<EpisodeResult> {
  if (!(await isAdmin())) return denied;
  return save({ mode: 'update', input });
}

export async function deleteEpisodeAction(input: EpisodeTarget): Promise<EpisodeResult> {
  if (!(await isAdmin())) return denied;
  return save({ mode: 'delete', input });
}
