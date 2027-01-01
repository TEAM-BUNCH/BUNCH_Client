import { readFileSync } from 'node:fs';

let payload;

try {
  payload = JSON.parse(readFileSync(0, 'utf8'));
} catch {
  process.exit(0);
}

const prompt = payload.prompt ?? '';
const lowerPrompt = prompt.toLowerCase();
const suggestions = [];

const rules = [
  [
    /figma|피그마|(?:디자인|스크린샷|\b(?:design|screenshot)\b)[\s\S]*(?:구현|만들|\b(?:implement|build|code)\b)|(?:구현|만들|\b(?:implement|build|code)\b)[\s\S]*(?:디자인|스크린샷|\b(?:design|screenshot)\b)/,
    'implement-from-figma - 디자인 구현 요청이면 docs/workflows/development.md의 Figma·스크린샷 구현 흐름과 해당 SKILL.md를 읽고 적용한다. 질문·조사 요청은 구현으로 해석하지 않는다.',
  ],
  [/이슈.*(만들|작성|생성|발급|올려)|(create|open|new) issue/, 'prepare-issue - 이슈 폼 내용 정리'],
  [
    /deliver-work|(?:이슈|커밋).*(?:\bpr\b|풀리퀘스트)|(?:\bpr\b|풀리퀘스트).*(?:올리|올릴|올려)|(?:작업|변경).*(?:올리|올릴|올려|마무리|전달)/,
    'deliver-work - 현재 상태를 보고 이슈·커밋·PR 중 빠진 단계부터 안내, 단계마다 승인',
  ],
  [
    /handoff|핸드\s?오프|인계(?!\s?(?:는|를)?\s?(?:하지|안\s))|(?:새|새로운|다른|다음|별도)\s?(?:세션|대화)(?:에서\s?(?:해\s?줘|할래|할게)|(?:으로|로)\s?옮겨|(?:을|를)?\s?(?:열어|만들어|파)\s?줘|(?:에서|에|으로|로|을?\s?(?:열|만들|파)).{0,12}(?:하자|이어서|이어\s?[가할]|넘[겨기길]))|넘[겨기].{0,10}(?:새|다른)\s?(?:세션|대화)/,
    'handoff-session - 새 세션에 작업 넘기기와 이어받기. Orca·Paseo·herdr 등 자체 스킬이 있는 도구 안에서는 그 스킬과 양식 사용',
  ],
  [/commit|커밋/, 'prepare-commit - 커밋 메시지 초안'],
  [
    /review-pr|(?:\bpr\b|풀리퀘스트|pull request)\s*#?\d*.*(?:리뷰|review).*(?:달아|달기|달고|게시|(?:코멘트|comment)s?\s*(?:달|남|게시|올))|\bpr\s*#?\d+.*(?:리뷰|review)|(?:인라인|inline).*(?:리뷰|review|코멘트|comment)/,
    'review-pr - 올라온 PR을 리뷰하고 inline 코멘트까지 게시, --dry-run이면 게시 안 함',
  ],
  [/\bpr\b|pull request|풀리퀘스트/, 'prepare-pull-request - PR 제목과 본문 초안'],
  [/refactor|cleanup|dedupe|simplify|리팩터링|정리|중복/, 'refactor-code - 동작 보존 리팩터링'],
  [/review|리뷰/, 'review-changes 또는 review-code-quality - 변경 리뷰'],
  [/performance|성능|느림|느려/, 'diagnose-performance - 측정 기반 성능 진단'],
  [/e2e|playwright/, 'plan-e2e - E2E 범위 설계'],
  [
    /(?:스모크|smoke|playwright).*(?:설정|검증|확인|config)/,
    'verify-e2e-smoke - Playwright 설정·smoke 정렬 확인',
  ],
  [
    /(?:테스트|(?<![a-z])test).{0,15}(?:작성|추가|만들|보강|짜\s?줘|써\s?줘)|\b(?:write|add)\b.{0,20}\btests?\b/,
    'gen-tests - 단위·컴포넌트 테스트 작성',
  ],
  [
    /(?<!플랫|유니|이슈\s?)폼(?![가-힣]*팩터).{0,20}(?:구현|만들|추가|수정|고쳐)|\b(?:implement|build|add)\b.{0,20}\bform\b/,
    'implement-form-flow - 폼·검증·제출 구현',
  ],
  [
    /(?:페이지|화면|라우트|\broute\b|\bpage\b)(?:를|을|도)?\s*(?:새로|하나|한 개)?\s*(?:구현|만들어|추가)/,
    'create-page-feature - page·route 구현',
  ],
  [
    /(?:공용|공통|재사용).{0,10}컴포넌트.{0,15}(?:구현|만들|추가|분리|빼)/,
    'create-app-component(앱 안 재사용) 또는 create-ds-component(Figma에 정의된 UI)',
  ],
  [
    /(?:\bapi\b|엔드포인트|\bendpoint\b).{0,15}(?:연동|연결|붙여|붙이)/,
    'integrate-api - API 연동, 계약이 불명확하면 assess-api-contract 먼저',
  ],
  [
    /(?:openapi|swagger|스웨거).{0,20}(?:타입|\btypes?\b)/,
    'configure-openapi-types - OpenAPI 타입 생성 설정',
  ],
  [
    /(?:기획|기능|도메인|요구사항).{0,15}(?:범위|명세|스펙).{0,10}(?:정리|작성|잡아|나눠)/,
    'prepare-feature-scope - 구현 전 기능 범위 정리',
  ],
  [
    /아키텍처|(?:폴더|소유|의존|import)\s?(?:구조|위치|경계|방향)|architecture/,
    'review-architecture - 소유 경계·배치 판단',
  ],
  [/\bgen:|\bgenerator\b|제너레이터|생성기/, 'create-generator - Turbo generator 변경'],
];

for (const [pattern, suggestion] of rules) {
  if (pattern.test(lowerPrompt)) {
    suggestions.push(suggestion);
  }
}

// review-pr 요청은 PR 초안·일반 리뷰·작업 전달 추천과 겹치므로 단독 추천
const reviewPr = suggestions.find((item) => item.startsWith('review-pr'));

if (reviewPr) {
  suggestions.splice(0, suggestions.length, reviewPr);
}

if (suggestions.length > 0) {
  const additionalContext = `관련 skill:\n${suggestions.map((item) => `- ${item}`).join('\n')}\n선택·후속 실행 기준: docs/agent/bootstrap.md의 "요청에서 실행까지". 추천은 실행 승인이 아니다. 질문·조사·초안 요청의 범위를 유지하고, 구현 요청이면 필요한 후속 스킬·리뷰·검증까지 연결한다.`;
  console.log(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'UserPromptSubmit',
        additionalContext,
      },
    }),
  );
}
