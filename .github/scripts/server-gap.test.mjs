// server-gap 확인. 실행: node --test .github/scripts/server-gap.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildMessage, periodOf, relevantDiff, trustedAuthors } from './server-gap.mjs';

const item = (overrides = {}) => ({
  server_pr: 359,
  app: '어드민',
  task: '스팟 사진 여러 장 입력',
  impact: '운영자가 추가 사진을 넣을 수 없음',
  evidence: 'apps/admin/src/a.tsx:1',
  ...overrides,
});
const build = (items, { checked = [345, 359], ...options } = {}) =>
  buildMessage(JSON.stringify({ items, checked }), {
    prs: [345, 359],
    from: '2026-12-30',
    to: '2026-12-30',
    runUrl: 'https://run.example',
    ...options,
  });

test('기간은 KST 전날 하루이고, 월요일에는 최근 2주, 일수를 주면 그만큼이다', () => {
  // 2026-12-31(목) 00:30 KST, UTC로는 아직 전날
  assert.deepEqual(periodOf(new Date('2026-12-30T15:30:00Z'), 0), {
    from: '2026-12-30',
    to: '2026-12-30',
  });
  assert.deepEqual(periodOf(new Date('2027-01-04T00:10:00Z'), 0), {
    from: '2026-12-21',
    to: '2027-01-03',
  });
  assert.equal(periodOf(new Date('2027-01-04T00:10:00Z'), 3).from, '2027-01-01');
});

test('서버 본 코드 변경만 남기고 마이그레이션·테스트·문서만 바꾼 PR은 비운다', () => {
  const file = (path) => `diff --git a/${path} b/${path}\n+x\n`;
  const kept = relevantDiff(
    file('src/main/kotlin/A.kt') +
      file('src/main/resources/db/migration/V1.sql') +
      file('src/test/kotlin/ATest.kt'),
  );
  assert.match(kept, /A\.kt/);
  assert.doesNotMatch(kept, /V1\.sql|ATest/);
  assert.equal(relevantDiff(file('docs/a.md') + file('src/test/kotlin/ATest.kt')), '');
  assert.equal(relevantDiff(''), '');
});

test('남은 일이 없으면 메시지를 만들지 않고, 지어낸 판정은 빼되 전부 그러면 멈춘다', () => {
  assert.deepEqual(build([]), { full: '', short: '' });
  assert.match(build([item(), item({ server_pr: 1 })]).short, /남은 일 1건/);
  assert.throws(() => build([item({ server_pr: 1 }), item({ app: '서버' })]));
});

test('대조하지 않은 서버 PR이 있으면 남은 일이 없어도 알린다', () => {
  assert.match(build([], { checked: [359] }).short, /대조하지 못한 서버 PR: #345/);
});

test('줄바꿈·멘션·링크로 메시지 모양을 바꾸거나 사람을 부르지 못한다', () => {
  const { short } = build([
    item({ task: '첫 줄\n# 제목 @everyone [로그인](https://evil.example)', evidence: 'a`b`' }),
  ]);
  assert.match(short, /첫 줄 # 제목/);
  assert.doesNotMatch(short, /@everyone|https:\/\/evil|\[로그인\]\(/);
  assert.match(short, /`ab`/);
});

test('항목이 많으면 Discord 길이 안에서 줄이고, 전체는 실행 요약에 남긴다', () => {
  const long = '가'.repeat(300);
  const { full, short } = build(
    Array.from({ length: 12 }, () => item({ task: long, impact: long })),
  );
  assert.ok(short.length <= 2_000);
  assert.match(short, /남은 일 12건/);
  assert.match(short, /외 \d+건: <https:\/\/run\.example>/);
  assert.equal(full.match(/근거:/g).length, 12);
});

test('판정 형식이 깨졌거나, 잘려서 안 보일 자리라도 비밀 값이 있으면 멈춘다', () => {
  const secret = `sk-ant-oat01-${'Ab3'.repeat(40)}`;
  assert.throws(() => buildMessage('', { prs: [], from: '', to: '' }));
  assert.throws(() => build(null));
  assert.throws(() => build([item({ task: 'sk-ant-oat01-abc' })]));
  assert.throws(() => build([item({ evidence: 'x'.repeat(60) + secret.slice(13) })], { secret }));
});

test('외부인과 삭제된 계정, Claude가 아닌 앱이 쓴 글은 넘기지 않는다', () => {
  const permissions = { member: 'write', outsider: 'read' };
  const logins = ['member', 'member', 'outsider', '', 'app/', 'app/dependabot', 'app/claude'];
  assert.deepEqual(
    [...trustedAuthors(logins, (login) => permissions[login])],
    ['member', 'app/claude'],
  );
});
