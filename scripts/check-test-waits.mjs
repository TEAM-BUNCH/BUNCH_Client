// 테스트에서 실제 시간을 기다리는 코드가 늘지 않게 파일별 상한 검사(docs/workflows/testing.md 「격리와 금지 사항」)
// 새로 쓰면 실패, 기존 사용처를 줄였으면 아래 상한도 같이 낮춤
// ponytail: 글자만 보므로 다른 파일에서 import한 대기 함수와 MSW `delay(ms)`는 못 잡음. 놓치는 사례가 쌓이면 lint 규칙으로 바꿈
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SOURCES = ['apps', 'packages', 'e2e'];
const SKIP = new Set(['node_modules', 'dist', 'ios', 'android', 'storybook-static']);
// 파일별 상한(2027-01-01 기준). 새 항목을 더하지 말고 가짜 타이머나 관찰 가능한 완료 조건으로 바꿈
const LIMITS = {
  'apps/admin/src/api/reports/queries.test.tsx': 1,
  'apps/admin/src/features/auth/components/LoginForm.test.tsx': 1,
  'apps/admin/src/features/members/components/MembersScreen.test.tsx': 1,
  'apps/web/src/app/(app)/bunches/search/BunchSearchRoute.test.tsx': 1,
  'apps/web/src/features/auth/components/AuthGate.push.test.tsx': 2,
  'apps/web/src/features/bunch-home/components/home/BunchHome.server.test.tsx': 3,
  'apps/web/src/features/bunch-home/components/home/CurrentBunchGate.shell.test.tsx': 1,
  'apps/web/src/features/bunch-home/components/menu/BunchMenuPrefetch.server.test.tsx': 1,
  'apps/web/src/features/bunch-home/components/notifications/BunchNotifications.test.tsx': 2,
  'apps/web/src/features/bunch-search/components/BunchSearch.test.tsx': 5,
  'apps/web/src/features/bundle/hooks/useCreateBundle.test.tsx': 1,
  'apps/web/src/features/bundle/hooks/useDraft.offline.test.tsx': 19,
  'apps/web/src/features/bundle/hooks/useDraft.offlineGuard.test.tsx': 5,
  'apps/web/src/features/bundle/hooks/useDraft.test.tsx': 1,
  'apps/web/src/features/feed/hooks/useBundleSheets.test.tsx': 1,
  'apps/web/src/features/feed/queries/advertisement.test.tsx': 1,
  'apps/web/src/features/my/components/profile/ProfileEditScreen.test.tsx': 1,
  'apps/web/src/features/my/components/withdrawal/WithdrawalRoute.test.tsx': 2,
  'apps/web/src/features/onboarding/queries/bunches.test.tsx': 1,
  'apps/web/src/features/photo-box/hooks/usePhotoBox.test.tsx': 2,
  'apps/web/src/features/photo-box/hooks/usePhotoUpload.test.tsx': 2,
  'apps/web/src/features/photo-box/lib/photoUpload.test.ts': 1,
  'apps/web/src/features/photo-box/lib/presignedUpload.test.ts': 1,
  'apps/web/src/shared/api/client/browserClient.test.ts': 1,
  'apps/web/src/shared/hooks/native/useNativeToastPresenter.test.tsx': 2,
};

// `setTimeout(` 뒤 두 번째 인자(지연). 콜백 모양과 줄바꿈에 상관없이 괄호 짝으로 찾음
const delayArgument = (text, start) => {
  let depth = 0;
  let from = -1;
  for (let index = start; index < text.length; index += 1) {
    const char = text[index];
    if ('([{'.includes(char)) depth += 1;
    else if (depth === 0 && ',)'.includes(char)) {
      if (from >= 0) return text.slice(from, index).trim() || '0';
      if (char === ')') return '0';
      from = index + 1;
    } else if (')]}'.includes(char)) depth -= 1;
  }
  return '0';
};

// 타이머를 감싼 `const wait = (ms) => …`·`function wait(ms)`의 이름. 타이머 전에 끝난 선언은 제외
const enclosingHelper = (text, timerIndex, parameter) => {
  const declaration = new RegExp(
    `(?:const|function)\\s+(\\w+)\\s*(?:=\\s*)?(?:async\\s*)?\\(\\s*${parameter}\\b`,
    'g',
  );
  return [...text.slice(0, timerIndex).matchAll(declaration)].findLast(({ index }) => {
    let depth = 0;
    for (const char of text.slice(index, timerIndex)) {
      if ('([{'.includes(char)) depth += 1;
      else if (')]}'.includes(char)) depth -= 1;
      if (depth < 0 || (depth === 0 && ';}'.includes(char))) return false;
    }
    return true;
  })?.[1];
};

// 0ms는 다음 차례로 넘기기만 해 제외
const countWaits = (text) => {
  let count =
    text.match(/\.waitForTimeout\(|from ['"](?:node:)?timers\/promises['"]/g)?.length ?? 0;
  for (const match of text.matchAll(
    /(?<![\w$.]|(?:window|globalThis)\.)(?:(?:window|globalThis)\.)?setTimeout\(/g,
  )) {
    const delay = delayArgument(text, match.index + match[0].length);
    if (delay === '0') continue;
    // 대기 함수는 선언 대신 부르는 곳을 셈
    const helper = /^\w+$/.test(delay) && enclosingHelper(text, match.index, delay);
    count += helper
      ? [...text.matchAll(new RegExp(`(?<!function\\s+|[\\w.])${helper}\\((?!0\\))`, 'g'))].length
      : 1;
  }
  return count;
};

// 정규식을 고치다 검사가 조용히 꺼지지 않게 매번 먼저 확인
for (const [text, expected] of [
  ['await new Promise((resolve) => setTimeout(resolve, 50));', 1],
  ['await act(() => new Promise<void>((resolve) => setTimeout(resolve, LIMIT_MS + 100)));', 1],
  ['await new Promise((r) => { setTimeout(r, 1_500); });', 1],
  [
    'const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));\nwait(300); wait(0);',
    1,
  ],
  ['await new Promise((resolve) => setTimeout(() => resolve(true), 5));', 1],
  ['await new Promise((resolve, reject) => setTimeout(resolve, 300));', 1],
  ['await new Promise((resolve: () => void) => window.setTimeout(resolve, 300));', 1],
  [
    'function wait(ms: number) { return new Promise((r) => setTimeout(r, ms)); }\nwait(1); wait(2);',
    2,
  ],
  [
    'const wait = (ms) => new Promise((r) => setTimeout(r, ms));\nconst sleep = (ms) => new Promise((r) => setTimeout(r, ms));\nawait wait(0);\nawait sleep(50);',
    1,
  ],
  [
    'function double(ms) { return ms * 2; }\nconst ms = 50;\nawait new Promise((r) => setTimeout(r, ms));',
    1,
  ],
  ['setTimeout(resolve, 50, 0);', 1],
  ['setTimeout(resolve, 0, 50);', 0],
  ['setTimeout(\n  () => finish(a, b),\n  50,\n);', 1],
  ["import { setTimeout as sleep } from 'node:timers/promises';", 1],
  ['await page.waitForTimeout(500);', 1],
  ['setTimeout(() => document.body.append(a, b));', 0],
  ['setTimeout(() => {\n  finish(a, b);\n}, 0);', 0],
  ['await new Promise((resolve) => setTimeout(resolve, 0));', 0],
  ['await act(() => vi.advanceTimersByTimeAsync(500));', 0],
]) {
  assert.equal(countWaits(text), expected, `대기 검사 자체 확인 실패: ${text}`);
}

const testFiles = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      return entry.name.startsWith('.') || SKIP.has(entry.name) ? [] : testFiles(path);
    }
    return /\.(test|spec)\.[cm]?[jt]sx?$/.test(entry.name) ? [path] : [];
  });

const counts = new Map(
  SOURCES.flatMap((source) => testFiles(join(ROOT, source))).map((file) => [
    relative(ROOT, file).split(sep).join('/'),
    countWaits(readFileSync(file, 'utf8')),
  ]),
);

const problems = [];
for (const [file, count] of counts) {
  const limit = LIMITS[file] ?? 0;
  if (count > limit) problems.push(`  - ${file}: ${count}곳(상한 ${limit})`);
  if (count < limit) problems.push(`  - ${file}: ${count}곳으로 줄었으니 상한 ${limit}도 낮추세요`);
}
for (const file of Object.keys(LIMITS)) {
  if (!counts.has(file)) problems.push(`  - ${file}: 없는 파일이니 상한 목록에서 지우세요`);
}

if (problems.length > 0) {
  console.error(
    `테스트에서 실제 시간을 기다리지 않습니다. 가짜 타이머나 findBy*·waitFor로 바꾸세요(docs/workflows/testing.md 「격리와 금지 사항」, 상한은 scripts/check-test-waits.mjs LIMITS):\n${problems.join('\n')}`,
  );
  process.exit(1);
}
