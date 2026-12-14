import { mkdir, readFile, readdir, rm, lstat } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { newWorkId, newEpisodeId, newFileToken } from '../src/core/ids';
import { thumbKey, coverKey, cutKey, isValidManifestSecret } from '../src/core/keys';
import { addEpisode, addWork } from '../src/core/manifest';
import { updateLibrary, updateWorkManifest } from '../src/server/manifest-io';
import { LocalStorage } from '../src/server/storage-local';

function dimensions(jpeg: Buffer) {
  if (jpeg.readUInt16BE() !== 0xffd8) throw new Error('JPEG 견본이 필요해요');
  for (let off = 2; off + 9 <= jpeg.length;) {
    const tag = jpeg.readUInt16BE(off);
    if ([0xffc0, 0xffc1, 0xffc2].includes(tag)) return { w: jpeg.readUInt16BE(off + 7), h: jpeg.readUInt16BE(off + 5) };
    off += 2 + jpeg.readUInt16BE(off + 2);
  }
  throw new Error('견본 크기를 읽지 못했어요');
}
const samples = [
  { slug:'music', title:'오선 위의 하루', summary:'교실에서 만나는 음악 이론', names:['음악실의 아침','작은 음표의 비밀','다시, 첫 박자'] },
  { slug:'rhythm', title:'리듬 탐험대', summary:'박자를 찾아 떠나는 모험', names:['하나, 둘, 셋, 넷','SECRET-DRAFT-EPISODE'] },
  { slug:'hidden', title:'SECRET-DRAFT-WORK', summary:'', names:['숨은 연재'] },
  { slug:'empty', title:'NO-PUBLIC-EPISODES', summary:'', names:['준비하는 이야기'] },
];
export async function seed(root: string, secret: string, reset = false) {
  if (process.env.VERCEL || !/^\.local-storage(?:-[a-zA-Z0-9_-]+)?$/.test(root)) throw new Error('프로젝트의 .local-storage 계열 개발 폴더만 사용할 수 있어요.');
  if (!isValidManifestSecret(secret)) throw new Error('먼저 npm run setup으로 개발용 설정을 만드세요.');
  await mkdir(root, {recursive:true});
  if ((await lstat(root)).isSymbolicLink()) throw new Error('연결된 폴더에는 넣지 않아요.');
  if (reset) await rm(root, {recursive:true,force:true});
  else if ((await readdir(root)).length) {
    process.stdout.write('이미 있는 자료를 보존했어요.\n');
    return;
  }
  const storage = new LocalStorage(root);
  async function image(key: string,name: string) {
    const data = await readFile(path.join('docs/prototype',name+'.jpg'));
    await storage.writeBytes(key, data);
    return {key,...dimensions(data),bytes:data.length};
  }
  for (const sample of samples) {
    // 비공개 경로 노출 검사에만 필요한 작품은 데모 서재와 관리 화면에서 제외한다.
    if (root !== '.local-storage-test' && (sample.slug === 'hidden' || sample.slug === 'empty')) continue;
    const id = newWorkId(), {slug,title,summary} = sample;
    const cover = slug === 'rhythm' ? null : await image(coverKey(id,newFileToken()),'cover');
    await updateLibrary(storage, secret, lib => addWork(lib, {
      id, slug, title, summary, author:'툰서랍 · 견본', cover, status: slug === 'hidden' ? 'draft' : 'public',
    },'2026-12-01T00:00:00Z'));
    for (const [index, name] of sample.names.entries()) {
      const eid = newEpisodeId(), no = index + 1;
      const thumb = await image(thumbKey(id,eid,newFileToken()), 'thumb' + no);
      const cuts = await Promise.all([1,2,3,4].map(n => image(cutKey(id,eid,n,newFileToken(),'jpg'),'page1')));
      const draft = slug === 'empty' || (slug === 'rhythm' && no === 2);
      await updateWorkManifest(storage,secret,id, manifest => addEpisode(manifest, {
        id:eid, no, title:name, status: draft ? 'draft' : 'public', thumb, cuts,
      }, '2026-12-0' + no + 'T03:00:00Z'));
    }
  }
  process.stdout.write('견본을 만들었어요. 서재에는 작품 2개와 공개 화 4개가 보입니다.\n');
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!process.env.MANIFEST_SECRET) process.loadEnvFile('.env.local');
  const index = process.argv.indexOf('--root');
  void seed(index < 0 ? '.local-storage' : process.argv[index + 1] || '', process.env.MANIFEST_SECRET || '',process.argv.includes('--reset'));
}
