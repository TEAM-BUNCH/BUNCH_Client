// server-gap 확인. 실행: node --test .github/scripts/server-gap.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildMessage, periodOf, relevantDiff, trustedAuthors } from './server-gap.mjs';

const item = (overrides = {}) => ({
  server_pr: 359,
  app: '어드민',
  task: '스팟 사진 여러 장 입력',
  impact: '운영자가 추가 사진을 넣을 수 없음',
  evidence: 'apps/admin/src/features/spots/components/form/SpotForm.tsx:1',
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

test('기간은 KST로 오늘을 뺀 지난 7일이고, 일수를 주면 그만큼이다', () => {
  assert.deepEqual(periodOf(new Date('2027-01-04T00:10:00Z'), 0), {
    from: '2026-12-28',
    to: '2027-01-03',
  });
  // 2026-12-31 00:30 KST, UTC로는 아직 전날
  assert.deepEqual(periodOf(new Date('2026-12-30T15:30:00Z'), 1), {
    from: '2026-12-30',
    to: '2026-12-30',
  });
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

const cardOf = (...args) => {
  const { embeds, allowed_mentions: mentions } = JSON.parse(build(...args).card);
  assert.deepEqual(mentions, { parse: [] });
  return embeds[0];
};

test('할 일마다 한 칸에 문제와 서버 PR·근거 파일 링크를 보인다', () => {
  const card = cardOf([item(), item({ app: '웹', server_pr: 345, evidence: '근거 없음' })]);
  assert.equal(card.title, '프론트에 남은 일 2건');
  assert.equal(card.description, '12/30 서버 변경 기준');
  assert.deepEqual(
    card.fields.map(({ name }) => name),
    ['웹 · 스팟 사진 여러 장 입력', '어드민 · 스팟 사진 여러 장 입력'],
  );
  assert.match(card.fields[0].value, /`근거 없음`/);
  assert.match(
    card.fields[1].value,
    /\[서버 #359\]\(\S+\/pull\/359\) · \[SpotForm\.tsx\]\(\S+\/blob\/develop\/apps\/admin\/\S+\/SpotForm\.tsx#L1\)/,
  );
});

test('폴더 이름의 괄호가 링크를 깨지 않고, 없는 파일이나 밖을 가리키는 경로는 링크로 만들지 않는다', () => {
  const valueOf = (evidence) => cardOf([item({ evidence })]).fields[0].value;
  assert.ok(
    valueOf('apps/web/src/app/(app)/@overlay/(.)photos/[photoId]/page.tsx:3').endsWith(
      '/apps/web/src/app/%28app%29/%40overlay/%28.%29photos/%5BphotoId%5D/page.tsx#L3)',
    ),
  );
  assert.match(valueOf('apps/web/src/none.tsx:1'), /`apps\/web\/src\/none\.tsx:1`$/);
  assert.match(valueOf('apps/../package.json:1'), /`apps\/\.\.\/package\.json:1`$/);
});

test('이모지 중간에서 잘려도 깨진 문자를 남기지 않는다', () => {
  const { name } = cardOf([item({ task: `${'가'.repeat(118)}😀끝` })]).fields[0];
  assert.ok(name.isWellFormed());
});

test('남은 일이 없으면 메시지를 만들지 않고, 지어낸 판정은 빼되 전부 그러면 멈춘다', () => {
  assert.deepEqual(build([]), { full: '', card: '' });
  assert.equal(cardOf([item(), item({ server_pr: 1 })]).title, '프론트에 남은 일 1건');
  assert.throws(() => build([item({ server_pr: 1 }), item({ app: '서버' })]));
});

test('대조하지 않은 서버 PR이 있으면 남은 일이 없어도 알리고, 하나도 대조하지 않았으면 멈춘다', () => {
  const card = cardOf([], { checked: [359] });
  assert.equal(card.title, '서버 변경을 다 대조하지 못했어요');
  assert.deepEqual(card.fields, [{ name: '대조하지 못한 서버 PR', value: '#345' }]);
  assert.throws(() => build([], { checked: [] }));
});

test('줄바꿈·멘션·링크로 메시지 모양을 바꾸거나 사람을 부르지 못한다', () => {
  const { name, value } = cardOf([
    item({ task: '첫 줄\n# 제목 @everyone [로그인](https://evil.example)', evidence: 'a`b`' }),
  ]).fields[0];
  assert.match(name, /첫 줄 # 제목/);
  assert.doesNotMatch(name, /@everyone|https:\/\/evil|\[로그인\]\(/);
  assert.match(value, /`ab`/);
});

test('항목이 많으면 Discord 한도 안에서 줄이고, 전체는 실행 요약에 남긴다', () => {
  const long = '가'.repeat(300);
  const many = Array.from({ length: 40 }, () => item({ task: long, impact: long }));
  const { full, card } = build(many, { checked: [359] });
  const { title, fields } = JSON.parse(card).embeds[0];
  assert.ok(card.length <= 6_000);
  assert.ok(fields.length <= 25);
  assert.equal(title, '프론트에 남은 일 40건');
  assert.match(fields.at(-2).name, /외 \d+건/);
  assert.match(fields.at(-2).value, /https:\/\/run\.example/);
  assert.equal(full.match(/^### 어드민/gm).length, 40);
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
