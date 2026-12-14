# 검증된 뼈대 (구조를 따라 하기 위한 견본)

이 폴더의 파일은 설계 단계에서 Next.js 16.5.1 + Cache Components 설정으로 실제로 만들어 돌려 본 작은 뼈대입니다.
`check/flow.py`(Playwright)로 21가지를 확인했고 모두 통과했습니다. 확인한 것:

- 로그인하지 않은 사람이 `/admin`을 열면 관리 화면의 글자가 화면 원본(HTML)에도 없고 로그인 화면으로 간다
- 틀린 비밀번호는 거절(1초 뒤), 맞는 비밀번호는 들어가고 쿠키가 HttpOnly·SameSite=Lax이며 값에 비밀번호가 들어 있지 않다
- 서버 액션으로 작품을 더하면 같은 브라우저와 처음 온 방문자 모두에게 바로 서재에 보인다(`updateTag`)
- `/w/없는주소`는 "없는 작품" 화면이고 응답 코드는 200, 검색 제외(noindex) 표시가 붙는다
- `/api/upload`와 `/api/purge`는 로그인이 없거나 쿠키가 고쳐졌으면 401
- 나가기 뒤에는 `/admin`이 막힌다

여기 파일은 **구조의 견본**입니다. 저장은 파일 한 개(JSON)를 읽고 쓰는 단순한 것으로 되어 있어서, 실제 앱에서는
`src/server/*`(저장소 약속과 목록 읽고 쓰기)로 바꿔 씁니다. 그대로 복사하지 말고 아래 규칙을 지키며 옮기세요.

1. `params`, `cookies()` 같은 "요청마다 달라지는 값"은 `<Suspense>` 안쪽의 컴포넌트에서 읽는다. 밖에서 읽으면 빌드가 멈춘다
   ("accessed uncached or runtime data during prerendering … outside of <Suspense>").
2. 목록 읽기는 `'use cache: remote'` + `cacheLife('max')` + `cacheTag(…)`(일반 `'use cache'`는 서버 한 대의 메모리에만 저장되어 Vercel에서 서버끼리 공유되지 않는다). 저장하는 서버 액션은 `updateTag(…)`로 방금 쓴 내용이 바로 보이게 한다.
   경로 처리기(Route Handler)에서는 `revalidateTag(tag, 'max')`.
3. 관리자 화면, 서버 액션, 경로 처리기는 모두 시작할 때 `isAdmin()`을 직접 확인한다. 화면을 가리는 것만으로 막지 않는다.
4. `generateMetadata`에서도 같은 캐시 함수를 불러 제목을 만든다.
5. 없는 작품 화면은 응답 코드가 200으로 나간다(화면이 먼저 흘러나가기 때문). 검색에서 빼려고 noindex가 붙는다. 이것은 정상이다.
6. 테스트에서 `[role="alert"]`만으로 요소를 고르지 않는다. Next.js의 쪽 이동 안내(route announcer)도 같은 역할을 가진다.
