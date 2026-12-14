import { readdirSync, readFileSync } from 'node:fs';

const here = new URL('.', import.meta.url);
const read = name => readFileSync(new URL(name, here), 'utf8');
const cases = new Map();
const issues = [];
for (const file of readdirSync(here).filter(name => name.endsWith('.spec.ts'))) {
  for (const match of read(file).matchAll(/^\s*test\((['"])(\[(T-\d\d)\] .+?)\1,/gm)) {
    const [, , name, key] = match;
    if (cases.has(key)) issues.push(`중복한 번호 ${key}`);
    cases.set(key, { file, name });
  }
}

const original = Array.from(read('../../docs/prototype/check.py').matchAll(/\bok\("([^"]+)"/g), m => m[1]);
const map = read('PROTOTYPE_MAP.md');
if (original.length !== 37) issues.push(`시안의 점검 수가 바뀌었어요 (${original.length}개)`);
for (let index = 0; index < 37; index++) {
  const key = 'T-' + String(index + 1).padStart(2, '0');
  const found = cases.get(key);
  if (!found) issues.push(`빠진 시험 ${key}`);
  else if (!map.includes(`| ${key} | ${original[index]} | \`${found.file}\` | ${found.name} |`)) {
    issues.push(`대응표를 확인하세요 ${key} → ${found.file} ${found.name}`);
  }
}
if (cases.size > 37) issues.push('시안에 없는 시험 번호가 붙어 있어요');
if (issues.length) {
  process.stderr.write(issues.join('\n') + '\n');
  process.exitCode = 1;
} else {
  process.stdout.write('시안 37가지와 흐름 시험 37개의 번호·이름·파일이 모두 일치합니다.\n');
}
