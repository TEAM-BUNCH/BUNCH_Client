import { describe, expect, it } from 'vitest';
import { IDEMPOTENCY_KEY_HEADER } from '@/shared/api/client/idempotencyKey';
import { getMyBunches } from '@/shared/api/myBunches';
import type { MockBunchSuspension } from '../db/types';
import { mockDb } from '../db';
import {
  createMockSuspension,
  createSeedFor,
  MOCK_MY_MEMBER_ID,
  MOCK_SUSPENDED_BUNCH_IDS,
} from '../db/seed';
// handler 변경 때 PR CI(`--changed`)가 이 테스트를 고르게 서버를 import
import '@/mocks/server';

type Envelope = { data: unknown; error: { code: string; detail: unknown } | null };

const request = async (method: string, path: string) => {
  const response = await fetch(path, { method });
  const text = await response.text();
  return { status: response.status, body: text ? (JSON.parse(text) as Envelope) : null };
};

describe('가짜 서버 회원 이용 제한', () => {
  it('제한 중이 아니면 제한 정보는 data null이고 다른 요청은 그대로 받는다', async () => {
    expect(await request('GET', '/api/members/me/suspension')).toMatchObject({
      status: 200,
      body: { data: null },
    });
    expect((await request('GET', '/api/members/me/onboarding')).status).toBe(200);
  });

  it('기간제 제한 회원은 제한 정보를 받고, 세션 확인은 403 USER_008(사유·종료 일시 포함)', async () => {
    mockDb.update(() => createSeedFor('suspended-temporary'));
    const { suspension } = mockDb.get().session;

    expect(await request('GET', '/api/members/me/suspension')).toMatchObject({
      status: 200,
      body: { data: suspension },
    });
    expect(await request('GET', '/api/members/me/onboarding')).toMatchObject({
      status: 403,
      body: {
        error: {
          code: 'USER_008',
          detail: { reason: suspension?.reason, endsAt: suspension?.endsAt },
        },
      },
    });
  });

  it.each([
    ['GET', '/api/members/me'],
    ['GET', '/api/bunches/1/members'],
    ['POST', '/api/auth/ws-token'],
  ])('제한 회원의 %s %s는 403 USER_008', async (method, path) => {
    mockDb.update(() => createSeedFor('suspended-permanent'));

    expect(await request(method, path)).toMatchObject({
      status: 403,
      body: { error: { code: 'USER_008' } },
    });
  });

  it.each([
    ['GET', '/api/members/me/withdrawal/check'],
    // 탈퇴 전 관리자 권한 넘기기(1.6.2·7.6.3)
    ['GET', '/api/bunches/1/memberships'],
    ['POST', '/api/bunches/1/owner-transfer'],
    ['POST', '/api/auth/reissue'],
    ['GET', '/api/session'],
  ])('제한 회원도 예외 경로 %s %s는 받는다', async (method, path) => {
    mockDb.update(() => createSeedFor('suspended-permanent'));

    expect((await request(method, path)).status).not.toBe(403);
  });

  it('기간제 종료 일시가 지나면 서버처럼 제한이 풀린다', async () => {
    const seed = createSeedFor('suspended-temporary');
    const expired = {
      type: 'TEMPORARY',
      reason: 'SPAM',
      startedAt: '1999-12-01T05:00:00Z',
      endsAt: '2000-01-01T00:00:00Z',
    } as const;
    mockDb.update(() => ({ ...seed, session: { ...seed.session, suspension: expired } }));

    expect(await request('GET', '/api/members/me/suspension')).toMatchObject({
      status: 200,
      body: { data: null },
    });
    expect((await request('GET', '/api/members/me/onboarding')).status).toBe(200);
  });

  it('로그아웃하면 제한 정보도 401이다', async () => {
    mockDb.update(() => createSeedFor('suspended-temporary'));
    expect((await request('POST', '/api/auth/logout')).status).toBe(204);

    expect((await request('GET', '/api/members/me/suspension')).status).toBe(401);
  });
});

describe('가짜 서버 번치 이용 제한', () => {
  it.each([
    ['GET', '/api/bunches/1/photos'],
    ['GET', '/api/bunches/1/bundles?status=DRAFT'],
    ['PUT', '/api/bunches/1/following/3'],
    ['PUT', '/api/bundles/901/like'],
    ['GET', '/api/bunches/recent-searches'],
  ])('제한된 지금 번치 명의의 %s %s는 403 BUNCH_012(종료 일시·영구 여부)', async (method, path) => {
    mockDb.update(() => createSeedFor('suspended-bunch'));

    expect(await request(method, path)).toMatchObject({
      status: 403,
      body: {
        error: {
          code: 'BUNCH_012',
          detail: { permanent: false, endsAt: expect.any(String) as string },
        },
      },
    });
  });

  it.each([
    ['GET', '/api/bunches/1/home'],
    ['GET', '/api/bunches/1/members'],
    ['GET', '/api/bunches/1/memberships'],
    ['GET', '/api/bunches/1/published-bundles'],
    ['GET', '/api/bunches/1/bundles?status=PUBLISHED'],
    ['PUT', '/api/bunches/1/last-used'],
    ['GET', '/api/feed'],
    ['GET', '/api/members/me/bunches'],
    // 제한되지 않은 다른 내 번치
    ['GET', '/api/bunches/2/photos'],
  ])('제한된 번치여도 %s %s는 받는다', async (method, path) => {
    mockDb.update(() => createSeedFor('suspended-bunch'));

    expect((await request(method, path)).status).toBe(200);
  });

  // 내가 메인 관리자이고 다른 멤버가 있는 번치
  const bunchId = MOCK_SUSPENDED_BUNCH_IDS.owner;
  const suspendOwned = (suspension: MockBunchSuspension) =>
    mockDb.update((state) => ({
      ...state,
      bunches: state.bunches.map((bunch) =>
        bunch.id === bunchId ? { ...bunch, suspension } : bunch,
      ),
    }));
  const listedSuspension = async () =>
    (await getMyBunches()).activeBunches.find(({ bunch }) => bunch.id === bunchId)?.suspension;
  const deleteOwned = async () => {
    const response = await fetch(`/api/bunches/${bunchId}/deletion`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', [IDEMPOTENCY_KEY_HEADER]: 'delete-key' },
      body: JSON.stringify({
        actorMembershipId: MOCK_MY_MEMBER_ID,
        expectedMembershipVersion: 1,
        confirmation: '삭제하기',
      }),
    });
    return response.status;
  };

  it('기간제 종료 일시가 지나면 서버처럼 요청·전환 목록·삭제에서 모두 풀린다', async () => {
    suspendOwned({ endsAt: '2000-01-01T00:00:00Z', permanent: false });

    expect((await request('GET', `/api/bunches/${bunchId}/photos`)).status).toBe(200);
    expect(await listedSuspension()).toBeUndefined();
    expect(await deleteOwned()).toBe(200);
  });

  it.each<[string, MockBunchSuspension]>([
    ['영구 제한', { permanent: true }],
    ['종료 일시가 남은 기간제', { endsAt: '2099-12-30T14:59:59Z', permanent: false }],
  ])('%s은 요청·전환 목록·삭제에서 모두 제한된다', async (_name, suspension) => {
    suspendOwned(suspension);

    expect((await request('GET', `/api/bunches/${bunchId}/photos`)).status).toBe(403);
    expect(await listedSuspension()).toEqual(suspension);
    expect(await deleteOwned()).toBe(403);
  });
});

describe('createMockSuspension', () => {
  // 2026-12-04 10:00 KST(01:00Z) 기준: 3일 전 12-01 14:00 KST 시작, 30일째 12-30 23:59:59 KST 종료
  const now = Date.parse('2026-12-04T01:00:00Z');

  it('기간제는 서버처럼 UTC(Z)로 시작 14:00 KST, 30일째 23:59:59 KST에 끝난다', () => {
    expect(createMockSuspension('TEMPORARY', now)).toEqual({
      type: 'TEMPORARY',
      reason: 'HARASSMENT',
      startedAt: '2026-12-01T05:00:00Z',
      endsAt: '2026-12-30T14:59:59Z',
    });
  });

  it('영구는 종료 일시가 없다', () => {
    expect(createMockSuspension('PERMANENT', now).endsAt).toBeNull();
  });
});
