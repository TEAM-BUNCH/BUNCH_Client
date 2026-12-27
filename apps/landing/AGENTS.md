# Landing Workspace

Root `AGENTS.md`와 `docs/agent/bootstrap.md`를 먼저 따른다. 이 문서는 서비스 소개 랜딩 페이지의 추가 경계만 정의한다.

- 로그인 없이 보는 정적 공개 페이지다. 백엔드 API, 인증, 서버 상태 라이브러리를 넣지 않는다.
- 도메인이 없는 페이지 한 장이라 `src/features`·`src/shared`는 만들지 않는다. 폴더는 아래처럼 나눈다.
  - `src/app`: 전역 layout, 스타일, 글꼴. 페이지는 `src/app/(main)`에 두고, 장면은 그 안의 route가 되지 않는 `_scenes`에 둔다.
  - `src/app/(main)/_scenes`: 장면을 조립하는 무대(`Stage`, `PhotoScenes`, `useSceneScroll`)는 `stage/`, 장면은 시안 번호로 폴더 하나씩(`01-intro` … `10-cta`). 장면 폴더에는 그 장면의 컴포넌트, 타임라인, 배치 계산과 그 장면만 쓰는 hook을 둔다. 다른 장면의 값을 가져다 쓰는 것은 괜찮다(예: 03이 02의 `cardStrip`). 여러 장면이 같이 쓰는 hook이 생기면 그때 `(main)/_hooks`를 만든다.
  - `src/components`: 헤더처럼 장면 밖에서 쓰는 틀과, 헤더와 장면이 같이 쓰는 컴포넌트(`Wordmark`).
  - `src/hooks`: 장면을 모르는 hook(`useHeaderState`, `useStageLayout`).
  - `src/constants`와 `src/lib`은 값과 함수로 나눈다. 고정 값(`APP_STORE_URL`, `PREPAINT`, `MEDIA_QUERY`)은 `constants`, 함수와 타입(`stagePx`, `StageLayout`, `scrollPace`, `progress`)은 `lib`.
  - `src/assets`: 장면 사진과 그림.
  - `src/components`, `src/hooks`, `src/constants`, `src/lib`은 `src/app`을 import하지 않는다. `src/app/(main)` 안끼리는 상대 경로, 그 밖(다른 최상위 폴더, `src/app/fonts`)을 가져올 때는 `@/`를 쓴다.
- 시안 길이는 `unit-stage` 안에서 Tailwind 숫자로 그대로 쓴다(`w-572` = 시안 572px). `w-[572px]`처럼 px 임의 값으로 쓰면 커밋할 때 `check:tailwind --fix`가 1rem=16px 기준으로 바꿔(`w-143`) 크기가 1/4이 되므로 쓰지 않는다. 스크롤 길이는 `src/lib/scrollPace.ts`에서만 바꾼다.
- 색, 간격, 모서리, 글자 스타일은 랜딩 전용 토큰을 쓴다. 원본 위치와 변환 방법은 `docs/architecture/styling-and-tokens.md`의 「랜딩 토큰」을 따른다.
- 장면 사진은 `src/assets/`에 `photo01.webp`처럼 번호로 모아 둔다. 같은 사진을 여러 장면에서 쓰면 파일 하나를 같이 쓴다. 폰과 손처럼 한 장면에만 쓰는 그림은 `hand.webp`처럼 무엇인지 적는다. 주소로 직접 쓰는 아이콘과 영상 프레임은 `public/`에 둔다.
- 사진은 Figma 원본 크기에서 화질 85 WebP로 한 번만 압축하고(처음 그릴 때 멈추는 큰 사진만 예외로 미리 줄인다, 09 모바일) `next/image`의 `unoptimized`로 보낸다. Next.js가 크기를 다시 줄이면 선명도가 절반 이하로 떨어진다(2026-12-19 측정). 원본 파일은 저장소에 올리지 않는다.
- 05 영상의 배경과 카드 프레임은 PC(`public/video/desktop/`)와 모바일(`public/video/mobile/`)을 나눠 두고, `pnpm --filter @app/landing video:build <desktop|mobile> <원본.mp4의 절대 경로>`로 만든다. 프레임 번호와 크기는 `videoSource.ts` 한 곳에서 정한다. ffmpeg가 PATH에 없으면 `FFMPEG_PATH`로 위치를 준다.
- 폰 화면 속 글자(`src/app/fonts/feedText.ts`)는 카드에 나오는 글자만 담은 Pretendard 수정본이다. `feedCopy.ts`를 바꾸면 `pnpm --filter @app/landing font:build <Pretendard otf 폴더>`로 다시 만든다(원본은 `apps/mobile-shell/assets/fonts/`에도 있다).
- 기술 선택(GSAP, Lenis, three.js, WebP 프레임)과 쓰는 범위는 `docs/decisions/records/042-landing-workspace-and-motion-stack.md`를 따른다. 라이브러리는 실제로 쓰는 작업에서 설치한다.
- 검증은 변경 범위에 맞춰 `pnpm --filter @app/landing test`, `lint`, `typecheck`, `build` 중 필요한 명령을 선택한다.
