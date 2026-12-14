// 보기용 사본의 크기 계산 (R-01~R-05), 썸네일(U-04)과 표지(P-03)의 자르는 자리.
// 그리기 판(canvas)에 실제로 그리는 일은 브라우저 코드가 하고, 여기서는 "몇 화소로, 어디를 자를지"만 계산한다.

export const COPY_RULES = {
  maxWidth: 1080, // R-01
  maxPieceHeight: 2000, // R-04
  webpQuality: 0.8, // R-02
  jpegQuality: 0.85, // R-02 (WebP를 못 만드는 브라우저)
} as const;

export const SMALL_JPEG_QUALITY = 0.8; // 표지와 썸네일에 공통으로 쓰는 JPEG 품질
export const THUMB_RULES = { size: 240, sideRatio: 0.6, topRatio: 0.08 } as const; // U-04
export const COVER_RULES = { w: 480, h: 640 } as const; // P-03 (3:4)

export type CopyPiece = {
  index: number;
  srcY: number; // 원본에서 읽기 시작하는 위치(소수 가능)
  srcH: number; // 원본에서 읽는 높이(소수 가능)
  outY: number; // 사본 전체에서의 위치
  outH: number; // 이 조각의 높이(정수)
};
export type CopyPlan = { outW: number; outH: number; pieces: CopyPiece[] };

function mustBePositiveInt(name: string, v: number): void {
  if (!Number.isInteger(v) || v <= 0) throw new RangeError(`${name}은 1 이상의 정수여야 해요: ${v}`);
}

/**
 * R-01 폭은 1080. 원본이 더 좁으면 원본의 폭 그대로.
 * R-04 높이가 2000을 넘으면 2000 이하의 같은 높이(1화소 차이까지) 조각으로 나눈다.
 * 조각은 원본에서 바로 그리도록 원본 쪽 좌표도 함께 돌려준다(아이폰은 그리기 판의 크기에 한계가 있어
 * 큰 판 하나에 그린 뒤 자르면 실패할 수 있다).
 */
export function planCopy(srcW: number, srcH: number): CopyPlan {
  mustBePositiveInt('가로', srcW);
  mustBePositiveInt('세로', srcH);
  const outW = Math.min(COPY_RULES.maxWidth, srcW);
  const scale = outW / srcW;
  const outH = Math.max(1, Math.round(srcH * scale));
  const n = Math.ceil(outH / COPY_RULES.maxPieceHeight);
  const base = Math.floor(outH / n);
  const extra = outH % n;
  const pieces: CopyPiece[] = [];
  let y = 0;
  for (let i = 0; i < n; i++) {
    const h = base + (i < extra ? 1 : 0);
    const nextY = y + h;
    const srcStart = i === 0 ? 0 : y / scale;
    const srcEnd = i === n - 1 ? srcH : nextY / scale;
    pieces.push({ index: i, srcY: srcStart, srcH: srcEnd - srcStart, outY: y, outH: h });
    y = nextY;
  }
  return { outW, outH, pieces };
}

export type CopyFormat = 'webp' | 'jpeg';

/** R-02: 그리기 판이 WebP를 내놓으면 WebP, 아니면(아이폰 사파리는 PNG를 내놓는다) JPEG로 다시 만든다. */
export function chooseCopyFormat(webpResultType: string | null | undefined): CopyFormat {
  return webpResultType === 'image/webp' ? 'webp' : 'jpeg';
}
export const copyExt = (f: CopyFormat): 'webp' | 'jpg' => (f === 'webp' ? 'webp' : 'jpg');
export const copyMime = (f: CopyFormat): string => (f === 'webp' ? 'image/webp' : 'image/jpeg');
export const copyQuality = (f: CopyFormat): number => (f === 'webp' ? COPY_RULES.webpQuality : COPY_RULES.jpegQuality);

export type Rect = { x: number; y: number; w: number; h: number };
export type CropPlan = { crop: Rect; outW: number; outH: number };
/** 남는 자리 안에서의 위치. fx=0이면 왼쪽 끝, 1이면 오른쪽 끝. fy=0이면 위쪽 끝, 1이면 아래쪽 끝. */
export type Focus = { fx: number; fy: number };

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const clamp01 = (v: number): number => clamp(v, 0, 1);

/**
 * U-04 썸네일: 한 변이 폭의 60%인 정사각형을 가로 가운데, 위에서 8% 내려온 자리에서 잘라 240×240으로 줄인다.
 * 높이가 모자라면 한 변을 높이에 맞춘다. focus를 주면(2단계, 자리 고르기) 그 위치를 쓴다.
 */
export function planThumb(cutW: number, cutH: number, focus?: Focus): CropPlan {
  mustBePositiveInt('가로', cutW);
  mustBePositiveInt('세로', cutH);
  const side = Math.min(Math.round(cutW * THUMB_RULES.sideRatio), cutH);
  const freeX = cutW - side;
  const freeY = cutH - side;
  const x = focus ? Math.round(clamp01(focus.fx) * freeX) : Math.round(freeX / 2);
  const y = focus
    ? Math.round(clamp01(focus.fy) * freeY)
    : clamp(Math.round(cutH * THUMB_RULES.topRatio), 0, freeY);
  return { crop: { x, y, w: side, h: side }, outW: THUMB_RULES.size, outH: THUMB_RULES.size };
}

/**
 * P-03 표지: 3:4로 자르고 480×640으로 줄인다. 기본은 가로 가운데, 맨 위.
 * (내가 정한 기본 자리다. 받은 원고처럼 위쪽에 제목 칸이나 첫 칸이 오는 그림에 맞는다.)
 */
export function planCover(srcW: number, srcH: number, focus?: Focus): CropPlan {
  mustBePositiveInt('가로', srcW);
  mustBePositiveInt('세로', srcH);
  let cw: number;
  let ch: number;
  if (srcW * 4 >= srcH * 3) {
    ch = srcH;
    cw = Math.min(srcW, Math.round((srcH * 3) / 4));
  } else {
    cw = srcW;
    ch = Math.min(srcH, Math.round((srcW * 4) / 3));
  }
  const freeX = srcW - cw;
  const freeY = srcH - ch;
  const fx = focus ? clamp01(focus.fx) : 0.5;
  const fy = focus ? clamp01(focus.fy) : 0;
  return {
    crop: { x: Math.round(fx * freeX), y: Math.round(fy * freeY), w: cw, h: ch },
    outW: COVER_RULES.w,
    outH: COVER_RULES.h,
  };
}
