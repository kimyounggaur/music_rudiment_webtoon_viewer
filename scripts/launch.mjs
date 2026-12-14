// 데모는 루프백에만 열고, 로컬 자료만 쓴다. 실행 중인 다른 서버를 건드리지 않는다.
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 12)) {
  process.stderr.write('Node.js 22.12 이상을 설치한 뒤 다시 실행해 주세요.\n');
  process.exit(1);
}
if (process.env.VERCEL) throw new Error('이 명령은 개인 컴퓨터 전용입니다.');
const env = { ...process.env, STORAGE_DRIVER:'local', LOCAL_STORAGE_DIR:'.local-storage', NEXT_TELEMETRY_DISABLED:'1' };
for (const k of ['ADMIN_PASSWORD','SESSION_PASSWORD','MANIFEST_SECRET','BLOB_READ_WRITE_TOKEN','SITE_URL','IMAGE_BASE_URL']) delete env[k];
function run(command, args) {
  const result = spawnSync(command, args, { stdio:'inherit', env, shell: process.platform === 'win32' && command === 'npm' });
  if (result.status !== 0) process.exit(result.status ?? 1);
}
const next = path.resolve('node_modules/next/dist/bin/next');
if (!existsSync(next) || !existsSync('node_modules/tsx/package.json')) {
  process.stdout.write('처음 실행할 때만 필요한 패키지를 설치해요. 인터넷 연결을 유지해 주세요.\n');
  run('npm',['ci','--include=dev','--no-fund','--no-audit']);
}
const probe = createServer();
try {
  probe.listen(3000, '127.0.0.1');
  await once(probe,'listening');
} catch {
  process.stderr.write('3000번 포트를 사용 중이에요. 다른 개발 서버가 열려 있는지 확인해 주세요.\n');
  process.exit(1);
} finally { probe.close(); }
run(process.execPath,['--import','tsx','scripts/setup.ts']);
run(process.execPath,['--import','tsx','scripts/seed-dev.ts']);
const url='http://127.0.0.1:3000/';
const app=spawn(process.execPath,[next,'dev','-H','127.0.0.1','-p','3000'],{stdio:'inherit',env});
const done=once(app,'exit');
process.on('SIGINT',()=>{ if(!app.killed) app.kill('SIGINT'); });
process.on('SIGTERM',()=>{ if(!app.killed) app.kill('SIGTERM'); });
for(let tries=0; tries<120 && app.exitCode===null; tries++){
  await sleep(450);
  try {
    const res=await fetch(url,{signal:AbortSignal.timeout(8000)});
    await res.body?.cancel();
    if(!res.ok) continue;
    process.stdout.write('\n서재  '+url+'\n관리자  '+url+'admin\n종료하려면 이 창에서 Ctrl+C를 누르세요.\n');
    if (!process.argv.includes('--no-open')) {
      const [command,...args] = process.platform === 'win32' ? ['rundll32.exe','url.dll,FileProtocolHandler',url] :
        process.platform === 'darwin' ? ['open',url] : ['xdg-open',url];
      const open=spawn(command,args,{detached:true,stdio:'ignore'});
      open.on('error',()=>process.stderr.write('위의 서재 주소를 브라우저에서 열어 주세요.\n'));
      open.unref();
    }
    break;
  } catch { /* 아직 서버를 준비하고 있다. */ }
}
const [result]=await done;
process.exitCode=result ?? 0;
