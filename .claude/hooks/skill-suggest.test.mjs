import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const hook = fileURLToPath(new URL('./skill-suggest.mjs', import.meta.url));

function suggest(input) {
  const result = spawnSync(process.execPath, [hook], { input, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout ? JSON.parse(result.stdout).hookSpecificOutput.additionalContext : '';
}

test('Figma 링크·한국어·영문 디자인 구현 요청에 저장소 구현 스킬을 안내한다', () => {
  for (const prompt of [
    '이 1개의 디자인을 Figma에서 구현하세요. @https://www.figma.com/design/example?node-id=115-761&m=dev',
    'https://www.figma.com/file/example?node-id=1-2',
    '피그마 화면 구현해줘',
    'Implement this Figma design',
    'Implement this screenshot',
    'Build this design',
    'Turn this design into code',
    '첨부한 디자인을 구현해줘',
    '이 스크린샷처럼 화면을 만들어줘',
  ]) {
    const output = suggest(JSON.stringify({ prompt }));
    assert.match(output, /implement-from-figma/, prompt);
    assert.match(output, /docs\/workflows\/development\.md/, prompt);
  }
});

test('기존 커밋·PR 추천과 디자인 구현 추천을 함께 유지한다', () => {
  const output = suggest(JSON.stringify({ prompt: 'Figma 구현 후 커밋과 PR 준비' }));
  for (const skill of ['implement-from-figma', 'prepare-commit', 'prepare-pull-request']) {
    assert.ok(output.includes(skill), skill);
  }
});

test('관련 없는 요청에는 디자인 구현을 추천하지 않는다', () => {
  assert.equal(suggest(JSON.stringify({ prompt: '오늘 작업 상태 알려줘' })), '');
  assert.doesNotMatch(
    suggest(JSON.stringify({ prompt: '커밋 메시지 작성' })),
    /implement-from-figma/,
  );
});

test('키워드가 있는 질문에도 추천과 실행 승인을 구분하도록 안내한다', () => {
  for (const prompt of [
    'PR 자동화가 어떻게 동작해?',
    '커밋이 뭐야?',
    '성능 개선 방법만 설명해줘',
  ]) {
    const output = suggest(JSON.stringify({ prompt }));
    assert.match(output, /docs\/agent\/bootstrap\.md/, prompt);
    assert.match(output, /추천은 실행 승인이 아니다/, prompt);
    assert.match(output, /질문·조사·초안 요청의 범위를 유지/, prompt);
  }
});

test('이슈·커밋·PR을 이어서 올리는 요청에 작업 전달 흐름을 안내한다', () => {
  for (const prompt of [
    '이슈부터 pr까지 올려줘',
    '작업 끝났어 PR 올려줘',
    'PR 올려줘',
    '이 작업 올릴게',
    '작업 마무리해줘',
    'deliver-work',
  ]) {
    assert.match(suggest(JSON.stringify({ prompt })), /deliver-work/, prompt);
  }
});

test('상태 질문이나 관련 없는 "올려" 표현에는 작업 전달 흐름을 안내하지 않는다', () => {
  for (const prompt of [
    '버전 올려줘',
    '작업 올라갔어?',
    'PR 자동화가 어떻게 동작해?',
    '오늘 작업 상태 알려줘',
    'PR 본문에 이슈 번호 넣어줘',
    'PR 템플릿 만들어줘',
  ]) {
    assert.doesNotMatch(suggest(JSON.stringify({ prompt })), /deliver-work/, prompt);
  }
});

test('새 세션에 작업을 넘기거나 이어받는 요청에 세션 인계를 안내한다', () => {
  for (const prompt of [
    '이거 인계해줘',
    '인계해서 하자',
    '인계해서 새 세션에서 하자',
    '세션 인계 좀',
    '새 세션 열어서 하자',
    '새로운 세션에서 이어가자',
    '이 작업 넘겨줘 다른 세션에',
    '핸드오프 해줘',
    '인계받아서 이어서 해줘',
    '새 세션에서 이어서 하자',
    '다른 세션에 넘겨줘',
    '인계 메모 읽고 이어서 해줘',
    '새 세션에서 해줘',
    '새 세션 열어줘',
    '다음 세션에서 이어서 하자',
    '새 세션으로 옮겨줘',
    '인계 진행해줘',
    '/handoff-session',
  ]) {
    assert.match(suggest(JSON.stringify({ prompt })), /handoff-session/, prompt);
  }
});

test('세션을 언급만 하거나 앱의 세션을 다루는 요청에는 세션 인계를 안내하지 않는다', () => {
  for (const prompt of [
    '다른 세션에서 작업 중이야',
    '로그인 세션 만료 처리 고쳐줘',
    '새 세션 쿠키가 안 내려와',
    '새 세션 계속 끊겨',
    '새 세션에서 로그인이 계속 풀려',
    '새 세션에 토큰이 안 넘어가',
    '다른 세션에서 계속 작업 중이야',
    '별도 세션에서 이어지는 이슈야',
    '인계하지 말고 계속해',
    '다른 대화에서 말한 거 기억나?',
    '사진을 다음 화면으로 넘겨줘',
  ]) {
    assert.doesNotMatch(suggest(JSON.stringify({ prompt })), /handoff-session/, prompt);
  }
});

test('올라온 PR의 inline 리뷰 요청에 review-pr을 안내한다', () => {
  for (const prompt of [
    '/review-pr 12',
    'PR 리뷰 달아줘',
    'pr 리뷰 코멘트 게시해줘',
    '인라인 리뷰 해줘',
    'inline review comments 달아줘',
    'PR 12 리뷰해줘',
    '이 PR 인라인 리뷰 올려줘',
  ]) {
    const output = suggest(JSON.stringify({ prompt }));

    assert.match(output, /review-pr/, prompt);
    assert.doesNotMatch(output, /prepare-pull-request|review-changes|deliver-work/, prompt);
  }
});

test('일반 리뷰·PR 초안 요청에는 review-pr을 안내하지 않는다', () => {
  for (const prompt of [
    '코드 리뷰해줘',
    'PR 본문 써줘',
    '커밋 정리해줘',
    '리뷰어를 지정해줘',
    'PR 리뷰 코멘트 반영해줘',
    'PR 올려줘',
    'PR 리뷰해줘',
  ]) {
    assert.doesNotMatch(suggest(JSON.stringify({ prompt })), /review-pr/, prompt);
  }
});

test('구현·검증 요청에 맞는 작업 스킬을 안내한다', () => {
  for (const [prompt, skill] of [
    ['이 함수 테스트 추가해줘', 'gen-tests'],
    ['Add unit tests for this hook', 'gen-tests'],
    ['신고 폼 만들어줘', 'implement-form-flow'],
    ['회원가입폼 수정해줘', 'implement-form-flow'],
    ['설정 화면 추가해줘', 'create-page-feature'],
    ['알림 페이지를 새로 만들어줘', 'create-page-feature'],
    ['공용 컴포넌트로 빼줘', 'create-app-component'],
    ['알림 API 연동해줘', 'integrate-api'],
    ['Swagger 타입 생성 설정 바꿔줘', 'configure-openapi-types'],
    ['새 기능 범위 정리해줘', 'prepare-feature-scope'],
    ['이 폴더 구조 맞아?', 'review-architecture'],
    ['컴포넌트 생성기 고쳐줘', 'create-generator'],
    ['Playwright 설정 확인해줘', 'verify-e2e-smoke'],
  ]) {
    assert.ok(suggest(JSON.stringify({ prompt })).includes(skill), prompt);
  }
});

test('비슷한 낱말이 들어간 다른 요청에는 작업 스킬을 안내하지 않는다', () => {
  for (const prompt of [
    '플랫폼 추가 지원이 뭐야',
    '폼팩터 추가 설명',
    '테스트 결과 알려줘',
    '이 api 응답 뭐야',
    '화면이 이상해',
    'latest 버전 추가해줘',
    '화면에 버튼 추가해줘',
    '페이지네이션 추가해줘',
    '유니폼 추가해줘',
  ]) {
    assert.equal(suggest(JSON.stringify({ prompt })), '', prompt);
  }
  assert.doesNotMatch(
    suggest(JSON.stringify({ prompt: '이슈 폼 만들어줘' })),
    /implement-form-flow/,
  );
});

test('빈 입력과 잘못된 JSON은 조용히 건너뛴다', () => {
  assert.equal(suggest('{}'), '');
  assert.equal(suggest('invalid json'), '');
});
