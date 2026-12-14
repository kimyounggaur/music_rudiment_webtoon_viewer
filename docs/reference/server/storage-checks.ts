// 저장소 점검 항목. 한 곳에 적어 두고 두 군데에서 쓴다.
//  ① 시험(vitest): 메모리·내 폴더 저장소에 돌린다(storage-contract.ts).
//  ② 저장소 점검 화면(/admin/diagnostics): 배포된 앱에서 진짜 Blob에 돌린다(storage-selftest.ts).
// vitest를 가져오지 않는다(배포된 앱에서도 돌아야 하므로). 판정은 node:assert로 한다.
import assert from 'node:assert/strict';
import { randomString } from '../core/ids';
import { manifestPrefix } from '../core/keys';
import { addWork, emptyLibrary } from '../core/manifest';
import { REV_KEEP, StaleRevError, latestRev } from '../core/rev';
import { loadLibrary, saveLibrary } from './manifest-io';
import { AlreadyExistsError, type Storage } from './storage-types';

export type CheckContext = {
  root: string; // 이 점검만 쓰는 폴더. 끝에 /가 있다
  secret: string; // 목록 파일 경로에 쓰는 이 점검만의 비밀 문자열(16자 이상)
};
export type CheckScope = 'files' | 'manifest'; // files: ctx.root 아래만 쓴다 / manifest: data/<secret>/ 아래만 쓴다
export type StorageCheck = {
  id: string;
  name: string;
  scope: CheckScope;
  run: (storage: Storage, ctx: CheckContext) => Promise<void>;
};

export function newCheckContext(): CheckContext {
  return { root: `contract-test/${randomString(8)}/`, secret: `selftest${randomString(16)}` };
}

/** 점검이 만든 파일을 모두 지운다. 그 점검의 폴더만 건드린다(저장소 작업을 아끼려고 쓰는 쪽만 훑는다). */
export async function cleanupContext(storage: Storage, ctx: CheckContext, scope: CheckScope = 'files'): Promise<void> {
  const prefix = scope === 'manifest' ? `data/${ctx.secret}/` : ctx.root;
  const keys = await storage.listKeys(prefix);
  if (keys.length > 0) await storage.deleteKeys(keys);
}

const NOW_ISO = '2026-12-14T09:00:00Z';

export function storageChecks(opts: { many?: number } = {}): StorageCheck[] {
  const many = opts.many ?? 5;
  return [
    {
      id: 'text-roundtrip',
      scope: 'files',
      name: '쓴 글을 그대로 읽는다(한글·줄바꿈·이모지)',
      run: async (s, { root }) => {
        const text = '{"title":"툰서랍 ✏️","line":"가\\n나"}\n두 번째 줄\n';
        await s.writeText(`${root}a/one.json`, text);
        assert.equal(await s.readText(`${root}a/one.json`), text);
      },
    },
    {
      id: 'missing-is-null',
      scope: 'files',
      name: '없는 파일을 읽으면 null',
      run: async (s, { root }) => {
        assert.equal(await s.readText(`${root}nothing.json`), null);
      },
    },
    {
      id: 'no-overwrite',
      scope: 'files',
      name: '이미 있는 경로에 다시 쓰면 막히고, 원래 내용은 그대로다',
      run: async (s, { root }) => {
        await s.writeText(`${root}same.json`, 'first');
        await assert.rejects(() => s.writeText(`${root}same.json`, 'second'), AlreadyExistsError);
        assert.equal(await s.readText(`${root}same.json`), 'first');
        await s.writeBytes(`${root}img.webp`, new Uint8Array([1, 2, 3]), 'image/webp');
        await assert.rejects(() => s.writeBytes(`${root}img.webp`, new Uint8Array([9]), 'image/webp'), AlreadyExistsError);
      },
    },
    {
      id: 'list-sorted',
      scope: 'files',
      name: '경로 훑기: 앞부분이 같은 것만, 글자 순서대로',
      run: async (s, { root }) => {
        for (const p of ['d/20261214T000003Z-cccc.json', 'd/20261214T000001Z-aaaa.json', 'd/20261214T000002Z-bbbb.json', 'e/other.json', 'p/abc1.json', 'p/abd2.json', 'p/xyz.json']) {
          await s.writeText(`${root}${p}`, '{}');
        }
        assert.deepEqual(await s.listKeys(`${root}d/`), [
          `${root}d/20261214T000001Z-aaaa.json`,
          `${root}d/20261214T000002Z-bbbb.json`,
          `${root}d/20261214T000003Z-cccc.json`,
        ]);
        assert.deepEqual(await s.listKeys(`${root}e/`), [`${root}e/other.json`]);
        // 앞부분은 폴더 단위가 아니라 글자 단위로 맞춘다
        assert.deepEqual(await s.listKeys(`${root}p/ab`), [`${root}p/abc1.json`, `${root}p/abd2.json`]);
        assert.deepEqual(await s.listKeys(`${root}nowhere/`), []);
      },
    },
    {
      id: 'delete',
      scope: 'files',
      name: '지우기: 지정한 것만 지우고, 없는 경로와 빈 목록은 무시한다',
      run: async (s, { root }) => {
        for (const n of ['1', '2', '3']) await s.writeText(`${root}x/${n}.json`, n);
        await s.deleteKeys([`${root}x/1.json`, `${root}x/3.json`, `${root}x/not-there.json`]);
        assert.deepEqual(await s.listKeys(`${root}x/`), [`${root}x/2.json`]);
        await s.deleteKeys([]);
      },
    },
    {
      id: 'many-files',
      scope: 'files',
      name: `여러 파일(${many}개)을 빠짐없이 훑는다`,
      run: async (s, { root }) => {
        const keys: string[] = [];
        for (let i = 0; i < many; i++) {
          const key = `${root}m/${String(i).padStart(5, '0')}.json`;
          keys.push(key);
          await s.writeText(key, '{}');
        }
        assert.deepEqual(await s.listKeys(`${root}m/`), keys);
      },
    },
    {
      id: 'image-url',
      scope: 'files',
      name: '이미지 주소는 경로로 끝난다',
      run: async (s) => {
        const url = s.imageUrl('img/w_aaaaaaaa/cover-aaaaaaaa.jpg');
        assert.ok(url.endsWith('/img/w_aaaaaaaa/cover-aaaaaaaa.jpg'), `주소가 경로로 끝나지 않아요: ${url}`);
        assert.ok(!url.includes('//img/'), `주소에 //img/가 있어요: ${url}`);
      },
    },
    {
      id: 'save-then-read',
      scope: 'manifest',
      name: '목록 저장 직후 다시 읽으면 방금 저장한 내용이 나온다',
      run: async (s, { secret }) => {
        const first = await loadLibrary(s, secret);
        assert.equal(first.rev, null, '아직 저장한 적 없는데 판이 있어요');
        const lib1 = addWork(emptyLibrary(), { id: 'w_aaaaaaaa', slug: 'one', title: '하나' }, NOW_ISO);
        const saved1 = await saveLibrary(s, secret, lib1, null);
        const read1 = await loadLibrary(s, secret);
        assert.equal(read1.rev, saved1.rev, '저장 직후 읽은 판이 방금 저장한 판이 아니에요');
        assert.deepEqual(read1.value.works.map((w) => w.slug), ['one']);
        const lib2 = addWork(read1.value, { id: 'w_bbbbbbbb', slug: 'two', title: '둘' }, NOW_ISO);
        const saved2 = await saveLibrary(s, secret, lib2, read1.rev);
        const read2 = await loadLibrary(s, secret);
        assert.equal(read2.rev, saved2.rev, '두 번째 저장 직후 옛 판이 읽혔어요');
        assert.deepEqual(read2.value.works.map((w) => w.slug), ['one', 'two']);
      },
    },
    {
      id: 'stale-blocked',
      scope: 'manifest',
      name: '다른 창에서 먼저 저장했으면 낡은 쪽의 저장은 막힌다',
      run: async (s, { secret }) => {
        const base = await saveLibrary(s, secret, emptyLibrary(), null);
        const a = await saveLibrary(s, secret, addWork(base.value, { id: 'w_aaaaaaaa', slug: 'from-a', title: 'A' }, NOW_ISO), base.rev);
        await assert.rejects(
          () => saveLibrary(s, secret, addWork(base.value, { id: 'w_bbbbbbbb', slug: 'from-b', title: 'B' }, NOW_ISO), base.rev),
          StaleRevError,
        );
        const now = await loadLibrary(s, secret);
        assert.equal(now.rev, a.rev);
        assert.deepEqual(now.value.works.map((w) => w.slug), ['from-a']);
      },
    },
    {
      id: 'keep-five',
      scope: 'manifest',
      name: '7번 저장하면 최근 5판만 남고 최신 판이 읽힌다',
      run: async (s, { secret }) => {
        let rev: string | null = null;
        let lib = emptyLibrary();
        let lastRev = '';
        for (let i = 0; i < 7; i++) {
          lib = { ...lib, site: { ...lib.site, description: `${i}번째` } };
          const saved = await saveLibrary(s, secret, lib, rev);
          rev = saved.rev;
          lastRev = saved.rev;
          lib = saved.value;
        }
        const keys = await s.listKeys(manifestPrefix(secret, { kind: 'library' }));
        assert.equal(keys.length, REV_KEEP, `남은 판이 ${REV_KEEP}개가 아니라 ${keys.length}개예요`);
        assert.equal(latestRev(keys), lastRev);
        const read = await loadLibrary(s, secret);
        assert.equal(read.rev, lastRev);
        assert.equal(read.value.site.description, '6번째');
      },
    },
  ];
}
