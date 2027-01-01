# CI

GitHub Actions가 PR과 push에서 검증을 실행한다. workflow 파일과 이 문서가 어긋나면 workflow 파일이 기준이다.

## Workflows

| Workflow                    | Trigger                                                                                                                                                                       | 역할                                                                                                                                                                                                                                                                                                                                           |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ci.yml`                    | `pull_request`, `push`(main, develop)                                                                                                                                         | `Frontend CI`. lint·typecheck, 테스트(4등분), build를 matrix job으로 나눠 돌리고 `Verify`가 모아 PR 댓글로 남긴다(아래 「CI 결과 댓글」). web 클라이언트 JS 크기(gzip)가 기준선보다 10% 넘게 커지면 경고한다(`docs/workflows/performance.md`)                                                                                                  |
| `e2e.yml`                   | `pull_request`, `push`(develop), `workflow_dispatch`                                                                                                                          | Playwright E2E. 바뀐 경로로 대상 앱을 골라 엔진별로 돌리고, `E2E Result`가 결과를 모은다(`docs/workflows/e2e-testing.md` 「CI 실행」)                                                                                                                                                                                                          |
| `e2e-production.yml`        | `workflow_run`(`Web Deploy` 성공), `workflow_dispatch`                                                                                                                        | 운영 주소(`https://app.bunch.kr`)에서 로그인 없이 도는 스모크(`e2e/production`). push 배포는 배포한 커밋, 수동 배포(`ref` 지정)는 main head의 spec으로 실서버 세션·접근 가드·초대 페이지를 확인한다. 비밀을 쓰지 않고 배포 결과에 영향이 없다                                                                                                  |
| `visual.yml`                | `pull_request`(web·design-system·`e2e/visual` 등 변경), `workflow_dispatch`(`update`), PR 라벨 `VISUAL`                                                                       | 시각 비교와 linux 기준 이미지 갱신. 필수 체크가 아니다(`docs/workflows/e2e-testing.md` 「시각 비교」)                                                                                                                                                                                                                                          |
| `lighthouse.yml`            | `pull_request`·`push`(develop) 중 web·packages·의존성·workflow 자신·보고 스크립트 변경                                                                                        | web을 runner 안에서 빌드해 Lighthouse로 재고 PR 댓글로 알린다. 실패시키지 않으며 경로 조건이 있어 필수 체크로 두지 않는다(`docs/workflows/lighthouse.md`)                                                                                                                                                                                      |
| `lighthouse-production.yml` | `workflow_run`(`Web Deploy` 성공)                                                                                                                                             | 운영 주소의 공개 페이지를 재고 develop → main 릴리스 PR에 댓글로 남긴다(`docs/workflows/lighthouse.md` 「운영 측정」). 배포 결과에 영향이 없다                                                                                                                                                                                                 |
| `mobile-shell.yml`          | `pull_request`·`push`(main, develop) 중 `apps/mobile-shell/**`·`packages/bridge/**` 변경, `workflow_dispatch`                                                                 | `Mobile Shell CI`. pnpm으로 따로 설치하는 `apps/mobile-shell`(결정 003)을 검사한다. 변조 가드 뒤 `pnpm install --frozen-lockfile`(Sentry CLI 다운로드 생략), `pnpm test`, `pnpm exec tsc --noEmit`을 실행하고 결과를 Summary 표로 남긴다. `expo lint`는 eslint가 설치돼 있지 않아 실행하지 않는다. 경로 조건이 있어 PR 필수 체크로 두지 않는다 |
| `mobile-e2e.yml`            | `push`(develop). `apps/mobile-shell`·`packages/bridge`·웹 `shared/bridge`·탭 바·탭 동기화·`mocks`·workflow 자신의 변경, `workflow_dispatch`                                   | `macos-26`에서 가짜 서버(MSW) 웹을 띄우고 E2E용 iOS 시뮬레이터 Release 빌드에 Maestro flow(`apps/mobile-shell/maestro`)를 실행한다. Maestro는 버전·SHA-256을 고정해 받는다. `known-issue` 태그 flow는 기본 실행에서 빠진다. 실패하면 Maestro 기록·웹 로그를 artifact로 올린다(결정 기록 029)                                                   |
| `security.yml`              | `pull_request`, `push`(main, develop), `workflow_dispatch`                                                                                                                    | gitleaks로 git 이력 전체의 시크릿 스캔. 시크릿이 있으면 실패(`docs/workflows/ci-security.md`)                                                                                                                                                                                                                                                  |
| `create-work-branch.yml`    | `issues: opened`(봇 제외, `authorize` job이 작성자의 저장소 권한을 API로 조회해 write 이상일 때만. org 멤버십이 비공개면 `author_association`이 CONTRIBUTOR로 와서 쓰지 않음) | 이슈 메타데이터·브랜치 자동 생성 후 Discord 알림 — `docs/conventions/git.md`                                                                                                                                                                                                                                                                   |
| `linear-card.yml`           | `issues: opened, closed, reopened`(봇이 연 이슈 제외, 작성자 권한이 write 이상일 때만), `pull_request: opened, reopened`(이 저장소 브랜치만, dependabot 제외)                 | 리니어 카드 생성과 진행·완료·취소 상태 반영. 규칙은 `docs/conventions/git.md` 「리니어 카드 자동 생성」                                                                                                                                                                                                                                        |
| `ai-fix.yml`                | `issues: labeled`(`AI` 라벨만, 라벨을 붙인 사람이 write 이상일 때만)                                                                                                          | Claude(`claude-code-action`)가 이슈의 작업 타입(fix·feat·refactor 등)대로 `<이슈번호>-<타입>/ai-<시각>` 브랜치에 커밋하고 `develop` 대상 PR을 연다. 요구나 원인이 불확실하면 이슈에 분석·질문만 남긴다. 머지는 사람이 하며 필수 체크를 그대로 거친다. 결과를 Discord로 알린다(아래 「AI 자동 작업」)                                           |
| `pr-metadata.yml`           | `pull_request`(열림·재오픈·ready·제목 수정·동기화)                                                                                                                            | PR 타입 라벨·assignee와 릴리스 본문 자동화. develop → main은 타입 검사 제외 — `docs/conventions/git.md`                                                                                                                                                                                                                                        |
| `branch-protection.yml`     | `main`을 대상으로 하는 `pull_request`                                                                                                                                         | 출발 브랜치가 `develop`이 아니면 실패 — `docs/decisions/records/005-branch-strategy.md`                                                                                                                                                                                                                                                        |
| `cache-cleanup.yml`         | `pull_request`(닫힘)                                                                                                                                                          | PR이 닫히면 그 PR이 만든 Actions 캐시를 삭제한다. `develop`·`main`의 캐시는 건드리지 않는다. PR 코드를 checkout하지 않는다. 포크 PR과 Dependabot이 닫은 이벤트는 토큰이 읽기 전용이라 건너뛰고, 남은 캐시는 7일 동안 쓰이지 않으면 GitHub가 지운다                                                                                             |
| `discord-notify.yml`        | `pull_request`(닫힘)                                                                                                                                                          | PR merge Discord 알림, webhook 없으면 스킵. 열림·재오픈·ready 알림은 제목 확정 뒤 `pr-metadata.yml`의 notify job이 보낸다                                                                                                                                                                                                                      |
| `discord-pr-conflict.yml`   | `push`(main, develop)                                                                                                                                                         | 기준 브랜치가 바뀌면 그 브랜치 대상 PR 중 충돌 상태(`CONFLICTING`)인 PR을 Discord로 알림. 열 때부터 충돌인 PR과 PR 쪽 push로 생긴 충돌은 다음 기준 브랜치 push 때 알린다. PR 코드를 checkout하지 않는다. webhook 없으면 스킵                                                                                                                   |
| `chromatic.yml`             | 모든 브랜치의 `push`(태그 제외) 중 design-system·Storybook 관련 변경                                                                                                          | 디자인 시스템 Storybook 시각 검토(Chromatic)와 스토리별 axe 접근성 검사(`docs/workflows/ci-design-system.md`)                                                                                                                                                                                                                                  |
| `codeql.yml`                | `pull_request`·`push`(main, develop), `workflow_dispatch`                                                                                                                     | CodeQL로 JavaScript·TypeScript 정적 보안 분석. 결과는 Security 탭에 남고, PR이 새로 만든 보안 경고는 ruleset의 code scanning 규칙으로 머지를 막는다(아래 「필수 체크」). 공개 저장소 전제(`docs/workflows/ci-security.md`)                                                                                                                     |
| `static-analysis.yml`       | `pull_request`·`push`(develop)                                                                                                                                                | SonarQube Cloud 정적 분석을 PR check·댓글로 알리고, 실패한 조건과 파일·줄을 Summary와 PR 코드 줄에 표시한다. 막지 않으며 필수 체크가 아니다(`docs/workflows/static-analysis.md`)                                                                                                                                                               |
| `storybook-deploy.yml`      | `push`(develop) 중 design-system·의존성·workflow 자신의 변경, `workflow_dispatch`                                                                                             | 디자인 시스템 Storybook을 GitHub Pages에 배포한다(`docs/workflows/ci-design-system.md`)                                                                                                                                                                                                                                                        |
| `sync-design-tokens.yml`    | `push`(`design-token`의 `tokens.json` 변경), `workflow_dispatch`                                                                                                              | 디자인 토큰 CSS를 만들어 `develop` PR을 열거나 갱신한다(`docs/workflows/ci-design-system.md`)                                                                                                                                                                                                                                                  |
| `openapi-drift.yml`         | `schedule`(매일 09:00 KST, 기본 브랜치), `workflow_dispatch`                                                                                                                  | 커밋된 생성 타입이 실제 OpenAPI 스펙과 어긋나면 갱신 PR을 연다. PR 필수 체크가 아니다(`docs/conventions/git.md` 「OpenAPI 타입 자동 PR」)                                                                                                                                                                                                      |
| `server-gap.yml`            | `schedule`(매주 월요일 09:10 KST, 기본 브랜치), `workflow_dispatch`(`days`, `notify`)                                                                                         | 서버 저장소 `dev`에 합쳐진 PR을 프론트 코드·이슈와 대조해 이슈 없이 남은 일을 Discord로 알린다. PR 필수 체크가 아니다(아래 「서버 변경 대조」)                                                                                                                                                                                                 |
| `web-deploy.yml`            | `push`(main, 웹 관련 경로만), `workflow_dispatch`(ref 입력, 기본 main, main에 있던 커밋만)                                                                                    | 운영 웹 블루그린 배포(`docs/workflows/web-deployment.md`)                                                                                                                                                                                                                                                                                      |
| `admin-deploy.yml`          | `push`(main, 어드민 관련 경로만), `workflow_dispatch`(ref 입력, 기본 main, main에 있던 커밋만)                                                                                | 운영 어드민 블루그린 배포(`docs/workflows/admin-deployment.md`)                                                                                                                                                                                                                                                                                |
| `landing-deploy.yml`        | `push`(main, 랜딩 관련 경로만), `workflow_dispatch`(ref 입력, 기본 main, main에 있던 커밋만)                                                                                  | 운영 랜딩 블루그린 배포(`docs/workflows/landing-deployment.md`)                                                                                                                                                                                                                                                                                |
| `preview-deploy.yml`        | `push`(develop, 경로 무관), `workflow_dispatch`(ref 입력, 기본 develop, develop에 있던 커밋만)                                                                                | develop 기준 미리보기 배포. 어드민·랜딩·웹 job을 따로 둠(`docs/workflows/preview-deployment.md`)                                                                                                                                                                                                                                               |

GitHub 공식 action은 런타임이 Node 24인 메이저를 쓴다(2026-11-24, #548). 지금은 checkout v7, setup-node v6, cache v6, upload-artifact v7, download-artifact v8이다(2026-12-02 Dependabot 묶음 업데이트 `8bad73e3`로 올림). 버전마다 바뀐 동작: checkout v6부터 인증 정보를 저장하는 위치가 바뀌고, v7은 `workflow_run`에서 fork PR checkout을 막는다. setup-node v5부터 `cache` 입력이 없어도 `package.json`의 `packageManager`를 보고 캐시를 자동으로 켜는 동작이 생겼다(적용되는 패키지 매니저는 setup-node 릴리스 노트 기준, 이 저장소는 `.github/actions/setup`이 `cache: pnpm`을 직접 지정). download-artifact v8은 해시가 맞지 않으면 실패한다. v5부터 `pattern`에 artifact가 하나만 걸리면 이름별 폴더 없이 `path`에 바로 풀므로, 이름별 폴더가 필요하면 `pattern` 대신 이름마다 받는다(`lighthouse.yml`). 서드파티 action은 커밋 SHA로 고정한다.

## AI 자동 작업

이슈에 `AI` 라벨을 붙이면 `ai-fix.yml`이 Claude로 작업 PR을 만든다. 공개 저장소라 이슈·PR·실행 기록을 누구나 볼 수 있다.

- 타입: 이슈 폼 「작업 타입」을 읽는다. 없으면 타입 라벨(`FEAT` 등), 그것도 없으면 `fix`로 본다(`.github/scripts/parse_issue.py`의 `ai_work`). 타입이 브랜치(`<번호>-<타입>/ai-<시각>`), 커밋 타입, PR 제목 접두사(`[Feat]` 등)와 Claude 지시를 정한다.
  - `fix`·`hotfix`는 원인을 확인한 가장 작은 수정, `feat`는 가까운 코드와 명세를 읽고 이슈 범위만 구현, `refactor`는 동작 보존이다.
  - 요구나 원인이 불확실하거나 화면 설계(Figma)·API 계약처럼 사람이 정할 것이 남으면 코드를 바꾸지 않고 확인한 내용·바꿀 위치·필요한 결정을 이슈 댓글로 남긴다. CI의 Claude는 Figma를 보지 못하므로 화면이 필요한 기능은 대개 여기서 멈춘다.
  - Discord 제보 봇이 연 이슈는 봇이 본문 「작업 타입」에 쓴 타입을 따른다. 그 밖의 이슈는 이슈 폼으로 타입을 고른 뒤 라벨을 붙인다.

- 라벨 전 확인: 이슈 본문과 팀원이 아닌 사람의 댓글을 읽고, 개인정보와 Claude에게 주는 지시(명령 실행·파일 열람 요청 등)가 없는지 본다. 라벨을 뗐다 다시 붙이면 그때까지의 댓글이 다시 전달된다.
- 준비: Claude GitHub App을 설치한다. `ai-fix` environment(배포 브랜치 `develop`)에 `CLAUDE_CODE_OAUTH_TOKEN`을, `ai-fix-notify` environment(배포 브랜치 `develop`)에 `DISCORD_BOT_TOKEN`(Discord 봇 토큰)을 둔다. environment를 만들고 배포 브랜치 제한을 먼저 건 뒤 secret을 넣는다. 이슈 이벤트는 기본 브랜치의 workflow로 돌아서 environment 제한을 통과한다.
- 과금: `CLAUDE_CODE_OAUTH_TOKEN`은 `claude setup-token`으로 발급한 Claude 구독 토큰이다. API 요금 없이 발급한 사람의 구독 사용량에서 차감된다. 모델은 지정하지 않는다.
- 입력: 이슈 본문과 `AI_FIX_MEMBERS`의 댓글만 Claude에 전달한다(`include_comments_by_actor`). 목록은 쓰기 권한자 중 지정한 사람이고, 목록 밖 쓰기 권한자도 라벨로 실행은 할 수 있다.
- 권한: Claude는 작업 폴더 안 파일 편집과 허용한 명령(`pnpm test`·`lint`·`typecheck`·`format`, `vitest`, web·admin·design-system·api-core의 `pnpm --filter <패키지> test`, `gh pr create`·`view`)만 쓴다. 커밋·push는 action의 스크립트가 Claude 전용 브랜치에만 한다. 실행 턴 60회, job 45분이 상한이다. env 정리(`CLAUDE_CODE_SUBPROCESS_ENV_SCRUB`)를 켜면 셸 명령이 bubblewrap·socat 격리 안에서 돌므로, workflow가 Claude 단계 전에 두 도구를 설치한다. 없으면 셸 명령이 모두 실패해 분석만 남는다. `--permission-mode acceptEdits`만으로는 편집이 거부돼(#817) `Edit(./**)`로 작업 폴더 안 편집을 직접 허용한다. 실행 설정 경로(`.git`·`.claude`·`.husky`·`.github`, `.mcp.json`·`.npmrc`·`.pnpmfile.cjs`)는 `--disallowedTools`로 막는다. 저장소의 `gh pr create` 확인 hook은 GitHub Actions에서 건너뛴다. 확인할 사람이 없어 확인 요청이 곧 거부가 되기 때문이다.
- PR은 Claude GitHub App 토큰으로 만들어 CI가 돈다. PR Metadata가 Claude PR(`claude[bot]`, `<번호>-<타입>/ai-…`)을 열 때 `AI` 라벨을 붙인다. `GITHUB_TOKEN`으로 붙인 라벨은 다른 workflow를 실행하지 않고, PR 라벨은 이슈 라벨 이벤트도 아니어서 자동 작업이 다시 돌지 않는다. 이 job의 토큰을 PAT나 App 토큰으로 바꾸면 이 전제를 다시 확인한다. 커밋·PR 서명 문구는 `.claude/settings.json`의 `attribution`과 프롬프트 지시로 막는다(`commitlint`의 `no-ai-attribution`).
- 제목: Claude가 구조화 출력(`--json-schema`)으로 명사형 이슈 제목을 낸다. 별도 `retitle` job이 한 줄·60자 이내이고 서식 문자가 없는지 확인한 뒤, `[Type] #번호 - ` 접두사를 유지해 이슈 제목을 바꾼다.
  - 이 이슈의 Claude 브랜치(`<번호>-<타입>/ai-…`)로 연 PR 제목도 `[Type] 제목`으로 맞춘다. PR Metadata는 PR을 열 때만 이슈 제목을 따르기 때문이다.
  - Claude에게는 이슈 편집 권한을 주지 않는다.
  - 스키마를 주면 Claude가 제목을 내지 못한 실행은 PR을 만들었어도 실패로 끝나고 실패 알림이 간다. 그때는 실행 기록과 PR을 함께 확인한다.
- 리뷰: CodeRabbit은 봇이 연 PR을 리뷰하지 않는다. 그래서 Claude PR이 생기면 `review`·`review-publish` job이 저장소 `review-pr` 스킬 기준으로 COMMENT 리뷰를 한 번 남긴다.
  - `review`: develop을 체크아웃하고, workflow가 PR 정보·diff·기존 thread를 `/tmp/ai-review/`에 미리 받는다. PR 코드는 받지도 실행하지도 않는다.
  - Claude는 읽기 전용 workflow 토큰만 받고 셸·웹을 쓰지 않는다. 입력 파일을 읽고 `payload.json` 하나만 쓴다(`--permission-mode default`, 저장소 편집·`.git`·`/proc` 읽기 거부). 실행 턴 40회, job 20분이 상한이다.
  - payload는 `.github/scripts/check-ai-review-payload.mjs` 검사를 통과해야 artifact로 올린다. 공개 저장소의 artifact는 누구나 받을 수 있기 때문이다.
  - 검사는 크기(60KB), payload 형식, inline 코멘트 수(10개), 비밀 값 모양 문자열(정규화 뒤 검사)을 본다. `review`에서는 구독 토큰 실제 값이 들어갔는지도 비교한다.
  - 통과하면 게시에 쓰는 필드만 남기고 `@` 멘션을 무력화한다. 모양 검사는 다른 문자로 바꾼 값까지는 못 잡는 심층 방어다.
  - `review-publish`: Claude가 없는 job이 artifact를 받아 같은 검사를 한 번 더 한 뒤 `publish-pr-review.mjs`로 게시한다. 쓰기 토큰(`pull-requests: write`)은 이 job에만 있다.
  - 게시는 COMMENT 리뷰뿐이다. 스크립트가 event를 고정하고, workflow 토큰의 PR 승인은 저장소 Actions 설정으로도 막혀 있다.
- 알림: 작업이 끝나면 별도 `notify` job이 이슈 본문의 `<!-- discord-thread-id: 숫자 -->` Discord 스레드에 봇 토큰으로 결과를 알린다. 제보 채널이 여러 개여도 토큰 하나로 쓴다. 표시가 없거나(직접 연 이슈 포함) 이슈 작성자가 `AI_FIX_MEMBERS`가 아니면 알리지 않는다. Discord 제보 봇(`TEAM-BUNCH/bunch-team-tools`)이 연 이슈의 작성자는 봇이 쓰는 GitHub PAT의 주인이므로 그 사람이 목록에 있어야 한다. 실행을 취소하면 알리지 않는다. 결과는 PR 생성, 브랜치만 올림(PR 만들기 링크), 분석·질문만 남김, 실패 넷이다.
- 브랜치: 이슈 폼으로 만든 이슈는 `create-work-branch.yml`이 만든 브랜치와 별개로 Claude 브랜치가 하나 더 생긴다. 쓰지 않은 이슈 브랜치는 PR을 머지한 사람이 지운다. 같은 이름의 브랜치가 이미 있으면 action이 `issue-<번호>-<시각>`으로 바꿔 PR 제목 자동 설정이 빠진다.

## 서버 변경 대조

`server-gap.yml`이 매주 월요일 아침 서버 PR을 읽고, 프론트에 남은 일을 Discord로 알린다. 서버 배포 소식을 받고도 이슈 없이 남는 일을 줄이려는 것이다.

- 기간: 지난 7일(KST, 오늘 제외) 동안 `dev`에 합쳐진 PR을 본다. 구독 사용량을 아끼려고 매일 돌리지 않는다. 실행이 실패했거나 급하면 수동으로 실행한다.
- 대상: `src/main` 코드를 바꾼 PR만 넘긴다. DB 마이그레이션·테스트·문서·CI만 바꾼 PR은 뺀다. 대상이 없으면 Claude를 부르지 않는다.
- 판정: Claude가 웹·어드민·앱·랜딩 코드와 이슈·PR을 읽는다. 이미 구현했거나 열린 이슈·PR이 다루는 일은 뺀다.
- 알림: 프론트 할 일 채널의 웹훅(저장소 secret `DISCORD_SERVER_GAP_WEBHOOK_URL`)으로 보낸다. 이슈는 만들지 않는다. AI 판정이라 틀릴 수 있으므로 근거 파일을 보고 사람이 등록한다. 안 하기로 한 일은 이슈를 「계획 없음」(Close as not planned)으로 닫으면 다시 알리지 않는다. 남은 일이 없으면 메시지를 보내지 않고, 실행이 실패하거나 시간을 넘기거나 서버 PR을 하나도 대조하지 못하면 실패로 알린다. 카드가 길면 뒤를 줄이고, 전체는 실행 요약에 남긴다.
- 수동 실행: `develop`에서 실행한다. `days`로 기간(1~14일)을 정한다. `notify`를 끄면(기본) 결과를 실행 요약에만 남긴다.
- 권한: Claude는 파일 읽기와 검색만 한다. 셸·웹·편집은 막고, workflow 토큰도 읽기만 준다. 서버 PR과 이슈는 `.github/scripts/server-gap.mjs`가 미리 받아 둔다. 공개 저장소라 외부인이 쓴 이슈·PR은 넘기지 않는다(쓰기 권한자와 Claude 앱이 쓴 것만). 메시지는 비밀 값 검사와 멘션·링크 무력화를 거친다.
- 하위 에이전트: PR이 많으면 나눠 맡긴다. action은 첫 답이 나오면 끝나므로 `CLAUDE_CODE_DISABLE_BACKGROUND_TASKS`를 켜서 하위 에이전트가 끝날 때까지 기다리게 한다. 끄면 하나도 대조하지 못한 채 끝난다(2027-01-01 확인).
- 과금: 「AI 자동 작업」과 같은 구독 토큰을 써서 발급한 사람의 사용량에서 빠진다.
- 전제: 서버 저장소가 공개라서 기본 토큰으로 읽는다(2027-01-01 확인). 비공개로 바꾸면 실행이 실패하고 실패 알림이 온다. 그때는 서버 저장소를 읽을 토큰을 따로 줘야 한다.

## 주제별 문서

- 시크릿 스캔·변조 가드·CODEOWNERS·공개 저장소 전제: `docs/workflows/ci-security.md`
- SonarQube Cloud 정적 분석: `docs/workflows/static-analysis.md`
- Lighthouse 측정(PR·운영): `docs/workflows/lighthouse.md`
- Chromatic·Storybook 배포·디자인 토큰 동기화: `docs/workflows/ci-design-system.md`
- E2E·시각 비교: `docs/workflows/e2e-testing.md`, 쉘 E2E: `docs/workflows/mobile-e2e.md`
- 운영 배포: `docs/workflows/web-deployment.md`, 어드민은 `docs/workflows/admin-deployment.md`, 랜딩은 `docs/workflows/landing-deployment.md`

## 필수 체크

`develop`·`main`은 같은 ruleset(`protection`)을 쓴다. 아래는 2026-12-28 GitHub API로 확인한 실제 설정이다. 지정은 저장소 관리자가 GitHub에서 한다.

| 체크                                          | 필수   | 막는 것                                                      |
| --------------------------------------------- | ------ | ------------------------------------------------------------ |
| `Verify`(`Frontend CI`)                       | 예     | lint·타입·테스트·빌드 실패                                   |
| `Secret scan`(`Security`)                     | 예     | 시크릿이 든 PR                                               |
| `CodeQL`(code scanning 결과)                  | 예     | PR이 새로 만든 경고                                          |
| `E2E Result`(`E2E`)                           | 아니요 | 실패해도 머지할 수 있다. 리뷰어가 결과를 직접 본다           |
| `Metadata`(`PR Metadata`)                     | 아니요 | 타입을 읽을 수 없는 PR 제목이면 실패하지만 머지할 수 있다    |
| `Validate Source Branch`(`Branch Protection`) | 아니요 | `main` 대상 PR의 출발 브랜치가 틀리면 실패하지만 막지 않는다 |

- `main`에는 이전 방식의 branch protection도 따로 켜져 있다(승인 1명, 필수 체크 없음).
- 머지 전에 PR 브랜치가 대상 브랜치의 최신 커밋을 포함해야 한다(「Require branches to be up to date」 켜짐). 승인 조건은 [ci-security.md](./ci-security.md) 「리뷰 강제와 계정 보안」을 본다.
- ruleset의 대상은 `develop`·`main`만 둔다. 모든 브랜치를 대상으로 하면 이슈 자동화의 작업 브랜치 push가 거절된다. `develop` 최신 커밋의 `Verify`가 아직 돌고 있을 수 있기 때문이다.
- `E2E Result`는 필수로 지정할 수 있게 만들어 뒀다(#626). E2E workflow는 PR마다 돌고, 문서·쉘만 바뀐 PR은 E2E job을 건너뛰고 통과한다. 그래서 체크가 오지 않아 막히는 PR이 없다.
- `Metadata`도 필수로 지정할 수 있다. `develop` → `main` 릴리스 PR은 타입 검사를 생략한다.
- `Validate Source Branch`를 필수로 지정하려면 `main` 전용 ruleset을 따로 만든다. 이 workflow는 `main` 대상 PR에서만 돌아서, 지금 ruleset에 넣으면 `develop` 대상 PR이 모두 대기 상태로 막힌다.
- CodeQL은 「Require code scanning results」 규칙이 아니라 필수 체크 `CodeQL`로 막는다. `codeql.yml`이 두 브랜치 대상 PR마다 돌고, 실행이 취소·실패해 결과가 없으면 PR이 기다린다. CodeQL을 다시 실행하면 풀린다. 어느 등급부터 막는지는 저장소의 code scanning 설정이 정하며 값은 확인하지 못했다(2026-12-28).
- CodeQL 경고는 write 권한자면 누구나 닫을 수 있다. 오탐은 PR 작성자가 아닌 리뷰어가 확인하고 Security 탭에서 사유를 골라 닫는다.
- 같은 PR·브랜치에 새 commit이 push되면 concurrency 설정이 이전 CI run을 취소한다.

### 릴리스 PR 검사 범위

같은 저장소의 `develop` → `main` 릴리스 PR은 `develop` push에서 같은 코드를 이미 검사하므로 무거운 job을 건너뛴다. `Frontend CI`의 검사 job, `E2E`의 엔진별 job, `Lighthouse` 측정, `Mobile Shell` 검사가 해당한다. job 단위로 건너뛰어 필수 체크는 통과로 남는다. `Verify`는 릴리스 PR에서 댓글을 남기지 않고, 같은 커밋의 `develop` push 실행(`Frontend CI`·`E2E`)이 끝나길 최대 약 38분 기다려 둘 다 성공일 때만 통과한다. push 실행이 실패했으면 그 실행을 다시 통과시킨 뒤 `Verify`를 다시 실행한다. 문서만 바뀌어 이 커밋의 `E2E` push 실행이 없으면 2분 뒤 `develop`의 가장 최근 `E2E` push 결과로 판정한다. 시간 안에 끝나지 않으면 실패하므로, push 실행이 끝난 뒤 `Verify`를 다시 실행한다. `E2E Result`는 건너뛴 E2E를 통과로 보고, push 결과는 `Verify`가 대신 확인한다. 포크의 `develop` 브랜치로 연 PR은 릴리스 PR로 보지 않고 모두 검사한다. 판정식은 네 workflow(`ci.yml`·`e2e.yml`·`lighthouse.yml`·`mobile-shell.yml`)에서 같게 유지한다. workflow 단위로 빼면 필수 체크가 오지 않아 머지가 막힌다. `CodeQL`은 code scanning 규칙이 결과를 기다리므로, `Secret scan`·`Validate Source Branch`·`Metadata`는 가벼우므로 그대로 돈다. `main` push도 `main` 캐시와 번들 기준선을 남기므로 그대로 돈다. `main`에만 있는 hotfix 커밋이 있으면 합친 결과는 릴리스 PR에서 검사되지 않는다. 릴리스 뒤 `main`을 `develop`에 합치는 흐름이라 위험은 낮다.

## CI 결과 댓글

`Frontend CI`는 PR에 단계별 결과 표를 댓글로 남긴다. 같은 PR에서는 새 댓글을 만들지 않고 기존 댓글을 갱신한다. 검사 job이 하나 실패해도 나머지는 끝까지 실행해서(`fail-fast: false`) 한 번에 모두 보여 준다. 각 job은 `변조 가드`(workflow 단계)와 `의존성 설치`(`.github/actions/setup`)를 먼저 실행하고, 하나라도 실패하면 그 job은 검사를 실행하지 않고 실패한다. 설치는 코드를 실행할 수 있는 단계라서 가드가 실패하면 하지 않는다.

- `ci.yml`은 `package.json`의 `verify`와 같은 검사에 PR 전용 커밋 메시지 검사(`pnpm exec commitlint --from <base> --to <PR head SHA>`)를 더해 실행한다. job 구성은 다음과 같다.
  - `Lint & Typecheck`: 생성물·catalog·agent docs·boundary·쓰지 않는 코드·커밋 메시지·format 검사를 먼저 실행한 뒤 `pnpm lint`, `pnpm typecheck`. 커밋 메시지는 PR에서만 base부터 head까지의 커밋을 `commitlint`로 다시 검사한다. 로컬 `commit-msg` hook을 건너뛴 커밋(GitHub 웹 편집, hook 설치 전, `--no-verify`)도 잡기 위해서다. PR은 merge commit으로 머지해 PR 안 커밋이 그대로 남고, 머지 커밋은 commitlint가 제외한다. 범위의 시작은 Test와 같은 `origin/<base>`다.
  - `Test 1/4`~`Test 4/4`: `pnpm test -- --shard=<n>/4 --passWithNoTests`. 가장 무거워 CI 전체 시간을 정하는 검사라, 패키지마다 테스트 파일을 4등분해 러너 4개에서 나눠 실행한다(2026-11-02 측정: 한 러너일 때 Test job 183초 중 테스트 155초, 2026-11-13 3등분 때 러너별 테스트 76~106초). 파일이 적은 패키지는 몫이 비어도 통과한다. PR에서는 `--changed=origin/<base>`를 더해 base 대비 바뀐 파일과 import로 이어진 테스트만 돌린다(아래).
  - `Build`: `pnpm build`(`NEXT_SKIP_TYPECHECK`로 next build 안의 타입 검사는 건너뜀). 타입 검사(`pnpm typecheck`, Next 생성 파일은 스크립트가 직접 만듦)는 `Lint & Typecheck` job에서 한다. 가장 오래 걸리던 build job(PR #350: 104~108초, 그중 TypeScript 20초)에서 타입 검사를 빼 CI 전체 시간을 줄이려는 배치다.
- 무거운 lint와 test를 한 러너에서 함께 돌리면 코어를 나눠 써서 서로 느려진다. 반대로 job을 너무 잘게 나누면 job마다 준비(checkout·설치 약 25초)가 반복되고, 조직의 동시 실행 한도 때문에 대기열이 길어진다. 그래서 정적 검사와 typecheck는 lint 러너에, build는 따로 묶었다.
- PR에서는 `Lint & Typecheck`·`Test`·`Build`의 Turbo 작업이 base 브랜치 대비 바뀐 패키지와 그 패키지에 의존하는 패키지만 실행한다(`turbo --affected`, `TURBO_SCM_BASE=origin/<base>`). 예를 들어 `packages/design-system`을 바꾸면 design-system과 web만 검사하고, 문서만 바꾸면 Turbo 작업이 없어 바로 통과한다. `turbo.json`, 공통 설정 패키지(`lint-config`·`ts-config`), 의존성처럼 여러 패키지에 걸친 변경은 해당 패키지 전부를 고른다. `develop`·`main` push는 전체를 실행해서 PR에서 빠진 조합을 머지 뒤에 다시 확인한다.
- PR의 단위 테스트는 패키지 단위(`--affected`) 안에서 한 번 더 고른다. Vitest `--changed=origin/<base>`가 바뀐 파일을 import하는 테스트만 실행한다(2026-11-13 로컬: `shared/lib/image/photoCrop.ts` 하나를 바꾸면 web 247개 파일 중 27개, 7.7초). 테스트가 직접 import하지 않는 파일은 바뀌면 전체를 돌린다: vitest·vite 설정, `pnpm-lock.yaml`·`pnpm-workspace.yaml`(의존성 변경), web·admin·landing의 `vitest.setup.*`·`tsconfig*.json`, landing의 `globals.css`·`tokens/tokens.css`·`public/*.txt`(`forceRerunTriggers`). vitest 기본값의 `package.json`은 뺐다. script 한 줄만 추가해도 web 300개 파일이 전부 돌았기 때문이다(2026-11-16 로컬, #410 브랜치: 빼면 187개). 의존성을 바꾸면 `pnpm-lock.yaml`도 바뀌어 전체가 돈다. workspace의 `exports`·`imports`만 바꾸면 전체가 돌지 않으므로 typecheck로 확인한다. 가짜 서버(`src/mocks/**`)는 조건에 넣지 않고 `@/mocks/server`를 import한 테스트만 고른다. API PR은 거의 늘 handler를 바꿔 매번 전체가 돌았기 때문이다(2026-11-13 로컬, threads: handler 하나를 바꾸면 web 254개 파일 중 63개, 30.1초. 전체는 53.8초). 그래서 가짜 서버 응답에 기대는 테스트는 `@/mocks/server`를 직접 import한다([testing.md](./testing.md)). `develop`·`main` push는 전체를 실행한다.
- 이전 기록: ESLint는 파일 내용 기준 캐시를 썼다(`eslint . --cache --cache-strategy content`, 패키지마다 `.eslintcache`, gitignore). CI는 PR에서만 `develop`·`main` push가 저장한 캐시를 이어 받고, push는 캐시를 받지 않고 검사한 뒤 저장한다. push도 Turbo 캐시가 맞은 패키지는 ESLint를 다시 실행하지 않으므로, 그 패키지의 `.eslintcache`는 이번 저장에 들어가지 않는다(PR에서 그 패키지의 캐시 효과만 줄고 결과는 같다). 다른 파일의 타입이 바뀌어도 캐시된 파일의 타입 기반 규칙 결과는 갱신되지 않으므로, PR에서 놓친 경우는 머지 뒤 push 전체 검사에서 잡는다. 키는 `eslint-<OS>-<pnpm-lock.yaml·lint-config·eslint 설정 해시>-<SHA>`라 규칙이나 의존성이 바뀌면 새로 만든다(2026-11-13 로컬 web: 캐시 없음 19.1~19.3초, 변경 없음 1.7~2.0초, 파일 하나 변경 3.5~3.6초). 로컬 `pnpm lint`도 같은 캐시를 쓴다. 결과가 의심스러우면 `.eslintcache`를 지우고 다시 실행한다. #684에서 oxlint로 옮기며(결정 037) 캐시 단계를 지웠다. oxlint는 캐시 없이 전체를 검사한다(2026-12-02 로컬 `pnpm lint --force` 14.8초).
- 루트 `pnpm lint`는 `oxlint --ignore-pattern 'apps/**' --ignore-pattern 'packages/**'`(루트 파일), `check:tailwind`, `check:mock-imports`(가짜 DB를 쓰는 테스트의 서버 import), `check:contracts`(응답 스키마의 생성 계약 연결 또는 미연결 이유), `check:feature-exceptions`(feature 예외 import 개수 상한), `check:file-size`(web·쉘·admin·landing·feedback-widget의 300줄 초과 파일 경고), `check:test-waits`(테스트의 실제 시간 대기 개수 상한)를 먼저 실행하고 `turbo lint`를 마지막에 둔다. CI가 붙이는 `--affected`가 `turbo lint`에만 전달되게 하려는 순서다. 앞의 검사는 각각 몇 초라 PR에서도 전체를 검사한다.
- 검사마다 단계(step)를 따로 둔다. 각 단계는 `!cancelled()`와 준비 성공을 조건으로 실행돼서, 앞 단계가 실패해도 다음 검사까지 결과가 나온다. 하나라도 실패하면 그 job은 실패한다.
- PR 댓글의 검사별 결과는 각 검사 job이 마지막에 단계 결과(`steps.<id>.outcome`)를 `ci-result-<lint|test-1|test-2|test-3|test-4|build>.json` artifact(보관 1일)로 올리고, `Verify`가 내려받아 만든다. Actions API의 job `steps`는 비어서 돌아와 쓰지 않는다. 표는 변조 가드·의존성 설치(모든 job 합산: 하나라도 실패면 실패, 하나라도 생략이면 생략)부터 실행 순서로 13줄이고, 「Test」 줄은 shard 4개를 같은 방식으로 합산한다. 가드나 설치가 실패한 job의 검사는 생략으로 보이고, 그 사실을 표 위에 안내한다. 결과 파일이 없는 job은 `-`로 표시한다.
- 표 아래 「앱별 결과」는 web·admin·landing·design-system·공통 패키지별 lint(패키지)·typecheck·test·build 결과다. 검사 job이 `TURBO_RUN_SUMMARY`로 남긴 turbo 실행 요약(`.turbo/runs`)을 `turbo-runs/`로 옮겨 같은 artifact에 올리고, `Verify`가 패키지·작업별 종료 코드를 모은다. PR에서 바뀌지 않아 `--affected`로 빠진 칸과, 앞 작업이 실패해 turbo가 실행하지 않은 칸은 생략이다. 루트 oxlint·oxfmt 같은 turbo 밖 검사는 위 단계 표에만 있다. 판정은 이 표가 아니라 `Verify` 결과 기준이다.
- `verify`에 검사를 더하거나 빼면 `ci.yml`의 검사 단계, 결과 기록 단계(`Record check results`)의 JSON, 댓글 표(`rows`)를 함께 고친다. `rows`의 첫 값은 matrix `id`(모든 job 합산이면 `all`, Test shard 4개 합산이면 `test`), 둘째 값은 단계 `id`와 같아야 한다.
- 댓글은 같은 저장소 안의 PR에서만 남긴다. 포크와 Dependabot PR은 토큰이 읽기 전용이라 댓글을 쓸 수 없어서 건너뛴다. 이때도 `Verify` 체크의 성공·실패는 그대로 나온다.
- ruleset의 필수 체크 입력란에는 job 이름인 `Verify`를 지정한다. Actions 화면에서는 `Frontend CI` workflow 안에 표시된다. 댓글은 `Verify` job의 한 단계이고, 댓글 작성이 실패하거나 2분을 넘겨도 판정에는 영향이 없다(`continue-on-error`, 단계 `timeout-minutes: 2`).

## 빌드 캐시

`Frontend CI`는 `actions/cache`로 Turbo 캐시(`.turbo/cache`)와 Next.js 빌드 캐시(`apps/web/.next/cache`)를 이어 받는다. Turbo는 입력이 같은 패키지의 lint·typecheck·test·build 결과를 재사용해서 바뀐 앱만 다시 실행한다. Next 캐시는 Turbo 출력에서 제외되어 있어 따로 둔다.

- 캐시가 없거나 맞지 않으면(첫 실행, 소스·`pnpm-lock.yaml` 변경으로 Next 캐시 키가 달라진 경우, 7일 이상 미사용으로 만료) 해당 부분을 다시 실행하므로 느려질 뿐 결과는 같다. 캐시 서비스 오류는 경고로만 처리되어 CI를 실패시키지 않는다.
- Turbo 캐시는 검사 job마다 키를 나눈다(`turbo-<OS>-<lint|test-1|test-2|test-3|test-4|build>-<SHA>`). 여러 job이 같은 키를 동시에 저장하면 하나만 저장되기 때문이다.
- Turbo 캐시는 `develop`·`main` push에서만 저장하고, PR은 base 브랜치 캐시를 받기만 한다. PR마다 저장에 20초 넘게 걸려 가장 늦게 끝나는 build job을 늘렸기 때문이다(2026-11-13 PR #348: 24초). 그래서 같은 PR에 다시 push하면 이전 push에서만 바뀐 패키지(예: design-system을 고친 뒤 web만 다시 고친 경우)는 다시 실행된다. 결과는 같다.
- 저장은 `actions/cache/save`로 각 job 끝에 따로 둔다. 기본 자동 저장은 job이 성공해야 실행되므로 검사 결과와 상관없이 저장한다(Turbo는 성공한 작업의 결과만 캐시한다). 변조 가드나 설치가 실패하면 그 job은 저장 전에 멈춘다.
- Turbo 캐시가 hit한 작업은 다시 실행하지 않고 이전 로그만 재생한다. 입력(소스, 의존성, `turbo.json`)이 같을 때만 hit하므로 검증을 건너뛰는 것은 아니다. 의심스러우면 Actions의 Caches에서 해당 캐시를 지우고 다시 실행한다.
- Turbo 캐시 키에 커밋 SHA를 쓰므로 push마다 항목이 새로 저장된다. PR이 만든 캐시(Next 빌드 캐시 등)는 PR이 닫히면 `cache-cleanup.yml`이 지워서 쌓이지 않게 한다. `develop`·`main`에 push되며 저장된 캐시는 정리하지 않고 아래 한도에 의한 삭제에 맡긴다. 저장소 캐시 한도(10GB)를 넘으면 오래된 항목부터 지워진다.
- Next 캐시는 빌드가 성공한 실행에서만 저장한다. 중간에 실패한 빌드의 부분 캐시가 그 키에 고정되지 않게 하려는 것이다.
- Build 단계는 `NEXT_SKIP_TYPECHECK=true`로 `next build` 안의 타입 검사를 건너뛴다(`next.config.mjs`의 `typescript.ignoreBuildErrors`). `Lint & Typecheck` job의 TypeScript 단계(`pnpm typecheck`)가 타입 검사를 따로 하고(TS 7, next build 안의 검사는 TS 6. 결정 036), 두 job은 서로 기다리지 않아 각 결과가 따로 보인다. 배포 빌드(Vercel·`web-deploy.yml`)에는 이 값이 없어 그대로 검사한다.
- 웹 번들 크기 기준선도 Actions 캐시다(`bundle-size-<OS>-<브랜치>-<SHA>`, `docs/workflows/performance.md`). `develop`·`main` push 빌드만 저장한다.
- Turbo 설정(`turbo.json`)의 `outputs`·`inputs`·`env`를 바꾸면 캐시가 틀린 결과를 재사용하지 않는지 확인한다.

## 로컬 재현

Web의 `next-env.d.ts`와 `.next/`는 자동 생성물이므로 Git에서 제외한다. `pnpm --filter @app/web typecheck`는 `next typegen && tsc --noEmit` 순서로 실행해 새 checkout에서도 필요한 선언과 route 타입을 먼저 생성한다. `next dev`와 `next build`도 이 파일을 생성하며, `next-env.d.ts`를 직접 편집하지 않는다.

`check:generated`는 디자인 시스템의 SVG → TSX 아이콘 동기화(`icons:check`), barrel·컴포넌트 구조, web feature barrel(`gen-feature-barrels.mjs --check`), 디자인 토큰 CSS를 검증한다. 아이콘 원본을 바꾸면 `pnpm --filter @app/design-system icons:build`로 TSX와 barrel을 함께 갱신한다.

```bash
pnpm install --frozen-lockfile
pnpm verify
```

E2E:

```bash
pnpm e2e:typecheck
pnpm e2e:install
pnpm e2e
```

CI의 E2E job은 Playwright 공식 이미지(`mcr.microsoft.com/playwright:v<버전>-noble`) 안에서 돌아 브라우저와 OS 패키지를 설치하지 않는다(러너 apt 미러가 느리면 설치에만 9분 넘게 걸린 적이 있음). 이미지 태그는 `pnpm-workspace.yaml` catalog에 정확한 버전으로 고정한 `@playwright/test`와 같아야 하며(범위로 두면 lockfile 갱신만으로 어긋난다), 다르면 브라우저 실행 파일을 찾지 못해 실패한다. 버전을 올릴 때 두 곳을 함께 바꾼다. 로컬은 위 `pnpm e2e:install`로 브라우저를 받는다.

## CI 실패 시

1. 실패한 job을 먼저 확인한다. `Verify`는 결과만 모으므로 `Frontend CI`의 검사 job(`Lint & Typecheck`·`Test n/4`·`Build`)과 `E2E` 중 어느 것이 실패했는지 본다.
2. `Verify` 실패면 `pnpm verify`를 로컬에서 재현해 어떤 하위 명령(`check:suspicious`, `check:generated`, `check:catalog`, `check:agent-docs`, `check:boundaries`, `check:unused`, `format:check`, `lint`, `typecheck`, `test`, `build`)이 실패했는지 좁힌다. `변조 가드` 단계가 실패했다면 `docs/workflows/ci-security.md` 「변조 가드와 CODEOWNERS」를 먼저 확인한다.
3. `E2E` 실패면 실패한 엔진의 `playwright-report-<엔진>`, `test-results-<엔진>` artifact(엔진은 `chromium`·`webkit`)를 확인한다.

## 이슈·PR 자동화

이슈 생성 시 브랜치 자동 생성, PR의 라벨·assignee 자동화, 브랜치 네이밍 규칙은 `docs/conventions/git.md`를 확인한다.
