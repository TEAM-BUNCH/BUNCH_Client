import { http } from 'msw';
import { mockDb } from '../db';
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
 * 탈퇴 전 관리자 권한 넘기기(기능명세서 1.6.2·7.6.3)에 쓰는 번치 멤버 목록·관리자 넘기기. 명세대로 받음(사용자 결정 #916)
 * ponytail: 실서버는 아직 제한 회원에게 403(BUNCH_Server#337·#343 미병합). 실서버 연동 이슈에서 확인
 */
const ALLOWED_PATTERNS_WHILE_SUSPENDED: readonly RegExp[] = [
  /^GET \/api\/bunches\/[^/]+\/memberships$/,
  /^POST \/api\/bunches\/[^/]+\/owner-transfer$/,
];

const isAllowedWhileSuspended = (route: string) =>
  ALLOWED_WHILE_SUSPENDED.includes(route) ||
  ALLOWED_PATTERNS_WHILE_SUSPENDED.some((pattern) => pattern.test(route));

/** 지금 걸린 제한. 서버처럼 `endsAt`이 지나면(`ends_at > now`가 아니면) 풀린 것으로 봄 */
const currentSuspension = () => {
  const { loggedIn, suspension } = mockDb.get().session;
  if (!loggedIn || !suspension) return null;
  if (suspension.endsAt !== null && Date.parse(suspension.endsAt) <= Date.now()) return null;
  return suspension;
};

/** 이용 제한된 회원의 그 밖의 요청은 모두 403 `USER_008`(detail에 사유·종료 일시, 서버와 같은 모양). 다른 handler보다 먼저 둠 */
export const suspensionGuardHandler = http.all('/api/*', ({ request }) => {
  const suspension = currentSuspension();
  if (!suspension) return undefined;
  const { pathname } = new URL(request.url);
  if (isAllowedWhileSuspended(`${request.method} ${pathname}`)) return undefined;
  return fail(403, 'USER_008', { reason: suspension.reason, endsAt: suspension.endsAt });
});

export const suspensionHandlers = [
  // GET /api/v1/members/me/suspension: 제한 중이 아니면 data null. 로그아웃했으면 401
  http.get('/api/members/me/suspension', () => {
    if (!mockDb.get().session.loggedIn) return fail(401, 'AUTH_001');
    return ok(currentSuspension());
  }),
];
