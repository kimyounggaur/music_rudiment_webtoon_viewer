<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

# 툰서랍 작업 규칙

## 0. 이 프로젝트

공개 연재용 웹툰 뷰어 웹앱 「툰서랍」(가제). 관리자가 한 화(컷 이미지 4~6장)를 올리면, 독자가 로그인 없이 모바일 웹툰 앱처럼 읽는다. 돈과 무관한 공개 연재다. Next.js 16(App Router, 캐시 컴포넌트) + Vercel + Vercel Blob. 사용자는 비개발자이고 AI와 대화하며 만들고 운영한다.

## 1. 먼저 읽을 것

1. `docs/02_상세설계서_v1.1.md` — 설계의 정본. 번호(P-, V-, U-, S-, R-, E-)는 이 문서의 것이다.
2. `docs/01_프롬프트설계서.md`의 해당 단계 — 이번에 할 일과 끝나는 조건.
3. `docs/03_정오표_v1.0.md` — v1.0과 달라진 곳. 옛 문서와 헷갈릴 때만 본다.
4. `docs/prototype/index.html` — 화면의 모양과 동작의 기준(눌러 보는 시안). 브라우저로 열어 본다.
5. `docs/reference/` — 이미 시험을 통과한 정답 코드와 예제. `src/core`, `src/server`는 여기서 온 것이다.

설계서와 단계 지시문이 다르면 설계서를 따르고 사용자에게 알린다. 설계서와 코드가 다르면 멈추고 알린다. 말없이 한쪽을 고치지 않는다.

## 2. 사용자와 말하는 법

- 한국어로, 결론부터, 쉽게 쓴다. 전문용어는 이해에 필요할 때만 쓰고 한 줄로 풀어 준다. 명령 출력이나 로그를 길게 붙이지 않는다. 사용자에게 어떤 뜻인지를 말한다.
- 단계가 끝나면 이 순서로 보고한다. ① 달라진 점 ② 확인한 것(실행한 명령과 결과의 숫자) ③ 확인하지 못한 것 ④ 사용자가 할 일(메뉴·버튼 이름과 순서) ⑤ 다음 단계 한 줄. 확인하지 못한 것을 확인한 것처럼 쓰지 않는다.
- 사용자가 결정해야 할 일이 생기면 무엇을 정하는지, 각 선택의 영향, 추천과 이유를 함께 말한다. 사소한 기술 판단은 지시문과 설계서 안에서 스스로 정한다.
- 사용자의 제안이 목표에 맞지 않거나 위험하면 따르기 전에 이유와 더 나은 안을 말한다.
- 사용자가 다시 물으면 같은 설명을 되풀이하지 말고 다른 표현이나 구체적인 예로 설명한다.

## 3. 범위

- 지시받은 단계만 한다. 다음 단계를 앞당기지 않고, 설계서에 없는 기능을 더하지 않는다.
- 새 패키지는 사전에 허락된 것만 쓴다: `next`, `react`, `react-dom`, `typescript`, `tailwindcss`와 `create-next-app`이 넣는 것, `eslint`, `@vercel/blob`, `iron-session`, `vitest`, `@types/node`, `@playwright/test`, `tsx`(개발 전용), 단계 13에서 고르는 ZIP 풀기 도구 하나. 그 밖의 것이 필요하면 이유를 말하고 허락을 받는다.
- `docs/`는 고치지 않는다(사용자가 시킬 때만). `docs/reference/`의 `examples/`는 참고용이며 그대로 가져가지 않는다. 모양을 따라 `src/`에 새로 만든다.
- 규칙 값(`COPY_RULES`, `THUMB_RULES`, `COVER_RULES`, `REV_KEEP`, `UPLOAD_LIMITS`, `GRANT_MAX_BYTES`, `core/reader.ts`의 상수, `MAX_ENTRIES`)은 사용자가 확정한 제안값이다. 승인 없이 바꾸지 않는다.
- 파일을 지우거나 옮기기 전에 무엇을 하는지 말한다. `node_modules`, `.next`, 이번에 만든 임시 파일은 예외다.

## 4. Git과 배포

- `git add`, `git commit`, `git push`를 하지 않는다. 사용자가 GitHub Desktop으로 한다. 단계가 끝나면 커밋 메시지를 한 줄 제안만 한다. 읽기만 하는 git 명령(`git status`, `git diff`, `git log`, `git ls-files`, `git check-ignore`)은 써도 된다.
- `vercel` 명령줄로 배포하거나 Vercel 설정을 바꾸지 않는다. 배포는 GitHub에 올리면 Vercel이 한다. Vercel 화면에서 할 일은 사용자에게 메뉴 이름과 순서로 안내한다.
- 작업 기록은 저장소 루트의 `PROGRESS.md`에 단계가 끝날 때마다 덧붙인다: 단계 번호, 날짜, 확인한 것, 못 한 것.

## 5. 비밀 값

- 환경 변수의 이름과 쓰임: `ADMIN_PASSWORD`(관리자 비밀번호), `SESSION_PASSWORD`(쿠키를 암호화하는 열쇠, 32자 이상), `MANIFEST_SECRET`(목록 파일 경로의 비밀 문자열, 16~128자 `[A-Za-z0-9_-]`), `BLOB_READ_WRITE_TOKEN`(Blob 연결 때 Vercel이 넣는다), `IMAGE_BASE_URL`(선택, 이미지 바탕 주소를 직접 정할 때), `SITE_URL`(선택, 내 도메인을 쓸 때 공유 미리보기의 사이트 주소를 정한다. 단계 15), `STORAGE_DRIVER`(개발 전용 `local` 또는 `blob`), `LOCAL_STORAGE_DIR`(개발·시험 전용, 기본 `.local-storage`).
- 값은 `.env.local`에만 둔다(git이 무시한다). 코드, 문서, 시험 파일, 로그, 보고에 값을 쓰지 않는다. 이름만 쓴다. 새로 만든 값은 사용자에게 한 번만 보여 주고 파일에 남기지 않는다(`.env.local`의 개발용 값은 예외).
- 시험용 비밀번호는 시험 설정 파일 안에 "시험 전용"이라고 적은 값을 쓴다.
- 환경 변수 이름에 `NEXT_PUBLIC_`을 붙이지 않는다(붙으면 브라우저로 나간다).
- 점검 화면에는 환경 변수가 있는지 없는지만 보이고 값은 보이지 않는다.

## 6. 구조 규칙

1. **저장소는 약속으로만 만진다.** 화면과 서버 액션은 `src/server/storage.ts`의 `getStorage()`와 `Storage` 약속(`listKeys`, `readText`, `writeText`, `writeBytes`, `deleteKeys`, `imageUrl`)만 부른다. `@vercel/blob`은 `src/server/storage-blob.ts`와 올리기 허가 경로(`src/app/api/upload/route.ts`), 브라우저의 올리기 코드에서만 가져온다.
2. **목록 파일은 덮어쓰지 않는다.** `writeText`는 새로 쓰기만 한다. 목록은 `manifest-io.ts`로 읽고 고친다(`loadLibrary`, `loadWork`, `updateLibrary`, `updateWorkManifest`). 이미지의 경로는 무작위 이름이며 같은 이름에 다시 쓰지 않는다.
3. **캐시 컴포넌트의 규칙.** `params`, `cookies()`, `headers()`처럼 요청마다 달라지는 값은 `<Suspense>` 안쪽 컴포넌트에서 읽는다. 목록을 읽는 함수는 `'use cache: remote'` + `cacheLife('max')` + `cacheTag(…)`(서재는 `library`, 작품은 `work-<작품ID>`)를 쓴다. 일반 `'use cache'`는 쓰지 않는다(서버끼리 공유되지 않는다). 목록을 저장하는 서버 액션은 `updateTag(…)`, 경로 처리기는 `revalidateTag(tag, 'max')`를 부른다.
4. **관리자 확인은 모든 문에서 직접 한다.** 관리자 화면, 서버 액션, 경로 처리기는 시작할 때 `isAdmin()`을 부른다. 화면을 가리는 것만으로 막지 않는다. 관리자용 읽기는 캐시하지 않는다(항상 최신 판).
5. **준비 중(`draft`)은 독자 쪽에서 서버가 걸러 낸다.** 독자 화면, `generateMetadata`, 사이트맵, 공유 미리보기는 `visibleWorks`, `publicEpisodes`, `publicEpisodeByNo`를 거친 데이터만 쓴다. 준비 중인 화의 제목과 이미지 경로가 클라이언트 컴포넌트의 props나 화면 원본(HTML, RSC 조각)에 들어가지 않게 한다.
6. **`src/core`는 순수 함수다.** Next.js, React, 저장소, 브라우저 전용 API를 가져오지 않는다. 화면 코드는 규칙을 직접 구현하지 않고 `core`의 함수를 부른다(자리 계산은 `reader.ts`, 읽은 기록은 `progress.ts`, 사본 크기는 `copy-plan.ts`).
7. **독자 화면의 이미지는 일반 `<img>`다.** Next의 이미지 최적화를 쓰지 않는다. 사본이 이미 화면용 크기다. 컷의 자리(가로·세로)는 목록의 값으로 미리 잡는다.
8. **올린 파일의 검증.** 올리기 허가는 `isAllowedUploadPath`와 `allowedContentTypesFor`로 제한한다. 화를 더하는 서버 액션은 받은 경로의 모양과 소속(그 작품·그 화의 폴더)을 다시 확인하고, 올라간 파일이 실제로 있는지 본 뒤에 목록에 쓴다.
9. **저장소 점검 항목(`src/server/storage-checks.ts`)은 시험과 점검 화면이 함께 쓴다.** 항목의 뜻을 바꾸면 두 곳의 결과를 모두 확인한다. 점검 항목은 `contract-test/`와 `data/selftest…` 폴더에만 쓰고 끝나면 지운다.

## 7. 끝나는 조건 (매 단계)

다음 네 가지가 모두 통과해야 끝난 것이다. 하나라도 실패하면 끝났다고 말하지 않는다.

```
npm run lint
npm run typecheck
npm test
npm run build
```

- 실패를 가리려고 시험을 건너뛰거나(`skip`, `only`), 검사를 끄거나(`eslint-disable`, `@ts-ignore`, `@ts-expect-error`), 시험의 기대값을 실제 값에 맞춰 고치지 않는다. 불가피하면 이유를 사용자에게 말한다.
- 단계 3부터는 흐름 시험(Playwright)도 돌린다(`npm run test:e2e`). 해당 단계가 흐름 시험을 요구하면 그것까지 통과해야 한다.
- 시험은 늘리는 쪽으로만 고친다. 정답 코드의 시험(212개, 14파일)은 지우지 않는다.

## 8. 화면의 품질 기준 (설계서 11장)

누르는 곳 44px 이상, 글자와 바탕의 대비 4.5 이상, 320×568에서도 가로 넘침과 글자 잘림 없음, 키보드만으로 모든 일이 가능, `prefers-reduced-motion`을 따름, 컷 사이 틈 0(V-01), 밝은 화면과 어두운 화면 모두. 시안(`docs/prototype/index.html`)의 색, 글꼴, 간격, 동작을 따른다(P-17).

## 9. 막혔을 때

- 같은 방법을 세 번 넘게 되풀이하지 않는다. 원인 후보와 사용자가 도울 일을 말한다.
- 설계와 부딪히면 설계를 말없이 바꾸지 말고 멈춰서 알린다. 특히 점검 화면의 "목록 저장 직후 다시 읽기"가 실패하면 개발을 멈추고 결과를 사용자에게 알려 이 Project 대화로 가져가게 한다(설계서 7-5).
- 이 환경에서 확인할 수 없는 것(실제 폰, 실제 Vercel 화면, 실제 Blob에 올리기, 사파리)은 확인했다고 쓰지 않고 사용자의 확인 항목으로 넘긴다.
