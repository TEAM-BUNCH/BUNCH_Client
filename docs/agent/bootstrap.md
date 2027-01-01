# Agent Bootstrap

이 문서는 Claude Code와 Codex가 작업 전에 필요한 프로젝트 문서를 선택하는 기준이다. 전체 agent 활용 흐름을 처음 파악하려면 `docs/agent/overview.md`를 먼저 읽는다.

## 부트 순서

1. root `AGENTS.md`를 읽고, 작업 workspace에 `AGENTS.md`가 있으면 추가로 읽는다. Claude Code에서는 같은 위치의 `CLAUDE.md`가 각각의 `AGENTS.md`를 연결한다.
2. 이 bootstrap 문서를 읽는다.
3. 코드 변경·리뷰·리팩터링일 때만 Tier 1을 읽는다.
4. 구현·수정이면 `.agents/flows/before-change.md`로 작업 위치와 빠진 입력을 확인한다.
5. 작업 성격이 분명해지면 Tier 2와 surface reference를 필요한 만큼만 읽는다.

## Tier 1: 기본 로드

- `docs/workflows/development.md`: inspect-edit-verify 작업 흐름
- `docs/conventions/package-management.md`: pnpm workspace·패키지 경계
- `docs/workflows/verification.md`: 변경 범위별 검증 선택

## Tier 2: 필요 시 로드

- 폴더 배치, import, 공유 범위 판단: `docs/architecture/app-structure.md`
- 라이브러리 선택·도입(직접 만들기 전 확인): `docs/conventions/libraries.md`
- package 추가·workspace 경계·Turbo generator: `docs/architecture/repo-structure.md`, `turbo.json`, `docs/workflows/turbo-generators.md`
- 새 도메인·기능의 구현 범위 정리: `docs/workflows/feature-intake.md`, `docs/architecture/domain-ownership.md`, `docs/workflows/spec-writing.md`
- route·접근·redirect 판단: `docs/architecture/routing-and-access.md`
- React/TypeScript/스타일 작성: `docs/conventions/coding.md`
- 코드 품질·리팩터링 판단: `docs/code-quality/`
- hook 추출·구성: `docs/code-quality/component-logic.md`, `.agents/guides/hook.md`
- 보안 경계·취약점 검토: `docs/workflows/security-review.md`, `docs/agent/roles/security-reviewer.md`
- 컴포넌트 배치·API·접근성 판단: `docs/architecture/components.md`
- 로딩 스켈레톤 추가·수정: `docs/architecture/skeleton.md`
- 컴포넌트 조합 패턴 선택: `docs/architecture/component-patterns.md`
- 폼·포커스·터치·i18n·hydration 세부 기준: `docs/architecture/web-interface-guidelines.md`
- 애니메이션·전환 추가: `docs/architecture/motion.md`, 화면별 기록은 각 기능 스펙(`docs/specs/`)의 「모션」 절
- API, TanStack Query, 서버·브라우저 경계: `docs/architecture/data-layer.md`, `docs/workflows/api-integration.md`
- BFF·인증 쿠키·범용 프록시·CSRF: `docs/architecture/api-boundary.md`
- 테스트 작성·수정: `docs/workflows/testing.md`, E2E는 `docs/workflows/e2e-testing.md`
- 커밋 또는 PR 문구: `docs/conventions/commit.md`
- 문서·이슈·PR 본문·분석 보고 작성: `docs/conventions/writing.md`
- PR 리뷰·inline comment 게시: `docs/workflows/pr-review.md`, `review-pr`
- 이슈·브랜치·PR 라벨 자동화: `docs/conventions/git.md`
- CI 파이프라인·workflow 실패 대응: `docs/workflows/ci.md`
- 시크릿 스캔·변조 가드·CODEOWNERS·저장소 관리자 보안 설정: `docs/workflows/ci-security.md`
- Lighthouse 측정(PR·운영): `docs/workflows/lighthouse.md`
- Chromatic·Storybook 배포·디자인 토큰 동기화 workflow: `docs/workflows/ci-design-system.md`
- 정적 분석(SonarQube Cloud)·code scanning 차단: `docs/workflows/static-analysis.md`, 필수 체크는 `docs/workflows/ci.md`
- 디자인 시스템 컴포넌트: `docs/architecture/design-system-components.md`
- 아이콘 생성 파이프라인: `docs/architecture/design-system-icons.md`
- 네이티브 쉘·web↔native bridge: `docs/architecture/mobile-shell.md`(WebView·Safe Area, 네이티브 UI, 기능별 bridge는 `mobile-shell-*.md`), 실행·실기기 확인은 `docs/workflows/mobile-testing.md`, 배포 빌드는 `mobile-release-build.md`, 쉘 E2E는 `mobile-e2e.md`
- Tailwind·token·스타일 책임: `docs/architecture/styling-and-tokens.md`
- 성능·번들·리렌더 이슈: `docs/workflows/performance.md`
- web 공개 페이지 metadata·색인: `docs/workflows/seo.md`
- 가짜 서버 연동 현황·서버 명세 차이: `docs/workflows/mock-server-status.md`(영역별 API는 `mock-server-apis-*.md`, 명세 차이는 `mock-server-backend-gaps.md`)
- 로컬 실행·런타임·환경 변수: `docs/workflows/local-development.md`
- 웹 배포·홈 화면 앱(PWA): `docs/workflows/web-deployment.md`, 어드민 배포는 `docs/workflows/admin-deployment.md`, 랜딩 배포는 `docs/workflows/landing-deployment.md`, develop 미리보기는 `docs/workflows/preview-deployment.md`
- 화면 피드백 위젯(어드민·랜딩 미리보기, 팀원 핀·목록): `docs/workflows/admin-feedback.md`
- 초대 링크 진입·유니버셜 링크·초대 카드 번치 타입: `docs/workflows/invite-link-entry.md`, 화면은 각 `*.spec.md`
- 페이지·API·디자인 시스템 작업 순서: `.agents/guides/`의 해당 guide
- 구현 전·후 흐름: `.agents/flows/`의 해당 flow
- 장기적으로 방향을 제한하는 결정: `docs/decisions/README.md`
- 원인을 찾은 장애·측정한 성능 개선·도구 함정의 기록: `docs/troubleshooting/README.md`
- symbol·reference 탐색, Serena MCP 설정: `docs/agent/serena-mcp.md`
- agent가 직접 브라우저로 UI 확인: `docs/agent/agent-browser-mcp.md`
- agent가 React 컴포넌트·렌더 시간 확인: `docs/agent/react-devtools-mcp.md`
- Figma 링크·스크린샷으로 UI 구현: `docs/workflows/development.md`, `docs/workflows/figma-references.md`, `implement-from-figma`

## Surface reference

작업 대상 앱 또는 패키지의 `package.json`, `tsconfig.json`, 코드 구조를 먼저 확인한다. 설치되지 않은 라이브러리나 예정 구조를 현재 기준으로 가정하지 않는다. app·package의 위치와 역할은 `docs/architecture/repo-structure.md`에 있다.

## 읽기 범위

- 단순 질문에는 `AGENTS.md`와 이 bootstrap 문서만으로 답한다.
- 구현·리뷰·리팩터링은 Tier 1과 작업 유형에 맞는 Tier 2, 대상 surface만 읽는다.
- 작업 도메인이 정해진 뒤에는 해당 domain, feature, route 가까이의 코드·spec·test를 우선 확인한다. 관련 없는 문서를 한꺼번에 읽어 추측으로 연결하지 않는다.
- 아직 도입되지 않은 앱, 도메인, 라이브러리를 위한 reference는 미리 만들지 않는다. 반복되는 실제 맥락이 생길 때 추가한다.

## 전용 에이전트

전용 agent는 읽기 전용 조사·리뷰·검증 역할이다. 일반 구현은 메인 세션이 담당한다.

역할별 기준과 호출하는 스킬, 병렬 호출과 재리뷰 조건은 `docs/agent/agent-calls.md`에 있다. 전용 agent를 호출하기 전에 읽는다.

### 공통 계약

- 메인 세션이 변경 범위, 확인할 사용자 결과, 근거(Figma node·자료·명령)를 정해 넘긴다. 전용 agent는 자기 role 문서와 필요한 규칙만 읽는다.
- 결과는 확인 범위, 발견 사항, 근거, 미검증 공백 순으로 돌려준다. 코드·실행 결과에서 직접 확인한 것과 추론을 구분한다.
- 판정에 필요한 입력(Figma 화면, 렌더 결과, 권한, 재현 입력)이 없으면 통과로 쓰지 않고 `BLOCKED`나 검증 공백으로 남긴다. 코드만 읽은 결과는 시각 검증을 대체하지 않는다.
- 수정, 재검증, 최종 결론은 메인 세션만 책임진다.
- 전용 agent는 다른 agent를 호출하지 않는다. 스킬 문서의 호출 지시는 메인 세션이 따른다.
- 실제로 호출했을 때만 호출했다고 쓴다. Codex의 전용 agent는 role 문서를 재사용할 뿐 Claude 모델 프로세스가 아니다.

### 필수 호출 기준

아래 목록에 해당하는 변경이면, 완료를 보고하기 전에 메인 세션이 해당 role을 최소 한 번 호출한다. 사용자가 실시간으로 결과를 확인해준 것은 이 호출을 대체하지 않는다 — 사용자 피드백은 의도한 대로 나왔는지 확인하는 것이고, 전용 agent는 문서화된 규칙만으로 회귀·경계·계약 위반을 독립적으로 다시 보는 것이라 목적이 다르다.

- route·layout·접근 조건 변경: route-reviewer
- API 계약·query·mutation 변경: api-contract-reviewer
- UI·Figma 구현, 접근성 관련 변경: ui-accessibility-reviewer
- 인증·BFF·공개 범위·권한, 초대·업로드, bridge, 오류 수집, 환경 변수 변경: security-reviewer

단순 오탈자 수정, 문서 전용 변경, 한 파일의 사소한 조정에는 이 기준을 적용하지 않는다. 단, 보안 경계(인증·BFF·공개 범위·권한, 초대·업로드, bridge, 오류 수집, 환경 변수)를 바꾸면 한 파일·한 줄이어도 security-reviewer를 호출한다. 이 기준과 별개로 `prepare-commit`(코드 변경 커밋)과 `prepare-pull-request`(PR)는 계획·초안을 내기 전에 `bunch-reviewer`를 호출하되, 같은 변경을 이미 리뷰했으면 결과를 재사용하고 바뀐 부분만 다시 맡긴다. 기준은 각 skill 문서를 따른다. debugger와 e2e-planner는 완료 게이트가 아니라 조사·설계가 필요한 시점에 그때그때 호출한다.

## Skills

원본은 `.agents/skills/{skill-name}/SKILL.md`에 있다. 함께 읽을 guide·template과 이어서 쓸 스킬은 각 `SKILL.md`에 적혀 있고, 해당하는 것만 읽는다.

### 요청에서 실행까지

사용자가 스킬 이름을 따로 부르지 않아도 요청 의도와 실제 변경 범위로 아래 흐름을 선택한다. 해당 `SKILL.md`를 읽고 적용하며, 추천 목록을 보여준 뒤 사용자의 재호출을 기다리지 않는다. 명시적으로 지정한 스킬과 작업 범위를 우선한다.

- 질문·비교·조사·초안·읽기 전용 리뷰는 해당 범위만 수행한다. 키워드나 첨부 링크만으로 구현·수정·게시 요청으로 바꾸지 않는다.
- 추천 훅은 Claude Code와 Codex에 같이 걸린 보조 안내다. 추천이 없거나 빗나가도 이 문서의 작업 분류로 선택한다. 아래 흐름도 필수 입력과 권한이 확보된 단계까지만 진행한다.
- 복합 작업은 해당 단계만 조합한다. 이미 확인한 계약은 재사용하고, 모든 스킬을 일괄 로드하거나 같은 검증을 이유 없이 반복하지 않는다.
- 모든 구현·수정 요청은 `docs/workflows/development.md`의 "worktree를 만드는 기준"으로 작업 위치와 세션 수를 먼저 선택하고, `docs/conventions/git.md`에 따라 준비한다. 사용자가 worktree나 스킬을 따로 호출할 필요는 없다. 단일 작업은 feature 브랜치·현재 세션, 다른 작업 보존은 격리, 독립 작업 동시 구현은 "별도 세션 실행과 링크"까지 연결한다. 질문·조사에는 구현 세션을 시작하지 않는다.

- 새 기능·도메인 구현: 범위가 정리되지 않았으면 `prepare-feature-scope` → 해당 구현 스킬
- Figma·스크린샷 구현: `implement-from-figma` → `docs/workflows/development.md`의 전용 흐름
- page·route·layout 구현: `create-page-feature` → 포함된 폼·API·재사용 UI 스킬
- 폼·검증·제출 구현: `implement-form-flow` → 서버 연동이 있으면 API 흐름
- API 연동·query·mutation: 계약 미확인 시 `assess-api-contract` → 확정 후 `integrate-api` → `verify-api-integration`
- 앱 재사용 UI·공용 primitive: 실제 소유 범위에 따라 `create-app-component` 또는 `create-ds-component`
- 버그 수정: 재현·원인 확인 → 해당 구현 스킬 → 필요한 회귀 검증에 `gen-tests` → `docs/troubleshooting/README.md`의 기록 대상이면 기록. 원인 조사가 막히면 debugger 호출
- 리팩터링·성능 개선: 각각 `refactor-code` 또는 `diagnose-performance`. 성능 개선은 기준선 측정 → 수정 → 같은 조건의 재측정 → troubleshooting 기록
- 테스트 작성·수정: 단위·컴포넌트 테스트는 `gen-tests`, 핵심 흐름은 `plan-e2e` → 설정·smoke 변경 시 `verify-e2e-smoke`
- 검사 실행·검증만 요청: `verify-changes` → 변경 범위별 검증 스킬. 테스트 추가나 구현 수정으로 범위를 넓히지 않음
- GitHub 자동화·agent 문서 변경: 각각 `verify-github-workflows` 또는 `verify-agent-docs`
- 구조·공유 경계 판단: `review-architecture` → 구현 요청이면 결정한 소유 범위의 구현 스킬
- diff·코드 품질·명세 대조 리뷰: 각각 `review-changes`, `review-code-quality`, `verify-spec-sync`. 리뷰 결과만 보고
- 올라온 PR 리뷰·inline 코멘트 게시: `review-pr`. 독립 reviewer 리뷰와 기존 thread 확인 뒤 dry-run을 보여 주고 게시한다(`--dry-run` 인자를 주면 게시하지 않음)
- 생성기·OpenAPI 타입 생성 설정: 각각 `create-generator`, `configure-openapi-types` → 생성물과 consumer 검증
- 이슈·커밋·PR 준비: 각각 `prepare-issue`, `prepare-commit`, `prepare-pull-request`의 초안·리뷰·실행 조건
- 작업을 이슈부터 PR까지 올리기: `deliver-work`로 현재 단계를 점검한 뒤 위 세 스킬을 순서대로, PR 뒤에는 `review-pr`까지. 단계마다 승인을 새로 받고, PR 리뷰 단계는 주소 입력을 게시 요청으로 본다
- 지금 작업을 새 세션에 넘기거나 메모로 이어받기: `handoff-session`

구현·수정을 마치면 `verify-changes`와 위의 "필수 호출 기준"을 적용한다. 코드 변경이면 `bunch-reviewer`도 필수 role과 함께 병렬로 호출한다(`docs/agent/agent-calls.md`). 리뷰에서 수정한 부분은 영향을 받는 검증을 다시 실행한다. 검증만 요청받았으면 결과를 보고하며 수정으로 범위를 넓히지 않는다. 실제 실행 결과와 미검증 항목을 구분해 보고할 때 작업을 마친다. 미완료 인계는 `handoff-session`을 쓰고 기준은 `docs/workflows/development.md`를 따른다.

구현 요청을 이슈 발급·커밋·push·PR 게시 승인으로 해석하지 않는다. 게시나 인증이 막혔어도 독립적으로 완료할 수 있는 로컬 구현·검증은 계속한다.
