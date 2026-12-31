# 랜딩 배포(Vercel)

운영 랜딩(`apps/landing`)은 web·어드민과 따로 Vercel 운영 프로젝트(`bunch-landing`)에 올린다. 운영 주소는 루트 도메인 `https://bunch.kr`이다(#921). 서비스 앱은 `app.bunch.kr`, 어드민은 `admin.bunch.kr`이라 루트를 랜딩이 쓴다. 백엔드가 없는 정적 페이지라 출처·쿠키 검사는 없다.

## 배포 흐름

`.github/workflows/landing-deploy.yml`이 배포한다. 구조는 [어드민 배포](./admin-deployment.md)와 같고, 세부 이유(job을 나누는 이유, 결과물 묶음 검사, 토큰을 넘기는 방식, 되돌리기)는 [web-deployment.md](./web-deployment.md)의 「배포 흐름」을 따른다.

- **자동**: develop → main PR이 머지되면(main push) 배포한다. 랜딩 빌드에 영향이 있는 경로(`apps/landing/**`, `packages/**`, 루트 패키지 설정)가 바뀔 때만 돈다. 같은 커밋의 main CI(`Frontend CI`)가 성공한 뒤에만 이어진다.
- **수동**: Actions 탭 → Landing Deploy → Run workflow. 「Use workflow from」은 반드시 `main`이고, 입력 `ref`에 배포할 커밋·태그·브랜치(기본 `main`, main에 있던 커밋, 그 커밋의 push CI가 성공했어야 함)를 넣는다. 첫 배포는 이 방법으로 한다.
- **블루그린 전환**: 새 버전을 운영 주소 없이 올리고(`--skip-domain`), 새 배포 주소에서 `/`가 열리고 `/robots.txt`가 수집을 허용하는지 확인한 뒤에만 운영 주소를 넘긴다(`vercel promote`). 미리보기 설정으로 빌드돼 검색에서 빠지는 버전은 운영 주소로 가지 않는다.
- **빌드 결과물 확인**: 화면 결과물(`.vercel/output/static/_next`)이 있어야 다음 단계로 넘어간다. 미리보기와 같이 `--standalone`으로 빌드한다.
- **되돌리기**: 대시보드의 Instant Rollback(또는 이전 배포 promote).

| job             | Vercel 토큰 | 저장소 코드 | 하는 일                                                                                                    |
| --------------- | ----------- | ----------- | ---------------------------------------------------------------------------------------------------------- |
| `wait-ci`       | 없음        | 없음        | 배포할 커밋의 main CI 성공 확인                                                                            |
| `settings`      | 있음        | 없음        | secret 확인 → 프로젝트 이름(`bunch-landing`) 확인 → `.vercel/project.json`만 다음 job에 넘김               |
| `build`         | 없음        | 실행        | main 커밋 확인 → 변조 가드 → 설치 → 공개 변수 확인 → `vercel build --prod --standalone` → 결과물 확인·묶음 |
| `deploy`        | 있음        | 없음        | 묶음 검사 후 풂 → 빈 `apps/landing` 폴더 → 새 버전 올리기 → `/`·`/robots.txt` 확인 → 운영 주소 전환        |
| `notify-search` | 없음        | 없음        | 운영 주소의 확인 파일을 읽은 뒤 IndexNow로 네이버·Bing 등에 알림(실패해도 경고만)                          |

## Vercel 운영 프로젝트(계정에서 직접, 한 번만)

web·어드민과 같은 방법으로 빈 프로젝트만 만든다(저장소 밖 빈 폴더에서 Vercel CLI 65.1.0의 `project create bunch-landing`, 팀 계정이면 `--scope <팀>`). 로컬 작업 폴더에서 `vercel link`·`deploy`를 실행하지 않는다.

| 항목                                                                 | 값                                                                               |
| -------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| 프로젝트 이름                                                        | `bunch-landing`(workflow가 이 이름을 확인)                                       |
| Framework                                                            | Next.js                                                                          |
| Git 연결                                                             | 없음(Actions로 배포)                                                             |
| Root Directory                                                       | `apps/landing`                                                                   |
| Include source files outside of the Root Directory in the Build Step | 켬                                                                               |
| Node.js Version                                                      | 24.x                                                                             |
| Deployment Protection                                                | Standard Protection(운영 도메인만 공개, 그 밖의 `*.vercel.app` 배포 주소는 보호) |

프로젝트 환경 변수는 쓰지 않는다. 빌드는 GitHub Actions에서 하므로 Vercel 프로젝트 변수가 빌드에 닿지 않는다.

### GitHub environment `production`

web·어드민과 같은 environment를 쓴다(Deployment branches는 `main`으로 제한).

| 종류     | 이름                               | 값                                                                                                |
| -------- | ---------------------------------- | ------------------------------------------------------------------------------------------------- |
| secret   | `VERCEL_LANDING_PROJECT_ID`        | `bunch-landing` 프로젝트 Settings → General의 Project ID                                          |
| secret   | `VERCEL_TOKEN`·`VERCEL_ORG_ID`     | web 배포와 같은 값(이미 있음)                                                                     |
| variable | `LANDING_GOOGLE_SITE_VERIFICATION` | 선택. Google Search Console HTML 태그 방식의 content 값. 도메인 속성(DNS TXT)으로 확인했으면 비움 |
| variable | `LANDING_NAVER_SITE_VERIFICATION`  | 선택. 네이버 서치어드바이저 HTML 태그 방식의 content 값                                           |

## 도메인 `bunch.kr`

1. Vercel `bunch-landing` 프로젝트 Settings → Domains에 `bunch.kr`과 `www.bunch.kr`을 추가하고, `www.bunch.kr`은 `bunch.kr`로 넘기게(Redirect) 정한다.
2. Vercel이 보여 주는 레코드(루트는 보통 A 레코드, `www`는 CNAME)를 `bunch.kr` DNS 관리처에 추가한다.
3. 인증서는 Vercel이 자동으로 발급한다.
4. DNS 관리처가 Cloudflare면 두 레코드를 DNS only(회색 구름)로 둔다. Cloudflare 프록시를 거치면 Vercel 인증서 발급과 HSTS가 Cloudflare 설정에 달리고, SSL 모드가 Flexible이면 Cloudflare와 Vercel 사이가 평문이 된다. 프록시를 써야 하면 SSL 모드를 Full(strict)로 둔다.

## 검색 노출과 메타데이터

- 운영 배포만 검색에 노출한다. 빌드 환경 변수 `SITE_INDEXING=enabled`일 때만 `robots.txt`가 수집을 열고, 그 밖(미리보기 `bunch-landing-dev.vercel.app`, 로컬 빌드)은 `robots.txt`가 전부 막고 페이지에 `noindex`를 넣는다(`src/constants/site.ts`의 `IS_INDEXABLE`). 수집을 막으면 로봇이 페이지의 `noindex`를 읽지 못해, 다른 곳에 링크된 미리보기 주소는 내용 없이 주소만 검색 결과에 남을 수 있다. 수집 차단은 색인 제외를 보장하지 않는다.
- 제목은 「번치 (BUNCH) - 함께한 순간이 모이는 곳」, 설명은 03 장면의 소개 문구(`SITE_DESCRIPTION`)다. 한글 이름으로도 찾고 무슨 서비스인지 읽히게 하려는 것이라 web 제목(`BUNCH`)과 다르다. canonical은 `https://bunch.kr/`이다. 공유 이미지·탭 아이콘은 web과 같은 파일(`public/images/og/default.png`, `src/app/favicon.ico`, `public/icons/`)이다. 상대 주소를 운영 주소로 바꾸는 기준은 `metadataBase`다(web의 [SEO](./seo.md) 「Metadata」와 같은 이유).
- 03~10 장면 글은 화면 크기를 잰 뒤 그려져 서버 HTML에 없다. 스크립트를 덜 실행하는 검색 로봇(네이버 등)을 위해 `src/app/(main)/_scenes/stage/SceneOutline.tsx`가 배치를 모를 때(서버 HTML, hydration 전)만 같은 문구를 숨긴 글로 담고, 장면이 그려지면 뺀다. 장면 문구를 바꾸면 이 파일도 고치며, `page.test.tsx`가 숨긴 글이 장면에 모두 있는지 대조한다.
- 첫 페이지는 구조화 데이터(JSON-LD)로 운영 주체, 사이트, iOS 앱을 알린다(`src/constants/structuredData.ts`). 무료 여부는 App Store 표시를 따르고, 평점처럼 확인되지 않은 값은 넣지 않는다.
- `public/llms.txt`는 AI가 읽는 짧은 서비스 소개다. AI 답변에 주는 효과는 검증되지 않았다. 용어나 기능 설명이 바뀌면 같이 고친다.
- 운영 주소로 전환한 뒤 `notify-search` job이 IndexNow로 네이버와 Bing 등에 첫 페이지를 다시 수집해 달라고 알린다. 내용이 바뀌었는지 비교하지 않고 운영 배포가 끝날 때마다 보낸다. 수집을 요청할 뿐 순위와는 관계없고, 실패해도 배포는 성공으로 두고 경고만 남긴다. 확인 파일은 `public/<32자리 값>.txt`이며 사이트에 공개하는 값이다. 바꾸면 workflow의 `INDEXNOW_FILE`도 고친다(`searchFiles.test.ts`가 대조).
- 구글은 IndexNow를 지원하지 않는다. 첫 배포 뒤 아래 「검색 등록」을 한 번 한다.
- `sitemap.xml`은 첫 페이지 하나다. 없는 주소는 404 화면(`src/app/not-found.tsx`)을 보여 주고 검색에서 뺀다.

### 검색 등록(계정에서 직접, 한 번만)

1. 네이버 서치어드바이저와 구글 서치 콘솔에 `https://bunch.kr`을 등록한다. HTML 태그 방식이면 content 값을 위 `production` variable에 넣고 다시 배포한 뒤 소유 확인을 누른다.
2. 두 곳에 `https://bunch.kr/sitemap.xml`을 제출한다.
3. Cloudflare 프록시를 켜 두었다면 AI 봇 차단 설정이 꺼져 있는지 확인한다. 켜져 있으면 `robots.txt`가 열려 있어도 AI 검색 로봇이 막힐 수 있다.

## 보안 헤더

`next.config.mjs`의 `headers`가 모든 응답에 붙인다(`src/lib/securityHeaders.mjs`). 기준은 web과 같고, 외부 출처는 Cloudflare 방문 통계와 미리보기 빌드의 피드백 위젯(`script-src blob:`, `connect-src`·`img-src`에 피드백 서버 출처)뿐이다. HSTS는 Vercel이 붙이므로 배포 뒤 응답 헤더로 확인한다. CSP 위반 보고(`report-uri`)는 두지 않아, 위반은 배포 뒤 브라우저 콘솔로 확인한다. `public/`의 영상 프레임·아이콘은 이름에 해시가 없어 하루 캐시 뒤 일주일은 받아 둔 것을 쓰며 뒤에서 확인한다.

## 배포 뒤 확인

- `https://bunch.kr`이 열리고 `https://www.bunch.kr`이 `https://bunch.kr`로 넘어가는지
- `https://bunch.kr/robots.txt`가 `Allow: /`와 sitemap 주소를 보여 주는지, 페이지 소스에 `noindex`가 없는지
- 카카오톡·슬랙에 링크를 붙였을 때 공유 이미지와 제목이 나오는지(카카오톡은 캐시가 있어 공유 디버거에서 지움)
- `curl -sI https://bunch.kr`의 응답에 `strict-transport-security`와 `content-security-policy`가 있는지
- 브라우저 개발자 도구 콘솔에 CSP 위반이 없는지
