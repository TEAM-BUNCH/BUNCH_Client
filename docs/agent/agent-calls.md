# 전용 에이전트 호출

전용 agent를 호출하기 전에 읽는다. 언제 반드시 호출하는지와 공통 계약은 `docs/agent/bootstrap.md`의 "필수 호출 기준"과 "공통 계약"이 기준이다.

## 역할과 호출 위치

- reviewer: 공통 기준 `docs/agent/roles/reviewer.md`, 호출하는 스킬·흐름 `prepare-commit`, `prepare-pull-request`, `review-pr`
- verifier: 공통 기준 `docs/agent/roles/verifier.md`, 호출하는 스킬·흐름 `verify-changes`(인계·release 전 독립 확인)
- debugger: 공통 기준 `docs/agent/roles/debugger.md`, 호출하는 스킬·흐름 버그 수정 흐름(원인 조사가 막힐 때)
- api-contract-reviewer: 공통 기준 `docs/agent/roles/api-contract-reviewer.md`, 호출하는 스킬·흐름 `integrate-api`, `implement-form-flow`
- ui-accessibility-reviewer: 공통 기준 `docs/agent/roles/ui-accessibility-reviewer.md`, 호출하는 스킬·흐름 `implement-from-figma`, `create-ds-component`, `create-app-component`, `implement-form-flow`, `create-page-feature`(UI 포함 시)
- route-reviewer: 공통 기준 `docs/agent/roles/route-reviewer.md`, 호출하는 스킬·흐름 `create-page-feature`
- security-reviewer: 공통 기준 `docs/agent/roles/security-reviewer.md`, 호출하는 스킬·흐름 `prepare-commit`, `prepare-pull-request`, `review-pr`, Figma 구현 흐름(보안 경계 변경 시)
- e2e-planner: 공통 기준 `docs/agent/roles/e2e-planner.md`, 호출하는 스킬·흐름 `plan-e2e`

Claude Code와 Codex의 adapter는 각각 `.claude/agents/`, `.codex/agents/`에 둔다.

## 호출 시점과 재리뷰

리뷰를 여러 번 순서대로 돌리면 결과를 기다리느라 작업이 끊긴다. 한 번에 병렬로 돌리고, 다시 맡기는 경우를 줄인다.

- 구현을 마치면 "필수 호출 기준"에 해당하는 role과 `bunch-reviewer`를 한 번에 병렬로 호출한다. `prepare-commit`·`prepare-pull-request`는 이 결과를 재사용한다.
- 리뷰 반영분을 다시 맡기는 경우는 셋뿐이다: Critical·Major를 고쳤을 때, 새 동작을 추가했을 때, 보안 경계를 건드렸을 때.
- 그 밖에 리뷰어가 제시한 방향대로 고친 Minor·Suggestion은 영향받는 테스트와 회귀 테스트로 확인한다. 계획·보고에는 "재리뷰 생략(이유)"로 적는다.
- 리뷰가 도는 동안 메인 세션은 리뷰 대상 파일을 바꾸지 않는 일을 계속한다. 작업 노트, PR 초안, 다음 이슈의 계약 확인, 브라우저 확인 준비가 해당한다. 리뷰 결과가 있어야 하는 일만 기다린다.
