// 값은 설치하는 컴퓨터에서만 생성한다. 기존 설정 파일은 덮어쓰지 않는다.
import { randomInt } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { newManifestSecret } from '../src/core/ids';

function random(length: number) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  return Array.from({length}, () => alphabet[randomInt(alphabet.length)]).join('');
}
async function main() {
  if (process.env.VERCEL || process.env.CI) throw new Error('개인 컴퓨터의 터미널에서만 실행하세요.');
  const values = ['ADMIN_PASSWORD=' + random(18), 'SESSION_PASSWORD=' + random(40), 'MANIFEST_SECRET=' + newManifestSecret()];
  if (process.argv.includes('--production')) {
    if (!process.stdout.isTTY) throw new Error('운영 설정은 비공개 대화형 터미널에서만 표시해요.');
    process.stdout.write('새 사이트 전용입니다. 기존 MANIFEST_SECRET은 바꾸지 마세요.\n' + values.join('\n') + '\n');
    return;
  }
  try {
    await writeFile('.env.local', values.join('\n') + '\n', { flag: 'wx', mode: 0o600 });
    process.stdout.write('개발용 설정을 만들었어요. 관리자 비밀번호는 .env.local의 ADMIN_PASSWORD에서 확인하세요.\n');
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e;
    process.stdout.write('이미 있는 .env.local을 그대로 사용합니다.\n');
  }
}
void main();
