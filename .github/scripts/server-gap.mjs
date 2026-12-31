// 서버 PR과 프론트 코드를 대조할 자료를 모으고(collect), Claude 판정을 Discord 메시지로 바꿈(message). server-gap.yml에서 씀
// 실행: node .github/scripts/server-gap.mjs collect <폴더> [일수] / message <폴더>(판정은 env RESULT)
import { execFileSync } from 'node:child_process';
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { checkPayload } from './check-ai-review-payload.mjs';

const SERVER = 'TEAM-BUNCH/BUNCH_Server';
const DAY = 86_400_000;
const KST = 9 * 3_600_000;
const MAX_DIFF = 60_000;
const MAX_MESSAGE = 1_900; // Discord 한 메시지 2,000자
const APPS = ['웹', '어드민', '앱', '랜딩'];
const ZWSP = String.fromCodePoint(0x200b);

/** 오늘(KST)을 뺀 지난 N일. 실행이 늦어져도 빠지거나 겹치지 않게 날짜로 자름. 월요일은 최근 2주를 다시 봄 */
export function periodOf(now, days) {
  const today = new Date(now.getTime() + KST);
  const count = days || (today.getUTCDay() === 1 ? 14 : 1);
  const date = (ago) => new Date(today.getTime() - ago * DAY).toISOString().slice(0, 10);
  return { from: date(count), to: date(1) };
}

/** 화면에 영향이 있을 수 있는 변경만 남김(서버 본 코드. DB 마이그레이션·테스트·문서·CI 제외) */
export const relevantDiff = (diff) =>
  `\n${diff}`
    .split('\ndiff --git ')
    .slice(1)
    .filter((file) => {
      const [paths] = file.split('\n', 1);
      return paths.includes('src/main/') && !paths.includes('/db/migration/');
    })
    .map((file) => `diff --git ${file}`)
    .join('\n');

const oneLine = (text, max) => {
  const line = String(text ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  return line.length > max ? `${line.slice(0, max - 1)}…` : line;
};

// 외부인이 이슈에 심은 링크·서식이 팀 채널에 그대로 나가지 않게 함
const plain = (text, max) =>
  oneLine(text, max)
    .replace(/[\\[\]()<>*_~|`]/g, String.raw`\$&`)
    .replaceAll('://', `:${ZWSP}//`);

const assertSafe = (text, secret) => {
  const { error, payload } = checkPayload(JSON.stringify({ body: text }), secret);
  if (error) throw new Error(error);
  return payload.body;
};

/** 판정 결과 → 실행 요약(전체)과 Discord 메시지(길이 제한). 알릴 것이 없으면 둘 다 빈 문자열 */
export function buildMessage(raw, { prs, from, to, secret = '', runUrl = '' }) {
  // 길이를 줄이면 비밀 값 비교를 피할 수 있어 원본부터 검사
  assertSafe(raw, secret);
  const { items, checked } = JSON.parse(raw);
  if (!Array.isArray(items) || !Array.isArray(checked)) throw new Error('판정 형식이 맞지 않음');
  // 모은 PR에 없는 번호나 모르는 앱은 지어낸 판정으로 보고 뺌
  const valid = items.filter((item) => prs.includes(item?.server_pr) && APPS.includes(item.app));
  if (valid.length < items.length) {
    console.log(`::warning::형식에 맞지 않는 판정 ${items.length - valid.length}건을 뺌`);
    if (valid.length === 0) throw new Error('쓸 수 있는 판정이 없음');
  }
  const skipped = prs.filter((number) => !checked.includes(number));
  if (valid.length === 0 && skipped.length === 0) return { full: '', short: '' };

  const blocks = valid.map((item) =>
    [
      `- **${item.app}** ${plain(item.task, 120)} ([서버 #${item.server_pr}](<https://github.com/${SERVER}/pull/${item.server_pr}>))`,
      `  - 지금: ${plain(item.impact, 160)}`,
      `  - 근거: \`${oneLine(item.evidence, 140).replaceAll('`', '')}\``,
    ].join('\n'),
  );
  const render = (shown) =>
    [
      `📌 **서버 변경 뒤 프론트에 남은 일 ${valid.length}건** (${from === to ? to : `${from} ~ ${to}`})`,
      ...blocks.slice(0, shown),
      ...(shown < blocks.length ? [`- 외 ${blocks.length - shown}건: <${runUrl}>`] : []),
      ...(skipped.length > 0
        ? [`⚠️ 대조하지 못한 서버 PR: ${skipped.map((number) => `#${number}`).join(', ')}`]
        : []),
      'AI 판정이라 틀릴 수 있어요. 할 일이면 이슈로 등록하고, 안 할 일은 이슈를 「계획 없음」으로 닫아 두면 다시 알리지 않아요.',
    ].join('\n');
  let shown = blocks.length;
  while (shown > 0 && render(shown).length > MAX_MESSAGE) shown -= 1;
  return {
    full: assertSafe(render(blocks.length), secret),
    short: assertSafe(render(shown), secret),
  };
}

const gh = (...args) =>
  execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 100 * 1024 * 1024 });

const setOutput = (name, value) => {
  const line = `${name}<<SERVER_GAP_EOF\n${value}\nSERVER_GAP_EOF\n`;
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, line);
  else process.stdout.write(line);
};

const diffOf = (number) => {
  try {
    return relevantDiff(gh('pr', 'diff', String(number), '-R', SERVER));
  } catch (error) {
    // 변경이 아주 크면 GitHub가 diff를 주지 않음(406). 본문만으로 판정하게 넘기고, 다른 오류는 실패로 남김
    if (!String(error.stderr).includes('406')) throw error;
    console.log(`::warning::서버 PR #${number}의 diff를 받지 못해 본문만 넘김`);
    return '(diff를 받지 못함. 본문만 있음)';
  }
};

/**
 * Claude에 넘길 글의 작성자. 공개 저장소라 외부인도 이슈·PR을 열 수 있어 쓰기 권한자와 Claude 앱만 남김
 * gh는 삭제된 계정도 앱(`app/`)으로 표시하므로 is_bot은 믿지 않음
 */
export const trustedAuthors = (logins, permissionOf) =>
  new Set(
    [...new Set(logins)].filter((login) =>
      login.startsWith('app/')
        ? login === 'app/claude'
        : login !== '' && ['admin', 'maintain', 'write'].includes(permissionOf(login)),
    ),
  );

const permissionOf = (login) =>
  gh('api', `repos/{owner}/{repo}/collaborators/${login}/permission`, '--jq', '.permission').trim();

function collect(dir, days) {
  // 검색은 읽을 수 없는 저장소에도 빈 목록을 줘서, 못 읽는 상태를 「PR 없음」으로 넘기지 않게 먼저 확인
  gh('api', `repos/${SERVER}/branches/dev`, '--silent');
  const { from, to } = periodOf(new Date(), days);
  mkdirSync(join(dir, 'server-prs'), { recursive: true });
  const merged = JSON.parse(
    gh(
      ...['pr', 'list', '-R', SERVER, '--state', 'merged', '--base', 'dev', '--limit', '100'],
      ...['--search', `merged:${from}T00:00:00+09:00..${to}T23:59:59+09:00`],
      ...['--json', 'number,title,body'],
    ),
  );
  const prs = [];
  for (const { number, title, body } of merged) {
    const diff = diffOf(number);
    if (!diff) continue;
    prs.push(number);
    const cut = diff.length > MAX_DIFF ? `${diff.slice(0, MAX_DIFF)}\n(길어서 뒤를 자름)` : diff;
    writeFileSync(
      join(dir, 'server-prs', `${number}.md`),
      `# 서버 PR #${number} ${title}\n\n${body}\n\n## diff\n\n${cut}\n`,
    );
  }
  if (prs.length > 0) {
    const fields = 'number,title,state,body,author';
    const fetch = (kind, limit, json) =>
      JSON.parse(gh(kind, 'list', '--state', 'all', '--limit', String(limit), '--json', json));
    const issues = fetch('issue', 1000, `${fields},stateReason`);
    const pulls = fetch('pr', 300, fields);
    const trusted = trustedAuthors(
      [...issues, ...pulls].map(({ author }) => author.login),
      permissionOf,
    );
    const save = (name, list) =>
      writeFileSync(
        join(dir, name),
        list
          .filter(({ author }) => trusted.has(author.login))
          .map(
            ({ number, title, state, stateReason, body }) =>
              `## #${number} [${[state, stateReason].filter(Boolean).join(' ')}] ${title}\n${body ?? ''}\n`,
          )
          .join('\n'),
      );
    save('issues.md', issues);
    save('pulls.md', pulls);
  }
  writeFileSync(join(dir, 'meta.json'), JSON.stringify({ prs, from, to }));
  console.log(
    `${from} ~ ${to}: 합쳐진 서버 PR ${merged.length}개 중 ${prs.length}개 대조 [${prs.join(', ')}]`,
  );
  setOutput('count', prs.length);
}

function message(dir) {
  const meta = JSON.parse(readFileSync(join(dir, 'meta.json'), 'utf8'));
  const { full, short } = buildMessage(process.env.RESULT ?? '', {
    ...meta,
    secret: process.env.CLAUDE_SECRET ?? '',
    runUrl: process.env.RUN_URL ?? '',
  });
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${full || '프론트에 남은 일 없음'}\n`);
  }
  setOutput('message', short);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , command, dir, days] = process.argv;
  if (command === 'collect' && dir) collect(dir, Number(days) || 0);
  else if (command === 'message' && dir) message(dir);
  else {
    console.error('사용법: server-gap.mjs collect <폴더> [일수] | message <폴더>');
    process.exit(1);
  }
}
