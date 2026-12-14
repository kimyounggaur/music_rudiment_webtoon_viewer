// 목록 파일의 "판" 이름과 고르기 (P-09, 5-2).
// 목록은 덮어쓰지 않고 고칠 때마다 새 판을 쌓는다. 판 이름은 만든 시각(UTC)과 무작위 4글자이고,
// 이름 순으로 놓으면 가장 뒤가 최신 판이다. 예: 20261214T184512Z-p0q1

export const REV_KEEP = 5; // P-09: 최근 5판을 남긴다
const REV_RE = /^\d{8}T\d{6}Z-[a-z0-9]{4}$/;

export const isRevName = (s: string): boolean => REV_RE.test(s);

const p2 = (n: number): string => String(n).padStart(2, '0');

/** 20261214T184512Z (UTC, 초까지) */
export function formatRevTime(d: Date): string {
  return (
    String(d.getUTCFullYear()).padStart(4, '0') +
    p2(d.getUTCMonth() + 1) +
    p2(d.getUTCDate()) +
    'T' +
    p2(d.getUTCHours()) +
    p2(d.getUTCMinutes()) +
    p2(d.getUTCSeconds()) +
    'Z'
  );
}

/**
 * 새 판 이름. 지금 가장 뒤에 있는 판(latest)보다 반드시 뒤에 오게 한다.
 * 같은 초에 두 번 저장해도, 시계가 조금 뒤처져도 "최신 판 = 이름이 가장 뒤"라는 약속이 깨지지 않는다.
 */
export function nextRevName(now: Date, suffix: string, latest?: string | null): string {
  if (!/^[a-z0-9]{4}$/.test(suffix)) throw new Error('판 이름의 끝 글자는 영문 소문자·숫자 4글자여야 해요');
  let t = now.getTime();
  let name = `${formatRevTime(new Date(t))}-${suffix}`;
  while (latest && name <= latest) {
    t += 1000;
    name = `${formatRevTime(new Date(t))}-${suffix}`;
  }
  return name;
}

/** "data/비밀/library/20261214T184512Z-p0q1.json" → "20261214T184512Z-p0q1". 판 이름이 아니면 null */
export function revFromKey(key: string): string | null {
  const m = /([^/]+)\.json$/.exec(key);
  const name = m?.[1];
  return name !== undefined && isRevName(name) ? name : null;
}

/** 경로 목록에서 가장 뒤의 판 이름. 판이 하나도 없으면 null */
export function latestRev(keys: readonly string[]): string | null {
  let best: string | null = null;
  for (const k of keys) {
    const r = revFromKey(k);
    if (r !== null && (best === null || r > best)) best = r;
  }
  return best;
}

/** 오래된 판 가운데 지울 것. 최근 keep판은 남긴다. 판 이름이 아닌 것은 건드리지 않는다. */
export function revsToDelete(keys: readonly string[], keep: number = REV_KEEP): string[] {
  const withRev = keys
    .map((k) => ({ k, r: revFromKey(k) }))
    .filter((x): x is { k: string; r: string } => x.r !== null)
    .sort((a, b) => (a.r < b.r ? -1 : a.r > b.r ? 1 : 0));
  return withRev.slice(0, Math.max(0, withRev.length - keep)).map((x) => x.k);
}

export class StaleRevError extends Error {
  constructor() {
    super('다른 창에서 먼저 저장했어요. 새로 불러온 뒤 다시 고쳐 주세요.');
    this.name = 'StaleRevError';
  }
}

/**
 * 저장하기 전의 확인: "내가 고치기 시작한 판(baseRev)이 지금도 최신 판인가".
 * baseRev가 null이면 "목록이 아직 없는 것을 보고 시작했다"는 뜻이다.
 */
export function assertNotStale(baseRev: string | null, latest: string | null): void {
  if (baseRev !== latest) throw new StaleRevError();
}
