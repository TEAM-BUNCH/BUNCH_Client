import { http } from 'msw';
import { BUNCH_SUSPENDED_CODE, MEMBER_SUSPENDED_CODE } from '@/shared/api/sessionCodes';
import type { MockDbState } from '../db/types';
import { mockDb } from '../db';
import { MOCK_MY_MEMBER_ID } from '../db/seed';
import { activeBunchSuspension } from '../lib/bunchSuspension';
import { fail, ok } from '../lib/envelope';

/**
 * 이용 제한 중에도 받는 요청(BFF 경로). 서버 dev의 제한 예외 경로(BUNCH_Server#325)와
 * 서버를 거치지 않는 BFF 자체 경로(세션 확인·앱 버전·장소 검색)
 * 실시간 연결 토큰은 서버처럼 거절
 */
const ALLOWED_WHILE_SUSPENDED: readonly string[] = [
  'GET /api/members/me/suspension',
  'GET /api/members/me/withdrawal/check',
  'POST /api/members/me/withdrawal',
  'POST /api/auth/logout',
  'POST /api/auth/reissue',
  'POST /api/auth/login',
  'GET /api/session',
  'GET /api/app-version',
  'GET /api/places/search',
];

/**
 * 탈퇴 전 관리자 권한 넘기기(기능명세서 1.6.2·7.6.3)에 쓰는 번치 멤버 목록·관리자 넘기기. 서버도 받음(BUNCH_Server#343)
 */
const ALLOWED_PATTERNS_WHILE_SUSPENDED: readonly RegExp[] = [
  /^GET \/api\/bunches\/[^/]+\/memberships$/,
  /^POST \/api\/bunches\/[^/]+\/owner-transfer$/,
];

const isAllowedWhileSuspended = (route: string) =>
  ALLOWED_WHILE_SUSPENDED.includes(route) ||
  ALLOWED_PATTERNS_WHILE_SUSPENDED.some((pattern) => pattern.test(route));

/** 지금 걸린 제한. 서버처럼 `endsAt`이 지나면(`ends_at > now`가 아니면) 풀린 것으로 봄 */
const currentSuspension = (state = mockDb.get()) => {
  const { loggedIn, suspension } = state.session;
  if (!loggedIn || !suspension) return null;
  if (suspension.endsAt !== null && Date.parse(suspension.endsAt) <= Date.now()) return null;
  return suspension;
};

/** 이용 제한된 번치에서도 멤버에게 열린 요청(서버 dev `BunchSuspensionInterceptor`). 번치 경로 뒤쪽만 비교 */
const ALLOWED_IN_SUSPENDED_BUNCH: readonly RegExp[] = [
  /^GET \/(home|members|memberships)$/,
  /^GET \/published-bundles(\/\d+)?$/,
  /^GET \/bundles\/\d+(\/locations)?$/,
  /^PUT \/last-used$/,
  /^POST \/(leave|owner-transfer|deletion|reports)$/,
];

/** 지금 번치 명의로 처리돼 지금 번치가 제한되면 막히는 요청(번치 ID가 경로에 없음). 피드·콕 목록 조회는 서버도 막지 않음 */
const BLOCKED_AS_CURRENT_BUNCH: readonly RegExp[] = [
  /^(POST|DELETE) \/api\/bundles\/[^/]+\/comments(\/[^/]+)?$/,
  /^(PUT|DELETE) \/api\/bundles\/[^/]+\/like$/,
  /^PUT \/api\/bundles\/[^/]+\/locations\/[^/]+\/pin$/,
  /^DELETE \/api\/pinned-places\/[^/]+$/,
  /^PUT \/api\/feed\/advertisements\/[^/]+\/(pin|like|hide)$/,
  /^DELETE \/api\/feed\/advertisements\/[^/]+\/like$/,
  /^(GET|PUT|DELETE) \/api\/bunches\/recent-searches(\/[^/]+)?$/,
  /^GET \/api\/bunches\/(recommendations|search)$/,
];

const BUNCH_PATH = /^\/api\/bunches\/(\d+)(\/.*)?$/;

/** 요청이 어느 내 번치 명의인지. 제한과 무관한 요청이면 undefined */
const actingBunchIdOf = (state: MockDbState, method: string, url: URL) => {
  const mine = state.memberships.filter(({ memberId }) => memberId === MOCK_MY_MEMBER_ID);
  const inBunch = BUNCH_PATH.exec(url.pathname);
  if (inBunch) {
    const bunchId = Number(inBunch[1]);
    const rest = `${method} ${inBunch[2] ?? ''}`;
    const readsPublished =
      rest === 'GET /bundles' && url.searchParams.get('status') === 'PUBLISHED';
    const allowed =
      readsPublished || ALLOWED_IN_SUSPENDED_BUNCH.some((pattern) => pattern.test(rest));
    return !allowed && mine.some((item) => item.bunchId === bunchId) ? bunchId : undefined;
  }
  const route = `${method} ${url.pathname}`;
  if (!BLOCKED_AS_CURRENT_BUNCH.some((pattern) => pattern.test(route))) return undefined;
  return mine.sort((a, b) => Date.parse(b.lastUsedAt) - Date.parse(a.lastUsedAt))[0]?.bunchId;
};

/**
 * 이용 제한된 회원의 그 밖의 요청은 모두 403 `USER_008`(detail에 사유·종료 일시, 서버와 같은 모양). 다른 handler보다 먼저 둠
 * 이용 제한된 번치 명의의 요청은 403 `BUNCH_012`(detail에 종료 일시·영구 여부, 번치 ID 없음)
 */
export const suspensionGuardHandler = http.all('/api/*', ({ request }) => {
  const state = mockDb.get();
  const url = new URL(request.url);
  const suspension = currentSuspension(state);
  if (suspension && !isAllowedWhileSuspended(`${request.method} ${url.pathname}`)) {
    return fail(403, MEMBER_SUSPENDED_CODE, {
      reason: suspension.reason,
      endsAt: suspension.endsAt,
    });
  }
  const bunchId = actingBunchIdOf(state, request.method, url);
  const bunchSuspension = activeBunchSuspension(state.bunches.find(({ id }) => id === bunchId));
  return bunchSuspension ? fail(403, BUNCH_SUSPENDED_CODE, bunchSuspension) : undefined;
});

export const suspensionHandlers = [
  // GET /api/v1/members/me/suspension: 제한 중이 아니면 data null. 로그아웃했으면 401
  http.get('/api/members/me/suspension', () => {
    if (!mockDb.get().session.loggedIn) return fail(401, 'AUTH_001');
    return ok(currentSuspension());
  }),
];
