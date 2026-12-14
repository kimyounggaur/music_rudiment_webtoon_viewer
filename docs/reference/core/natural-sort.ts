// U-02: 파일 이름의 숫자 순으로 놓는다(1, 2, …, 10의 차례).
// 이름을 숫자 덩어리와 글자 덩어리로 나누어 차례로 견준다.
// 브라우저나 운영체제의 언어 설정에 따라 결과가 달라지지 않도록 직접 만들었다.

type Chunk = { digits: boolean; text: string };

function chunks(s: string): Chunk[] {
  const out: Chunk[] = [];
  const re = /(\d+)|(\D+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s)) !== null) {
    if (m[1] !== undefined) out.push({ digits: true, text: m[1] });
    else out.push({ digits: false, text: m[2] ?? '' });
  }
  return out;
}

// 숫자 덩어리끼리 견준다. 앞의 0은 무시하고, 자릿수가 많은 쪽이 크다. 아주 긴 숫자도 안전하다.
function compareDigits(a: string, b: string): number {
  const x = a.replace(/^0+(?=\d)/, '');
  const y = b.replace(/^0+(?=\d)/, '');
  if (x.length !== y.length) return x.length < y.length ? -1 : 1;
  if (x === y) return 0;
  return x < y ? -1 : 1;
}

export function naturalCompare(a: string, b: string): number {
  const ca = chunks(a);
  const cb = chunks(b);
  const n = Math.min(ca.length, cb.length);
  for (let i = 0; i < n; i++) {
    const x = ca[i];
    const y = cb[i];
    if (x.digits && y.digits) {
      const c = compareDigits(x.text, y.text);
      if (c !== 0) return c;
    } else if (x.digits !== y.digits) {
      return x.digits ? -1 : 1; // 숫자가 글자보다 앞
    } else {
      const lx = x.text.toLowerCase();
      const ly = y.text.toLowerCase();
      if (lx !== ly) return lx < ly ? -1 : 1;
    }
  }
  if (ca.length !== cb.length) return ca.length < cb.length ? -1 : 1;
  // 여기까지 같으면(예: "1.png"와 "01.png", "A1"과 "a1") 원래 글자로 가려 늘 같은 순서가 나오게 한다.
  return a < b ? -1 : a > b ? 1 : 0;
}

export function sortByName<T>(items: readonly T[], name: (item: T) => string): T[] {
  return [...items].sort((p, q) => naturalCompare(name(p), name(q)));
}
