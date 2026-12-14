// 독자의 기기에 두는 읽은 기록 (5-3, P-10)과 "이어 볼 화" 고르기 (V-09, V-12).
// 브라우저 저장 공간(localStorage)을 읽고 쓰는 일은 화면 코드가 하고, 여기서는 글 ↔ 값 변환과 계산만 한다.
import { scrollTopFor, type Anchor, type Layout } from './reader';

export const STORAGE_KEY = 'toonseorap-v1';
export const MAX_ENTRIES = 200; // 5-3: 200개를 넘으면 오래된 것부터 지운다(제안값)

export type EpProgress = { cut: number; ratio: number; pct: number; done: boolean; at: string };
export type ProgressStore = {
  prog: Record<string, EpProgress>; // 키는 "작품ID/화ID"
  last: string | null;
  bg: 'black' | 'white';
  sort: 'new' | 'old';
  keepAwake: boolean;
};
export type EpState = 'new' | 'reading' | 'done';
export type EpRef = { id: string; no: number };

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

export const defaultStore = (): ProgressStore => ({ prog: {}, last: null, bg: 'black', sort: 'new', keepAwake: false });
export const epKey = (workId: string, epId: string): string => `${workId}/${epId}`;

function parseEntry(v: unknown): EpProgress | null {
  if (typeof v !== 'object' || v === null) return null;
  const o = v as Record<string, unknown>;
  if (typeof o.cut !== 'number' || !Number.isFinite(o.cut) || o.cut < 0) return null;
  if (typeof o.ratio !== 'number' || !Number.isFinite(o.ratio)) return null;
  const pct = typeof o.pct === 'number' && Number.isFinite(o.pct) ? o.pct : 0;
  return {
    cut: Math.floor(o.cut),
    ratio: clamp(o.ratio, 0, 1),
    pct: clamp(Math.round(pct), 0, 100),
    done: o.done === true,
    at: typeof o.at === 'string' ? o.at : '',
  };
}

/** 저장된 글을 값으로. 비었거나 망가졌으면 기본값을 돌려준다. 오류를 내지 않는다(5-3). */
export function parseStore(raw: string | null | undefined): ProgressStore {
  const base = defaultStore();
  if (!raw) return base;
  let v: unknown;
  try {
    v = JSON.parse(raw);
  } catch {
    return base;
  }
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return base;
  const o = v as Record<string, unknown>;
  if (typeof o.prog === 'object' && o.prog !== null && !Array.isArray(o.prog)) {
    for (const [k, e] of Object.entries(o.prog as Record<string, unknown>)) {
      const p = parseEntry(e);
      if (p) base.prog[k] = p;
    }
  }
  if (typeof o.last === 'string' && o.last in base.prog) base.last = o.last;
  if (o.bg === 'white') base.bg = 'white';
  if (o.sort === 'old') base.sort = 'old';
  base.keepAwake = o.keepAwake === true;
  return base;
}

export const serializeStore = (s: ProgressStore): string => JSON.stringify(s);

export function epState(s: ProgressStore, key: string): EpState {
  const p = s.prog[key];
  return !p ? 'new' : p.done ? 'done' : 'reading';
}

/** 200개를 넘으면 오래된 것(at이 앞선 것)부터 지운다. keep은 지우지 않는다. */
export function pruneStore(s: ProgressStore, max: number = MAX_ENTRIES, keep?: string): ProgressStore {
  const keys = Object.keys(s.prog);
  if (keys.length <= max) return s;
  const protectedKeys = new Set([keep, s.last].filter((x): x is string => typeof x === 'string'));
  const order = keys
    .filter((k) => !protectedKeys.has(k))
    .sort((a, b) => {
      const x = s.prog[a]?.at ?? '';
      const y = s.prog[b]?.at ?? '';
      return x < y ? -1 : x > y ? 1 : a < b ? -1 : 1;
    });
  const drop = new Set(order.slice(0, keys.length - max));
  const prog: Record<string, EpProgress> = {};
  for (const k of keys) if (!drop.has(k)) prog[k] = s.prog[k] as EpProgress;
  return { ...s, prog };
}

/** 뷰어를 열었다: 기록이 없으면 0%로 시작하고(읽는 중이 된다), 마지막으로 연 화가 된다. */
export function openEpisode(s: ProgressStore, key: string, nowIso: string): ProgressStore {
  const prev = s.prog[key];
  const entry: EpProgress = prev ? { ...prev, at: nowIso } : { cut: 0, ratio: 0, pct: 0, done: false, at: nowIso };
  return pruneStore({ ...s, prog: { ...s.prog, [key]: entry }, last: key }, MAX_ENTRIES, key);
}

/** V-08, V-10, V-11: 읽는 자리를 기록한다. %는 올라가기만 하고, 읽음은 한번 되면 그대로다. */
export function recordPosition(
  s: ProgressStore,
  key: string,
  pos: { cut: number; ratio: number; pct: number; done: boolean },
  nowIso: string,
): ProgressStore {
  const prev = s.prog[key];
  const entry: EpProgress = {
    cut: Math.max(0, Math.floor(pos.cut)),
    ratio: clamp(pos.ratio, 0, 1),
    pct: Math.max(prev?.pct ?? 0, clamp(Math.round(pos.pct), 0, 100)),
    done: (prev?.done ?? false) || pos.done,
    at: nowIso,
  };
  return pruneStore({ ...s, prog: { ...s.prog, [key]: entry }, last: key }, MAX_ENTRIES, key);
}

/** "읽은 기록 지우기": 읽은 자리와 마지막으로 연 화만 지우고 배경·정렬 설정은 둔다 */
export const clearProgress = (s: ProgressStore): ProgressStore => ({ ...s, prog: {}, last: null });
export const setBg = (s: ProgressStore, bg: 'black' | 'white'): ProgressStore => ({ ...s, bg });
export const setSort = (s: ProgressStore, sort: 'new' | 'old'): ProgressStore => ({ ...s, sort });

/** V-09: 읽는 중인 화는 그 자리에서, 읽은 화·처음 여는 화는 맨 위(0)에서 시작한다 */
export function startScrollTop(s: ProgressStore, key: string, layout: Layout): number {
  const p = s.prog[key];
  // 띠 앞의 빈 공간과 첫 컷 시작점은 같은 앵커다. 다시 열 때 첫 컷이 가려지지 않게 한다.
  if (!p || p.done || (p.cut === 0 && p.ratio === 0)) return 0;
  const anchor: Anchor = { cut: p.cut, ratio: p.ratio };
  return scrollTopFor(anchor, layout);
}

export const percentLabel = (s: ProgressStore, key: string): string => {
  const st = epState(s, key);
  return st === 'reading' ? `읽는 중 ${s.prog[key]?.pct ?? 0}%` : st === 'done' ? '읽음' : '';
};

// ---------------------------------------------------------------- 이어 볼 화 (V-12)

export type ResumeChoice =
  | { kind: 'resume'; epId: string; no: number } // "이어 보기 · n화"
  | { kind: 'restart'; epId: string; no: number } // 모두 읽었다: "n화부터 다시 보기"
  | { kind: 'first'; epId: string; no: number }; // 기록이 없다: "첫 화 보기"

/**
 * V-12: 한 작품에서 이어 볼 화. eps는 공개된 화.
 * ① 마지막으로 연 화가 읽는 중이면 그 화 ② 읽는 중인 화 가운데 가장 앞 번호
 * ③ 읽은 화가 있으면 아직 안 읽은 가장 앞 번호(없으면 모두 읽은 것) ④ 기록이 없으면 첫 화
 */
export function pickResume(s: ProgressStore, workId: string, eps: readonly EpRef[]): ResumeChoice | null {
  const sorted = [...eps].sort((a, b) => a.no - b.no);
  const first = sorted[0];
  if (!first) return null;
  const key = (e: EpRef): string => epKey(workId, e.id);
  const mk = (kind: ResumeChoice['kind'], e: EpRef): ResumeChoice => ({ kind, epId: e.id, no: e.no });

  if (s.last) {
    const lastEp = sorted.find((e) => key(e) === s.last);
    if (lastEp && epState(s, key(lastEp)) === 'reading') return mk('resume', lastEp);
  }
  const reading = sorted.find((e) => epState(s, key(e)) === 'reading');
  if (reading) return mk('resume', reading);
  if (sorted.some((e) => epState(s, key(e)) === 'done')) {
    const fresh = sorted.find((e) => epState(s, key(e)) === 'new');
    return fresh ? mk('resume', fresh) : mk('restart', first);
  }
  return mk('first', first);
}

export function resumeLabel(c: ResumeChoice): string {
  if (c.kind === 'resume') return `이어 보기 · ${c.no}화`;
  if (c.kind === 'restart') return `${c.no}화부터 다시 보기`;
  return '첫 화 보기';
}

export type LibraryResume = { workId: string; epId: string; no: number; state: 'reading' | 'next' };

/**
 * S-1 서재의 이어 보기 카드. 마지막으로 읽은 작품을 기준으로 한다.
 * 그 작품에서 이어 볼 화가 있으면(읽는 중이거나, 읽은 다음의 안 읽은 화) 카드를 보이고, 아니면 null.
 */
export function pickLibraryResume(
  s: ProgressStore,
  works: readonly { workId: string; eps: readonly EpRef[] }[],
): LibraryResume | null {
  if (!s.last) return null;
  const work = works.find((w) => s.last?.startsWith(`${w.workId}/`));
  if (!work) return null;
  const c = pickResume(s, work.workId, work.eps);
  if (!c || c.kind !== 'resume') return null;
  const st = epState(s, epKey(work.workId, c.epId));
  return { workId: work.workId, epId: c.epId, no: c.no, state: st === 'reading' ? 'reading' : 'next' };
}
