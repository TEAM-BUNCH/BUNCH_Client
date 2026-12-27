// PR의 SonarQube Cloud 결과(실패한 조건, 문제 파일·줄)를 Actions Summary와 PR 코드 줄에 표시(static-analysis.yml)
// 공개 프로젝트라 토큰 없이 읽음. 알림 전용이라 결과를 읽지 못해도 실패하지 않음
// 사용: SONAR_PROJECT_KEY=… PR_NUMBER=… HEAD_SHA=… node scripts/report-sonar.mjs
//       node scripts/report-sonar.mjs --check → 표시 규칙 점검
import assert from 'node:assert/strict';
import { appendFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';

const HOST = 'https://sonarcloud.io';
// 스캔이 끝난 뒤 서버가 결과를 만드는 동안 기다림(10초 간격, 최대 3분)
const POLL_MS = 10_000;
const WAIT_MS = 180_000;
// GitHub는 단계마다 경고를 10개까지만 코드 줄에 표시
const MAX_ROWS = 10;

const METRICS = {
  new_duplicated_lines_density: '새 코드 중복률',
  new_reliability_rating: '새 코드 신뢰성 등급',
  new_security_rating: '새 코드 보안 등급',
  new_maintainability_rating: '새 코드 유지보수성 등급',
  new_security_hotspots_reviewed: '보안 hotspot 검토율',
  new_coverage: '새 코드 커버리지',
};

/** Gate 조건 한 줄. 등급은 1~5를 A~E로, 비율은 퍼센트로 표시 */
export const describeCondition = ({ metricKey, actualValue, errorThreshold, comparator }) => {
  const rating = metricKey.endsWith('_rating');
  const unit = /_(density|reviewed|coverage)$/.test(metricKey) ? '%' : '';
  const format = (value) => (rating ? ('ABCDE'[Number(value) - 1] ?? value) : `${value}${unit}`);
  const limit = rating || comparator === 'LT' ? '이상' : '이하';
  return `${METRICS[metricKey] ?? metricKey} ${format(actualValue)} (기준 ${format(errorThreshold)} ${limit})`;
};

/** 중복 묶음 → 이 파일의 줄 범위와 같은 내용이 있는 곳 */
export const toDuplicates = ({ duplications = [], files = {} }, path) =>
  duplications.flatMap(({ blocks }) => {
    const places = blocks
      .filter(({ _ref }) => files[_ref])
      .map(({ _ref, from, size }) => ({
        path: files[_ref].key.split(':').slice(1).join(':'),
        line: from,
        endLine: from + size - 1,
      }));
    const own = places.find((place) => place.path === path);
    if (!own) return [];
    const others = places.filter((place) => place !== own);
    const same = others.map((place) => `${place.path}:${place.line}-${place.endLine}`).join(', ');
    return [{ ...own, message: `중복 코드${same ? `: ${same}과 같음` : ''}` }];
  });

// 파일 이름·메시지는 PR 내용이라 workflow 명령과 표를 깨지 않게 이스케이프
const escapeData = (text) =>
  String(text).replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A');
const escapeProperty = (text) => escapeData(text).replaceAll(':', '%3A').replaceAll(',', '%2C');
const escapeCell = (text) =>
  String(text)
    .replace(/[\r\n]+/g, ' ')
    .replace(/[\\`|<>[\]@]/g, (char) => `&#${char.charCodeAt(0)};`);

export const toAnnotation = ({ path, line, endLine, message }) => {
  const position = line ? `,line=${line},endLine=${endLine ?? line}` : '';
  return `::warning file=${escapeProperty(path)}${position},title=SonarQube::${escapeData(message)}`;
};

export const toSummary = ({ failed, rows, total = rows.length, missed = [], url }) =>
  [
    '## SonarQube Cloud',
    '',
    failed.length ? '**기준 미달** (머지를 막지는 않음)' : '**기준 통과**',
    ...(failed.length ? ['', ...failed.map((text) => `- ${text}`)] : []),
    ...(rows.length
      ? [
          '',
          '| 위치 | 내용 |',
          '| --- | --- |',
          ...rows
            .slice(0, MAX_ROWS)
            .map(
              ({ path, line, endLine, message }) =>
                `| ${escapeCell(path)}${line ? `:${line}${endLine && endLine !== line ? `-${endLine}` : ''}` : ''} | ${escapeCell(message)} |`,
            ),
        ]
      : []),
    ...(total > MAX_ROWS ? ['', `외 ${total - MAX_ROWS}건 이상`] : []),
    ...(missed.length ? ['', `읽지 못한 결과: ${missed.map(escapeCell).join(', ')}`] : []),
    '',
    `[SonarQube Cloud에서 보기](${url})`,
    '',
  ].join('\n');

const request = async (path, params, timeout = 15_000) => {
  const response = await fetch(`${HOST}/api/${path}?${new URLSearchParams(params)}`, {
    signal: AbortSignal.timeout(timeout),
  });
  if (!response.ok) throw new Error(`${path} 응답 ${response.status}`);
  return response.json();
};

// 같은 PR의 이전 커밋 결과를 읽지 않게 이번 커밋의 분석이 올라올 때까지 기다림. 일시 오류는 다음 회차에 다시 읽음
const waitForAnalysis = async (project, pullRequest, sha) => {
  const deadline = Date.now() + WAIT_MS;
  let reason = '이번 커밋의 분석 결과가 제시간에 올라오지 않음';
  const left = (limit) => Math.max(0, Math.min(limit, deadline - Date.now()));
  while (Date.now() < deadline) {
    try {
      const { pullRequests } = await request(
        'project_pull_requests/list',
        { project },
        left(15_000),
      );
      if (pullRequests.find(({ key }) => key === pullRequest)?.commit?.sha === sha) return;
    } catch (error) {
      // 상한에서 잘린 마지막 요청의 오류는 원인이 아니라 남기지 않음
      if (Date.now() < deadline) reason = error.message;
    }
    await sleep(left(POLL_MS));
  }
  throw new Error(reason);
};

// 표시 상한보다 한 파일 더 읽어 남은 중복이 있는지 확인. 전체 건수는 세지 않아 Summary에 '이상'으로 표시
const readDuplicates = async (project, pullRequest) => {
  const { components } = await request('measures/component_tree', {
    component: project,
    pullRequest,
    metricKeys: 'new_duplicated_lines',
    qualifiers: 'FIL',
    metricSort: 'new_duplicated_lines',
    metricPeriodSort: '1',
    s: 'metricPeriod',
    asc: 'false',
    ps: String(MAX_ROWS + 1),
  });
  const duplicated = components.filter(({ measures }) =>
    measures.some(({ periods, period }) => Number((periods?.[0] ?? period)?.value) > 0),
  );
  const found = await Promise.all(
    duplicated.map(async ({ key, path }) =>
      toDuplicates(await request('duplications/show', { key, pullRequest }), path),
    ),
  );
  return found.flat();
};

const report = async () => {
  const { SONAR_PROJECT_KEY: project, PR_NUMBER: pullRequest, HEAD_SHA: sha } = process.env;
  const url = `${HOST}/dashboard?${new URLSearchParams({ id: project, pullRequest })}`;
  await waitForAnalysis(project, pullRequest, sha);

  // 위치 조회가 실패해도 Gate 조건은 표시하고, 문제가 없는 것으로 보이지 않게 읽지 못한 항목을 남김
  const missed = [];
  const optional = (name, result, fallback) =>
    result.catch((error) => {
      missed.push(`${name}(${error.message})`);
      return fallback;
    });
  const [{ projectStatus }, issueResult, hotspotResult] = await Promise.all([
    request('qualitygates/project_status', { projectKey: project, pullRequest }),
    optional(
      '이슈',
      request('issues/search', {
        componentKeys: project,
        pullRequest,
        resolved: 'false',
        ps: '100',
      }),
      { issues: [], paging: { total: 0 } },
    ),
    optional(
      '보안 hotspot',
      request('hotspots/search', {
        projectKey: project,
        pullRequest,
        status: 'TO_REVIEW',
        ps: '100',
      }),
      { hotspots: [], paging: { total: 0 } },
    ),
  ]);
  const failed = projectStatus.conditions.filter(({ status }) => status === 'ERROR');
  const duplicates = failed.some(({ metricKey }) => metricKey === 'new_duplicated_lines_density')
    ? await optional('중복 위치', readDuplicates(project, pullRequest), [])
    : [];
  // Gate를 떨어뜨린 원인이 표시 상한에 밀리지 않게 중복·hotspot을 앞에 둠
  const rows = [
    ...duplicates,
    ...[...hotspotResult.hotspots, ...issueResult.issues].map(
      ({ component, line, message, rule, ruleKey }) => ({
        path: component.split(':').slice(1).join(':'),
        line,
        message: `${message} (${rule ?? ruleKey})`,
      }),
    ),
  ];
  const total = duplicates.length + hotspotResult.paging.total + issueResult.paging.total;

  for (const row of rows.slice(0, MAX_ROWS)) console.log(toAnnotation(row));
  const summary = toSummary({ failed: failed.map(describeCondition), rows, total, missed, url });
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
  else console.log(summary);
};

const check = () => {
  assert.equal(
    describeCondition({
      metricKey: 'new_duplicated_lines_density',
      actualValue: '14.4',
      errorThreshold: '3',
      comparator: 'GT',
    }),
    '새 코드 중복률 14.4% (기준 3% 이하)',
  );
  assert.equal(
    describeCondition({
      metricKey: 'new_security_rating',
      actualValue: '3',
      errorThreshold: '1',
      comparator: 'GT',
    }),
    '새 코드 보안 등급 C (기준 A 이상)',
  );
  const files = { 1: { key: 'p:a.tsx' }, 2: { key: 'p:b.tsx' } };
  const blocks = [
    { _ref: '1', from: 85, size: 28 },
    { _ref: '2', from: 64, size: 28 },
  ];
  assert.deepEqual(toDuplicates({ duplications: [{ blocks }], files }, 'a.tsx'), [
    { path: 'a.tsx', line: 85, endLine: 112, message: '중복 코드: b.tsx:64-91과 같음' },
  ]);
  assert.equal(
    toAnnotation({ path: 'a,b.ts', line: 3, message: '50%\n::error::x' }),
    '::warning file=a%2Cb.ts,line=3,endLine=3,title=SonarQube::50%25%0A::error::x',
  );
  const rows = [{ path: 'a.ts', line: 1, message: 'a|b\n<img>' }];
  assert.match(
    toSummary({ failed: [], rows, url: 'u' }),
    /\| a\.ts:1 \| a&#124;b &#60;img&#62; \|/,
  );
  assert.match(
    toSummary({ failed: [], rows: Array(MAX_ROWS + 1).fill(rows[0]), url: 'u' }),
    /외 1건 이상/,
  );
  assert.match(
    toSummary({ failed: [], rows: [], missed: ['이슈(응답 500)'], url: 'u' }),
    /읽지 못한 결과: 이슈\(응답 500\)/,
  );
};

if (process.argv.includes('--check')) {
  check();
  console.log('report-sonar: 규칙 점검 통과');
} else {
  try {
    await report();
  } catch (error) {
    console.log(`::notice title=SonarQube::결과를 읽지 못했습니다. ${escapeData(error.message)}`);
  }
}
