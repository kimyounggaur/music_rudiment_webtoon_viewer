'use server';

import { isAdmin } from '@/lib/session';
import { getSetupStatus, getStorage } from '@/server/storage';
import { listSelfTestChecks, runSelfTestCheck, type SelfTestResult } from '@/server/storage-selftest';

const denied = '로그인이 만료됐어요. 다시 로그인해 주세요.';

// 원시 SDK 오류나 파일 주소를 브라우저에 전달하지 않는다.
const hints: Record<string, string> = {
  'text-roundtrip': '저장한 글을 같은 내용으로 읽어 오지 못했어요. 읽기·쓰기 권한과 공개 주소를 확인해 주세요.',
  'missing-is-null': '없는 파일을 빈 값으로 확인하지 못했어요. 저장소 접근 설정을 확인해 주세요.',
  'no-overwrite': '같은 이름의 파일을 덮어쓰지 못하도록 막는 동작을 확인하지 못했어요.',
  'list-sorted': '검색한 경로나 정렬 순서가 맞지 않아요. 파일 목록을 읽을 권한을 확인해 주세요.',
  'delete': '지운 뒤 남아 있는 파일이 예상과 달라요. 삭제 권한을 확인해 주세요.',
  'many-files': '여러 파일을 저장하고 모두 찾는 데 실패했어요. 저장 용량과 목록 읽기 권한을 확인해 주세요.',
  'image-url': '이미지 주소에 경로가 잘못 붙었어요. IMAGE_BASE_URL 설정을 확인해 주세요.',
  'save-then-read': '새 판을 저장하고 바로 다시 읽는 과정에서 오류가 났어요.',
  'stale-blocked': '다른 창에서 저장한 뒤 예전 판의 수정을 막는 동작을 확인하지 못했어요.',
  'keep-five': '여러 판을 저장하고 최근 다섯 판만 남기는 동작을 확인하지 못했어요.',
};

export async function checkStorageAction(id: string): Promise<{ result: SelfTestResult } | { error: string }> {
  if (!(await isAdmin())) return { error: denied };
  if (!listSelfTestChecks().some(check => check.id === id)) return { error: '알 수 없는 점검 항목이에요.' };
  if (getSetupStatus().kind === 'none') return { error: '저장소가 연결되지 않았어요.' };
  const result = await runSelfTestCheck(getStorage(), id);
  if (!result.ok) {
    const cleanup = result.detail?.includes('정리하지 못한 점검 파일') ? ' 점검용 파일이 남았을 수 있어요.' : '';
    result.detail = (hints[id] ?? '저장소 연결을 확인해 주세요.') + cleanup;
  }
  return { result };
}

// 페이지를 미리 불러오거나 새로고침해도 파일을 쓰지 않도록 점검 시작 때만 실행한다.
export async function probeStorageAction() {
  if (!(await isAdmin())) return 'denied';
  if (getSetupStatus().kind !== 'blob') return 'unavailable';
  const storage = getStorage();
  if (!('probeBaseUrl' in storage) || typeof storage.probeBaseUrl !== 'function') return 'unavailable';
  try {
    const actual = new URL(await storage.probeBaseUrl()).href;
    const configured = new URL(storage.imageUrl('')).href;
    return actual === configured ? 'match' : 'different';
  } catch {
    return 'unavailable';
  }
}
